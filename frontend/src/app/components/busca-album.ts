import { Component, ElementRef, OnDestroy, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { AlbumEncontrado, PersonaStore } from '../persona.store';

// Campo de busca no Deezer: digita o álbum ou o artista, aparecem as capas, escolhe uma.
@Component({
  selector: 'app-busca-album',
  template: `
    <input
      #q
      class="campo"
      placeholder="Buscar álbum ou artista"
      aria-label="Buscar álbum ou artista"
      autocomplete="off"
      (input)="digitou(q.value)"
      (keydown.enter)="$event.preventDefault(); buscar(q.value)"
    />
    @if (aviso(); as a) {
      <p class="aviso muted" role="status">{{ a }}</p>
      @if (comManual() && q.value.trim()) {
        <button type="button" class="btn manual" (click)="manual.emit(q.value.trim())">Registrar “{{ q.value.trim() }}” mesmo assim</button>
      }
    }
    @if (resultados().length) {
      <ul class="resultados">
        @for (a of resultados(); track a.deezer_id) {
          <li>
            <button type="button" (click)="escolher(a, q)">
              @if (a.capa) {
                <img [src]="mini(a.capa)" alt="" />
              } @else {
                <span class="sem-capa"></span>
              }
              <span class="nome">
                <strong>{{ a.titulo }}</strong>
                <span class="muted">{{ a.artista }}{{ a.tipo ? ' (' + a.tipo + ')' : '' }}</span>
              </span>
            </button>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host { display: grid; gap: 0.4rem; }
    .aviso { font-size: 0.9rem; }
    .manual { justify-self: start; min-height: 44px; text-align: left; overflow-wrap: anywhere; }
    .resultados {
      margin: 0;
      padding: 0;
      list-style: none;
      max-height: 24rem;
      overflow-y: auto;
      border: 2px solid var(--tinta);
      background: var(--superficie);
    }
    .resultados li + li { border-top: 2px solid var(--pauta); }
    .resultados button {
      display: flex;
      gap: 0.75rem;
      align-items: center;
      width: 100%;
      text-align: left;
      border: 0;
      background: none;
      padding: 0.45rem 0.5rem;
    }
    .resultados button:hover { background: var(--papel); }
    .resultados button:focus-visible { outline-offset: -3px; }
    img, .sem-capa { flex: none; width: 56px; height: 56px; object-fit: cover; border: 2px solid var(--tinta); background: var(--pauta); }
    .nome { display: grid; min-width: 0; line-height: 1.3; }
    .nome .muted { font-size: 0.9rem; }
  `,
})
export class BuscaAlbum implements OnDestroy {
  private readonly store = inject(PersonaStore);
  readonly focar = input(false); // põe o cursor no campo ao abrir
  readonly comManual = input(false); // se não achar, oferece registrar só com o nome digitado
  readonly escolhido = output<AlbumEncontrado>();
  readonly manual = output<string>();
  protected readonly resultados = signal<AlbumEncontrado[]>([]);
  protected readonly aviso = signal<string | null>(null);
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('q');
  private espera?: ReturnType<typeof setTimeout>;
  private pedido = 0; // só vale a resposta da última busca

  constructor() {
    afterNextRender(() => {
      if (this.focar()) this.campo().nativeElement.focus();
    });
  }
  ngOnDestroy() {
    clearTimeout(this.espera);
  }

  protected mini(capa: string) {
    return capa.replace('500x500', '250x250');
  }
  protected digitou(q: string) {
    clearTimeout(this.espera);
    this.aviso.set(null);
    this.espera = setTimeout(() => this.buscar(q), 400);
  }
  protected async buscar(q: string) {
    clearTimeout(this.espera);
    const pedido = ++this.pedido;
    if (q.trim().length < 2) {
      this.resultados.set([]);
      this.aviso.set(null);
      return;
    }
    let achados: AlbumEncontrado[] = [];
    let aviso: string | null = null;
    try {
      achados = await this.store.buscarAlbuns(q.trim());
      if (!achados.length) aviso = 'Nenhum álbum encontrado.';
    } catch {
      aviso = 'A busca não respondeu. Tente de novo daqui a pouco.';
    }
    if (pedido !== this.pedido) return;
    this.resultados.set(achados);
    this.aviso.set(aviso);
  }
  protected escolher(a: AlbumEncontrado, campo: HTMLInputElement) {
    this.pedido++;
    this.resultados.set([]);
    campo.value = '';
    this.escolhido.emit(a);
  }
}
