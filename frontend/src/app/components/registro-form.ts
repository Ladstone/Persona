import { Component, OnInit, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CATEGORIAS, Compromisso, Filme, FilmeEncontrado, Leitura, PersonaStore, Sessao } from '../persona.store';
import { BuscaFilme } from './busca-filme';
import { Estrelas } from './estrelas';

export type TipoRegistro = 'leitura' | 'filme' | 'estudo' | 'compromisso';
export type Registro = Leitura | Filme | Sessao | Compromisso;

// Formulário para registrar (ou editar, se receber "registro") algo num dia.
@Component({
  selector: 'app-registro-form',
  imports: [FormsModule, Estrelas, BuscaFilme],
  host: { '[style.--cor]': 'cor()' },
  template: `
    <form (ngSubmit)="salvar()">
      @if (registro()) {
        <label class="linha"><span class="muted">Data</span><input [(ngModel)]="f.data" name="data" class="campo data" type="date" /></label>
      }
      @switch (tipo()) {
        @case ('filme') {
          @if (!registro()) {
            <app-busca-filme (escolhido)="escolherFilme($event)" />
          }
          <div class="filme-escolhido">
            @if (f.poster) {
              <img [src]="f.poster" alt="" />
            }
            <input [(ngModel)]="f.titulo" name="titulo" class="campo" placeholder="Título do filme" aria-label="Título do filme" />
          </div>
          <div class="linha"><span class="muted">Nota</span><app-estrelas [(valor)]="f.estrelas" /></div>
          <textarea [(ngModel)]="f.comentario" name="comentario" class="campo" rows="2" placeholder="O que achou? (opcional)" aria-label="Comentário"></textarea>
        }
        @case ('leitura') {
          @if (!registro()) {
            @if (livrosAbertos().length) {
              <select [(ngModel)]="f.livroId" name="livro" class="campo" aria-label="Livro">
                @for (l of livrosAbertos(); track l.id) {
                  <option [ngValue]="l.id">{{ l.titulo }}</option>
                }
              </select>
            } @else {
              <p class="muted">Nenhum livro em andamento. Adicione um na página Livros.</p>
            }
          }
          <input [(ngModel)]="f.paginas" name="paginas" class="campo" type="number" min="0" placeholder="Páginas lidas" aria-label="Páginas lidas" />
          @if (!registro()) {
            <label class="linha check">
              <input [(ngModel)]="f.terminou" name="terminou" type="checkbox" />
              Terminei o livro
            </label>
            @if (f.terminou) {
              <div class="linha"><span class="muted">Nota</span><app-estrelas [(valor)]="f.estrelas" /></div>
              <textarea [(ngModel)]="f.comentario" name="comentario" class="campo" rows="2" placeholder="O que achou? (opcional)" aria-label="Comentário"></textarea>
            }
          }
        }
        @case ('estudo') {
          <div class="duas">
            <select [(ngModel)]="f.materia" name="materia" class="campo" aria-label="Matéria">
              @for (m of store.materias(); track m) {
                <option [value]="m">{{ m }}</option>
              }
            </select>
            <label class="minutos">
              <input [(ngModel)]="f.minutos" name="minutos" class="campo" type="number" min="5" step="5" aria-label="Minutos" />
              <span class="muted">min</span>
            </label>
          </div>
          <input [(ngModel)]="f.nota" name="nota" class="campo" placeholder="O que estudou? (opcional)" aria-label="O que estudou" />
        }
        @case ('compromisso') {
          <input [(ngModel)]="f.titulo" name="titulo" class="campo" placeholder="Ex.: aniversário da Ana, entregar trabalho" aria-label="Lembrete" />
          <div class="duas">
            <input [(ngModel)]="f.hora" name="hora" class="campo" type="time" aria-label="Hora (opcional)" title="Hora (opcional)" />
            <input [(ngModel)]="f.local" name="local" class="campo" placeholder="Local (opcional)" aria-label="Local" />
          </div>
        }
      }
      <div class="acoes">
        <button type="button" class="btn" (click)="fechar.emit()">Cancelar</button>
        <button type="submit" class="btn btn-primario">{{ registro() ? 'Salvar alterações' : 'Salvar' }}</button>
      </div>
    </form>
  `,
  styles: `
    form {
      display: grid;
      gap: 0.5rem;
      padding: 0.85rem;
      margin-top: 0.75rem;
      border: 2px solid var(--tinta);
      border-left: 8px solid var(--cor);
      border-radius: 0;
      background: var(--superficie);
    }
    .linha { display: flex; align-items: center; gap: 0.6rem; }
    .data { width: auto; }
    .check { font-weight: 600; }
    .check input { width: 18px; height: 18px; accent-color: var(--tinta); }
    .duas { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
    .minutos { display: flex; align-items: center; gap: 0.4rem; }
    .filme-escolhido { display: flex; gap: 0.5rem; align-items: center; }
    .filme-escolhido img { width: 40px; height: 60px; object-fit: cover; border-radius: 0; }
    textarea { resize: vertical; }
    .acoes { display: flex; justify-content: flex-end; gap: 0.5rem; }
  `,
})
export class RegistroForm implements OnInit {
  protected readonly store = inject(PersonaStore);
  readonly tipo = input.required<TipoRegistro>();
  readonly data = input.required<string>();
  readonly registro = input<Registro | null>(null);
  readonly fechar = output<void>();

  protected readonly cor = computed(() => CATEGORIAS[this.tipo()].cor);
  protected readonly livrosAbertos = computed(() => this.store.livros().filter((l) => l.status !== 'lido'));

  protected f = {
    data: '',
    titulo: '',
    estrelas: 0,
    comentario: '',
    ano: null as number | null,
    poster: '',
    tmdb_id: null as number | null,
    livroId: null as number | null,
    paginas: null as number | null,
    terminou: false,
    materia: '',
    minutos: 30,
    nota: '',
    hora: '',
    local: '',
  };

  ngOnInit() {
    this.f.data = this.data();
    this.f.livroId = this.livrosAbertos()[0]?.id ?? null;
    this.f.materia = this.store.materias()[0] ?? '';
    const r = this.registro();
    if (r) Object.assign(this.f, r, 'livro_id' in r ? { livroId: r.livro_id } : {});
  }

  protected escolherFilme(e: FilmeEncontrado) {
    Object.assign(this.f, { titulo: e.titulo, ano: e.ano, poster: e.poster, tmdb_id: e.tmdb_id });
  }

  protected salvar() {
    const v = this.f;
    const id = this.registro()?.id;
    const data = id ? v.data : this.data();
    switch (this.tipo()) {
      case 'filme': {
        if (!v.titulo) return;
        const filme = { data, titulo: v.titulo, estrelas: v.estrelas, comentario: v.comentario, ano: v.ano, poster: v.poster, tmdb_id: v.tmdb_id };
        id ? this.store.atualizarFilme(id, filme) : this.store.registrarFilme(filme);
        break;
      }
      case 'leitura':
        if (id) this.store.editarLeitura(id, { data, paginas: v.paginas ?? 0 });
        else if (v.livroId) this.store.registrarLeitura({ data, livroId: v.livroId, paginas: v.paginas ?? 0, terminou: v.terminou, estrelas: v.estrelas, comentario: v.comentario });
        else return;
        break;
      case 'estudo': {
        if (!v.minutos || !v.materia) return;
        const sessao = { data, materia: v.materia, minutos: v.minutos, nota: v.nota };
        id ? this.store.editarEstudo(id, sessao) : this.store.registrarEstudo(sessao);
        break;
      }
      case 'compromisso': {
        if (!v.titulo) return; // hora é opcional: aniversário ou entrega valem o dia todo
        const c = { data, titulo: v.titulo, hora: v.hora, local: v.local };
        id ? this.store.editarCompromisso(id, c) : this.store.registrarCompromisso(c);
        break;
      }
    }
    this.fechar.emit();
  }
}
