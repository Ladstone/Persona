import { Component, computed, inject, signal } from '@angular/core';
import { Filme, PersonaStore } from '../persona.store';
import { MenuAcoes } from '../components/menu-acoes';
import { Estrelas } from '../components/estrelas';
import { RegistroForm } from '../components/registro-form';

@Component({
  selector: 'app-filmes',
  imports: [MenuAcoes, Estrelas, RegistroForm],
  styleUrl: './filmes.css',
  template: `
    <div class="cab">
      <h1>Filmes</h1>
      <button class="btn" [class.btn-primario]="!registrando()" (click)="registrando.set(!registrando()); editando.set(null)">
        {{ registrando() ? 'Fechar' : 'Registrar filme' }}
      </button>
    </div>
    @if (registrando()) {
      <p class="muted aviso">O filme entra no calendário no dia de hoje. Para outro dia, registre pelo calendário.</p>
      <app-registro-form tipo="filme" [data]="store.hoje" (fechar)="registrando.set(false)" />
    }

    <ul class="filmes">
      @for (f of ordenados(); track f.id) {
        <li class="filme">
          @if (editando() === f.id) {
            <app-registro-form tipo="filme" [data]="f.data" [registro]="f" (fechar)="editando.set(null)" />
          } @else {
            @if (f.poster && !semCapa().has(f.id)) {
              <img class="capa" [src]="f.poster" [alt]="'Pôster de ' + f.titulo" (error)="marcarSemCapa(f.id)" />
            } @else {
              <div class="capa capa-falsa casual">{{ f.titulo }}</div>
            }
            <div class="info">
              <div class="linha">
                <h2>{{ f.titulo }}</h2>
                <app-menu-acoes [oque]="f.titulo" (editar)="editar(f)" (apagar)="store.apagarFilme(f.id)" />
              </div>
              <p class="muted">
                @if (f.ano) {{{ f.ano }} · }visto em {{ quando(f.data) }}
              </p>
              <app-estrelas [valor]="f.estrelas" (valorChange)="store.atualizarFilme(f.id, { estrelas: $event })" />
              @if (f.comentario) {
                <p class="comentario">{{ f.comentario }}</p>
              }
            </div>
          }
        </li>
      } @empty {
        <p class="muted">Nenhum filme registrado ainda.</p>
      }
    </ul>
  `,
})
export class Filmes {
  protected readonly store = inject(PersonaStore);
  protected readonly registrando = signal(false);
  protected readonly editando = signal<number | null>(null);
  // pôsteres que não carregaram mostram o título no lugar, como nos livros
  protected readonly semCapa = signal<ReadonlySet<number>>(new Set());
  protected marcarSemCapa(id: number) {
    this.semCapa.update((s) => new Set(s).add(id));
  }
  protected readonly ordenados = computed(() => [...this.store.filmes()].sort((a, b) => b.data.localeCompare(a.data)));
  protected quando(d: string) {
    return new Date(d + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  protected editar(f: Filme) {
    this.registrando.set(false);
    this.editando.set(f.id);
  }
}
