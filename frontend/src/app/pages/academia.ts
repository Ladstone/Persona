import { Component, computed, inject, signal } from '@angular/core';
import { PersonaStore, iso } from '../persona.store';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// Progresso na academia: sequências, o mês atual dia a dia e quantos dias por mês no ano.
@Component({
  selector: 'app-academia',
  styleUrl: './academia.css',
  template: `
    <div class="topo">
      <h1>Academia</h1>
      <button type="button" class="btn hoje" [class.feito]="foiHoje()" [attr.aria-pressed]="foiHoje()" (click)="store.alternarAcademia(store.hoje)">
        {{ foiHoje() ? '✓ Fui hoje' : 'Marcar que fui hoje' }}
      </button>
    </div>

    <section class="resumo" aria-label="Resumo">
      <div class="numero destaque">
        <span class="valor">{{ sequencia() }}</span>
        <span>{{ sequencia() === 1 ? 'dia seguido' : 'dias seguidos' }}</span>
      </div>
      <div class="numero">
        <span class="valor">{{ melhor() }}</span>
        <span>melhor sequência</span>
      </div>
      <div class="numero">
        <span class="valor">{{ doMes().feitos }}<small>/{{ doMes().ate }}</small></span>
        <span>dias neste mês</span>
      </div>
      <div class="numero">
        <span class="valor">{{ noAnoAtual() }}</span>
        <span>dias em {{ anoAtual }}</span>
      </div>
    </section>

    <section class="folha bloco">
      <div class="cab">
        <h2>{{ nomeMes() }}</h2>
        <p class="muted">Toque num dia para marcar ou desmarcar.</p>
      </div>
      <div class="mes">
        @for (s of semana; track $index) {
          <span class="dsem" aria-hidden="true">{{ s }}</span>
        }
        @for (c of doMes().celulas; track $index) {
          @if (!c) {
            <span></span>
          } @else {
            <button
              type="button"
              class="dia"
              [class.fui]="c.fui"
              [class.hoje]="c.chave === store.hoje"
              [disabled]="c.futuro"
              [attr.aria-pressed]="c.fui"
              [attr.aria-label]="'Dia ' + c.d + (c.fui ? ': fui' : ': não fui')"
              (click)="store.alternarAcademia(c.chave)"
            >
              {{ c.d }}
            </button>
          }
        }
      </div>
    </section>

    <section class="folha bloco">
      <div class="cab">
        <h2>Dias por mês</h2>
        <div class="ano">
          <button type="button" class="seta" aria-label="Ano anterior" (click)="ano.set(ano() - 1)">‹</button>
          <span class="nome-ano">{{ ano() }}</span>
          <button type="button" class="seta" aria-label="Próximo ano" [disabled]="ano() >= anoAtual" (click)="ano.set(ano() + 1)">›</button>
        </div>
      </div>
      <p class="muted total-ano">{{ totalAno() }} {{ totalAno() === 1 ? 'dia' : 'dias' }} no ano · média de {{ media() }} por mês</p>

      <div class="grafico" role="img" [attr.aria-label]="descricaoGrafico()">
        <div class="grade" aria-hidden="true">
          @for (g of linhas(); track g) {
            <span class="linha" [style.bottom.%]="(g / escala()) * 100"><span class="rotulo-linha">{{ g }}</span></span>
          }
        </div>
        <div class="barras" aria-hidden="true">
          @for (m of porMes(); track m.i) {
            <div class="coluna" [class.atual]="m.atual" (mouseenter)="foco.set(m.i)" (mouseleave)="foco.set(null)">
              <div class="trilho">
                @if (foco() === m.i || (foco() === null && m.atual)) {
                  <span class="dica" [style.bottom.%]="(m.dias / escala()) * 100">{{ m.dias }} {{ m.dias === 1 ? 'dia' : 'dias' }}</span>
                }
                <span class="barra" [style.height.%]="(m.dias / escala()) * 100"></span>
              </div>
              <span class="mes-nome">{{ m.nome }}</span>
            </div>
          }
        </div>
      </div>

      <details class="tabela">
        <summary>Ver em tabela</summary>
        <table>
          <thead>
            <tr><th scope="col">Mês</th><th scope="col">Dias</th></tr>
          </thead>
          <tbody>
            @for (m of porMes(); track m.i) {
              <tr><td>{{ m.longo }}</td><td>{{ m.dias }}</td></tr>
            }
          </tbody>
        </table>
      </details>
    </section>
  `,
})
export class Academia {
  protected readonly store = inject(PersonaStore);
  protected readonly semana = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  protected readonly anoAtual = Number(this.store.hoje.slice(0, 4));
  private readonly mesAtual = Number(this.store.hoje.slice(5, 7)) - 1;

  protected readonly ano = signal(this.anoAtual);
  protected readonly foco = signal<number | null>(null);

  protected readonly foiHoje = computed(() => this.store.academia().has(this.store.hoje));
  protected readonly datas = computed(() => [...this.store.academia()].sort());

  // dias seguidos até hoje (ou até ontem, se hoje ainda não foi)
  protected readonly sequencia = computed(() => this.store.sequencias().find((s) => s.cat === 'academia')?.n ?? 0);

  protected readonly melhor = computed(() => {
    let melhor = 0;
    let atual = 0;
    let anterior: Date | null = null;
    for (const chave of this.datas()) {
      const d = this.paraData(chave);
      const seguido = anterior && Math.round((d.getTime() - anterior.getTime()) / 86_400_000) === 1;
      atual = seguido ? atual + 1 : 1;
      melhor = Math.max(melhor, atual);
      anterior = d;
    }
    return melhor;
  });

  protected readonly noAnoAtual = computed(() => this.datas().filter((d) => d.startsWith(String(this.anoAtual))).length);

  protected readonly nomeMes = computed(() => {
    const n = MESES_LONGOS[this.mesAtual];
    return n.charAt(0).toUpperCase() + n.slice(1) + ' de ' + this.anoAtual;
  });

  protected readonly doMes = computed(() => {
    const primeiro = new Date(this.anoAtual, this.mesAtual, 1);
    const total = new Date(this.anoAtual, this.mesAtual + 1, 0).getDate();
    const hojeDia = Number(this.store.hoje.slice(8, 10));
    const celulas: ({ d: number; chave: string; fui: boolean; futuro: boolean } | null)[] = Array.from({ length: primeiro.getDay() }, () => null);
    let feitos = 0;
    for (let d = 1; d <= total; d++) {
      const chave = iso(new Date(this.anoAtual, this.mesAtual, d));
      const fui = this.store.academia().has(chave);
      if (fui) feitos++;
      celulas.push({ d, chave, fui, futuro: d > hojeDia });
    }
    return { celulas, feitos, ate: hojeDia };
  });

  protected readonly porMes = computed(() => {
    const ano = String(this.ano());
    const contagem = Array(12).fill(0) as number[];
    for (const d of this.datas()) if (d.startsWith(ano)) contagem[Number(d.slice(5, 7)) - 1]++;
    return contagem.map((dias, i) => ({
      i,
      dias,
      nome: MESES[i],
      longo: MESES_LONGOS[i],
      atual: this.ano() === this.anoAtual && i === this.mesAtual,
    }));
  });
  protected readonly totalAno = computed(() => this.porMes().reduce((t, m) => t + m.dias, 0));
  protected readonly media = computed(() => {
    const meses = this.ano() === this.anoAtual ? this.mesAtual + 1 : 12;
    return (this.totalAno() / meses).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  });

  // escala do gráfico: arredonda para cima em múltiplos de 5, no mínimo 10 dias
  protected readonly escala = computed(() => Math.max(10, Math.ceil(Math.max(...this.porMes().map((m) => m.dias)) / 5) * 5));
  protected readonly linhas = computed(() => {
    const passo = this.escala() <= 15 ? 5 : 10;
    const l: number[] = [];
    for (let g = passo; g <= this.escala(); g += passo) l.push(g);
    return l;
  });
  protected readonly descricaoGrafico = computed(
    () => `Dias de academia por mês em ${this.ano()}: ` + this.porMes().map((m) => `${m.longo} ${m.dias}`).join(', '),
  );

  private paraData(chave: string) {
    const [a, m, d] = chave.split('-').map(Number);
    return new Date(a, m - 1, d);
  }
}
