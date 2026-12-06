import { Component, ElementRef, computed, input, model, signal, viewChild } from '@angular/core';
import { Malha, Tinta, Traco } from '../persona.store';
import { enderecoFoto } from '../servidor';

type Ferramenta = 'caneta' | 'marca' | 'borracha' | 'mao';
type ModoBorracha = 'traco' | 'pixel';
type Ponto = [number, number];

export const MALHAS: { id: Malha; nome: string }[] = [
  { id: 'pontos', nome: 'Pontinhos' },
  { id: 'quadriculado', nome: 'Quadriculado' },
  { id: 'linhas', nome: 'Linhas' },
  { id: 'partitura', nome: 'Partitura' },
  { id: 'chines', nome: 'Caracteres chineses' },
  { id: 'branco', nome: 'Tela branca' },
];
// cada área de desenho precisa de um id próprio para o padrão da malha
let proximaMalha = 0;

// as tintas seguem o tema (a "tinta" fica clara no modo escuro); sobre uma foto as cores são fixas
export const TINTAS: { id: Tinta; nome: string; tema: string; fixa: string }[] = [
  { id: 'tinta', nome: 'Tinta', tema: 'var(--tinta)', fixa: '#000000' },
  { id: 'vermelho', nome: 'Vermelho', tema: 'var(--vermelho)', fixa: '#d7192a' },
  { id: 'rosa', nome: 'Rosa', tema: 'var(--marca)', fixa: '#ffc9c2' },
  { id: 'branco', nome: 'Cor do papel', tema: 'var(--superficie)', fixa: '#ffffff' },
];

const FERRAMENTAS: { id: Ferramenta; nome: string; icone: string }[] = [
  { id: 'caneta', nome: 'Caneta', icone: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3' },
  { id: 'marca', nome: 'Marca-texto', icone: 'M9 15l-4 5h6l2-2M9 15l8-8 3 3-8 8M9 15l3 3' },
  { id: 'borracha', nome: 'Borracha', icone: 'M8 20h12M5 15l8-8 6 6-5 5H9z' },
  {
    id: 'mao',
    nome: 'Mãozinha: mexer sem riscar',
    icone:
      'M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
  },
];
const MODOS_BORRACHA: { id: ModoBorracha; nome: string; dica: string }[] = [
  { id: 'traco', nome: 'Por traço', dica: 'Apaga o traço inteiro' },
  { id: 'pixel', nome: 'Por pixel', dica: 'Apaga só onde a borracha passar' },
];
// fino, médio e grosso valem para as três ferramentas, e cada uma lembra a sua escolha
const ESPESSURAS = [
  { nivel: 0, nome: 'fino', fem: 'fina', ponto: 6 },
  { nivel: 1, nome: 'médio', fem: 'média', ponto: 9 },
  { nivel: 2, nome: 'grosso', fem: 'grossa', ponto: 15 },
];
type ComTamanho = 'caneta' | 'marca' | 'borracha';
const TAMANHOS: Record<ComTamanho, number[]> = {
  caneta: [3, 6, 12], // largura do traço (num desenho de 800 de largura)
  marca: [12, 22, 40],
  borracha: [7, 14, 28], // raio da borracha em pixels da tela, não importa o zoom
};
const ZOOM_MAX = 8;

// Área de desenho em SVG. Só mostra (editavel = false) ou desenha com mouse, caneta ou dedo.
// Os pontos ficam na escala do desenho (largura × altura); o zoom só muda o pedaço que aparece (viewBox).
// Com a mãozinha, arrastar move o desenho; com dois dedos (em qualquer ferramenta) dá para mover e aproximar.
@Component({
  selector: 'app-desenho',
  host: { '[class.embaixo]': 'ferramentasEmbaixo()' },
  template: `
    @if (editavel()) {
      <div class="ferramentas" role="toolbar" aria-label="Ferramentas de desenho">
        <span class="grupo">
          @for (f of ferramentas; track f.id) {
            <span class="ancora">
              <button type="button" class="ico" [class.ativo]="ferramenta() === f.id" [attr.aria-pressed]="ferramenta() === f.id" [attr.aria-label]="f.id === 'borracha' ? 'Borracha ' + nomeModo() : f.nome" [title]="f.id === 'borracha' ? 'Borracha ' + nomeModo() : f.nome" [attr.aria-expanded]="f.id === 'borracha' ? opcoesBorracha() : null" (click)="escolherFerramenta(f.id)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="f.icone" /></svg>
              </button>
              @if (f.id === 'borracha' && opcoesBorracha()) {
                <span class="opcoes" role="group" aria-label="Como a borracha apaga">
                  @for (m of modosBorracha; track m.id) {
                    <button type="button" [class.ativo]="modoBorracha() === m.id" [attr.aria-pressed]="modoBorracha() === m.id" (click)="escolherModo(m.id)">
                      <strong>{{ m.nome }}</strong>
                      <span>{{ m.dica }}</span>
                    </button>
                  }
                </span>
              }
            </span>
          }
        </span>
        <span class="grupo">
          @for (t of tintas; track t.id) {
            <button type="button" class="cor" [class.ativo]="cor() === t.id" [style.background]="fundo() ? t.fixa : t.tema" [attr.aria-pressed]="cor() === t.id" [attr.aria-label]="'Cor: ' + t.nome" [title]="t.nome" (click)="escolherCor(t.id)"></button>
          }
        </span>
        <span class="grupo">
          @for (e of espessuras; track e.nivel) {
            <button type="button" class="ico" [class.ativo]="nivel() === e.nivel" [attr.aria-pressed]="nivel() === e.nivel" [attr.aria-label]="nomeTamanho() + ' ' + (ferramenta() === 'borracha' ? e.fem : e.nome)" [title]="nomeTamanho() + ' ' + (ferramenta() === 'borracha' ? e.fem : e.nome)" (click)="escolherEspessura(e.nivel)">
              <span class="ponto" [class.oco]="ferramenta() === 'borracha'" [style.width.px]="e.ponto" [style.height.px]="e.ponto"></span>
            </button>
          }
        </span>
        <span class="grupo direita">
          <button type="button" class="ico" aria-label="Desfazer" title="Desfazer" [disabled]="!historico().length" (click)="desfazer()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
          </button>
          <button type="button" class="ico" aria-label="Limpar desenho" title="Limpar desenho" [disabled]="!tracos().length" (click)="limpar()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
          </button>
        </span>
      </div>
    }
    <div
      #palco
      class="palco"
      [style.--r]="largura() / altura()"
      [class.editavel]="editavel()"
      [class.rolar]="editavel() && ferramenta() === 'mao' && !ferramentasEmbaixo()"
      (pointerdown)="iniciar($event)"
      (pointermove)="mover($event)"
      (pointerup)="terminar($event)"
      (pointercancel)="terminar($event)"
      (wheel)="roda($event)"
    >
    <svg
      #area
      class="area"
      [class.editavel]="editavel()"
      [class.mao]="editavel() && ferramenta() === 'mao'"
      [attr.viewBox]="viewBox()"
      role="img"
      [attr.aria-label]="rotulo()"
    >
      @if (!fundo() && malha() !== 'branco') {
        <!-- a malha fica na escala do desenho: acompanha o zoom e fica igual em qualquer tela -->
        <defs>
          @switch (malha()) {
            @case ('quadriculado') {
              <pattern [attr.id]="idMalha" patternUnits="userSpaceOnUse" width="25" height="25">
                <path class="m-fina" d="M0 .6H25M.6 0V25" />
              </pattern>
            }
            @case ('linhas') {
              <pattern [attr.id]="idMalha" patternUnits="userSpaceOnUse" width="800" height="40">
                <path class="m-fina" d="M0 39.4H800" />
              </pattern>
            }
            @case ('partitura') {
              <pattern [attr.id]="idMalha" patternUnits="userSpaceOnUse" width="800" height="130">
                <path class="m-forte" d="M0 40H800M0 52H800M0 64H800M0 76H800M0 88H800" />
              </pattern>
            }
            @case ('chines') {
              <pattern [attr.id]="idMalha" patternUnits="userSpaceOnUse" width="80" height="80">
                <path class="m-guia" d="M40 0V80M0 40H80M0 0L80 80M80 0L0 80" />
                <path class="m-forte" d="M0 .75H80M.75 0V80" />
              </pattern>
            }
            @default {
              <pattern [attr.id]="idMalha" patternUnits="userSpaceOnUse" width="25" height="25">
                <circle class="m-ponto" cx="12.5" cy="12.5" r="1.6" />
              </pattern>
            }
          }
        </defs>
        <rect x="0" y="0" [attr.width]="largura()" [attr.height]="altura()" [attr.fill]="'url(#' + idMalha + ')'" />
      }
      @if (fundo()) {
        <image [attr.href]="enderecoFoto(fundo())" x="0" y="0" [attr.width]="largura()" [attr.height]="altura()" preserveAspectRatio="xMidYMid slice" />
      }
      @for (t of caminhos(); track $index) {
        <path [attr.d]="t.d" [attr.stroke]="t.cor" [attr.stroke-width]="t.larg" [attr.stroke-opacity]="t.op" />
      }
      @if (caminhoAtual(); as t) {
        <path [attr.d]="t.d" [attr.stroke]="t.cor" [attr.stroke-width]="t.larg" [attr.stroke-opacity]="t.op" />
      }
      @if (mira(); as m) {
        <circle class="mira" [attr.cx]="m[0]" [attr.cy]="m[1]" [attr.r]="m[2]" />
      }
    </svg>
    @if (editavel() && (ferramenta() === 'mao' || zoom() > 1)) {
      <!-- zoom: fica por cima do desenho, sem mexer no tamanho da barra -->
      <div class="vista" role="group" aria-label="Zoom">
        <button type="button" aria-label="Afastar" title="Afastar" [disabled]="zoom() <= 1" (click)="zoomBotao(1 / 1.5)">−</button>
        <button type="button" class="pct" title="Voltar ao tamanho normal" aria-label="Voltar ao tamanho normal" (click)="definirVista(1, 0, 0)">{{ porcentagem() }}%</button>
        <button type="button" aria-label="Aproximar" title="Aproximar" [disabled]="zoom() >= 8" (click)="zoomBotao(1.5)">+</button>
      </div>
    }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; }
    :host(.embaixo) .ferramentas { order: 2; border-bottom: 0; border-top: 3px solid var(--tinta); }
    .ferramentas {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.9rem;
      padding: 0.5rem;
      background: var(--papel);
      border-bottom: 3px solid var(--tinta);
    }
    .grupo { display: flex; gap: 0.35rem; align-items: center; }
    .direita { margin-left: auto; }
    .ico {
      width: 44px;
      height: 44px;
      display: grid;
      place-items: center;
      padding: 0;
      border: 2px solid var(--tinta);
      background: var(--superficie);
      color: var(--tinta);
    }
    .ico.ativo { background: var(--tinta); color: var(--inverso); }
    .ico:disabled { opacity: 0.35; cursor: default; }
    .ico svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .ponto { display: block; border-radius: 50%; background: currentColor; }
    .ponto.oco { background: none; border: 2px dashed currentColor; }
    .cor { width: 36px; height: 36px; padding: 0; border: 2px solid var(--tinta); }
    .cor.ativo { box-shadow: 0 0 0 3px var(--papel), 0 0 0 6px var(--tinta); }
    /* opções da borracha: abrem por cima do desenho, sem empurrar nada */
    .ancora { position: relative; display: flex; }
    .opcoes {
      position: absolute;
      top: calc(100% + 8px);
      left: 0;
      z-index: 5;
      display: flex;
      flex-direction: column;
      width: max-content;
      max-width: 15rem;
      border: 3px solid var(--tinta);
      background: var(--superficie);
      box-shadow: 4px 4px 0 var(--tinta);
    }
    :host(.embaixo) .opcoes { top: auto; bottom: calc(100% + 8px); }
    .opcoes button {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.1rem;
      min-height: 44px;
      padding: 0.5rem 0.8rem;
      border: 0;
      background: none;
      color: var(--tinta);
      text-align: left;
    }
    .opcoes button + button { border-top: 2px solid var(--tinta); }
    .opcoes button span { font-size: 0.85rem; }
    .opcoes button.ativo { background: var(--tinta); color: var(--inverso); }
    .palco { position: relative; }
    .vista {
      position: absolute;
      top: 8px;
      right: 8px;
      z-index: 4;
      display: flex;
      border: 2px solid var(--tinta);
      background: var(--superficie);
      box-shadow: 3px 3px 0 var(--tinta);
      touch-action: manipulation;
    }
    .vista button { min-width: 44px; height: 44px; padding: 0 0.5rem; border: 0; background: none; color: var(--tinta); font-size: 1.3rem; font-weight: 800; }
    .vista button + button { border-left: 2px solid var(--tinta); }
    .vista button:disabled { opacity: 0.35; cursor: default; }
    .vista .pct { font-size: 0.95rem; min-width: 4.2rem; }
    .area {
      display: block;
      width: 100%;
      height: auto;
      background-color: var(--superficie);
    }
    .m-ponto { fill: var(--pauta); }
    .m-fina { fill: none; stroke: var(--pauta); stroke-width: 1.2; }
    .m-forte { fill: none; stroke: color-mix(in srgb, var(--grafite) 55%, transparent); stroke-width: 1.5; }
    .m-guia { fill: none; stroke: var(--pauta); stroke-width: 1; stroke-dasharray: 4 4; }
    /* os gestos valem no palco todo: em tela cheia, também na faixa vazia em volta da foto */
    .palco.editavel { touch-action: none; }
    .area.editavel { cursor: crosshair; }
    .area.mao { cursor: grab; }
    .area.mao:active { cursor: grabbing; }
    /* fora da tela cheia, a mãozinha deixa o dedo rolar a página */
    .palco.rolar { touch-action: pan-x pan-y; }
    /* em tela cheia, a área ocupa o espaço que sobra sem sair da proporção do desenho (ou da foto) */
    :host(.embaixo) .palco { flex: 1; min-height: 0; container-type: size; display: grid; place-items: center; }
    :host(.embaixo) .area { width: min(100cqw, 100cqh * var(--r)); aspect-ratio: var(--r); }
    path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
    .mira { fill: rgb(255 255 255 / 0.35); stroke: #000; stroke-width: 1.5px; stroke-dasharray: 4 3; vector-effect: non-scaling-stroke; pointer-events: none; }
  `,
})
export class Desenho {
  readonly tracos = model<Traco[]>([]);
  readonly largura = input(800);
  readonly altura = input(400);
  readonly fundo = input(''); // imagem por baixo do desenho
  protected readonly enderecoFoto = enderecoFoto;
  readonly editavel = input(false);
  readonly ferramentasEmbaixo = input(false); // tela cheia
  readonly rotulo = input('Desenho');
  readonly malha = input<Malha>('pontos');
  protected readonly idMalha = `malha-${proximaMalha++}`;

  protected readonly ferramentas = FERRAMENTAS;
  protected readonly modosBorracha = MODOS_BORRACHA;
  protected readonly tintas = TINTAS;
  protected readonly espessuras = ESPESSURAS;
  protected readonly ferramenta = signal<Ferramenta>('caneta');
  protected readonly modoBorracha = signal<ModoBorracha>('traco');
  protected readonly cor = signal<Tinta>('tinta');
  private readonly niveis = signal<Record<ComTamanho, number>>({ caneta: 1, marca: 1, borracha: 1 });
  // com a mãozinha, os tamanhos mostram (e mudam) os da caneta
  private readonly comTamanho = computed<ComTamanho>(() => (this.ferramenta() === 'mao' ? 'caneta' : (this.ferramenta() as ComTamanho)));
  protected readonly nivel = computed(() => this.niveis()[this.comTamanho()]);
  protected readonly nomeTamanho = computed(() => ({ caneta: 'Traço', marca: 'Marca-texto', borracha: 'Borracha' })[this.comTamanho()]);
  private tamanho(f: ComTamanho) {
    return TAMANHOS[f][this.niveis()[f]];
  }
  // versões anteriores dos traços, para o Desfazer (vale para riscar, apagar e limpar)
  protected readonly historico = signal<Traco[][]>([]);

  private readonly area = viewChild.required<ElementRef<SVGSVGElement>>('area');
  private readonly palco = viewChild.required<ElementRef<HTMLDivElement>>('palco');
  private ultimoToqueMao = 0;
  private readonly atual = signal<Traco | null>(null);
  protected readonly mira = signal<[number, number, number] | null>(null);
  // a espessura é pensada para 800 de largura; numa foto (1000) fica proporcional
  private readonly escala = computed(() => this.largura() / 800);

  // vista: zoom e canto de cima à esquerda do pedaço que aparece
  protected readonly zoom = signal(1);
  private readonly origem = signal<Ponto>([0, 0]);
  protected readonly porcentagem = computed(() => Math.round(this.zoom() * 100));
  protected readonly viewBox = computed(() => {
    const z = this.zoom();
    const [x, y] = this.origem();
    return `${x} ${y} ${this.largura() / z} ${this.altura() / z}`;
  });

  // dedos (ou mouse/caneta) encostados agora
  private readonly dedos = new Map<number, { x: number; y: number; tipo: string }>();
  private gesto: 'riscar' | 'mover' | null = null;
  private antesDoGesto: Traco[] | null = null;
  private ultimoBorracha: Ponto | null = null;
  private raioBorracha = 16;

  protected readonly caminhos = computed(() => this.tracos().map((t) => this.paraCaminho(t)));
  protected readonly caminhoAtual = computed(() => {
    const t = this.atual();
    return t ? this.paraCaminho(t) : null;
  });

  protected readonly opcoesBorracha = signal(false);
  protected readonly nomeModo = computed(() => (this.modoBorracha() === 'pixel' ? 'por pixel' : 'por traço'));

  // tocar na borracha mostra as opções (por traço ou por pixel)
  protected escolherFerramenta(f: Ferramenta) {
    this.opcoesBorracha.set(f === 'borracha' && !(this.ferramenta() === 'borracha' && this.opcoesBorracha()));
    this.ferramenta.set(f);
  }
  protected escolherModo(m: ModoBorracha) {
    this.modoBorracha.set(m);
    this.opcoesBorracha.set(false);
  }
  protected escolherCor(cor: Tinta) {
    this.opcoesBorracha.set(false);
    this.cor.set(cor);
    if (this.ferramenta() === 'borracha' || this.ferramenta() === 'mao') this.ferramenta.set('caneta');
  }
  protected escolherEspessura(nivel: number) {
    this.opcoesBorracha.set(false);
    if (this.ferramenta() === 'mao') this.ferramenta.set('caneta');
    this.niveis.update((n) => ({ ...n, [this.comTamanho()]: nivel }));
  }
  protected desfazer() {
    const h = this.historico();
    if (!h.length) return;
    this.historico.set(h.slice(0, -1));
    this.tracos.set(h[h.length - 1]);
  }
  protected limpar() {
    this.guardar(this.tracos());
    this.tracos.set([]);
  }

  protected iniciar(e: PointerEvent) {
    if (!this.editavel() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if ((e.target as Element).closest?.('.vista')) return; // botões de zoom
    this.opcoesBorracha.set(false);
    const mao = this.ferramenta() === 'mao';
    // fora da tela cheia, com a mãozinha, o dedo rola a página
    if (mao && e.pointerType === 'touch' && !this.ferramentasEmbaixo()) return;
    // riscando com a caneta (Apple Pencil), a mão encostada na tela é ignorada
    if (e.pointerType === 'touch' && [...this.dedos.values()].some((d) => d.tipo === 'pen')) return;
    e.preventDefault();
    this.palco().nativeElement.setPointerCapture(e.pointerId);
    this.dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, tipo: e.pointerType });

    if (this.dedos.size > 1) {
      // dois dedos: move e aproxima; o que o primeiro dedo começou a riscar volta atrás
      if (this.gesto === 'riscar') this.cancelarRisco();
      this.gesto = 'mover';
      return;
    }
    if (mao) {
      // toque duplo com a mãozinha: aproxima onde tocou; se já está aproximado, volta ao normal
      if (e.timeStamp - this.ultimoToqueMao < 350) {
        if (this.zoom() > 1) this.definirVista(1, 0, 0);
        else this.zoomEm(e.clientX, e.clientY, 2.5);
        this.ultimoToqueMao = 0;
      } else this.ultimoToqueMao = e.timeStamp;
      this.gesto = 'mover';
      return;
    }
    // na faixa vazia em volta da foto não risca (mas um segundo dedo ainda faz a pinça)
    if (!this.area().nativeElement.contains(e.target as Node)) {
      this.gesto = null;
      return;
    }
    this.gesto = 'riscar';
    this.antesDoGesto = this.tracos();
    const p = this.ponto(e);
    if (this.ferramenta() === 'borracha') {
      const r = this.area().nativeElement.getBoundingClientRect();
      this.raioBorracha = (this.tamanho('borracha') * this.largura()) / this.zoom() / (r.width || 1);
      this.ultimoBorracha = p;
      this.mira.set([p[0], p[1], this.raioBorracha]);
      return this.apagar(p, p);
    }
    const marca = this.ferramenta() === 'marca';
    this.atual.set({
      pts: [p],
      cor: this.cor(),
      larg: Math.round(this.tamanho(marca ? 'marca' : 'caneta') * this.escala()),
      op: marca ? 0.5 : 1,
    });
  }

  protected mover(e: PointerEvent) {
    const dedo = this.dedos.get(e.pointerId);
    if (!dedo) return;
    if (this.gesto === 'mover') {
      const antes = [...this.dedos.values()].map((d) => ({ ...d }));
      dedo.x = e.clientX;
      dedo.y = e.clientY;
      const depois = [...this.dedos.values()];
      if (depois.length === 1) return this.arrastar(depois[0].x - antes[0].x, depois[0].y - antes[0].y);
      const [a, b] = antes;
      const [c, d] = depois;
      const meio = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 };
      this.arrastar(meio.x - (a.x + b.x) / 2, meio.y - (a.y + b.y) / 2);
      const distAntes = Math.hypot(a.x - b.x, a.y - b.y);
      if (distAntes > 0) this.zoomEm(meio.x, meio.y, (this.zoom() * Math.hypot(c.x - d.x, c.y - d.y)) / distAntes);
      return;
    }
    if (this.gesto !== 'riscar') return;
    const p = this.ponto(e);
    if (this.ferramenta() === 'borracha') {
      this.apagar(this.ultimoBorracha ?? p, p);
      this.ultimoBorracha = p;
      this.mira.set([p[0], p[1], this.raioBorracha]);
      return;
    }
    const t = this.atual();
    if (!t) return;
    const [x, y] = t.pts[t.pts.length - 1];
    if (Math.hypot(p[0] - x, p[1] - y) < 2 / this.zoom()) return; // ignora tremidas mínimas (menos pontos para salvar)
    t.pts.push(p);
    this.atual.set({ ...t });
  }

  protected terminar(e: PointerEvent) {
    if (!this.dedos.delete(e.pointerId)) return;
    if (this.gesto === 'mover') {
      if (!this.dedos.size) this.gesto = null;
      return;
    }
    if (this.gesto !== 'riscar') return;
    this.gesto = null;
    const t = this.atual();
    this.atual.set(null);
    this.mira.set(null);
    this.ultimoBorracha = null;
    if (t) this.tracos.update((l) => [...l, t]);
    if (this.antesDoGesto && this.antesDoGesto !== this.tracos()) this.guardar(this.antesDoGesto);
    this.antesDoGesto = null;
  }

  // zoom com a rodinha: segurando Ctrl (ou pinça no touchpad), ou com a mãozinha em tela cheia
  protected roda(e: WheelEvent) {
    if (!this.editavel() || !(e.ctrlKey || (this.ferramenta() === 'mao' && this.ferramentasEmbaixo()))) return;
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    this.zoomEm(e.clientX, e.clientY, this.zoom() * Math.exp(-dy * 0.002));
  }

  protected definirVista(z: number, x: number, y: number) {
    z = Math.min(ZOOM_MAX, Math.max(1, z));
    if (z < 1.03) z = 1;
    const w = this.largura() / z;
    const h = this.altura() / z;
    this.zoom.set(z);
    this.origem.set([Math.min(Math.max(0, x), this.largura() - w), Math.min(Math.max(0, y), this.altura() - h)]);
  }
  protected zoomBotao(fator: number) {
    const r = this.area().nativeElement.getBoundingClientRect();
    this.zoomEm(r.left + r.width / 2, r.top + r.height / 2, this.zoom() * fator);
  }
  // move a vista junto com o dedo (dx, dy em pixels da tela)
  private arrastar(dx: number, dy: number) {
    const r = this.area().nativeElement.getBoundingClientRect();
    if (!r.width) return;
    const z = this.zoom();
    const [x, y] = this.origem();
    this.definirVista(z, x - (dx * this.largura()) / z / r.width, y - (dy * this.altura()) / z / r.height);
  }
  // aproxima ou afasta mantendo parado o ponto que está sob o dedo / mouse
  private zoomEm(cx: number, cy: number, novo: number) {
    const r = this.area().nativeElement.getBoundingClientRect();
    if (!r.width) return;
    const z = this.zoom();
    const [x, y] = this.origem();
    const fx = (cx - r.left) / r.width;
    const fy = (cy - r.top) / r.height;
    const ux = x + (fx * this.largura()) / z;
    const uy = y + (fy * this.altura()) / z;
    const nz = Math.min(ZOOM_MAX, Math.max(1, novo));
    this.definirVista(nz, ux - (fx * this.largura()) / nz, uy - (fy * this.altura()) / nz);
  }

  private guardar(tracos: Traco[]) {
    this.historico.update((h) => [...h.slice(-49), tracos]);
  }
  private cancelarRisco() {
    this.atual.set(null);
    this.mira.set(null);
    this.ultimoBorracha = null;
    if (this.antesDoGesto) this.tracos.set(this.antesDoGesto);
    this.antesDoGesto = null;
  }

  private ponto(e: PointerEvent): Ponto {
    const svg = this.area().nativeElement;
    const m = svg.getScreenCTM();
    if (!m) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [Math.round(p.x), Math.round(p.y)];
  }
  // a borracha varre o caminho entre a posição anterior e a atual, para não pular pedaços num movimento rápido
  private apagar(a: Ponto, b: Ponto) {
    const porPixel = this.modoBorracha() === 'pixel';
    let mudou = false;
    const novos: Traco[] = [];
    for (const t of this.tracos()) {
      const alcance = this.raioBorracha + t.larg / 2;
      if (!tocaTraco(t, a, b, alcance)) {
        novos.push(t);
        continue;
      }
      mudou = true;
      if (porPixel) novos.push(...cortar(t, a, b, alcance));
    }
    if (mudou) this.tracos.set(novos);
  }
  private paraCaminho(t: Traco) {
    const tinta = TINTAS.find((c) => c.id === t.cor) ?? TINTAS[0];
    return { d: suavizar(t.pts), cor: this.fundo() ? tinta.fixa : tinta.tema, larg: t.larg, op: t.op };
  }
}

// curva passando pelos pontos médios: o traço fica liso em vez de quebrado
function suavizar(pts: Ponto[]) {
  if (pts.length === 1) return `M${pts[0][0]} ${pts[0][1]}l0.01 0`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    d += `Q${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  return d + `L${lx} ${ly}`;
}

function distPontoSegmento([px, py]: Ponto, [ax, ay]: Ponto, [bx, by]: Ponto) {
  const dx = bx - ax;
  const dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function cruzam(a: Ponto, b: Ponto, c: Ponto, d: Ponto) {
  const lado = (p: Ponto, q: Ponto, r: Ponto) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return lado(a, b, c) !== lado(a, b, d) && lado(c, d, a) !== lado(c, d, b);
}
function distSegmentos(a: Ponto, b: Ponto, c: Ponto, d: Ponto) {
  if (cruzam(a, b, c, d)) return 0;
  return Math.min(distPontoSegmento(a, c, d), distPontoSegmento(b, c, d), distPontoSegmento(c, a, b), distPontoSegmento(d, a, b));
}
function tocaTraco(t: Traco, a: Ponto, b: Ponto, alcance: number) {
  if (t.pts.length === 1) return distPontoSegmento(t.pts[0], a, b) < alcance;
  for (let i = 1; i < t.pts.length; i++) if (distSegmentos(t.pts[i - 1], t.pts[i], a, b) < alcance) return true;
  return false;
}
// borracha por pixel: tira só os pedaços do traço que a borracha cobriu; o que sobra vira traços separados
function cortar(t: Traco, a: Ponto, b: Ponto, alcance: number): Traco[] {
  // perto da borracha, os pontos ficam mais juntos para o corte sair no lugar certo
  const passo = Math.max(2, alcance / 3);
  const pts: Ponto[] = [t.pts[0]];
  for (let i = 1; i < t.pts.length; i++) {
    const p = t.pts[i - 1];
    const q = t.pts[i];
    const n = distSegmentos(p, q, a, b) < alcance + passo ? Math.floor(Math.hypot(q[0] - p[0], q[1] - p[1]) / passo) : 0;
    for (let k = 1; k <= n; k++) {
      const f = k / (n + 1);
      pts.push([Math.round(p[0] + (q[0] - p[0]) * f), Math.round(p[1] + (q[1] - p[1]) * f)]);
    }
    pts.push(q);
  }
  const pedacos: Traco[] = [];
  let atual: Ponto[] = [];
  const fechar = () => {
    if (atual.length > 1 || (atual.length === 1 && t.pts.length === 1)) pedacos.push({ ...t, pts: atual });
    atual = [];
  };
  for (const p of pts) {
    if (distPontoSegmento(p, a, b) < alcance) fechar();
    else atual.push(p);
  }
  fechar();
  return pedacos;
}
