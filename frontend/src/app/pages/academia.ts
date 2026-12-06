import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { reduzirImagem } from '../imagem';
import { PersonaStore, Treino, iso } from '../persona.store';
import { RiscosService } from '../riscos/riscos.service';
import { enderecoFoto } from '../servidor';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const SEMANA_LONGA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// Academia: tocar num dia registra o treino (título, descrição e foto) ou mostra o que foi anotado.
// Embaixo, sequências e quantos dias por mês no ano.
@Component({
  selector: 'app-academia',
  styleUrl: './academia.css',
  template: `
    <h1>Academia</h1>

    <section class="resumo" aria-label="Resumo">
      <div class="numero destaque">
        <span class="valor">{{ sequencia() }}</span>
        <span>{{ sequencia() === 1 ? 'dia seguido' : 'dias seguidos' }}</span>
      </div>
      <div class="numero">
        <span class="valor">{{ melhor() }}</span>
        <span>melhor sequência</span>
      </div>
      <div class="numero">
        <span class="valor">{{ noMesAtual() }}<small>/{{ hojeDia }}</small></span>
        <span>dias neste mês</span>
      </div>
      <div class="numero">
        <span class="valor">{{ noAnoAtual() }}</span>
        <span>dias em {{ anoAtual }}</span>
      </div>
    </section>

    <div class="dias">
      <section class="folha calendario" [attr.aria-label]="nomeMes()">
        <div class="cab cab-mes">
          <h2 aria-live="polite">{{ nomeMes() }}</h2>
          <div class="nav-mes">
            <button type="button" class="seta" aria-label="Mês anterior" (click)="mudarMes(-1)">‹</button>
            <button type="button" class="btn btn-hoje" [class.oculto]="noMesDeHoje()" (click)="verMesDe(store.hoje)">Hoje</button>
            <button type="button" class="seta" aria-label="Próximo mês" [disabled]="noMesDeHoje()" (click)="mudarMes(1)">›</button>
          </div>
        </div>
        <div class="mes">
          @for (s of semana; track $index) {
            <span class="dsem" aria-hidden="true">{{ s }}</span>
          }
          @for (c of celulas(); track $index) {
            @if (!c) {
              <span></span>
            } @else {
              <button
                type="button"
                class="dia"
                [class.fui]="!!c.treino"
                [class.com-foto]="!!c.treino?.foto"
                [class.hoje]="c.chave === store.hoje"
                [class.escolhido]="c.chave === selecionado()"
                [style.background-image]="c.treino?.foto ? fundoFoto(c.treino!.foto) : null"
                [disabled]="c.futuro"
                [attr.aria-pressed]="c.chave === selecionado()"
                [attr.aria-label]="rotuloDia(c.d, c.treino)"
                (click)="escolher(c.chave)"
              >
                <span class="num">{{ c.d }}</span>
                @if (c.treino?.titulo) {
                  <span class="titulo-dia">{{ c.treino!.titulo }}</span>
                }
              </button>
            }
          }
        </div>
      </section>

      @if (dia(); as d) {
        @if (!largo()) {
          <div class="fundo" aria-hidden="true" (click)="fechar()"></div>
        }
        <aside class="painel" [class.folha-baixo]="!largo()" [attr.role]="largo() ? null : 'dialog'" [attr.aria-modal]="largo() ? null : 'true'" [attr.aria-label]="d.nome" (keydown.escape)="fechar()">
          <div class="cab-painel">
            <h2>{{ d.nome }}</h2>
            @if (d.chave === store.hoje) {
              <span class="tag-hoje">Hoje</span>
            }
            @if (!largo()) {
              <button type="button" class="fechar" aria-label="Fechar" (click)="fechar()">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            }
          </div>

          @if (d.treino && !editando()) {
            @if (d.treino.foto) {
              <img class="foto-grande" [src]="enderecoFoto(d.treino.foto)" alt="Foto do treino" />
            }
            <div class="ver">
              <h3>{{ d.treino.titulo || 'Treino' }}</h3>
              @if (d.treino.descricao) {
                <p class="descricao">{{ d.treino.descricao }}</p>
              }
              @if (!confirmando()) {
                <div class="acoes">
                  <button type="button" class="btn" (click)="editar(d.treino)">Editar</button>
                  <button type="button" class="btn perigo" (click)="confirmando.set(true)">Apagar</button>
                </div>
              } @else {
                <div class="confirmar" role="alert">
                  <span>Apagar o treino deste dia?</span>
                  <button type="button" class="btn btn-primario" (click)="apagar(d.chave)">Sim, apagar</button>
                  <button type="button" class="btn" (click)="confirmando.set(false)">Não</button>
                </div>
              }
            </div>
          } @else {
            <form class="form" (submit)="salvar($event, d.chave)">
              @if (editando()) {
                <p class="intro">Editar o treino deste dia</p>
              } @else {
                <p class="intro">Você foi neste dia? Conte como foi.</p>
              }
              <label class="rotulo">
                Título
                <input class="campo" [value]="titulo()" (input)="titulo.set(valor($event))" maxlength="200" />
              </label>
              <label class="rotulo">
                Descrição
                <textarea class="campo" rows="4" [value]="descricao()" (input)="descricao.set(valor($event))" maxlength="5000"></textarea>
              </label>
              <div class="rotulo">
                <span>Foto</span>
                <input #arquivo type="file" accept="image/*" hidden (change)="escolherFoto(arquivo)" />
                @if (foto()) {
                  <div class="foto-escolhida">
                    <img class="mini" [src]="enderecoFoto(foto())" alt="Foto escolhida" />
                    <button type="button" class="btn" (click)="arquivo.click()">Trocar</button>
                    <button type="button" class="btn" (click)="foto.set('')">Tirar foto</button>
                  </div>
                } @else {
                  <button type="button" class="adicionar-foto" [disabled]="enviando()" (click)="arquivo.click()">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
                    {{ enviando() ? 'Enviando foto…' : 'Adicionar foto' }}
                  </button>
                }
                @if (avisoFoto(); as a) {
                  <p class="aviso" role="alert">{{ a }}</p>
                }
              </div>
              <div class="acoes">
                <button type="submit" class="btn btn-primario" [disabled]="enviando() || salvando()">{{ salvando() ? 'Salvando…' : 'Salvar treino' }}</button>
                @if (editando()) {
                  <button type="button" class="btn" (click)="editando.set(false)">Cancelar</button>
                }
              </div>
            </form>
          }
        </aside>
      }
    </div>

    <section class="folha bloco">
      <div class="cab">
        <h2>Dias por mês</h2>
        <div class="ano">
          <button type="button" class="seta" aria-label="Ano anterior" (click)="ano.set(ano() - 1)">‹</button>
          <span class="nome-ano">{{ ano() }}</span>
          <button type="button" class="seta" aria-label="Próximo ano" [disabled]="ano() >= anoAtual" (click)="ano.set(ano() + 1)">›</button>
        </div>
      </div>
      <p class="muted total-ano">{{ totalAno() }} {{ totalAno() === 1 ? 'dia' : 'dias' }} no ano · média de {{ media() }} por mês</p>

      <div class="grafico" role="img" [attr.aria-label]="descricaoGrafico()">
        <div class="grade" aria-hidden="true">
          @for (g of linhas(); track g) {
            <span class="linha" [style.bottom.%]="(g / escala()) * 100"><span class="rotulo-linha">{{ g }}</span></span>
          }
        </div>
        <div class="barras" aria-hidden="true">
          @for (m of porMes(); track m.i) {
            <div class="coluna" [class.atual]="m.atual" (mouseenter)="foco.set(m.i)" (mouseleave)="foco.set(null)">
              <div class="trilho">
                @if (foco() === m.i || (foco() === null && m.atual)) {
                  <span class="dica" [style.bottom.%]="(m.dias / escala()) * 100">{{ m.dias }} {{ m.dias === 1 ? 'dia' : 'dias' }}</span>
                }
                <span class="barra" [style.height.%]="(m.dias / escala()) * 100"></span>
              </div>
              <span class="mes-nome">{{ m.nome }}</span>
            </div>
          }
        </div>
      </div>

      <details class="tabela">
        <summary>Ver em tabela</summary>
        <table>
          <thead>
            <tr><th scope="col">Mês</th><th scope="col">Dias</th></tr>
          </thead>
          <tbody>
            @for (m of porMes(); track m.i) {
              <tr><td>{{ m.longo }}</td><td>{{ m.dias }}</td></tr>
            }
          </tbody>
        </table>
      </details>
    </section>
  `,
})
export class Academia {
  protected readonly store = inject(PersonaStore);
  protected readonly semana = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  protected readonly anoAtual = Number(this.store.hoje.slice(0, 4));
  private readonly mesAtual = Number(this.store.hoje.slice(5, 7)) - 1;

  protected readonly hojeDia = Number(this.store.hoje.slice(8, 10));

  // mês mostrado no calendário (AAAA-MM); não passa do mês atual
  private readonly mesVisto = signal(this.store.hoje.slice(0, 7));
  private readonly riscos = inject(RiscosService);
  private readonly avisarMes = effect(() => this.riscos.mesDaAcademia.set(this.mesVisto())); // cada mês tem os seus riscos
  protected readonly noMesDeHoje = computed(() => this.mesVisto() >= this.store.hoje.slice(0, 7));
  protected verMesDe(data: string) {
    this.mesVisto.set(data.slice(0, 7));
  }
  protected mudarMes(passo: number) {
    const [a, m] = this.mesVisto().split('-').map(Number);
    this.verMesDe(iso(new Date(a, m - 1 + passo, 1)));
  }

  protected readonly ano = signal(this.anoAtual); // ano do gráfico
  protected readonly foco = signal<number | null>(null);

  // tela larga: o painel do dia fica ao lado do calendário; no celular ele sobe de baixo ao tocar num dia
  protected readonly largo = signal(true);
  protected readonly selecionado = signal<string | null>(null);
  protected readonly editando = signal(false);
  protected readonly confirmando = signal(false);
  protected readonly titulo = signal('');
  protected readonly descricao = signal('');
  protected readonly foto = signal('');
  protected readonly enviando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly avisoFoto = signal<string | null>(null);

  protected readonly dia = computed(() => {
    const chave = this.selecionado();
    if (!chave) return null;
    const [a, m, d] = chave.split('-').map(Number);
    const nome = `${SEMANA_LONGA[new Date(a, m - 1, d).getDay()]}, ${d} de ${MESES_LONGOS[m - 1]}` + (a === this.anoAtual ? '' : ` de ${a}`);
    return { chave, nome, treino: this.store.treinos().get(chave) };
  });

  constructor() {
    const consulta = matchMedia('(min-width: 900px)');
    this.largo.set(consulta.matches);
    // vindo do calendário (?dia=AAAA-MM-DD) abre aquele dia; senão, em tela larga, abre hoje
    const pedido = inject(ActivatedRoute).snapshot.queryParamMap.get('dia');
    if (pedido && /^\d{4}-\d{2}-\d{2}$/.test(pedido) && pedido <= this.store.hoje) {
      this.selecionado.set(pedido);
      this.verMesDe(pedido);
    } else if (consulta.matches) this.selecionado.set(this.store.hoje);
    const aoMudar = (e: MediaQueryListEvent) => this.largo.set(e.matches);
    consulta.addEventListener('change', aoMudar);
    inject(DestroyRef).onDestroy(() => consulta.removeEventListener('change', aoMudar));
  }

  protected escolher(chave: string) {
    this.selecionado.set(chave);
    this.limparFormulario();
  }
  protected fechar() {
    if (!this.largo()) this.selecionado.set(null);
  }
  protected editar(t: Treino) {
    this.titulo.set(t.titulo);
    this.descricao.set(t.descricao);
    this.foto.set(t.foto);
    this.avisoFoto.set(null);
    this.editando.set(true);
  }
  protected async salvar(e: Event, data: string) {
    e.preventDefault();
    this.salvando.set(true);
    const salvo = await this.store.salvarTreino({ data, titulo: this.titulo().trim(), descricao: this.descricao().trim(), foto: this.foto() });
    this.salvando.set(false);
    if (salvo) this.limparFormulario();
  }
  protected async apagar(data: string) {
    await this.store.apagarTreino(data);
    this.limparFormulario();
  }
  protected async escolherFoto(campo: HTMLInputElement) {
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) return;
    this.avisoFoto.set(null);
    this.enviando.set(true);
    try {
      const { dados } = await reduzirImagem(arquivo);
      const url = await this.store.enviarImagem(dados);
      if (url) this.foto.set(url);
    } catch {
      this.avisoFoto.set(`Não foi possível abrir "${arquivo.name}". Escolha uma foto JPEG, PNG ou WebP.`);
    } finally {
      this.enviando.set(false);
    }
  }
  protected valor(e: Event) {
    return (e.target as HTMLInputElement | HTMLTextAreaElement).value;
  }
  // a foto cobre o quadradinho; a sombra deixa o número e o título legíveis por cima
  protected readonly enderecoFoto = enderecoFoto;
  protected fundoFoto(url: string) {
    return this.largo()
      ? `linear-gradient(rgba(0, 0, 0, 0.25), rgba(0, 0, 0, 0.05) 40%, rgba(0, 0, 0, 0.7)), url("${enderecoFoto(url)}")`
      : `linear-gradient(rgba(0, 0, 0, 0.3), rgba(0, 0, 0, 0.3)), url("${enderecoFoto(url)}")`;
  }
  protected rotuloDia(d: number, t: Treino | undefined) {
    return `Dia ${d}` + (t ? `: ${t.titulo || 'treino registrado'}` : '');
  }
  private limparFormulario() {
    this.editando.set(false);
    this.confirmando.set(false);
    this.titulo.set('');
    this.descricao.set('');
    this.foto.set('');
    this.avisoFoto.set(null);
  }
  protected readonly datas = computed(() => [...this.store.academia()].sort());

  // dias seguidos até hoje (ou até ontem, se hoje ainda não foi)
  protected readonly sequencia = computed(() => this.store.sequencias().find((s) => s.cat === 'academia')?.n ?? 0);

  protected readonly melhor = computed(() => {
    let melhor = 0;
    let atual = 0;
    let anterior: Date | null = null;
    for (const chave of this.datas()) {
      const d = this.paraData(chave);
      const seguido = anterior && Math.round((d.getTime() - anterior.getTime()) / 86_400_000) === 1;
      atual = seguido ? atual + 1 : 1;
      melhor = Math.max(melhor, atual);
      anterior = d;
    }
    return melhor;
  });

  protected readonly noAnoAtual = computed(() => this.datas().filter((d) => d.startsWith(String(this.anoAtual))).length);

  protected readonly nomeMes = computed(() => {
    const [a, m] = this.mesVisto().split('-').map(Number);
    const n = MESES_LONGOS[m - 1];
    return n.charAt(0).toUpperCase() + n.slice(1) + ' de ' + a;
  });

  protected readonly noMesAtual = computed(() => this.datas().filter((d) => d.startsWith(this.store.hoje.slice(0, 7))).length);

  protected readonly celulas = computed(() => {
    const [a, m] = this.mesVisto().split('-').map(Number);
    const primeiro = new Date(a, m - 1, 1);
    const total = new Date(a, m, 0).getDate();
    const celulas: ({ d: number; chave: string; treino: Treino | undefined; futuro: boolean } | null)[] = Array.from({ length: primeiro.getDay() }, () => null);
    for (let d = 1; d <= total; d++) {
      const chave = iso(new Date(a, m - 1, d));
      celulas.push({ d, chave, treino: this.store.treinos().get(chave), futuro: chave > this.store.hoje });
    }
    return celulas;
  });

  protected readonly porMes = computed(() => {
    const ano = String(this.ano());
    const contagem = Array(12).fill(0) as number[];
    for (const d of this.datas()) if (d.startsWith(ano)) contagem[Number(d.slice(5, 7)) - 1]++;
    return contagem.map((dias, i) => ({
      i,
      dias,
      nome: MESES[i],
      longo: MESES_LONGOS[i],
      atual: this.ano() === this.anoAtual && i === this.mesAtual,
    }));
  });
  protected readonly totalAno = computed(() => this.porMes().reduce((t, m) => t + m.dias, 0));
  protected readonly media = computed(() => {
    const meses = this.ano() === this.anoAtual ? this.mesAtual + 1 : 12;
    return (this.totalAno() / meses).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  });

  // escala do gráfico: arredonda para cima em múltiplos de 5, no mínimo 10 dias
  protected readonly escala = computed(() => Math.max(10, Math.ceil(Math.max(...this.porMes().map((m) => m.dias)) / 5) * 5));
  protected readonly linhas = computed(() => {
    const passo = this.escala() <= 15 ? 5 : 10;
    const l: number[] = [];
    for (let g = passo; g <= this.escala(); g += passo) l.push(g);
    return l;
  });
  protected readonly descricaoGrafico = computed(
    () => `Dias de academia por mês em ${this.ano()}: ` + this.porMes().map((m) => `${m.longo} ${m.dias}`).join(', '),
  );

  private paraData(chave: string) {
    const [a, m, d] = chave.split('-').map(Number);
    return new Date(a, m - 1, d);
  }
}
