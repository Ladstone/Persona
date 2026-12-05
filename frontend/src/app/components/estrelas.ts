import { Component, input, model } from '@angular/core';

@Component({
  selector: 'app-estrelas',
  host: { '[attr.aria-label]': 'valor() + " de 5 estrelas"' },
  template: `
    @for (n of [1, 2, 3, 4, 5]; track n) {
      <button
        type="button"
        [disabled]="somenteLeitura()"
        [class.on]="n <= valor()"
        [attr.aria-label]="n + (n > 1 ? ' estrelas' : ' estrela')"
        (click)="valor.set(valor() === n ? 0 : n)"
      >★</button>
    }
  `,
  styles: `
    :host { display: inline-flex; gap: 1px; }
    button {
      border: 0;
      background: none;
      padding: 0 1px;
      font-size: var(--tamanho-estrela, 1.2rem);
      line-height: 1;
      color: var(--pauta);
    }
    button.on { color: var(--tinta); }
    button:disabled { cursor: default; }
  `,
})
export class Estrelas {
  readonly valor = model(0);
  readonly somenteLeitura = input(false);
}
