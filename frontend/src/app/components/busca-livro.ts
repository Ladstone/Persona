import { Component, inject, output, signal } from '@angular/core';
import { LivroEncontrado, PersonaStore } from '../persona.store';

// Campo de busca na Open Library: digita, aparecem os resultados com capa, escolhe um.
@Component({
  selector: 'app-busca-livro',
  template: `
    <input
      #q
      class="campo"
      placeholder="Buscar livro (ex.: Torto Arado)"
      aria-label="Buscar livro"
      (input)="digitou(q.value)"
      (keydown.enter)="$event.preventDefault(); buscar(q.value)"
    />
    @if (aviso(); as a) {
      <p class="aviso muted">{{ a }}</p>
    }
    @if (resultados().length) {
      <ul class="resultados">
        @for (l of resultados(); track $index) {
          <li>
            <button type="button" (click)="escolher(l, q)">
              @if (l.capa) {
                <img [src]="l.capa" alt="" />
              } @else {
                <span class="sem-capa"></span>
              }
              <span>
                <strong>{{ l.titulo }}</strong>
                @if (l.ano) {
                  <span class="muted"> ({{ l.ano }})</span>
                }
                @if (l.autor) {
                  <span class="muted autor">{{ l.autor }}</span>
                }
              </span>
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: grid; gap: 0.4rem; }
    .aviso { font-size: 0.85rem; }
    .resultados {
      margin: 0;
      padding: 0;
      list-style: none;
      max-height: 280px;
      overflow-y: auto;
      border: 2px solid var(--pauta);
      background: var(--superficie);
    }
    .resultados li + li { border-top: 1px dashed var(--pauta); }
    .resultados button {
      display: flex;
      gap: 0.6rem;
      align-items: center;
      width: 100%;
      text-align: left;
      border: 0;
      background: none;
      padding: 0.4rem 0.5rem;
    }
    .resultados button:hover { background: var(--papel); }
    img, .sem-capa { width: 34px; height: 51px; object-fit: cover; flex: none; background: var(--pauta); }
    .autor { display: block; font-size: 0.8rem; }
  `,
})
export class BuscaLivro {
  private readonly store = inject(PersonaStore);
  readonly escolhido = output<LivroEncontrado>();
  protected readonly resultados = signal<LivroEncontrado[]>([]);
  protected readonly aviso = signal<string | null>(null);
  private espera?: ReturnType<typeof setTimeout>;

  protected digitou(q: string) {
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.buscar(q), 400);
  }
  protected async buscar(q: string) {
    clearTimeout(this.espera);
    if (q.trim().length < 2) {
      this.resultados.set([]);
      return;
    }
    try {
      const r = await this.store.buscarLivros(q.trim());
      this.resultados.set(r);
      this.aviso.set(r.length ? null : 'Nenhum livro encontrado. Digite o título à mão abaixo.');
    } catch {
      this.resultados.set([]);
      this.aviso.set('A busca não respondeu. Digite o título à mão abaixo.');
    }
  }
  protected escolher(l: LivroEncontrado, campo: HTMLInputElement) {
    this.escolhido.emit(l);
    this.resultados.set([]);
    campo.value = '';
  }
}
