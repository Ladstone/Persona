import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, output, signal } from '@angular/core';
import { FilmeEncontrado, PersonaStore } from '../persona.store';

// Campo de busca no TMDB: digita, aparecem os resultados com pôster, escolhe um.
@Component({
  selector: 'app-busca-filme',
  template: `
    <input
      #q
      class="campo"
      placeholder="Buscar filme (ex.: Central do Brasil)"
      aria-label="Buscar filme"
      (input)="digitou(q.value)"
      (keydown.enter)="$event.preventDefault(); buscar(q.value)"
    />
    @if (aviso(); as a) {
      <p class="aviso muted">{{ a }}</p>
    }
    @if (resultados().length) {
      <ul class="resultados">
        @for (f of resultados(); track f.tmdb_id) {
          <li>
            <button type="button" (click)="escolher(f, q)">
              @if (f.poster) {
                <img [src]="f.poster" alt="" />
              } @else {
                <span class="sem-poster"></span>
              }
              <span>
                <strong>{{ f.titulo }}</strong>
                @if (f.ano) {
                  <span class="muted"> ({{ f.ano }})</span>
                }
                @if (f.titulo_original && f.titulo_original !== f.titulo) {
                  <span class="muted original">{{ f.titulo_original }}</span>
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
      border: 1.5px solid var(--pauta);
      border-radius: var(--raio);
      background: var(--branco);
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
    img, .sem-poster { width: 34px; height: 51px; object-fit: cover; border-radius: 2px; flex: none; background: var(--pauta); }
    .original { display: block; font-size: 0.8rem; }
  `,
})
export class BuscaFilme {
  private readonly store = inject(PersonaStore);
  readonly escolhido = output<FilmeEncontrado>();
  protected readonly resultados = signal<FilmeEncontrado[]>([]);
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
      const r = await this.store.buscarFilmes(q.trim());
      this.resultados.set(r);
      this.aviso.set(r.length ? null : 'Nenhum filme encontrado.');
    } catch (e) {
      this.resultados.set([]);
      this.aviso.set(
        e instanceof HttpErrorResponse && e.status === 503
          ? 'A busca de filmes ainda não está configurada (falta a chave do TMDB). Digite o título à mão abaixo.'
          : 'A busca não respondeu. Digite o título à mão abaixo.',
      );
    }
  }
  protected escolher(f: FilmeEncontrado, campo: HTMLInputElement) {
    this.escolhido.emit(f);
    this.resultados.set([]);
    campo.value = '';
  }
}
