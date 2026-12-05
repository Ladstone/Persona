import { Component, OnDestroy, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PersonaStore } from '../persona.store';
import { CheckItem } from '../components/check-item';
import { Apagar } from '../components/apagar';

@Component({
  selector: 'app-estudo',
  imports: [FormsModule, CheckItem, Apagar],
  styleUrl: './estudo.css',
  template: `
    <h1>Estudo</h1>

    <section class="folha cronometro">
      <label class="muted" for="materia">Estudando</label>
      <select id="materia" class="campo" [(ngModel)]="materiaAtiva" [disabled]="rodando()">
        @for (m of store.materias(); track m) {
          <option [value]="m">{{ m }}</option>
        }
      </select>
      <p class="tempo casual" aria-live="polite">{{ tempo() }}</p>
      @if (!rodando()) {
        <button class="btn btn-primario" (click)="iniciar()">Começar a estudar</button>
      } @else {
        <button class="btn" (click)="parar()">Parar e salvar</button>
      }
    </section>

    <section class="bloco">
      <div class="cab-bloco">
        <h2>Horas por matéria</h2>
        <form class="nova-materia" (ngSubmit)="adicionarMateria()">
          <input [(ngModel)]="novaMateria" name="materia" class="campo" placeholder="Nova matéria" aria-label="Nova matéria" />
          <button class="btn" type="submit">Adicionar</button>
        </form>
      </div>
      <ul class="barras">
        @for (m of store.minutosPorMateria(); track m.nome) {
          <li>
            <span class="nome">{{ m.nome }}</span>
            <span class="barra"><span [style.width.%]="(m.minutos / maxMin()) * 100"></span></span>
            <span class="casual valor">{{ horas(m.minutos) }}</span>
          </li>
        }
      </ul>
    </section>

    <section class="folha bloco">
      <h2>O que falta fazer</h2>
      <ul class="lista">
        @for (t of store.tarefasEstudo(); track t.id) {
          <li app-check-item [titulo]="t.titulo" [feito]="t.feito" [detalhe]="t.materia" (alternar)="store.alternarTarefa(t.id)">
            <app-apagar [oque]="t.titulo" (apagar)="store.apagarTarefa(t.id)" />
          </li>
        }
      </ul>
      <form class="nova" (ngSubmit)="adicionarTarefa()">
        <input [(ngModel)]="novaTarefa" name="nova" class="campo" [placeholder]="'Nova tarefa de ' + materiaAtiva()" aria-label="Nova tarefa" />
        <button class="btn" type="submit">Adicionar</button>
      </form>
    </section>
  `,
})
export class Estudo implements OnDestroy {
  protected readonly store = inject(PersonaStore);
  protected readonly materiaAtiva = linkedSignal(() => this.store.materias()[0] ?? '');
  protected novaTarefa = '';
  protected novaMateria = '';

  protected readonly segundos = signal(0);
  protected readonly rodando = signal(false);
  private relogio?: ReturnType<typeof setInterval>;

  protected readonly tempo = computed(() => {
    const m = String(Math.floor(this.segundos() / 60)).padStart(2, '0');
    const s = String(this.segundos() % 60).padStart(2, '0');
    return `${m}:${s}`;
  });
  protected readonly maxMin = computed(() => Math.max(1, ...this.store.minutosPorMateria().map((m) => m.minutos)));

  protected iniciar() {
    this.rodando.set(true);
    this.relogio = setInterval(() => this.segundos.update((s) => s + 1), 1000);
  }
  protected parar() {
    clearInterval(this.relogio);
    this.rodando.set(false);
    const minutos = Math.max(1, Math.round(this.segundos() / 60));
    this.store.registrarEstudo({ data: this.store.hoje, materia: this.materiaAtiva(), minutos, nota: '' });
    this.segundos.set(0);
  }
  ngOnDestroy() {
    clearInterval(this.relogio);
  }

  protected horas(min: number) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
  }
  protected async adicionarMateria() {
    if (!this.novaMateria.trim()) return;
    const m = await this.store.adicionarMateria(this.novaMateria.trim());
    if (m) this.materiaAtiva.set(m);
    this.novaMateria = '';
  }
  protected adicionarTarefa() {
    if (!this.novaTarefa) return;
    this.store.adicionarTarefa(this.materiaAtiva(), this.novaTarefa);
    this.novaTarefa = '';
  }
}
