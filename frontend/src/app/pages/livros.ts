import { Component, computed, inject, signal } from '@angular/core';
import { Livro, PersonaStore } from '../persona.store';
import { MenuAcoes } from '../components/menu-acoes';
import { Estrelas } from '../components/estrelas';
import { RegistroForm } from '../components/registro-form';

// Livros lidos: cada um é um registro com a data em que terminou, como os filmes.
@Component({
  selector: 'app-livros',
  imports: [MenuAcoes, Estrelas, RegistroForm],
  styleUrl: './livros.css',
  template: `
    <div class="cab">
      <h1>Livros</h1>
      <button class="btn" [class.btn-primario]="!adicionando()" (click)="adicionando.set(!adicionando()); editando.set(null)">
        {{ adicionando() ? 'Fechar' : 'Adicionar livro' }}
      </button>
    </div>
    @if (adicionando()) {
      <p class="muted aviso">O livro entra no calendário no dia de hoje. Para outro dia, adicione pelo calendário.</p>
      <app-registro-form tipo="leitura" [data]="store.hoje" (fechar)="adicionando.set(false)" />
    }

    <ul class="livros">
      @for (l of ordenados(); track l.id) {
        <li class="livro">
          @if (editando() === l.id) {
            <app-registro-form tipo="leitura" [data]="l.data" [registro]="l" (fechar)="editando.set(null)" />
          } @else {
            @if (l.capa && !semCapa().has(l.id)) {
              <img class="capa" [src]="l.capa" [alt]="'Capa de ' + l.titulo" (error)="marcarSemCapa(l.id)" />
            } @else {
              <div class="capa capa-falsa casual">{{ l.titulo }}</div>
            }
            <div class="info">
              <div class="linha">
                <h2>{{ l.titulo }}</h2>
                <app-menu-acoes [oque]="l.titulo" (editar)="editar(l)" (apagar)="store.apagarLivro(l.id)" />
              </div>
              <p class="muted">
                @if (l.autor) {{{ l.autor }} · }lido em {{ quando(l.data) }}
              </p>
              <app-estrelas [valor]="l.estrelas" (valorChange)="store.atualizarLivro(l.id, { estrelas: $event })" />
              @if (l.comentario) {
                <p class="comentario">{{ l.comentario }}</p>
              }
            </div>
          }
        </li>
      } @empty {
        <p class="muted">Nenhum livro ainda. Use “Adicionar livro”.</p>
      }
    </ul>
  `,
})
export class Livros {
  protected readonly store = inject(PersonaStore);
  protected readonly adicionando = signal(false);
  protected readonly editando = signal<number | null>(null);
  protected readonly ordenados = computed(() => [...this.store.livros()].sort((a, b) => b.data.localeCompare(a.data)));
  // capas que não carregaram mostram o título no lugar
  protected readonly semCapa = signal<ReadonlySet<number>>(new Set());
  protected marcarSemCapa(id: number) {
    this.semCapa.update((s) => new Set(s).add(id));
  }
  protected quando(d: string) {
    return new Date(d + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  protected editar(l: Livro) {
    this.adicionando.set(false);
    this.editando.set(l.id);
  }
}
