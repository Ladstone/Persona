import { Component, ElementRef, OnDestroy, OnInit, afterNextRender, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { Malha, Traco } from '../persona.store';
import { Desenho } from './desenho';

// Desenho em tela cheia (no celular, e para rabiscar em cima de uma foto).
// Trabalha numa cópia: "Pronto" devolve os traços, "Cancelar" descarta.
@Component({
  selector: 'app-tela-desenho',
  imports: [Desenho],
  host: {
    role: 'dialog',
    'aria-modal': 'true',
    '[attr.aria-label]': 'titulo()',
    '(keydown.escape)': 'cancelar.emit()',
  },
  template: `
    <div class="topo">
      <button type="button" class="btn" (click)="cancelar.emit()">Cancelar</button>
      <strong>{{ titulo() }}</strong>
      <button type="button" class="btn btn-primario" (click)="concluir.emit(rascunho())">Pronto</button>
    </div>
    <app-desenho
      class="quadro"
      [(tracos)]="rascunho"
      [largura]="largura()"
      [altura]="alturaUsada()"
      [fundo]="fundo()"
      [editavel]="true"
      [ferramentasEmbaixo]="true"
      [rotulo]="titulo()"
      [malha]="malha()"
    />
  `,
  styles: `
    :host {
      touch-action: none; /* o Safari não dá zoom na página enquanto se desenha */
      position: fixed;
      inset: 0;
      z-index: 100;
      display: flex;
      flex-direction: column;
      background: var(--papel);
    }
    .topo {
      flex: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.5rem 0.75rem;
      background: var(--superficie);
      border-bottom: 3px solid var(--tinta);
    }
    .topo .btn { min-height: 44px; }
    .quadro { flex: 1; min-height: 0; }
  `,
})
export class TelaDesenho implements OnInit, OnDestroy {
  readonly tracos = input<Traco[]>([]);
  readonly largura = input(800);
  readonly altura = input(400);
  readonly fundo = input('');
  readonly titulo = input('Desenho');
  readonly malha = input<Malha>('pontos');
  // desenho (sem foto): a área cresce para ocupar a tela inteira do celular
  readonly crescer = input(false);
  readonly concluir = output<Traco[]>();
  readonly cancelar = output<void>();

  protected readonly rascunho = linkedSignal(() => this.tracos());
  private readonly el: ElementRef<HTMLElement> = inject(ElementRef);
  private overflowAntes = '';
  private readonly alturaDaTela = signal(0);
  protected readonly alturaUsada = computed(() => (this.crescer() ? Math.max(this.altura(), this.alturaDaTela()) : this.altura()));

  constructor() {
    afterNextRender(() => {
      this.el.nativeElement.querySelector<HTMLButtonElement>('.btn-primario')?.focus();
      const palco = this.el.nativeElement.querySelector<HTMLElement>('.palco');
      if (palco?.clientWidth) this.alturaDaTela.set(Math.round((this.largura() * palco.clientHeight) / palco.clientWidth));
    });
  }
  ngOnInit() {
    // a página por trás não rola enquanto se desenha
    this.overflowAntes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  ngOnDestroy() {
    document.body.style.overflow = this.overflowAntes;
  }
}
