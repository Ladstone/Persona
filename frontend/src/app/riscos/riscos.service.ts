import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { CorRisco, PersonaStore, Risco, Riscos, iso } from '../persona.store';
import { Ponto, Retangulo, contorno, encosta, tocaTraco } from '../tracos';

export type Ferramenta = 'caneta' | 'marca' | 'borracha' | 'selecao' | 'mao';
export type Local = 'menu' | 'pagina';
interface Camada {
  el: HTMLElement;
  largura: () => number;
}
type Mudanca = Map<string, { antes: Riscos; depois: Riscos }>;

const TAMANHOS = { caneta: [3, 6, 12], marca: [12, 22, 40], borracha: [8, 16, 30] };
const MAX_PONTOS = 4000; // o servidor aceita até 5000 por traço
const OCULTOS = 'persona-riscos-ocultos';
const r1 = (n: number) => Math.round(n * 10) / 10;

// Canetinha: riscos por cima de qualquer aba. Cada aba guarda os seus; o calendário e a academia, por mês.
// O menu do computador tem os dele, que aparecem em todas. Computador e celular arrumam a página de jeitos diferentes,
// então a tela larga e a estreita também guardam separado.
// As posições chegam em pixels da tela e são guardadas na escala da página, contando do canto dela: rolam junto.
@Injectable({ providedIn: 'root' })
export class RiscosService {
  private readonly store = inject(PersonaStore);

  // ---------- onde riscar ----------
  readonly mesDoCalendario = signal(iso(new Date()).slice(0, 7));
  readonly mesDaAcademia = signal(iso(new Date()).slice(0, 7));
  private readonly telaLarga = matchMedia('(min-width: 900px)');
  readonly largo = signal(this.telaLarga.matches);
  private readonly caminho = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split(/[?#]/)[0].slice(1)),
    ),
  );
  // null: nesta página não dá para riscar
  readonly aba = computed(() => {
    const c = this.caminho();
    if (c === undefined || c === 'notas/nova') return null; // a nota nova só tem endereço próprio depois de salva
    const pagina = c === '' ? `calendario-${this.mesDoCalendario()}` : c === 'academia' ? `academia-${this.mesDaAcademia()}` : c.replaceAll('/', '-');
    return `${this.largo() ? 'largo' : 'estreito'}-${pagina}`;
  });
  private readonly camadas = new Map<Local, Camada>();
  registrar(local: Local, camada: Camada) {
    this.camadas.set(local, camada);
    return () => {
      if (this.camadas.get(local) === camada) this.camadas.delete(local);
    };
  }
  private locais(): Local[] {
    const todos: Local[] = this.largo() ? ['menu', 'pagina'] : ['pagina'];
    return todos.filter((l) => this.camadas.has(l));
  }
  private chave(local: Local): string {
    return local === 'menu' ? 'menu' : (this.aba() ?? '');
  }
  doLocal(local: Local): Riscos | undefined {
    return this.store.riscos().get(this.chave(local));
  }
  // o que existe, ou uma folha em branco do tamanho de agora
  private folha(local: Local): Riscos {
    const r = this.doLocal(local);
    const largura = this.camadas.get(local)!.largura() || 1;
    return r && (r.tracos.length || r.largura === largura) ? r : { aba: this.chave(local), largura, tracos: [] };
  }
  private escala(local: Local): number {
    return this.camadas.get(local)!.largura() / this.folha(local).largura || 1;
  }
  private ponto(local: Local, [x, y]: Ponto): Ponto {
    const r = this.camadas.get(local)!.el.getBoundingClientRect();
    const s = this.escala(local);
    return [r1((x - r.left) / s), r1((y - r.top) / s)];
  }

  // ---------- ferramentas ----------
  readonly riscando = signal(false);
  readonly oculto = signal(localStorage.getItem(OCULTOS) === 'sim');
  readonly ferramenta = signal<Ferramenta>('caneta');
  readonly nivel = signal(1);
  readonly cor = signal<CorRisco>('vermelho');
  readonly raioBorracha = computed(() => TAMANHOS.borracha[this.nivel()]);
  readonly temRiscos = computed(() => !!this.doLocal('pagina')?.tracos.length || (this.largo() && !!this.doLocal('menu')?.tracos.length));

  alternar() {
    this.mostrar(true);
    this.cancelar();
    this.soltar();
    if (this.ferramenta() === 'mao') this.ferramenta.set('caneta');
    this.riscando.update((r) => !r);
  }
  mostrar(sim: boolean) {
    this.oculto.set(!sim);
    localStorage.setItem(OCULTOS, sim ? 'nao' : 'sim');
  }
  escolher(f: Ferramenta) {
    this.soltar();
    this.ferramenta.set(f);
  }
  pintar(cor: CorRisco) {
    this.soltar();
    this.cor.set(cor);
    if (this.ferramenta() !== 'marca') this.ferramenta.set('caneta');
  }

  // ---------- gesto (posições em pixels da tela) ----------
  readonly atual = signal<{ local: Local; risco: Risco } | null>(null);
  readonly marcados = signal<ReadonlySet<Risco>>(new Set());
  readonly anda = signal<Ponto>([0, 0]);
  readonly laco = signal<[Ponto, Ponto] | null>(null);
  private pegou: { p: Ponto; limites: [number, number, number, number] } | null = null;
  private ultimo: Ponto = [0, 0];
  private apagando: Map<string, Riscos> | null = null; // como estava cada aba antes de a borracha passar

  iniciar(p: Ponto) {
    this.ultimo = p;
    const f = this.ferramenta();
    if (f === 'borracha') {
      this.apagando = new Map();
      return this.apagarEntre(p, p);
    }
    if (f === 'selecao') {
      this.pegou = this.pegar(p);
      if (!this.pegou) {
        this.soltar();
        this.laco.set([p, p]);
      }
      return;
    }
    const menu = this.locais().includes('menu') ? this.camadas.get('menu')!.el.getBoundingClientRect() : null;
    const local: Local = menu && p[0] < menu.right ? 'menu' : 'pagina';
    if (!this.camadas.has(local)) return;
    const marca = f === 'marca';
    const larg = r1(TAMANHOS[marca ? 'marca' : 'caneta'][this.nivel()] / this.escala(local));
    this.atual.set({ local, risco: { pts: [this.ponto(local, p)], cor: this.cor(), larg, op: marca ? 0.55 : 1 } });
  }

  mover(p: Ponto) {
    if (this.apagando) {
      this.apagarEntre(this.ultimo, p);
      this.ultimo = p;
      return;
    }
    const laco = this.laco();
    if (laco) return this.laco.set([laco[0], p]);
    if (this.pegou) {
      const { p: de, limites } = this.pegou;
      const entre = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
      return this.anda.set([entre(p[0] - de[0], limites[0], limites[1]), entre(p[1] - de[1], limites[2], limites[3])]);
    }
    const a = this.atual();
    if (!a || Math.hypot(p[0] - this.ultimo[0], p[1] - this.ultimo[1]) < 1.5) return; // ignora tremidas mínimas
    this.ultimo = p;
    const q = this.ponto(a.local, p);
    const risco = { ...a.risco, pts: [...a.risco.pts, q] };
    this.atual.set({ ...a, risco });
    if (risco.pts.length >= MAX_PONTOS) {
      this.terminar();
      this.atual.set({ ...a, risco: { ...risco, pts: [q] } }); // continua num traço novo
    }
  }

  terminar() {
    const a = this.atual();
    if (a) {
      const antes = this.folha(a.local);
      this.trocar(new Map([[antes.aba, { antes, depois: { ...antes, tracos: [...antes.tracos, a.risco] } }]]));
      this.atual.set(null);
    }
    if (this.apagando) {
      this.anotar(new Map([...this.apagando].map(([aba, antes]) => [aba, { antes, depois: this.store.riscos().get(aba)! }])));
      this.apagando = null;
    }
    const laco = this.laco();
    if (laco) {
      this.laco.set(null);
      this.marcados.set(this.dentroDe(laco));
    }
    if (this.pegou) {
      this.pegou = null;
      const [dx, dy] = this.anda();
      this.anda.set([0, 0]);
      if (dx || dy) this.mudarMarcados((t, s) => ({ ...t, pts: t.pts.map(([x, y]): Ponto => [r1(x + dx / s), r1(y + dy / s)]) }));
    }
  }

  // um segundo dedo encostou, ou a aba mudou no meio: o gesto não vale
  cancelar() {
    for (const r of this.apagando?.values() ?? []) this.store.mostrarRiscos(r);
    this.apagando = null;
    this.pegou = null;
    this.atual.set(null);
    this.laco.set(null);
    this.anda.set([0, 0]);
  }

  // ---------- borracha: apaga o risco inteiro ----------
  private apagarEntre(a: Ponto, b: Ponto) {
    for (const local of this.locais()) {
      const folha = this.folha(local);
      const [p, q] = [this.ponto(local, a), this.ponto(local, b)];
      const raio = this.raioBorracha() / this.escala(local);
      const tracos = folha.tracos.filter((t) => !tocaTraco(t, p, q, raio + t.larg / 2));
      if (tracos.length === folha.tracos.length) continue;
      if (!this.apagando!.has(folha.aba)) this.apagando!.set(folha.aba, folha);
      this.store.mostrarRiscos({ ...folha, tracos });
    }
  }

  // ---------- seleção ----------
  soltar() {
    this.marcados.set(new Set());
  }
  // contorno dos selecionados desta camada, na escala da página
  contornoDe(local: Local): Retangulo | null {
    const m = this.marcados();
    return m.size ? contorno(this.doLocal(local)?.tracos.filter((t) => m.has(t)) ?? []) : null;
  }
  // tocou dentro da seleção? então dá para arrastar, sem deixar sair da tela
  private pegar(p: Ponto): typeof this.pegou {
    const limites: [number, number, number, number] = [-Infinity, Infinity, -Infinity, Infinity];
    let dentro = false;
    for (const local of this.locais()) {
      const c = this.contornoDe(local);
      if (!c) continue;
      const r = this.camadas.get(local)!.el.getBoundingClientRect();
      const s = this.escala(local);
      const [x1, y1, x2, y2] = [r.left + c.x * s, r.top + c.y * s, r.left + (c.x + c.w) * s, r.top + (c.y + c.h) * s];
      dentro ||= p[0] >= x1 && p[0] <= x2 && p[1] >= y1 && p[1] <= y2;
      limites[0] = Math.max(limites[0], Math.min(0, -x1));
      limites[1] = Math.min(limites[1], Math.max(0, document.documentElement.clientWidth - x2));
      limites[2] = Math.max(limites[2], Math.min(0, -y1));
      limites[3] = Math.min(limites[3], Math.max(0, innerHeight - y2));
    }
    return dentro ? { p, limites } : null;
  }
  private dentroDe([a, b]: [Ponto, Ponto]): Set<Risco> {
    const toque = Math.hypot(a[0] - b[0], a[1] - b[1]) < 5;
    const achados = this.locais().flatMap((local) => {
      const [p, q] = [this.ponto(local, a), this.ponto(local, b)];
      const folga = 10 / this.escala(local);
      const r = { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) };
      return this.folha(local).tracos.filter((t) => (toque ? tocaTraco(t, p, p, folga + t.larg / 2) : encosta(t, r)));
    });
    return new Set(toque ? achados.slice(-1) : achados); // um toque sem arrastar pega só o de cima
  }
  // troca cada selecionado pelo que f devolver (null apaga)
  private mudarMarcados(f: (t: Risco, escala: number) => Risco | null) {
    const m = this.marcados();
    const novos = new Set<Risco>();
    const mudancas: Mudanca = new Map();
    for (const local of this.locais()) {
      const antes = this.folha(local);
      if (!antes.tracos.some((t) => m.has(t))) continue;
      const s = this.escala(local);
      const tracos = antes.tracos.flatMap((t) => {
        if (!m.has(t)) return [t];
        const n = f(t, s);
        if (n) novos.add(n);
        return n ? [n] : [];
      });
      mudancas.set(antes.aba, { antes, depois: { ...antes, tracos } });
    }
    this.trocar(mudancas);
    this.marcados.set(novos);
  }

  // ---------- gravar, limpar e desfazer ----------
  private readonly historico = signal<Mudanca[]>([]);
  private trocar(m: Mudanca) {
    for (const { depois } of m.values()) this.store.mostrarRiscos(depois);
    this.anotar(m);
  }
  private anotar(m: Mudanca) {
    if (!m.size) return;
    this.historico.update((h) => [...h.slice(-79), m]);
    for (const aba of m.keys()) this.store.salvarRiscos(aba);
  }
  // só desfaz o que está à vista (esta aba e o menu) e que continua como ficou
  private readonly aDesfazer = computed(() => {
    const vistas = ['menu', this.aba()];
    const atuais = this.store.riscos();
    const h = this.historico();
    for (let i = h.length - 1; i >= 0; i--) if ([...h[i]].every(([aba, { depois }]) => vistas.includes(aba) && atuais.get(aba) === depois)) return i;
    return -1;
  });
  readonly podeDesfazer = computed(() => this.aDesfazer() >= 0);
  desfazer() {
    const i = this.aDesfazer();
    if (i < 0) return;
    const m = this.historico()[i];
    this.soltar();
    this.historico.update((h) => h.filter((_, j) => j !== i));
    for (const { antes } of m.values()) {
      this.store.mostrarRiscos(antes);
      this.store.salvarRiscos(antes.aba);
    }
  }
  readonly podeLimpar = computed(() => this.marcados().size > 0 || !!this.doLocal('pagina')?.tracos.length);
  // com algo selecionado apaga a seleção; sem, limpa esta aba (o menu fica)
  limpar() {
    if (this.marcados().size) return this.mudarMarcados(() => null);
    const antes = this.folha('pagina');
    if (antes.tracos.length) this.trocar(new Map([[antes.aba, { antes, depois: { ...antes, tracos: [] } }]]));
  }

  constructor() {
    this.telaLarga.addEventListener('change', (e) => this.largo.set(e.matches));
    // outra aba ou outro mês: a seleção fica para trás
    effect(() => {
      this.aba();
      untracked(() => {
        this.cancelar();
        this.soltar();
      });
    });
  }
}
