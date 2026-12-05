import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LivroEncontrado, PersonaStore, StatusLivro } from '../persona.store';
import { MenuAcoes } from '../components/menu-acoes';
import { Estrelas } from '../components/estrelas';
import { Progresso } from '../components/progresso';

@Component({
  selector: 'app-livros',
  imports: [FormsModule, MenuAcoes, Estrelas, Progresso],
  styleUrl: './livros.css',
  template: `
    <div class="cab">
      <h1>Livros</h1>
      <button class="btn" [class.btn-primario]="!adicionando()" (click)="adicionando.set(!adicionando())">
        {{ adicionando() ? 'Fechar' : 'Adicionar livro' }}
      </button>
    </div>

    @if (adicionando()) {
      <section class="folha adicionar">
        <form class="busca" (ngSubmit)="buscar()">
          <input [(ngModel)]="termo" name="termo" class="campo" placeholder="Título ou autor" aria-label="Buscar livro" />
          <button class="btn btn-primario" type="submit">Buscar</button>
        </form>
        <label class="linha">
          <span class="muted">Adicionar em</span>
          <select [(ngModel)]="statusNovo" name="status" class="campo status">
            @for (a of abas; track a) {
              <option [value]="a">{{ rotulo(a) }}</option>
            }
          </select>
        </label>
        @if (buscando()) {
          <p class="muted">Buscando…</p>
        }
        @if (aviso(); as a) {
          <p class="muted">{{ a }}</p>
        }
        <ul class="resultados">
          @for (r of resultados(); track $index) {
            <li>
              @if (r.capa) {
                <img [src]="r.capa" alt="" />
              } @else {
                <div class="capa-falsa mini casual">{{ r.titulo }}</div>
              }
              <div class="info-r">
                <strong>{{ r.titulo }}</strong>
                <span class="muted">{{ r.autor }}{{ r.ano ? ' (' + r.ano + ')' : '' }}{{ r.paginas ? ', ' + r.paginas + ' págs.' : '' }}</span>
              </div>
              <button class="btn" (click)="adicionar(r)">Adicionar</button>
            </li>
          }
        </ul>
        <details class="manual">
          <summary>Não achou? Adicionar à mão</summary>
          <form class="form-manual" (ngSubmit)="adicionarManual()">
            <input [(ngModel)]="manual.titulo" name="mt" class="campo" placeholder="Título" aria-label="Título" />
            <input [(ngModel)]="manual.autor" name="ma" class="campo" placeholder="Autor" aria-label="Autor" />
            <input [(ngModel)]="manual.paginas" name="mp" class="campo" type="number" min="0" placeholder="Páginas" aria-label="Páginas" />
            <button class="btn" type="submit">Adicionar</button>
          </form>
        </details>
      </section>
    }

    <div class="abas" role="tablist">
      @for (a of abas; track a) {
        <button role="tab" [attr.aria-selected]="filtro() === a" [class.ativa]="filtro() === a" (click)="filtro.set(a)">
          {{ rotulo(a) }}
          <span class="muted">{{ contar(a) }}</span>
        </button>
      }
    </div>

    @if (!lista().length) {
      <p class="muted vazio">Nenhum livro aqui ainda. Use “Adicionar livro”.</p>
    }

    @for (l of lista(); track l.id) {
      <article class="livro">
        @if (l.capa && !semCapa().has(l.id)) {
          <img [src]="l.capa" [alt]="'Capa de ' + l.titulo" (error)="marcarSemCapa(l.id)" />
        } @else {
          <div class="capa-falsa casual">{{ l.titulo }}</div>
        }
        <div class="info">
          <h2>{{ l.titulo }}</h2>
          <p class="muted">{{ l.autor }}</p>
          @switch (l.status) {
            @case ('lendo') {
              <app-progresso [atual]="l.pagina" [alvo]="l.paginas || 1" />
              <p class="paginas">
                Página
                <input #pag type="number" min="0" [max]="l.paginas" class="campo pag" aria-label="Página atual"
                  [value]="l.pagina" (change)="store.atualizarLivro(l.id, { pagina: +pag.value })" />
                de
                <input #tot type="number" min="0" class="campo pag" aria-label="Total de páginas"
                  [value]="l.paginas" (change)="store.atualizarLivro(l.id, { paginas: +tot.value })" />
              </p>
            }
            @case ('lido') {
              <app-estrelas [valor]="l.estrelas" (valorChange)="store.atualizarLivro(l.id, { estrelas: $event })" />
              @if (l.comentario) {
                <p class="comentario">{{ l.comentario }}</p>
              }
            }
            @default {
              <p class="muted">{{ l.paginas }} páginas</p>
            }
          }
          <div class="rodape">
            <select #st class="campo status" aria-label="Mudar status" [value]="l.status" (change)="store.atualizarLivro(l.id, { status: $any(st.value) })">
              @for (a of abas; track a) {
                <option [value]="a">{{ rotulo(a) }}</option>
              }
            </select>
            <app-menu-acoes [editavel]="false" [oque]="l.titulo" (apagar)="store.apagarLivro(l.id)" />
          </div>
        </div>
      </article>
    }
  `,
})
export class Livros {
  protected readonly store = inject(PersonaStore);
  protected readonly abas: StatusLivro[] = ['lendo', 'quero ler', 'lido'];
  protected readonly filtro = signal<StatusLivro>('lendo');
  protected readonly lista = computed(() => this.store.livros().filter((l) => l.status === this.filtro()));
  protected readonly semCapa = signal<ReadonlySet<number>>(new Set());

  protected readonly adicionando = signal(false);
  protected termo = '';
  protected statusNovo: StatusLivro = 'quero ler';
  protected readonly resultados = signal<LivroEncontrado[]>([]);
  protected readonly buscando = signal(false);
  protected readonly aviso = signal<string | null>(null);
  protected manual = { titulo: '', autor: '', paginas: null as number | null };

  protected rotulo(s: StatusLivro) {
    return s[0].toUpperCase() + s.slice(1);
  }
  protected contar(s: StatusLivro) {
    return this.store.livros().filter((l) => l.status === s).length;
  }
  protected marcarSemCapa(id: number) {
    this.semCapa.update((s) => new Set(s).add(id));
  }
  protected async buscar() {
    if (this.termo.trim().length < 2) return;
    this.buscando.set(true);
    this.aviso.set(null);
    try {
      const r = await this.store.buscarLivros(this.termo.trim());
      this.resultados.set(r);
      if (!r.length) this.aviso.set('Nenhum livro encontrado. Tente outro termo ou adicione à mão.');
    } catch {
      this.aviso.set('A busca não respondeu. Tente de novo ou adicione à mão.');
    } finally {
      this.buscando.set(false);
    }
  }
  private async criar(dados: { titulo: string; autor: string; paginas: number; capa: string }) {
    const livro = await this.store.adicionarLivro({ ...dados, status: this.statusNovo });
    if (livro) {
      this.filtro.set(this.statusNovo);
      this.adicionando.set(false);
      this.resultados.set([]);
      this.termo = '';
    }
  }
  protected adicionar(r: LivroEncontrado) {
    this.criar({ titulo: r.titulo, autor: r.autor, paginas: r.paginas, capa: r.capa });
  }
  protected adicionarManual() {
    if (!this.manual.titulo.trim()) return;
    this.criar({ titulo: this.manual.titulo.trim(), autor: this.manual.autor.trim(), paginas: this.manual.paginas ?? 0, capa: '' });
    this.manual = { titulo: '', autor: '', paginas: null };
  }
}
