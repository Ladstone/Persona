import { Component, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Meta, PersonaStore } from '../persona.store';
import { Apagar } from '../components/apagar';
import { Progresso } from '../components/progresso';

@Component({
  selector: 'app-metas',
  imports: [FormsModule, NgTemplateOutlet, Apagar, Progresso],
  styleUrl: './metas.css',
  template: `
    <div class="cab">
      <h1>Metas</h1>
      @if (!form()) {
        <button class="btn btn-primario" (click)="abrir()">Nova meta</button>
      }
    </div>

    @if (form() && !form()!.id) {
      <ng-container *ngTemplateOutlet="formMeta" />
    }

    @for (m of store.metas(); track m.id) {
      @if (form()?.id === m.id) {
        <ng-container *ngTemplateOutlet="formMeta" />
      } @else {
        <section class="folha meta">
          <div class="linha">
            <h2>{{ m.titulo }}</h2>
            <p class="casual num"><strong>{{ fmt(m.atual) }}</strong> / {{ fmt(m.alvo) }}</p>
          </div>
          <app-progresso [atual]="m.atual" [alvo]="m.alvo" />
          <div class="ajuste">
            <span class="acoes">
              <button class="acao" (click)="abrir(m)">Editar</button>
              <app-apagar [oque]="m.titulo" (apagar)="store.apagarMeta(m.id)" />
            </span>
            <span class="botoes">
              <button class="btn" [attr.aria-label]="'Diminuir ' + m.titulo" (click)="store.ajustarMeta(m.id, -1)">−1</button>
              <button class="btn" [attr.aria-label]="'Aumentar ' + m.titulo" (click)="store.ajustarMeta(m.id, 1)">+1</button>
            </span>
          </div>
        </section>
      }
    } @empty {
      @if (!form()) {
        <p class="muted">Nenhuma meta ainda. Crie uma com “Nova meta”.</p>
      }
    }

    <ng-template #formMeta>
      @if (form(); as f) {
        <form class="folha form" (ngSubmit)="salvar()">
          <input [(ngModel)]="f.titulo" name="titulo" class="campo" placeholder="Ex.: Ler 20 livros em 2027" aria-label="Meta" />
          <div class="duas">
            <label><span class="muted">Progresso atual</span><input [(ngModel)]="f.atual" name="atual" class="campo" type="number" min="0" /></label>
            <label><span class="muted">Alvo</span><input [(ngModel)]="f.alvo" name="alvo" class="campo" type="number" min="1" /></label>
          </div>
          <div class="acoes-form">
            <button type="button" class="btn" (click)="form.set(null)">Cancelar</button>
            <button type="submit" class="btn btn-primario">{{ f.id ? 'Salvar alterações' : 'Criar meta' }}</button>
          </div>
        </form>
      }
    </ng-template>
  `,
})
export class Metas {
  protected readonly store = inject(PersonaStore);
  protected readonly form = signal<{ id?: number; titulo: string; atual: number; alvo: number | null } | null>(null);
  protected fmt(n: number) {
    return n.toLocaleString('pt-BR');
  }
  protected abrir(m?: Meta) {
    this.form.set(m ? { id: m.id, titulo: m.titulo, atual: m.atual, alvo: m.alvo } : { titulo: '', atual: 0, alvo: null });
  }
  protected async salvar() {
    const f = this.form();
    if (!f || !f.titulo.trim() || !f.alvo || f.alvo <= 0) return;
    await this.store.salvarMeta({ id: f.id, titulo: f.titulo.trim(), atual: f.atual ?? 0, alvo: f.alvo });
    this.form.set(null);
  }
}
