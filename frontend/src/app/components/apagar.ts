import { Component, input, output, signal } from '@angular/core';

// Botão "Apagar" que pede confirmação no próprio lugar antes de apagar.
@Component({
  selector: 'app-apagar',
  template: `
    @if (!confirmando()) {
      <button type="button" class="acao" [attr.aria-label]="'Apagar ' + oque()" (click)="confirmando.set(true)">Apagar</button>
    } @else {
      <span class="pergunta">Apagar?</span>
      <button type="button" class="acao perigo" (click)="apagar.emit(); confirmando.set(false)">Sim</button>
      <button type="button" class="acao" (click)="confirmando.set(false)">Não</button>
    }
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 0.35rem; }
    .pergunta { font-weight: 600; font-size: 0.85rem; }
    .acao {
      border: 0;
      background: none;
      padding: 0.1rem 0.25rem;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--grafite);
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    .acao:hover { color: var(--tinta); }
    .perigo { color: #b3261e; }
  `,
})
export class Apagar {
  readonly oque = input('');
  readonly apagar = output<void>();
  protected readonly confirmando = signal(false);
}
