import { Component, DestroyRef, Injector, OnDestroy, afterNextRender, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Bloco, ItemNota, Malha, PersonaStore, Traco, blocosDaNota } from '../persona.store';
import { Desenho, MALHAS } from '../components/desenho';
import { MenuAcoes } from '../components/menu-acoes';
import { TelaDesenho } from '../components/tela-desenho';
import { reduzirImagem } from '../imagem';

type BlocoEd = Bloco & { chave: number };

// Uma nota é uma pilha de blocos: texto, imagem (dá para rabiscar em cima) e desenho.
// Salva sozinha, pouco depois de cada mudança.
@Component({
  selector: 'app-nota',
  imports: [RouterLink, Desenho, MenuAcoes, TelaDesenho],
  styleUrl: './nota.css',
  template: `
    <div class="barra">
      <a routerLink="/notas" class="voltar">‹ Todas as notas</a>
      <span class="estado muted" aria-live="polite">{{ textoEstado() }}</span>
      @if (id()) {
        <app-menu-acoes oque="esta nota" [editavel]="false" (apagar)="apagarNota()" />
      }
    </div>

    @if (naoEncontrada()) {
      <p class="folha">Essa nota não existe mais. <a routerLink="/notas">Voltar para as notas</a></p>
    } @else {
      <article class="folha nota">
        <input class="titulo" placeholder="Título" aria-label="Título" [value]="titulo()" (input)="titulo.set(valor($event)); mudou()" />
        <input class="tags-campo" placeholder="Tags, separadas por vírgula" aria-label="Tags" [value]="tags()" (input)="tags.set(valor($event)); mudou()" />

        @for (b of blocos(); track b.chave; let i = $index, primeiro = $first, ultimo = $last) {
          <section class="bloco" [attr.aria-label]="nomeBloco(b)">
            <div class="conteudo">
              @if (b.tipo === 'texto') {
                <textarea class="texto" placeholder="Escreva aqui" aria-label="Texto" [value]="b.texto" (input)="mudarTexto(i, valor($event))"></textarea>
              } @else if (b.tipo === 'checklist') {
                <ul class="checklist">
                  @for (it of b.itens; track $index; let k = $index) {
                    <li [class.feito]="it.feito">
                      <label class="alvo">
                        <input type="checkbox" class="check" [checked]="it.feito" [attr.aria-label]="it.texto || 'Item sem texto'" (change)="marcarItem(i, k)" />
                      </label>
                      <input
                        class="item"
                        aria-label="Item da checklist"
                        [attr.data-item]="b.chave + '-' + k"
                        [value]="it.texto"
                        (input)="mudarItem(i, k, valor($event))"
                        (keydown.enter)="enterNoItem(i, k, $event)"
                        (keydown.backspace)="backspaceNoItem(i, k, $event)"
                      />
                    </li>
                  }
                </ul>
                <button type="button" class="mais-item" (click)="adicionarItem(i)">+ Item</button>
              } @else if (b.tipo === 'imagem') {
                <figure class="imagem">
                  <div class="foto">
                    <app-desenho [tracos]="b.tracos" [fundo]="b.imagem" [largura]="1000" [altura]="alturaFoto(b.proporcao)" [rotulo]="b.legenda || 'Imagem'" />
                    <button type="button" class="btn desenhar-em-cima" (click)="tela.set(i)">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" /></svg>
                      Desenhar em cima
                    </button>
                  </div>
                  <figcaption>
                    <input class="legenda" placeholder="Legenda (opcional)" aria-label="Legenda da imagem" [value]="b.legenda" (input)="mudarLegenda(i, valor($event))" />
                  </figcaption>
                </figure>
              } @else {
                @if (largo()) {
                  <div class="moldura">
                    <app-desenho [tracos]="b.tracos" [altura]="b.altura ?? 400" [malha]="b.malha ?? 'pontos'" (tracosChange)="mudarTracos(i, $event)" [editavel]="true" />
                  </div>
                } @else {
                  <button type="button" class="moldura previa" (click)="tela.set(i)">
                    <app-desenho [tracos]="b.tracos" [altura]="b.altura ?? 400" [malha]="b.malha ?? 'pontos'" />
                    <span class="dica">{{ b.tracos.length ? 'Toque para continuar o desenho' : 'Toque para desenhar' }}</span>
                  </button>
                }
              }
            </div>
            <div class="ctrl">
              <button type="button" class="mini" aria-label="Subir bloco" title="Subir" [disabled]="primeiro" (click)="mover(i, -1)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
              </button>
              <button type="button" class="mini" aria-label="Descer bloco" title="Descer" [disabled]="ultimo" (click)="mover(i, 1)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
              </button>
              @if (b.tipo === 'desenho') {
                <app-menu-acoes [oque]="nomeBloco(b)" [editavel]="false" tituloOpcoes="Malha" [opcoes]="malhas" [escolhida]="b.malha ?? 'pontos'" (escolher)="mudarMalha(i, $any($event))" (apagar)="apagarBloco(i)" />
              } @else {
                <app-menu-acoes [oque]="nomeBloco(b)" [editavel]="false" (apagar)="apagarBloco(i)" />
              }
            </div>
          </section>
        }

        <div class="adicionar">
          <span class="rotulo">Adicionar</span>
          <button type="button" class="btn" (click)="adicionar('texto')">Texto</button>
          <button type="button" class="btn" (click)="adicionar('checklist')">Checklist</button>
          <button type="button" class="btn" (click)="arquivo.click()">Imagem</button>
          <button type="button" class="btn btn-primario" (click)="adicionar('desenho')">Desenho</button>
          <input #arquivo type="file" accept="image/*" multiple hidden (change)="adicionarImagens(arquivo)" />
        </div>
        @if (enviando()) {
          <p class="muted aviso" aria-live="polite">Enviando imagem…</p>
        }
        @if (avisoImagem(); as a) {
          <p class="aviso erro" role="alert">{{ a }}</p>
        }
      </article>
    }

    @if (telaAtual(); as t) {
      <app-tela-desenho
        [tracos]="t.tracos"
        [fundo]="t.fundo"
        [largura]="t.largura"
        [altura]="t.altura"
        [titulo]="t.titulo"
        [crescer]="t.crescer"
        [malha]="t.malha"
        (concluir)="concluirTela(t.i, $event)"
        (cancelar)="tela.set(null)"
      />
    }
  `,
})
export class NotaEditor implements OnDestroy {
  private readonly store = inject(PersonaStore);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly injector = inject(Injector);

  protected readonly id = signal<number | undefined>(undefined);
  protected readonly titulo = signal('');
  protected readonly tags = signal('');
  protected readonly blocos = signal<BlocoEd[]>([]);
  protected readonly estado = signal<'novo' | 'pendente' | 'salvando' | 'salvo' | 'erro'>('novo');
  protected readonly tela = signal<number | null>(null);
  protected readonly enviando = signal(0);
  protected readonly avisoImagem = signal<string | null>(null);
  protected readonly largo = signal(true);
  protected readonly malhas = MALHAS;

  private chaves = 0;
  private carregada = false;
  private apagada = false;
  private espera?: ReturnType<typeof setTimeout>;
  private fila: Promise<void> = Promise.resolve();

  protected readonly naoEncontrada = computed(
    () => !!this.id() && !this.store.carregando() && !this.store.notas().some((n) => n.id === this.id()),
  );
  protected readonly textoEstado = computed(() => {
    switch (this.estado()) {
      case 'pendente':
      case 'salvando':
        return 'Salvando…';
      case 'salvo':
        return 'Salvo';
      case 'erro':
        return 'Não salvou. Tente de novo.';
      default:
        return '';
    }
  });
  protected readonly telaAtual = computed(() => {
    const i = this.tela();
    const b = i === null ? undefined : this.blocos()[i];
    if (i === null || !b || (b.tipo !== 'imagem' && b.tipo !== 'desenho')) return null;
    return b.tipo === 'imagem'
      ? { i, tracos: b.tracos, fundo: b.imagem, largura: 1000, altura: this.alturaFoto(b.proporcao), titulo: 'Na imagem', crescer: false, malha: 'branco' as Malha }
      : { i, tracos: b.tracos, fundo: '', largura: 800, altura: b.altura ?? 400, titulo: 'Desenho', crescer: true, malha: b.malha ?? 'pontos' };
  });

  constructor() {
    const id = Number(this.rota.snapshot.paramMap.get('id'));
    if (id) {
      this.id.set(id);
      this.estado.set('salvo');
    } else {
      const q = this.rota.snapshot.queryParamMap;
      const chave = this.chaves++;
      this.blocos.set([
        q.has('desenho')
          ? { tipo: 'desenho', tracos: [], chave }
          : q.has('checklist')
            ? { tipo: 'checklist', itens: [{ texto: '', feito: false }], chave }
            : { tipo: 'texto', texto: '', chave },
      ]);
    }

    // abre a nota quando os dados chegarem do servidor
    effect(() => {
      const nota = this.store.notas().find((n) => n.id === this.id());
      if (!nota || this.carregada) return;
      this.carregada = true;
      untracked(() => {
        this.titulo.set(nota.titulo);
        this.tags.set(nota.tags.join(', '));
        this.blocos.set(blocosDaNota(nota).map((b) => ({ ...b, chave: this.chaves++ })));
      });
    });

    // desenho no próprio bloco só em telas largas; no celular ele abre em tela cheia
    const consulta = matchMedia('(min-width: 700px)');
    this.largo.set(consulta.matches);
    const aoMudar = (e: MediaQueryListEvent) => this.largo.set(e.matches);
    consulta.addEventListener('change', aoMudar);
    inject(DestroyRef).onDestroy(() => consulta.removeEventListener('change', aoMudar));
  }

  ngOnDestroy() {
    // saiu da página com mudança ainda não salva: salva agora
    if (this.estado() === 'pendente') {
      clearTimeout(this.espera);
      this.fila = this.fila.then(() => this.salvar());
    }
  }

  protected valor(e: Event) {
    return (e.target as HTMLInputElement | HTMLTextAreaElement).value;
  }
  protected alturaFoto(proporcao: number) {
    return Math.round(1000 * proporcao);
  }
  protected nomeBloco(b: Bloco) {
    return b.tipo === 'texto' ? 'bloco de texto' : b.tipo === 'checklist' ? 'checklist' : b.tipo === 'imagem' ? 'imagem' : 'desenho';
  }

  // ---------- mudanças nos blocos ----------
  private mudarBloco(i: number, f: (b: BlocoEd) => BlocoEd) {
    this.blocos.update((l) => l.map((b, k) => (k === i ? f(b) : b)));
    this.mudou();
  }
  protected mudarTexto(i: number, texto: string) {
    this.mudarBloco(i, (b) => (b.tipo === 'texto' ? { ...b, texto } : b));
  }
  protected mudarLegenda(i: number, legenda: string) {
    this.mudarBloco(i, (b) => (b.tipo === 'imagem' ? { ...b, legenda } : b));
  }
  protected mudarTracos(i: number, tracos: Traco[]) {
    this.mudarBloco(i, (b) => (b.tipo === 'imagem' || b.tipo === 'desenho' ? { ...b, tracos } : b));
  }
  protected mudarMalha(i: number, malha: Malha) {
    this.mudarBloco(i, (b) => (b.tipo === 'desenho' ? { ...b, malha } : b));
  }
  // voltando da tela cheia: o bloco de desenho fica alto o bastante para caber tudo que foi desenhado
  protected concluirTela(i: number, tracos: Traco[]) {
    this.tela.set(null);
    this.mudarBloco(i, (b) => {
      if (b.tipo === 'imagem') return { ...b, tracos };
      if (b.tipo !== 'desenho') return b;
      const fundo = Math.max(0, ...tracos.flatMap((t) => t.pts.map(([, y]) => y + t.larg)));
      return { ...b, tracos, altura: Math.min(5000, Math.max(b.altura ?? 400, Math.ceil(fundo + 20))) };
    });
  }
  protected mover(i: number, d: number) {
    const l = [...this.blocos()];
    const j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    this.blocos.set(l);
    this.mudou();
  }
  protected apagarBloco(i: number) {
    this.blocos.update((l) => l.filter((_, k) => k !== i));
    this.mudou();
  }
  protected adicionar(tipo: 'texto' | 'checklist' | 'desenho') {
    const chave = this.chaves++;
    const novo: BlocoEd =
      tipo === 'texto' ? { tipo, texto: '', chave } : tipo === 'checklist' ? { tipo, itens: [{ texto: '', feito: false }], chave } : { tipo, tracos: [], chave };
    this.blocos.update((l) => [...l, novo]);
    if (tipo === 'desenho' && !this.largo()) this.tela.set(this.blocos().length - 1);
    if (tipo === 'checklist') this.focarItem(this.blocos().length - 1, 0, 0);
    this.mudou();
  }

  // ---------- checklist: funciona como texto, uma linha por item ----------
  private mudarItens(i: number, f: (itens: ItemNota[]) => ItemNota[]) {
    this.mudarBloco(i, (b) => (b.tipo === 'checklist' ? { ...b, itens: f(b.itens) } : b));
  }
  protected mudarItem(i: number, k: number, texto: string) {
    this.mudarItens(i, (l) => l.map((it, j) => (j === k ? { ...it, texto } : it)));
  }
  protected marcarItem(i: number, k: number) {
    this.mudarItens(i, (l) => l.map((it, j) => (j === k ? { ...it, feito: !it.feito } : it)));
  }
  protected adicionarItem(i: number) {
    const b = this.blocos()[i];
    if (b.tipo !== 'checklist') return;
    this.mudarItens(i, (l) => [...l, { texto: '', feito: false }]);
    this.focarItem(i, b.itens.length, 0);
  }
  // Enter cria o item de baixo (se o cursor está no meio, o resto do texto vai junto)
  protected enterNoItem(i: number, k: number, e: Event) {
    e.preventDefault();
    const campo = e.target as HTMLInputElement;
    const pos = campo.selectionStart ?? campo.value.length;
    const [antes, depois] = [campo.value.slice(0, pos), campo.value.slice(pos)];
    this.mudarItens(i, (l) => [...l.slice(0, k), { ...l[k], texto: antes }, { texto: depois, feito: false }, ...l.slice(k + 1)]);
    this.focarItem(i, k + 1, 0);
  }
  // Backspace no começo do item junta com o de cima
  protected backspaceNoItem(i: number, k: number, e: Event) {
    const campo = e.target as HTMLInputElement;
    const b = this.blocos()[i];
    if (k === 0 || campo.selectionStart !== 0 || campo.selectionEnd !== 0 || b.tipo !== 'checklist') return;
    e.preventDefault();
    const anterior = b.itens[k - 1].texto;
    this.mudarItens(i, (l) => [...l.slice(0, k - 1), { ...l[k - 1], texto: anterior + l[k].texto }, ...l.slice(k + 1)]);
    this.focarItem(i, k - 1, anterior.length);
  }
  private focarItem(i: number, k: number, pos: number) {
    const chave = this.blocos()[i]?.chave;
    afterNextRender(
      () => {
        const campo = document.querySelector<HTMLInputElement>(`[data-item="${chave}-${k}"]`);
        campo?.focus();
        campo?.setSelectionRange(pos, pos);
      },
      { injector: this.injector },
    );
  }
  protected async adicionarImagens(campo: HTMLInputElement) {
    const arquivos = [...(campo.files ?? [])];
    campo.value = '';
    this.avisoImagem.set(null);
    for (const arquivo of arquivos) {
      this.enviando.update((n) => n + 1);
      try {
        const { dados, proporcao } = await reduzirImagem(arquivo);
        const url = await this.store.enviarImagem(dados);
        if (url) {
          this.blocos.update((l) => [...l, { tipo: 'imagem', imagem: url, proporcao, legenda: '', tracos: [], chave: this.chaves++ }]);
          this.mudou();
        }
      } catch {
        this.avisoImagem.set(`Não foi possível abrir "${arquivo.name}". Escolha uma foto JPEG, PNG ou WebP.`);
      } finally {
        this.enviando.update((n) => n - 1);
      }
    }
  }

  // ---------- salvar ----------
  protected mudou() {
    this.estado.set('pendente');
    clearTimeout(this.espera);
    this.espera = setTimeout(() => (this.fila = this.fila.then(() => this.salvar())), 800);
  }
  private async salvar() {
    if (this.estado() !== 'pendente' || this.apagada) return;
    const blocos: Bloco[] = this.blocos().map(({ chave: _, ...b }) => b as Bloco);
    const vazia =
      !this.titulo().trim() && blocos.every((b) =>
        b.tipo === 'texto'
          ? !b.texto.trim()
          : b.tipo === 'checklist'
            ? !b.itens.some((it) => it.texto.trim())
            : b.tipo === 'desenho'
              ? !b.tracos.length
              : false,
      );
    if (vazia && !this.id()) return; // nota nova sem nada escrito ainda: não cria
    this.estado.set('salvando');
    const tags = this.tags()
      .split(',')
      .map((t) => t.trim().replace(/^#/, '').toLowerCase())
      .filter(Boolean);
    const nota = await this.store.salvarNota({ id: this.id(), titulo: this.titulo().trim() || 'Sem título', tags, blocos });
    if (!nota) {
      this.estado.set('erro');
      return;
    }
    if (!this.id()) {
      this.id.set(nota.id);
      this.carregada = true;
      this.router.navigate(['/notas', nota.id], { replaceUrl: true });
    }
    if (this.estado() === 'salvando') this.estado.set('salvo');
  }

  protected async apagarNota() {
    const id = this.id();
    if (!id) return;
    this.apagada = true;
    clearTimeout(this.espera);
    await this.store.apagarNota(id);
    this.router.navigate(['/notas']);
  }
}
