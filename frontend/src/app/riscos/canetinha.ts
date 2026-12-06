import { Component, computed, inject, signal } from '@angular/core';
import { Ponto } from '../tracos';
import { CORES } from './camada-riscos';
import { Ferramenta, RiscosService } from './riscos.service';

const CANETA = 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4';
const FERRAMENTAS: { id: Ferramenta; nome: string; icone: string }[] = [
  { id: 'caneta', nome: 'Caneta', icone: CANETA },
  { id: 'marca', nome: 'Marca-texto', icone: 'M9 15l-4 5h6l2-2M9 15l8-8 3 3-8 8M9 15l3 3' },
  { id: 'borracha', nome: 'Borracha', icone: 'M8 20h12M5 15l8-8 6 6-5 5H9z' },
  { id: 'selecao', nome: 'Selecionar e mover', icone: 'M4 8V4h4M11 4h2M16 4h4v4M20 11v2M4 11v2M4 16v4h4M11 20h1M13 12l8 3-3.5 1.5L16 20z' },
  {
    id: 'mao',
    nome: 'Mãozinha: usar o app sem riscar',
    icone:
      'M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15',
  },
];
const NIVEIS = [
  { nome: 'Fina', ponto: 6 },
  { nome: 'Média', ponto: 12 },
  { nome: 'Grossa', ponto: 20 },
];

// Botão da canetinha, barra de ferramentas e a folha transparente que recebe o dedo, a caneta ou o mouse.
@Component({
  selector: 'app-canetinha',
  host: { '(document:keydown)': 'tecla($event)' },
  template: `
    @if (riscos.riscando() && riscos.ferramenta() !== 'mao') {
      <div
        class="folha-riscar"
        (pointerdown)="iniciar($event)"
        (pointermove)="mover($event)"
        (pointerup)="terminar($event)"
        (pointercancel)="terminar($event)"
        (pointerleave)="mira.set(null)"
      >
        @if (quadro(); as q) {
          <span class="laco" [style.left.px]="q.x" [style.top.px]="q.y" [style.width.px]="q.w" [style.height.px]="q.h"></span>
        }
        @if (riscos.ferramenta() === 'borracha' && mira(); as m) {
          <span class="mira" [style.left.px]="m[0]" [style.top.px]="m[1]" [style.width.px]="riscos.raioBorracha() * 2" [style.height.px]="riscos.raioBorracha() * 2"></span>
        }
      </div>
    }
    <div class="pe">
      @if (riscos.riscando()) {
        <div class="barra" role="toolbar" aria-label="Riscar">
          <span class="grupo" role="group" aria-label="Ferramenta">
            @for (f of ferramentas; track f.id) {
              <button type="button" class="ico" [class.ativo]="riscos.ferramenta() === f.id" [attr.aria-pressed]="riscos.ferramenta() === f.id" [attr.aria-label]="f.nome" [title]="f.nome" (click)="riscos.escolher(f.id)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="f.icone" /></svg>
              </button>
            }
          </span>
          <span class="grupo" role="group" aria-label="Grossura">
            @for (n of niveis; track $index; let i = $index) {
              <button type="button" class="ico" [class.ativo]="riscos.nivel() === i" [attr.aria-pressed]="riscos.nivel() === i" [attr.aria-label]="n.nome" [title]="n.nome" (click)="riscos.nivel.set(i)">
                <span class="ponto" [style.width.px]="n.ponto" [style.height.px]="n.ponto"></span>
              </button>
            }
          </span>
          <span class="grupo cores" role="group" aria-label="Cor">
            @for (c of cores; track c.id) {
              <button type="button" class="cor" [class.ativo]="riscos.cor() === c.id" [style.background]="c.css" [attr.aria-pressed]="riscos.cor() === c.id" [attr.aria-label]="c.nome" [title]="c.nome" (click)="riscos.pintar(c.id)"></button>
            }
          </span>
          <span class="grupo">
            <button type="button" class="ico" aria-label="Desfazer" title="Desfazer" [disabled]="!riscos.podeDesfazer()" (click)="riscos.desfazer()">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4" /></svg>
            </button>
            <button type="button" class="ico" [attr.aria-label]="rotuloLixo()" [title]="rotuloLixo()" [disabled]="!riscos.podeLimpar()" (click)="riscos.limpar()">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5" /></svg>
            </button>
          </span>
        </div>
      }
      <div class="botoes">
        @if (!riscos.riscando() && riscos.temRiscos()) {
          <button type="button" class="grande" [attr.aria-label]="rotuloOlho()" [title]="rotuloOlho()" (click)="riscos.mostrar(riscos.oculto())">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
              @if (riscos.oculto()) {
                <path d="M4 3l16 18" />
              }
            </svg>
          </button>
        }
        <button type="button" class="grande caneta" [attr.aria-pressed]="riscos.riscando()" [attr.aria-label]="rotuloCaneta()" [title]="rotuloCaneta()" (click)="riscos.alternar()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="riscos.riscando() ? 'M5 13l5 5L20 7' : iconeCaneta" /></svg>
          @if (riscos.riscando()) {
            <span>Pronto</span>
          }
        </button>
      </div>
    </div>
  `,
  styles: `
    /* abaixo da barra de abas do celular (10): dá para trocar de aba riscando */
    .folha-riscar { position: fixed; inset: 0; z-index: 8; touch-action: none; cursor: crosshair; user-select: none; -webkit-user-select: none; }
    .laco { position: fixed; border: 2px solid var(--risco-azul); background: color-mix(in srgb, var(--risco-azul) 15%, transparent); pointer-events: none; }
    .mira { position: fixed; transform: translate(-50%, -50%); border: 1.5px dashed #000; border-radius: 50%; background: rgb(255 255 255 / 0.35); pointer-events: none; }
    /* no celular a barra fica em cima das abas, e os botões em cima da barra */
    .pe { position: fixed; inset: auto 0 var(--nav-h) 0; z-index: 9; display: flex; flex-direction: column-reverse; pointer-events: none; }
    .pe button, .barra { pointer-events: auto; }
    .botoes { display: flex; justify-content: flex-end; gap: 10px; padding: 0 14px 14px; }
    .barra {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 6px;
      padding: 8px 10px;
      background: var(--superficie);
      border-top: 3px solid var(--tinta);
      touch-action: manipulation;
    }
    .grupo { display: flex; align-items: center; gap: 2px; }
    .cores { gap: 8px; padding: 0 5px; }
    svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .ico { width: 40px; height: 44px; display: grid; place-items: center; padding: 0; border: 2px solid transparent; background: none; color: var(--tinta); }
    .ico.ativo { background: var(--tinta); color: var(--inverso); border-color: var(--tinta); }
    .ico:disabled { opacity: 0.35; cursor: default; }
    .ponto { border-radius: 50%; background: currentColor; }
    .cor { width: 30px; height: 30px; padding: 0; border: 2px solid var(--tinta); }
    .cor.ativo { box-shadow: 0 0 0 2px var(--superficie), 0 0 0 5px var(--tinta); }
    .grande {
      min-width: 56px;
      height: 56px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 0;
      border: 3px solid var(--tinta);
      background: var(--superficie);
      color: var(--tinta);
      box-shadow: var(--sombra);
      font-weight: 700;
    }
    .grande:active { transform: translate(4px, 4px); box-shadow: none; }
    .grande svg { width: 28px; height: 28px; }
    .caneta { background: var(--vermelho); color: var(--branco); }
    .caneta[aria-pressed='true'] { padding: 0 16px; background: var(--tinta); color: var(--inverso); }
    @media (min-width: 900px) {
      .pe { inset: auto 28px 24px 248px; flex-direction: row; align-items: flex-end; gap: 16px; }
      .botoes { flex: none; margin-left: auto; padding: 0; }
      .barra { justify-content: flex-start; gap: 6px 16px; border: 3px solid var(--tinta); box-shadow: 5px 5px 0 var(--tinta); }
      .ico { width: 44px; }
    }
  `,
})
export class Canetinha {
  protected readonly riscos = inject(RiscosService);
  protected readonly ferramentas = FERRAMENTAS;
  protected readonly niveis = NIVEIS;
  protected readonly cores = CORES;
  protected readonly iconeCaneta = CANETA;
  protected readonly mira = signal<Ponto | null>(null);
  protected readonly rotuloLixo = computed(() => (this.riscos.marcados().size ? 'Apagar os selecionados' : 'Limpar esta aba'));
  protected readonly rotuloOlho = computed(() => (this.riscos.oculto() ? 'Mostrar riscos' : 'Esconder riscos'));
  protected readonly rotuloCaneta = computed(() => (this.riscos.riscando() ? 'Pronto' : 'Riscar esta aba'));
  protected readonly quadro = computed(() => {
    const l = this.riscos.laco();
    if (!l) return null;
    const [[a, b], [c, d]] = l;
    return { x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(a - c), h: Math.abs(b - d) };
  });

  // dedos (ou mouse/caneta) encostados agora
  private readonly dedos = new Map<number, { p: Ponto; tipo: string }>();
  private rolando = false;

  protected iniciar(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // riscando com a caneta, a mão encostada na tela é ignorada
    if (e.pointerType === 'touch' && [...this.dedos.values()].some((d) => d.tipo === 'pen')) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p: Ponto = [e.clientX, e.clientY];
    this.dedos.set(e.pointerId, { p, tipo: e.pointerType });
    if (this.dedos.size > 1) {
      // dois dedos rolam a página; o que o primeiro começou a riscar volta atrás
      if (!this.rolando) this.riscos.cancelar();
      this.rolando = true;
      this.mira.set(null);
      return;
    }
    this.mira.set(p);
    this.riscos.iniciar(p);
  }
  protected mover(e: PointerEvent) {
    const p: Ponto = [e.clientX, e.clientY];
    const dedo = this.dedos.get(e.pointerId);
    if (!dedo) {
      if (e.pointerType === 'mouse') this.mira.set(p);
      return;
    }
    if (this.rolando) {
      scrollBy({ top: (dedo.p[1] - p[1]) / this.dedos.size, behavior: 'instant' });
      dedo.p = p;
      return;
    }
    this.mira.set(p);
    // o navegador junta vários movimentos num só: pega todos, para a curva sair lisa
    const todos = e.getCoalescedEvents?.() ?? [];
    for (const c of todos.length ? todos : [e]) this.riscos.mover([c.clientX, c.clientY]);
  }
  protected terminar(e: PointerEvent) {
    if (!this.dedos.delete(e.pointerId)) return;
    if (e.pointerType !== 'mouse') this.mira.set(null);
    if (!this.rolando) this.riscos.terminar();
    else if (!this.dedos.size) this.rolando = false;
  }

  protected tecla(e: KeyboardEvent) {
    const r = this.riscos;
    if (!r.riscando() || (e.target as Element).matches?.('input, textarea, select, [contenteditable]') || document.querySelector('[role=dialog]')) return;
    const selecao = r.marcados().size > 0;
    if (e.key === 'Escape') {
      if (selecao) r.soltar();
      else r.alternar();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selecao) r.limpar();
    else if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) r.desfazer();
    else return;
    e.preventDefault();
  }
}
