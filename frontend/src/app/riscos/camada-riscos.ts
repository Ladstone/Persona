import { Component, DestroyRef, ElementRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { CorRisco, Risco } from '../persona.store';
import { suavizar } from '../tracos';
import { Local, RiscosService } from './riscos.service';

export const CORES: { id: CorRisco; nome: string; css: string }[] = [
  { id: 'tinta', nome: 'Preto', css: 'var(--tinta)' }, // fica clara no modo escuro
  { id: 'vermelho', nome: 'Vermelho', css: 'var(--vermelho)' },
  { id: 'azul', nome: 'Azul', css: 'var(--risco-azul)' },
  { id: 'verde', nome: 'Verde', css: 'var(--risco-verde)' },
  { id: 'amarelo', nome: 'Amarelo', css: 'var(--risco-amarelo)' },
  { id: 'rosa', nome: 'Rosa', css: 'var(--risco-rosa)' },
];
const CSS = Object.fromEntries(CORES.map((c) => [c.id, c.css]));

// o desenho de cada traço não muda: calcula uma vez só
const caminhos = new WeakMap<Risco, string>();
function caminho(t: Risco) {
  let d = caminhos.get(t);
  if (!d) caminhos.set(t, (d = suavizar(t.pts)));
  return d;
}

// Mostra os riscos por cima da página ou do menu. Só mostra: os toques passam direto para o que está embaixo.
// O marca-texto fica num desenho separado, atrás, para se misturar com a página sem apagar o texto.
@Component({
  selector: 'app-camada-riscos',
  host: { 'aria-hidden': 'true' },
  template: `
    @if (!riscos.oculto()) {
      @for (grupo of grupos(); track $index; let i = $index) {
        <svg [class.marcas]="i === 0" [style.height.px]="altura()">
          <g [attr.transform]="'scale(' + escala() + ')'">
            @for (t of grupo; track t) {
              <g [attr.transform]="riscos.marcados().has(t) ? deslocamento() : null">
                @if (riscos.marcados().has(t)) {
                  <path class="halo" [attr.d]="caminho(t)" [attr.stroke-width]="t.larg + 9" />
                }
                <path [attr.d]="caminho(t)" [style.stroke]="css[t.cor]" [attr.stroke-width]="t.larg" [attr.stroke-opacity]="t.op" />
              </g>
            }
            @if (i === 1 && contorno(); as c) {
              <rect class="contorno" [attr.x]="c.x" [attr.y]="c.y" [attr.width]="c.w" [attr.height]="c.h" [attr.transform]="deslocamento()" />
            }
          </g>
        </svg>
      }
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; }
    svg { position: absolute; left: 0; top: 0; z-index: 6; width: 100%; overflow: visible; }
    .marcas { mix-blend-mode: multiply; }
    :host-context([data-tema='escuro']) .marcas { mix-blend-mode: screen; }
    path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
    .halo { stroke: #7cc4f5; stroke-opacity: 0.55; }
    .contorno { fill: rgb(124 196 245 / 0.12); stroke: var(--tinta); stroke-width: 2px; stroke-dasharray: 7 5; vector-effect: non-scaling-stroke; }
  `,
})
export class CamadaRiscos implements OnInit {
  readonly local = input.required<Local>();
  protected readonly riscos = inject(RiscosService);
  protected readonly css = CSS;
  protected readonly caminho = caminho;
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destruir = inject(DestroyRef);
  private readonly largura = signal(0);

  private readonly guardados = computed(() => this.riscos.doLocal(this.local()));
  protected readonly escala = computed(() => {
    const g = this.guardados();
    return g?.tracos.length && this.largura() ? this.largura() / g.largura : 1;
  });
  private readonly tracos = computed(() => {
    const a = this.riscos.atual();
    const lista = this.guardados()?.tracos ?? [];
    return a?.local === this.local() ? [...lista, a.risco] : lista;
  });
  protected readonly grupos = computed(() => [this.tracos().filter((t) => t.op < 1), this.tracos().filter((t) => t.op === 1)]);
  protected readonly contorno = computed(() => this.riscos.contornoDe(this.local()));
  protected readonly deslocamento = computed(() => {
    const [x, y] = this.riscos.anda();
    return `translate(${x / this.escala()} ${y / this.escala()})`;
  });
  // vai até o risco mais baixo, para a página rolar até ele
  protected readonly altura = computed(() => {
    let fim = 1;
    for (const t of this.guardados()?.tracos ?? []) for (const [, y] of t.pts) fim = Math.max(fim, y + t.larg / 2);
    return Math.ceil(fim * this.escala());
  });

  ngOnInit() {
    const medir = new ResizeObserver(() => this.largura.set(this.el.clientWidth));
    medir.observe(this.el);
    this.largura.set(this.el.clientWidth);
    const tirar = this.riscos.registrar(this.local(), { el: this.el, largura: this.largura });
    this.destruir.onDestroy(() => {
      medir.disconnect();
      tirar();
    });
  }
}
