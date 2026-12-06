import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CATEGORIAS, Categoria, LISTA_CATEGORIAS, PersonaStore } from '../persona.store';
import { Calendario } from '../components/calendario';
import { CheckItem } from '../components/check-item';
import { Estrelas } from '../components/estrelas';
import { Registro, RegistroForm, TipoRegistro } from '../components/registro-form';
import { MenuAcoes } from '../components/menu-acoes';
import { reduzirImagem } from '../imagem';
import { FormsModule } from '@angular/forms';
import { Frequencia, Jogo, TIMES, proximaOcorrencia } from '../persona.store';
import { RiscosService } from '../riscos/riscos.service';
import { enderecoFoto } from '../servidor';

type TipoForm = TipoRegistro;

// Página principal: calendário do mês + painel do dia selecionado, onde tudo é registrado.
@Component({
  selector: 'app-inicio',
  imports: [Calendario, CheckItem, Estrelas, RegistroForm, MenuAcoes, FormsModule, RouterLink],
  templateUrl: './inicio.html',
  styleUrl: './inicio.css',
})
export class Inicio {
  protected readonly store = inject(PersonaStore);
  private readonly router = inject(Router);
  private readonly riscos = inject(RiscosService);
  protected readonly categorias = CATEGORIAS;
  protected readonly times = TIMES;
  protected readonly enderecoFoto = enderecoFoto;
  protected readonly listaCategorias = LISTA_CATEGORIAS;
  protected readonly tiposForm: TipoForm[] = ['leitura', 'filme', 'album', 'estudo', 'compromisso'];

  // mês exibido
  private readonly agora = new Date();
  protected readonly ano = signal(this.agora.getFullYear());
  protected readonly mes = signal(this.agora.getMonth());
  protected readonly nomeMes = computed(() =>
    new Date(this.ano(), this.mes(), 1).toLocaleDateString('pt-BR', { month: 'long' }),
  );
  // cada mês tem os seus riscos
  private readonly avisarMes = effect(() => this.riscos.mesDoCalendario.set(`${this.ano()}-${String(this.mes() + 1).padStart(2, '0')}`));

  // o chip só marca que foi; se já foi, abre o treino do dia na aba Academia (título, descrição, foto)
  // fotos do dia: um carrossel aqui; a foto à vista aparece no quadradinho do dia no calendário
  protected readonly enviandoFoto = signal(false);
  protected readonly avisoFoto = signal<string | null>(null);
  protected readonly carrossel = computed(() => {
    const data = this.selecionado();
    const fotos = this.dia().fotos;
    if (!fotos.length) return null;
    const i = this.store.indiceFoto(data);
    return { fotos, i, n: fotos.length, atual: fotos[i] };
  });
  protected virarFoto(passo: number) {
    this.store.mostrarFoto(this.selecionado(), this.store.indiceFoto(this.selecionado()) + passo);
  }
  // arrastar o dedo para o lado também vira a foto
  private toqueX: number | null = null;
  protected inicioToque(e: PointerEvent) {
    this.toqueX = (e.target as Element).closest('button') ? null : e.clientX;
  }
  protected fimToque(e: PointerEvent) {
    if (this.toqueX === null) return;
    const dx = e.clientX - this.toqueX;
    this.toqueX = null;
    if (Math.abs(dx) > 40 && (this.carrossel()?.n ?? 0) > 1) this.virarFoto(dx < 0 ? 1 : -1);
  }
  protected async escolherFotos(campo: HTMLInputElement) {
    const arquivos = [...(campo.files ?? [])];
    campo.value = '';
    const data = this.selecionado();
    this.avisoFoto.set(null);
    this.enviandoFoto.set(true);
    for (const arquivo of arquivos) {
      try {
        const { dados } = await reduzirImagem(arquivo);
        const url = await this.store.enviarImagem(dados);
        if (url) await this.store.adicionarFotoDoDia(data, url);
      } catch {
        this.avisoFoto.set(`Não foi possível abrir "${arquivo.name}". Escolha uma foto JPEG, PNG ou WebP.`);
      }
    }
    this.enviandoFoto.set(false);
  }
  protected academia() {
    if (this.dia().academia) this.abrirAcademia();
    else this.store.salvarTreino({ data: this.selecionado(), titulo: '', descricao: '', foto: '' });
  }
  protected abrirAcademia() {
    this.router.navigate(['/academia'], { queryParams: { dia: this.selecionado() } });
  }
  // o álbum é editado na página dele, onde ficam as observações de cada música
  protected abrirAlbum(id: number) {
    this.router.navigate(['/musicas', id]);
  }
  protected mudarMes(delta: number) {
    const d = new Date(this.ano(), this.mes() + delta, 1);
    this.ano.set(d.getFullYear());
    this.mes.set(d.getMonth());
  }
  protected irPara(data: string) {
    const d = new Date(data + 'T12:00');
    this.ano.set(d.getFullYear());
    this.mes.set(d.getMonth());
    this.selecionar(data);
  }

  protected readonly filtro = signal<Categoria | null>(null);
  protected alternarFiltro(k: Categoria) {
    this.filtro.update((f) => (f === k ? null : k));
  }

  // dia selecionado
  protected readonly selecionado = signal(this.store.hoje);
  protected readonly dia = computed(() => this.store.doDia(this.selecionado()));
  protected readonly futuro = computed(() => this.selecionado() > this.store.hoje);
  protected readonly rotuloDia = computed(() => {
    if (this.selecionado() === this.store.hoje) return 'Hoje';
    return new Date(this.selecionado() + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  });
  protected readonly vazio = computed(() => {
    const d = this.dia();
    return !d.academia && !d.fotos.length && !d.livros.length && !d.filmes.length && !d.albuns.length && !d.sessoes.length && !d.compromissos.length && !d.jogos.length;
  });
  protected selecionar(data: string) {
    this.selecionado.set(data);
    this.aberto.set(null);
    this.editando.set(null);
  }

  // registro sendo editado (abre o formulário no lugar dele)
  protected readonly editando = signal<{ tipo: TipoRegistro; registro: Registro } | null>(null);
  protected editar(tipo: TipoRegistro, registro: Registro) {
    this.aberto.set(null);
    this.editando.set({ tipo, registro });
  }
  protected editandoEste(tipo: TipoRegistro, id: number) {
    const e = this.editando();
    return !!e && e.tipo === tipo && e.registro.id === id;
  }

  // edição do checklist
  protected readonly editandoChecklist = signal(false);
  protected novoItem = '';
  protected novoItemFrequencia: Frequencia = 'diario';
  protected adicionarItem() {
    if (!this.novoItem.trim()) return;
    this.store.adicionarItem(this.novoItem.trim(), this.novoItemFrequencia);
    this.novoItem = '';
  }
  protected renomear(id: number, atual: string, novo: string) {
    if (novo.trim() && novo.trim() !== atual) this.store.renomearItem(id, novo.trim());
  }

  protected placar(j: Jogo) {
    return j.encerrado && j.placar_mandante !== null
      ? `${j.mandante} ${j.placar_mandante} x ${j.placar_visitante} ${j.visitante}`
      : `${j.mandante} x ${j.visitante}`;
  }
  protected readonly proximosJogos = computed(() => this.store.proximosJogos().slice(0, 4));

  // formulário aberto (um por vez)
  protected readonly aberto = signal<TipoForm | null>(null);
  protected abrir(tipo: TipoForm) {
    this.editando.set(null);
    this.aberto.update((a) => (a === tipo ? null : tipo));
  }

  protected readonly proximos = computed(() =>
    this.store
      .compromissos()
      .map((c) => ({ ...c, data: proximaOcorrencia(c, this.store.hoje) }))
      .filter((c) => c.data >= this.store.hoje)
      .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora))
      .slice(0, 5),
  );
  protected quando(data: string) {
    if (data === this.store.hoje) return 'Hoje';
    return new Date(data + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'numeric' });
  }
}
