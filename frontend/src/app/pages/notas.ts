import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Bloco, Nota, PersonaStore, blocosDaNota } from '../persona.store';
import { Desenho } from '../components/desenho';
import { MenuAcoes } from '../components/menu-acoes';

type Filtro = 'todas' | 'fotos' | 'desenhos' | 'texto';

// Mural de notas: a primeira foto ou desenho de cada nota aparece no cartão.
@Component({
  selector: 'app-notas',
  imports: [RouterLink, Desenho, MenuAcoes],
  styleUrl: './notas.css',
  template: `
    <div class="cab">
      <h1>Notas</h1>
      <div class="novas">
        <a class="btn" routerLink="/notas/nova" [queryParams]="{ desenho: 1 }">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" /></svg>
          Nova nota desenhada
        </a>
        <a class="btn" routerLink="/notas/nova" [queryParams]="{ checklist: 1 }">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6l2 2 3-3M4 13l2 2 3-3M12 7h8M12 14h8M12 20h8M5 20h2" /></svg>
          Nova checklist
        </a>
        <a class="btn btn-primario" routerLink="/notas/nova">Nova nota</a>
      </div>
    </div>

    <div class="filtros">
      <input #b class="campo busca" placeholder="Buscar nas notas" aria-label="Buscar nas notas" (input)="busca.set(b.value)" />
      <div class="tipos" role="group" aria-label="Mostrar">
        @for (f of filtros; track f.id) {
          <button type="button" [class.ativo]="filtro() === f.id" [attr.aria-pressed]="filtro() === f.id" (click)="filtro.set(f.id)">{{ f.nome }}</button>
        }
      </div>
    </div>
    @if (tags().length) {
      <div class="tags">
        @for (t of tags(); track t) {
          <button class="tag" [class.ativa]="tagAtiva() === t" [attr.aria-pressed]="tagAtiva() === t" (click)="tagAtiva.set(tagAtiva() === t ? null : t)">
            {{ t }}
          </button>
        }
      </div>
    }

    <div class="mural">
      @for (n of filtradas(); track n.nota.id) {
        <article class="cartao">
          <a class="abrir" [routerLink]="['/notas', n.nota.id]">
            @if (n.capa; as c) {
              @if (c.tipo === 'imagem') {
                <app-desenho class="capa" [tracos]="c.tracos" [fundo]="c.imagem" [largura]="1000" [altura]="alturaFoto(c.proporcao)" [rotulo]="c.legenda || 'Imagem da nota'" />
              } @else if (c.tipo === 'desenho') {
                <app-desenho class="capa" [tracos]="c.tracos" [altura]="c.altura ?? 400" [malha]="c.malha ?? 'pontos'" rotulo="Desenho da nota" />
              }
            }
            <span class="corpo">
              <strong class="titulo">{{ n.nota.titulo }}</strong>
              @if (n.nota.conteudo) {
                <span class="resumo">{{ n.nota.conteudo }}</span>
              }
            </span>
          </a>
          <div class="rodape">
            <span class="tags-nota">
              @for (t of n.nota.tags; track t) {
                <span class="etiqueta">{{ t }}</span>
              }
            </span>
            <span class="data muted">{{ n.data }}</span>
            <app-menu-acoes [oque]="n.nota.titulo" (editar)="abrir(n.nota)" (apagar)="store.apagarNota(n.nota.id)" />
          </div>
        </article>
      } @empty {
        <p class="muted">Nenhuma nota encontrada.</p>
      }
    </div>
  `,
})
export class Notas {
  protected readonly store = inject(PersonaStore);
  private readonly router = inject(Router);
  protected readonly filtros: { id: Filtro; nome: string }[] = [
    { id: 'todas', nome: 'Todas' },
    { id: 'fotos', nome: 'Com foto' },
    { id: 'desenhos', nome: 'Com desenho' },
    { id: 'texto', nome: 'Só texto' },
  ];
  protected readonly filtro = signal<Filtro>('todas');
  protected readonly tagAtiva = signal<string | null>(null);
  protected readonly busca = signal('');
  protected readonly tags = computed(() => [...new Set(this.store.notas().flatMap((n) => n.tags))].sort());

  protected readonly filtradas = computed(() => {
    const q = this.busca().toLowerCase();
    return [...this.store.notas()]
      .sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id)
      .map((nota) => {
        const blocos = blocosDaNota(nota);
        const temFoto = blocos.some((b) => b.tipo === 'imagem');
        const temDesenho = blocos.some((b) => b.tipo === 'desenho' && b.tracos.length);
        const capa = blocos.find((b) => b.tipo === 'imagem' || (b.tipo === 'desenho' && b.tracos.length)) as Bloco | undefined;
        const [, m, d] = nota.data.split('-');
        return { nota, capa, temFoto, temDesenho, data: `${d}/${m}` };
      })
      .filter(
        (n) =>
          (!this.tagAtiva() || n.nota.tags.includes(this.tagAtiva()!)) &&
          (n.nota.titulo + ' ' + n.nota.conteudo).toLowerCase().includes(q) &&
          (this.filtro() === 'todas' ||
            (this.filtro() === 'fotos' && n.temFoto) ||
            (this.filtro() === 'desenhos' && n.temDesenho) ||
            (this.filtro() === 'texto' && !n.temFoto && !n.temDesenho)),
      );
  });

  protected alturaFoto(proporcao: number) {
    return Math.round(1000 * proporcao);
  }
  protected abrir(n: Nota) {
    this.router.navigate(['/notas', n.id]);
  }
}
