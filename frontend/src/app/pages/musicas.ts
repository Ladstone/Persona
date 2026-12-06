import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AlbumEncontrado, PersonaStore } from '../persona.store';
import { BuscaAlbum } from '../components/busca-album';
import { Estrelas } from '../components/estrelas';

// Álbuns escutados, do mais recente para o mais antigo. Cada capa abre a página do álbum.
@Component({
  selector: 'app-musicas',
  imports: [RouterLink, BuscaAlbum, Estrelas],
  styleUrl: './musicas.css',
  template: `
    <div class="cab">
      <h1>Músicas</h1>
      <button class="btn" [class.btn-primario]="!buscando()" [attr.aria-expanded]="buscando()" (click)="buscando.set(!buscando())">
        {{ buscando() ? 'Fechar' : 'Registrar álbum' }}
      </button>
    </div>

    @if (buscando()) {
      <section class="folha busca" aria-label="Registrar álbum">
        @if (registrando(); as nome) {
          <p role="status">Registrando {{ nome }}…</p>
        } @else {
          <app-busca-album [focar]="true" [comManual]="true" (escolhido)="escolher($event)" (manual)="registrar({ titulo: $event })" />
        }
      </section>
    }

    <ul class="albuns">
      @for (a of ordenados(); track a.id) {
        <li>
          <a [routerLink]="['/musicas', a.id]">
            @if (a.capa && !semCapa().has(a.id)) {
              <img class="capa" [src]="a.capa" [alt]="'Capa de ' + a.titulo" loading="lazy" (error)="marcarSemCapa(a.id)" />
            } @else {
              <span class="capa capa-falsa" aria-hidden="true">{{ a.titulo }}</span>
            }
            <strong class="titulo">{{ a.titulo }}</strong>
            <span class="muted artista">{{ a.artista }}</span>
          </a>
          <div class="pe">
            <app-estrelas [valor]="a.estrelas" (valorChange)="store.atualizarAlbum(a.id, { estrelas: $event })" />
            <span class="muted quando">{{ quando(a.data) }}</span>
          </div>
        </li>
      } @empty {
        @if (!store.carregando()) {
          <li class="muted vazio">Nenhum álbum registrado ainda.</li>
        }
      }
    </ul>
  `,
})
export class Musicas {
  protected readonly store = inject(PersonaStore);
  private readonly router = inject(Router);
  protected readonly buscando = signal(false);
  protected readonly registrando = signal<string | null>(null);

  protected readonly semCapa = signal<ReadonlySet<number>>(new Set());
  protected marcarSemCapa(id: number) {
    this.semCapa.update((s) => new Set(s).add(id));
  }
  protected readonly ordenados = computed(() => [...this.store.albuns()].sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id));
  protected quando(d: string) {
    const outroAno = d.slice(0, 4) !== this.store.hoje.slice(0, 4);
    return new Date(d + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: outroAno ? 'numeric' : undefined });
  }

  protected escolher(a: AlbumEncontrado) {
    // já está na lista: abre em vez de registrar de novo
    const antes = this.store.albuns().find((x) => x.deezer_id === a.deezer_id);
    if (antes) this.router.navigate(['/musicas', antes.id]);
    else this.registrar(a);
  }
  protected async registrar(a: Partial<AlbumEncontrado> & { titulo: string }) {
    this.registrando.set(a.titulo);
    const album = await this.store.registrarAlbum({
      data: this.store.hoje,
      titulo: a.titulo,
      artista: a.artista ?? '',
      capa: a.capa ?? '',
      deezer_id: a.deezer_id ?? null,
      estrelas: 0,
      comentario: '',
    });
    this.registrando.set(null);
    if (album) this.router.navigate(['/musicas', album.id]);
  }
}
