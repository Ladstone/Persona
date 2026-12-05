import { Component, computed, inject, signal } from '@angular/core';
import { Filme, PersonaStore } from '../persona.store';
import { Apagar } from '../components/apagar';
import { Estrelas } from '../components/estrelas';
import { RegistroForm } from '../components/registro-form';

@Component({
  selector: 'app-filmes',
  imports: [Apagar, Estrelas, RegistroForm],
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
        <li class="folha filme">
          @if (editando() === f.id) {
            <app-registro-form tipo="filme" [data]="f.data" [registro]="f" (fechar)="editando.set(null)" />
          } @else {
            @if (f.poster) {
              <img class="poster" [src]="f.poster" [alt]="'Pôster de ' + f.titulo" />
            }
            <div class="info">
              <div class="linha">
                <h2>{{ f.titulo }} @if (f.ano) {<span class="muted ano">{{ f.ano }}</span>}</h2>
                <span class="muted quando">{{ quando(f.data) }}</span>
              </div>
              <app-estrelas [valor]="f.estrelas" (valorChange)="store.atualizarFilme(f.id, { estrelas: $event })" />
              @if (f.comentario) {
                <p class="comentario">{{ f.comentario }}</p>
              }
              <div class="acoes">
                <button class="acao" (click)="editar(f)">Editar</button>
                <app-apagar [oque]="f.titulo" (apagar)="store.apagarFilme(f.id)" />
              </div>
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
  protected readonly ordenados = computed(() => [...this.store.filmes()].sort((a, b) => b.data.localeCompare(a.data)));
  protected quando(d: string) {
    return new Date(d + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  protected editar(f: Filme) {
    this.registrando.set(false);
    this.editando.set(f.id);
  }
}
