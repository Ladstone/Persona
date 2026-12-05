import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-progresso',
  host: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', '[attr.aria-valuenow]': 'pct()' },
  template: `<div class="tinta" [style.width.%]="pct()"></div>`,
  styles: `
    :host {
      display: block;
      height: 14px;
      border: 1.5px solid var(--tinta);
      border-radius: 999px;
      background: var(--branco);
      overflow: hidden;
    }
    .tinta {
      height: 100%;
      background: var(--marca);
      border-right: 1.5px solid var(--tinta);
      transition: width 0.4s ease-out;
    }
  `,
})
export class Progresso {
  readonly atual = input.required<number>();
  readonly alvo = input.required<number>();
  readonly pct = computed(() => Math.min(100, Math.round((this.atual() / this.alvo()) * 100)));
}
