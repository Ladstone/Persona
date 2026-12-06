import { Component, OnInit, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AlbumEncontrado, CATEGORIAS, Compromisso, Filme, FilmeEncontrado, Livro, LivroEncontrado, PersonaStore, Sessao } from '../persona.store';
import { BuscaAlbum } from './busca-album';
import { BuscaFilme } from './busca-filme';
import { BuscaLivro } from './busca-livro';
import { Estrelas } from './estrelas';

export type TipoRegistro = 'leitura' | 'filme' | 'album' | 'estudo' | 'compromisso';
export type Registro = Livro | Filme | Sessao | Compromisso;

// Formulário para registrar (ou editar, se receber "registro") algo num dia.
@Component({
  selector: 'app-registro-form',
  imports: [FormsModule, Estrelas, BuscaAlbum, BuscaFilme, BuscaLivro],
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
            <app-busca-livro (escolhido)="escolherLivro($event)" />
          }
          <div class="filme-escolhido">
            @if (f.capa) {
              <img [src]="f.capa" alt="" />
            }
            <div class="duas cresce">
              <input [(ngModel)]="f.titulo" name="titulo" class="campo" placeholder="Título do livro" aria-label="Título do livro" />
              <input [(ngModel)]="f.autor" name="autor" class="campo" placeholder="Autor (opcional)" aria-label="Autor" />
            </div>
          </div>
          <div class="linha"><span class="muted">Nota</span><app-estrelas [(valor)]="f.estrelas" /></div>
          <textarea [(ngModel)]="f.comentario" name="comentario" class="campo" rows="2" placeholder="O que achou? (opcional)" aria-label="Comentário"></textarea>
        }
        @case ('album') {
          <!-- só para registrar: depois, o álbum é editado na página dele, com as observações das músicas -->
          <app-busca-album (escolhido)="escolherAlbum($event)" />
          <div class="filme-escolhido">
            @if (f.capa) {
              <img class="quadrada" [src]="f.capa" alt="" />
            }
            <div class="empilhados cresce">
              <input [ngModel]="f.titulo" (ngModelChange)="mudarAlbum('titulo', $event)" name="titulo" class="campo" placeholder="Título do álbum" aria-label="Título do álbum" />
              <input [ngModel]="f.artista" (ngModelChange)="mudarAlbum('artista', $event)" name="artista" class="campo" placeholder="Artista" aria-label="Artista" />
            </div>
          </div>
          <div class="linha"><span class="muted">Nota</span><app-estrelas [(valor)]="f.estrelas" /></div>
          <textarea [(ngModel)]="f.comentario" name="comentario" class="campo" rows="2" placeholder="O que achou? (opcional)" aria-label="Comentário"></textarea>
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
          <label class="linha check">
            <input [(ngModel)]="f.anual" name="anual" type="checkbox" />
            Repetir todo ano
          </label>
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
    .empilhados { display: grid; gap: 0.5rem; }
    .minutos { display: flex; align-items: center; gap: 0.4rem; }
    .filme-escolhido { display: flex; gap: 0.5rem; align-items: center; }
    .cresce { flex: 1; }
    .filme-escolhido img { width: 40px; height: 60px; object-fit: cover; border-radius: 0; }
    .filme-escolhido .quadrada { width: 96px; height: 96px; border: 2px solid var(--tinta); }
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

  protected f = {
    data: '',
    titulo: '',
    estrelas: 0,
    comentario: '',
    ano: null as number | null,
    poster: '',
    tmdb_id: null as number | null,
    artista: '',
    deezer_id: null as number | null,
    autor: '',
    capa: '',
    materia: '',
    minutos: 30,
    nota: '',
    hora: '',
    local: '',
    anual: false,
  };

  ngOnInit() {
    this.f.data = this.data();
    this.f.materia = this.store.materias()[0] ?? '';
    const r = this.registro();
    if (r) Object.assign(this.f, r);
  }

  protected escolherFilme(e: FilmeEncontrado) {
    Object.assign(this.f, { titulo: e.titulo, ano: e.ano, poster: e.poster, tmdb_id: e.tmdb_id });
  }

  protected escolherLivro(l: LivroEncontrado) {
    Object.assign(this.f, { titulo: l.titulo, autor: l.autor, ano: l.ano, capa: l.capa });
  }

  protected escolherAlbum(a: AlbumEncontrado) {
    Object.assign(this.f, { titulo: a.titulo, artista: a.artista, capa: a.capa, deezer_id: a.deezer_id });
  }
  // mudou o nome à mão: já não é o álbum escolhido na busca, e o backend procura a capa do novo
  protected mudarAlbum(campo: 'titulo' | 'artista', valor: string) {
    Object.assign(this.f, { [campo]: valor, capa: '', deezer_id: null });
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
      case 'leitura': {
        if (!v.titulo) return;
        const antes = this.registro() as Livro | null;
        // trocou o título sem escolher outra capa: deixa o backend achar a capa do livro novo
        const capa = antes && v.titulo !== antes.titulo && v.capa === antes.capa ? '' : v.capa;
        const livro = { data, titulo: v.titulo, autor: v.autor, ano: v.ano, estrelas: v.estrelas, comentario: v.comentario, capa };
        id ? this.store.atualizarLivro(id, livro) : this.store.registrarLivro(livro);
        break;
      }
      case 'album': {
        if (!v.titulo.trim()) return;
        this.store.registrarAlbum({
          data,
          titulo: v.titulo.trim(),
          artista: v.artista.trim(),
          capa: v.capa,
          deezer_id: v.deezer_id,
          estrelas: v.estrelas,
          comentario: v.comentario,
        });
        break;
      }
      case 'estudo': {
        if (!v.minutos || !v.materia) return;
        const sessao = { data, materia: v.materia, minutos: v.minutos, nota: v.nota };
        id ? this.store.editarEstudo(id, sessao) : this.store.registrarEstudo(sessao);
        break;
      }
      case 'compromisso': {
        if (!v.titulo) return; // hora é opcional: aniversário ou entrega valem o dia todo
        const c = { data, titulo: v.titulo, hora: v.hora, local: v.local, anual: v.anual };
        id ? this.store.editarCompromisso(id, c) : this.store.registrarCompromisso(c);
        break;
      }
    }
    this.fechar.emit();
  }
}
