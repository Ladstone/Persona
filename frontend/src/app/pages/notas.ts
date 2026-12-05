import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Nota, PersonaStore } from '../persona.store';
import { Apagar } from '../components/apagar';

@Component({
  selector: 'app-notas',
  imports: [FormsModule, Apagar],
  styleUrl: './notas.css',
  template: `
    <div class="cab">
      <h1>Notas</h1>
      @if (!form()) {
        <button class="btn btn-primario" (click)="abrir()">Nova nota</button>
      }
    </div>

    @if (form(); as f) {
      <form class="folha form" (ngSubmit)="salvar()">
        <input [(ngModel)]="f.titulo" name="titulo" class="campo" placeholder="Título" aria-label="Título" />
        <textarea [(ngModel)]="f.conteudo" name="conteudo" class="campo" rows="5" placeholder="Escreva aqui" aria-label="Conteúdo"></textarea>
        <input [(ngModel)]="f.tags" name="tags" class="campo" placeholder="Tags, separadas por vírgula" aria-label="Tags" />
        <div class="acoes-form">
          <button type="button" class="btn" (click)="form.set(null)">Cancelar</button>
          <button type="submit" class="btn btn-primario">{{ f.id ? 'Salvar alterações' : 'Salvar nota' }}</button>
        </div>
      </form>
    }

    <input #b class="campo" placeholder="Buscar nas notas" aria-label="Buscar nas notas" (input)="busca.set(b.value)" />
    <div class="tags">
      @for (t of tags(); track t) {
        <button class="tag" [class.ativa]="tagAtiva() === t" [attr.aria-pressed]="tagAtiva() === t" (click)="tagAtiva.set(tagAtiva() === t ? null : t)">
          #{{ t }}
        </button>
      }
    </div>

    @for (n of filtradas(); track n.id) {
      <article class="folha nota">
        <h2>{{ n.titulo }}</h2>
        <p class="texto">{{ n.conteudo }}</p>
        <div class="rodape">
          <span>
            @for (t of n.tags; track t) {
              <span class="muted">#{{ t }} </span>
            }
          </span>
          <span class="acoes">
            <button class="acao" (click)="abrir(n)">Editar</button>
            <app-apagar [oque]="n.titulo" (apagar)="store.apagarNota(n.id)" />
          </span>
        </div>
      </article>
    } @empty {
      <p class="muted">Nenhuma nota encontrada.</p>
    }
  `,
})
export class Notas {
  protected readonly store = inject(PersonaStore);
  protected readonly tagAtiva = signal<string | null>(null);
  protected readonly busca = signal('');
  protected readonly form = signal<{ id?: number; titulo: string; conteudo: string; tags: string } | null>(null);
  protected readonly tags = computed(() => [...new Set(this.store.notas().flatMap((n) => n.tags))].sort());
  protected readonly filtradas = computed(() =>
    [...this.store.notas()]
      .sort((a, b) => b.data.localeCompare(a.data))
      .filter(
        (n) =>
          (!this.tagAtiva() || n.tags.includes(this.tagAtiva()!)) &&
          (n.titulo + n.conteudo).toLowerCase().includes(this.busca().toLowerCase()),
      ),
  );
  protected abrir(n?: Nota) {
    this.form.set(n ? { id: n.id, titulo: n.titulo, conteudo: n.conteudo, tags: n.tags.join(', ') } : { titulo: '', conteudo: '', tags: '' });
  }
  protected async salvar() {
    const f = this.form();
    if (!f || !f.titulo.trim()) return;
    const tags = f.tags.split(',').map((t) => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean);
    await this.store.salvarNota({ id: f.id, titulo: f.titulo.trim(), conteudo: f.conteudo, tags });
    this.form.set(null);
  }
}
