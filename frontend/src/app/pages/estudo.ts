import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PersonaStore, Sessao, iso } from '../persona.store';
import { CheckItem } from '../components/check-item';
import { MenuAcoes } from '../components/menu-acoes';

type Periodo = 'dia' | 'mes';

// Relatório do que foi estudado no dia ou no mês. O registro em si é feito no calendário.
@Component({
  selector: 'app-estudo',
  imports: [FormsModule, RouterLink, CheckItem, MenuAcoes],
  styleUrl: './estudo.css',
  template: `
    <div class="topo">
      <h1>Estudo</h1>
      <div class="abas" role="tablist" aria-label="Período do relatório">
        <button role="tab" [attr.aria-selected]="periodo() === 'dia'" [class.ativa]="periodo() === 'dia'" (click)="periodo.set('dia')">Dia</button>
        <button role="tab" [attr.aria-selected]="periodo() === 'mes'" [class.ativa]="periodo() === 'mes'" (click)="periodo.set('mes')">Mês</button>
      </div>
    </div>

    <div class="navegar">
      <button class="seta" [attr.aria-label]="periodo() === 'dia' ? 'Dia anterior' : 'Mês anterior'" (click)="mover(-1)">‹</button>
      <h2 class="titulo-periodo">{{ titulo() }}</h2>
      <button class="seta" [attr.aria-label]="periodo() === 'dia' ? 'Próximo dia' : 'Próximo mês'" (click)="mover(1)">›</button>
      @if (!ehAtual()) {
        <button class="btn btn-hoje" (click)="data.set(store.hoje)">{{ periodo() === 'dia' ? 'Hoje' : 'Este mês' }}</button>
      }
    </div>

    <section class="resumo" aria-label="Resumo">
      <div class="numero destaque">
        <span class="valor">{{ horas(total()) }}</span>
        <span>estudadas</span>
      </div>
      <div class="numero">
        <span class="valor">{{ sessoes().length }}</span>
        <span>{{ sessoes().length === 1 ? 'sessão' : 'sessões' }}</span>
      </div>
      @if (periodo() === 'mes') {
        <div class="numero">
          <span class="valor">{{ dias().length }}</span>
          <span>{{ dias().length === 1 ? 'dia com estudo' : 'dias com estudo' }}</span>
        </div>
      } @else {
        <div class="numero">
          <span class="valor">{{ porMateria().length }}</span>
          <span>{{ porMateria().length === 1 ? 'matéria' : 'matérias' }}</span>
        </div>
      }
    </section>

    @if (!sessoes().length) {
      <section class="folha vazio">
        <p>Nenhum estudo registrado {{ periodo() === 'dia' ? 'neste dia' : 'neste mês' }}.</p>
        <p class="muted">Para registrar, abra o dia no <a routerLink="/">calendário</a> e toque em "+ Estudo".</p>
      </section>
    } @else {
      <section class="folha bloco">
        <h2>Por matéria</h2>
        <ul class="barras">
          @for (m of porMateria(); track m.nome) {
            <li>
              <span class="nome">{{ m.nome }}</span>
              <span class="barra" aria-hidden="true"><span [style.width.%]="(m.minutos / maxMateria()) * 100"></span></span>
              <span class="valor-barra">{{ horas(m.minutos) }}</span>
            </li>
          }
        </ul>
      </section>

      <section class="folha bloco">
        <h2>{{ periodo() === 'dia' ? 'O que estudei' : 'Dia a dia' }}</h2>
        @for (d of dias(); track d.data) {
          <div class="dia">
            @if (periodo() === 'mes') {
              <h3 class="cab-dia">
                <span class="data-dia">{{ nomeDia(d.data) }}</span>
                <span class="total-dia">{{ horas(d.minutos) }}</span>
              </h3>
            }
            <ul class="sessoes">
              @for (s of d.sessoes; track s.id) {
                <li>
                  <div class="sessao">
                    <span class="materia">{{ s.materia }}</span>
                    <span class="min">{{ horas(s.minutos) }}</span>
                  </div>
                  @if (s.nota) {
                    <p class="nota">{{ s.nota }}</p>
                  }
                  <app-menu-acoes [editavel]="false" [oque]="s.materia + ' de ' + nomeDia(s.data)" (apagar)="store.apagarEstudo(s.id)" />
                </li>
              }
            </ul>
          </div>
        }
      </section>
    }

    <section class="folha bloco">
      <h2>O que falta fazer</h2>
      <ul class="lista">
        @for (t of store.tarefasEstudo(); track t.id) {
          <li app-check-item [titulo]="t.titulo" [feito]="t.feito" [detalhe]="t.materia" (alternar)="store.alternarTarefa(t.id)">
            <app-menu-acoes [editavel]="false" [oque]="t.titulo" (apagar)="store.apagarTarefa(t.id)" />
          </li>
        } @empty {
          <li class="muted vazio-lista">Nenhuma tarefa por enquanto.</li>
        }
      </ul>
      <form class="nova" (ngSubmit)="adicionarTarefa()">
        <select class="campo" [(ngModel)]="materiaTarefa" name="materia" aria-label="Matéria da tarefa">
          @for (m of store.materias(); track m) {
            <option [value]="m">{{ m }}</option>
          }
        </select>
        <input [(ngModel)]="novaTarefa" name="nova" class="campo" placeholder="Nova tarefa" aria-label="Nova tarefa" />
        <button class="btn" type="submit">Adicionar</button>
      </form>
      <form class="nova" (ngSubmit)="adicionarMateria()">
        <input [(ngModel)]="novaMateria" name="materia-nova" class="campo" placeholder="Nova matéria" aria-label="Nova matéria" />
        <button class="btn" type="submit">Criar matéria</button>
      </form>
    </section>
  `,
})
export class Estudo {
  protected readonly store = inject(PersonaStore);
  protected readonly periodo = signal<Periodo>('dia');
  protected readonly data = signal(this.store.hoje);
  protected readonly materiaTarefa = linkedSignal(() => this.store.materias()[0] ?? '');
  protected novaTarefa = '';
  protected novaMateria = '';

  // sessões do período escolhido
  protected readonly sessoes = computed(() => {
    const d = this.data();
    const noPeriodo = this.periodo() === 'dia' ? (s: Sessao) => s.data === d : (s: Sessao) => s.data.slice(0, 7) === d.slice(0, 7);
    return this.store.sessoes().filter(noPeriodo);
  });
  protected readonly total = computed(() => this.sessoes().reduce((t, s) => t + s.minutos, 0));

  protected readonly porMateria = computed(() => {
    const soma = new Map<string, number>();
    for (const s of this.sessoes()) soma.set(s.materia, (soma.get(s.materia) ?? 0) + s.minutos);
    return [...soma].map(([nome, minutos]) => ({ nome, minutos })).sort((a, b) => b.minutos - a.minutos);
  });
  protected readonly maxMateria = computed(() => Math.max(1, ...this.porMateria().map((m) => m.minutos)));

  // dias com estudo, do mais recente para o mais antigo
  protected readonly dias = computed(() => {
    const grupos = new Map<string, Sessao[]>();
    for (const s of this.sessoes()) grupos.set(s.data, [...(grupos.get(s.data) ?? []), s]);
    return [...grupos]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([data, sessoes]) => ({ data, sessoes, minutos: sessoes.reduce((t, s) => t + s.minutos, 0) }));
  });

  protected readonly ehAtual = computed(() =>
    this.periodo() === 'dia' ? this.data() === this.store.hoje : this.data().slice(0, 7) === this.store.hoje.slice(0, 7),
  );

  protected readonly titulo = computed(() => {
    const d = this.paraData(this.data());
    const texto =
      this.periodo() === 'dia'
        ? d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
        : d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  });

  protected mover(passo: number) {
    const d = this.paraData(this.data());
    if (this.periodo() === 'dia') d.setDate(d.getDate() + passo);
    else d.setMonth(d.getMonth() + passo, 1);
    this.data.set(iso(d));
  }

  protected nomeDia(data: string) {
    const texto = this.paraData(data).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  protected horas(min: number) {
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
  }

  private paraData(chave: string) {
    const [a, m, d] = chave.split('-').map(Number);
    return new Date(a, m - 1, d);
  }

  protected async adicionarMateria() {
    const nome = this.novaMateria.trim();
    if (!nome) return;
    const m = await this.store.adicionarMateria(nome);
    if (m) this.materiaTarefa.set(m);
    this.novaMateria = '';
  }
  protected adicionarTarefa() {
    const titulo = this.novaTarefa.trim();
    if (!titulo || !this.materiaTarefa()) return;
    this.store.adicionarTarefa(this.materiaTarefa(), titulo);
    this.novaTarefa = '';
  }
}
