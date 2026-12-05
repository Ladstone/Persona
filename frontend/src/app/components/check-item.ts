import { Component, input, output } from '@angular/core';

// Item de checklist: ao marcar, um traço de marca-texto passa por cima do texto.
@Component({
  selector: 'li[app-check-item]',
  host: { class: 'item', '[class.feito]': 'feito()', '[style.--cor]': 'cor()' },
  template: `
    <button class="caixa" role="checkbox" [attr.aria-checked]="feito()" (click)="alternar.emit()">
      @if (feito()) {
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7" /></svg>
      }
      <span class="sr">Marcar {{ titulo() }}</span>
    </button>
    <span class="texto" (click)="alternar.emit()"><span class="titulo">{{ titulo() }}</span></span>
    @if (detalhe()) {
      <span class="detalhe">{{ detalhe() }}</span>
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.55rem 0;
      border-bottom: 1px dashed var(--pauta);
      list-style: none;
    }
    :host:last-child { border-bottom: 0; }
    .caixa {
      flex: none;
      width: 26px;
      height: 26px;
      border: 2px solid var(--tinta);
      border-radius: 0;
      background: var(--superficie);
      display: grid;
      place-items: center;
      padding: 0;
    }
    .caixa svg {
      width: 20px;
      height: 20px;
      fill: none;
      stroke: var(--tinta);
      stroke-width: 3;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 24;
      animation: risco 0.25s ease-out;
    }
    .texto { flex: 1; cursor: pointer; }
    .titulo {
      background-image: linear-gradient(var(--cor, var(--marca)), var(--cor, var(--marca)));
      background-repeat: no-repeat;
      background-position: 0 60%;
      background-size: 0% 70%;
      transition: background-size 0.35s ease-out;
      padding: 0 0.15em;
      border-radius: 0;
    }
    :host(.feito) .titulo { background-size: 100% 70%; color: var(--sobre-cor); }
    .detalhe {
      font-variation-settings: 'CASL' 1;
      font-weight: 700;
      color: var(--tinta-clara);
      white-space: nowrap;
    }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    @keyframes risco { from { stroke-dashoffset: 24; } to { stroke-dashoffset: 0; } }
  `,
})
export class CheckItem {
  readonly titulo = input.required<string>();
  readonly feito = input(false);
  readonly detalhe = input('');
  readonly cor = input('var(--marca)');
  readonly alternar = output<void>();
}
