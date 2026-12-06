import { Component, computed, inject, input, model } from '@angular/core';
import { CATEGORIAS, Categoria, PersonaStore, iso } from '../persona.store';
import { enderecoFoto } from '../servidor';

@Component({
  selector: 'app-calendario',
  template: `
    @for (s of semana; track $index) {
      <span class="dsem muted" aria-hidden="true">{{ s }}</span>
    }
    @for (c of dias(); track $index) {
      @if (!c) {
        <span></span>
      } @else {
        <button
          class="dia"
          [class.hoje]="c.chave === store.hoje"
          [class.sel]="c.chave === selecionado()"
          [class.futuro]="c.chave > store.hoje"
          [class.com-foto]="!!c.foto"
          [style.background-image]="c.foto ? fundoFoto(c.foto) : null"
          [attr.aria-pressed]="c.chave === selecionado()"
          [attr.aria-label]="'Dia ' + c.d + ': ' + (c.nomes || 'nada registrado') + (c.foto ? ', com foto' : '')"
          (click)="selecionado.set(c.chave)"
        >
          <span class="num">{{ c.d }}</span>
          <span class="marcas">
            @for (k of c.cats; track k) {
              <span class="marca" [style.background]="categorias[k].cor"></span>
            }
          </span>
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 4px;
    }
    .dsem { text-align: center; font-size: 0.8rem; font-weight: 600; padding-bottom: 0.25rem; }
    .dia {
      aspect-ratio: 1 / 1.1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 0.3rem 0.15rem 0.35rem;
      border: 2px solid var(--tinta);
      border-radius: 0;
      background: var(--superficie);
    }
    .num { font-weight: 700; font-size: 0.9rem; }
    /* foto do dia: ocupa o quadradinho todo, com o número e as marcas por cima */
    .dia.com-foto { background-size: cover; background-position: center; }
    /* o número continua preto, com um contorno claro para aparecer em qualquer foto */
    .dia.com-foto .num { color: #000; text-shadow: 0 0 2px #fff, 0 0 4px #fff, 0 0 7px #fff; }
    .dia.com-foto .marca { outline-color: #000; }
    .dia.hoje { background-color: var(--vermelho); color: var(--branco); }
    .dia.hoje.com-foto { border: 3px solid var(--vermelho); }
    .dia.hoje .num { font-weight: 900; }
    .dia.sel { border-width: 3px; box-shadow: 3px 3px 0 var(--tinta); transform: translate(-1px, -1px); }
    .dia.futuro { border-color: var(--apagado); }
    .dia.futuro .num { color: var(--grafite); font-weight: 500; }
    .dia.futuro.sel { border-color: var(--tinta); }
    .marcas { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px; min-height: 7px; }
    .marca { width: 7px; height: 7px; border-radius: 0; outline: 1px solid var(--tinta); }
    /* telas largas: cada registro vira um traço de marca-texto */
    @media (min-width: 700px) {
      .dia { aspect-ratio: 1.15 / 1; padding: 0.3rem 0.4rem 0.4rem; }
      .marcas { flex-direction: column; flex-wrap: nowrap; width: 100%; gap: 3px; }
      .marca { width: 100%; height: 6px; border-radius: 0; }
      /* com foto, as marcas viram quadradinhos para a foto aparecer */
      .dia.com-foto .marcas { flex-direction: row; flex-wrap: wrap; justify-content: center; width: auto; }
      .dia.com-foto .marca { width: 8px; height: 8px; }
    }
  `,
})
export class Calendario {
  protected readonly store = inject(PersonaStore);
  protected readonly categorias = CATEGORIAS;
  protected readonly semana = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  readonly selecionado = model.required<string>();
  readonly ano = input.required<number>();
  readonly mes = input.required<number>();
  readonly filtro = input<Categoria | null>(null);

  // um clarão leve no alto da foto ajuda o número preto a aparecer
  protected fundoFoto(url: string) {
    return `linear-gradient(rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 45%), url("${enderecoFoto(url)}")`;
  }
  protected readonly dias = computed(() => {
    const primeiro = new Date(this.ano(), this.mes(), 1);
    const total = new Date(this.ano(), this.mes() + 1, 0).getDate();
    const celulas: ({ d: number; chave: string; cats: Categoria[]; nomes: string; foto: string | undefined } | null)[] = Array.from({ length: primeiro.getDay() }, () => null);
    for (let d = 1; d <= total; d++) {
      const chave = iso(new Date(this.ano(), this.mes(), d));
      const cats = this.store.categoriasDoDia(chave).filter((c) => !this.filtro() || c === this.filtro());
      celulas.push({ d, chave, cats, nomes: cats.map((k) => CATEGORIAS[k].nome).join(', '), foto: this.store.fotoDoDia(chave)?.foto });
    }
    return celulas;
  });
}
