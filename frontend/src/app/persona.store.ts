// Estado do app, carregado da API e mantido em signals. Quem responde à API é o backend ou, no celular, o próprio app (servidor.ts).
// Tudo que acontece num dia é um registro com data; o calendário da página inicial lê daqui.
import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { avisoSemDados, novidadesDosJogos } from './servidor';

export function iso(d: Date): string {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
}
function diasAtras(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return iso(d);
}

export type Categoria = 'academia' | 'leitura' | 'filme' | 'album' | 'estudo' | 'compromisso' | 'jogo' | 'habitos';

// categorias que aparecem no calendário, cada uma com sua cor de marca-texto
export const CATEGORIAS: Record<Categoria, { nome: string; cor: string }> = {
  academia: { nome: 'Academia', cor: '#9fd3f5' },
  leitura: { nome: 'Livro', cor: '#f5e663' },
  filme: { nome: 'Filme', cor: '#f9c08a' },
  album: { nome: 'Álbum', cor: '#4fc7b8' },
  estudo: { nome: 'Estudo', cor: '#a8e6a1' },
  compromisso: { nome: 'Lembrete', cor: '#f4a6c6' },
  jogo: { nome: 'Jogos', cor: '#c3c9d4' },
  habitos: { nome: 'Checklist', cor: '#cdb4f5' },
};
// escudos dos times, mostrados nos dias de jogo
export const TIMES: Record<'nets' | 'santa-cruz', { nome: string; logo: string }> = {
  nets: { nome: 'Brooklyn Nets', logo: 'logos/nets.png' },
  'santa-cruz': { nome: 'Santa Cruz', logo: 'logos/santa-cruz.png' },
};
export const LISTA_CATEGORIAS = Object.keys(CATEGORIAS) as Categoria[];

// livro lido: um registro com a data em que terminou, como os filmes
export interface FotoDia {
  id: number;
  data: string;
  foto: string; // /api/imagens/<nome>
}

export interface Treino {
  data: string;
  titulo: string;
  descricao: string;
  foto: string; // /api/imagens/<nome>
}

export interface Livro {
  id: number;
  data: string;
  titulo: string;
  autor: string;
  ano: number | null;
  estrelas: number;
  comentario: string;
  capa: string;
}
export interface Filme {
  id: number;
  data: string;
  titulo: string;
  ano: number | null;
  poster: string;
  tmdb_id: number | null;
  estrelas: number;
  comentario: string;
}
export interface Faixa {
  nome: string;
  segundos: number;
  obs: string;
}
// álbum escutado num dia; a capa e as músicas vêm da busca
export interface Album {
  id: number;
  data: string;
  titulo: string;
  artista: string;
  capa: string;
  deezer_id: number | null;
  estrelas: number;
  comentario: string;
  faixas: Faixa[];
}
export interface Sessao {
  id: number;
  data: string;
  materia: string;
  minutos: number;
  nota: string;
}
export interface TarefaEstudo {
  id: number;
  materia: string;
  titulo: string;
  feito: boolean;
}
export type Frequencia = 'diario' | 'semanal';

// o lembrete acontece neste dia? (os anuais repetem no mesmo dia e mês dos anos seguintes)
export function ocorreEm(c: Compromisso, data: string) {
  return c.data === data || (c.anual && data > c.data && c.data.slice(5) === data.slice(5));
}
// próxima vez (a partir de "desde") que o lembrete acontece
export function proximaOcorrencia(c: Compromisso, desde: string) {
  if (!c.anual || c.data >= desde) return c.data;
  const ano = Number(desde.slice(0, 4));
  const nesteAno = `${ano}${c.data.slice(4)}`;
  return nesteAno >= desde ? nesteAno : `${ano + 1}${c.data.slice(4)}`;
}
// domingo que começa a semana do dia (a semana do calendário começa no domingo)
export function inicioDaSemana(data: string) {
  const [a, m, d] = data.split('-').map(Number);
  const dia = new Date(a, m - 1, d);
  dia.setDate(d - dia.getDay());
  return iso(dia);
}

export interface Compromisso {
  id: number;
  data: string;
  titulo: string;
  hora: string;
  local: string;
  anual: boolean; // repete todo ano na mesma data
}
export interface ItemChecklist {
  id: number;
  titulo: string;
  frequencia: Frequencia;
  feitos: ReadonlySet<string>;
}

export interface Jogo {
  id: string;
  time: 'nets' | 'santa-cruz';
  inicio: string; // ISO em UTC
  mandante: string;
  visitante: string;
  competicao: string;
  placar_mandante: number | null;
  placar_visitante: number | null;
  encerrado: boolean;
  // calculados no fuso do aparelho
  data: string;
  hora: string;
}
export interface LivroEncontrado {
  titulo: string;
  autor: string;
  paginas: number;
  ano: number | null;
  capa: string;
}
export interface FilmeEncontrado {
  tmdb_id: number;
  titulo: string;
  titulo_original: string;
  ano: number | null;
  poster: string;
}

export interface AlbumEncontrado {
  deezer_id: number;
  titulo: string;
  artista: string;
  capa: string;
  tipo: string; // 'Single', 'EP' ou '' (álbum)
}

// formato que a API devolve em GET /api/estado
interface Estado {
  academia: Treino[];
  fotos: FotoDia[];
  livros: Livro[];
  filmes: Filme[];
  albuns: Album[];
  materias: string[];
  sessoes: Sessao[];
  tarefas: TarefaEstudo[];
  compromissos: Compromisso[];
  itens: (Omit<ItemChecklist, 'feitos'> & { feitos: string[] })[];
  notas: Nota[];
  metas: Meta[];
  riscos: Riscos[];
}

function comHorarioLocal(j: Omit<Jogo, 'data' | 'hora'>): Jogo {
  const d = new Date(j.inicio.endsWith('Z') || j.inicio.includes('+') ? j.inicio : j.inicio + 'Z');
  return { ...j, data: iso(d), hora: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) };
}
// desenho: cada traço guarda os pontos na escala da área de desenho e o nome da tinta
export type Tinta = 'tinta' | 'vermelho' | 'rosa' | 'branco';
export interface Traco {
  pts: [number, number][];
  cor: Tinta;
  larg: number;
  op: number;
}
export type Bloco =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'checklist'; itens: ItemNota[] }
  | { tipo: 'imagem'; imagem: string; proporcao: number; legenda: string; tracos: Traco[] }
  | { tipo: 'desenho'; tracos: Traco[]; altura?: number; malha?: Malha }; // altura da área (largura 800)
export interface ItemNota {
  texto: string;
  feito: boolean;
}
export type Malha = 'pontos' | 'quadriculado' | 'linhas' | 'partitura' | 'chines' | 'branco';
export interface Nota {
  id: number;
  titulo: string;
  conteudo: string;
  tags: string[];
  data: string;
  blocos: Bloco[];
}

// notas antigas (ou do seed) só têm texto: vira um bloco de texto
export function blocosDaNota(n: Pick<Nota, 'conteudo' | 'blocos'>): Bloco[] {
  if (n.blocos?.length) return n.blocos;
  return n.conteudo ? [{ tipo: 'texto', texto: n.conteudo }] : [];
}
// canetinha: os riscos de uma aba ("largo-filmes", "estreito-calendario-2026-12", "menu")
export type CorRisco = 'tinta' | 'vermelho' | 'azul' | 'verde' | 'amarelo' | 'rosa';
export interface Risco {
  pts: [number, number][];
  cor: CorRisco;
  larg: number;
  op: number;
}
export interface Riscos {
  aba: string;
  largura: number; // largura da página quando foi riscada; os pontos estão nessa escala
  tracos: Risco[];
}
export interface Meta {
  id: number;
  titulo: string;
  atual: number;
  alvo: number;
}

function alternarNoSet(set: ReadonlySet<string>, valor: string): Set<string> {
  const novo = new Set(set);
  novo.has(valor) ? novo.delete(valor) : novo.add(valor);
  return novo;
}

@Injectable({ providedIn: 'root' })
export class PersonaStore {
  private readonly http = inject(HttpClient);
  readonly hoje = iso(new Date());

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);

  // treinos da academia por data; "academia" é só o conjunto de dias em que foi
  readonly treinos = signal<ReadonlyMap<string, Treino>>(new Map());
  readonly academia = computed(() => new Set(this.treinos().keys()) as ReadonlySet<string>);
  // fotos de cada dia (carrossel); a que está à vista no painel é a que aparece no quadradinho do calendário
  readonly fotos = signal<FotoDia[]>([]);
  readonly fotosDoDia = computed(() => {
    const m = new Map<string, FotoDia[]>();
    for (const f of this.fotos()) m.set(f.data, [...(m.get(f.data) ?? []), f]);
    return m as ReadonlyMap<string, FotoDia[]>;
  });
  private readonly fotoVista = signal<ReadonlyMap<string, number>>(new Map()); // dia → posição no carrossel
  indiceFoto(data: string) {
    const n = this.fotosDoDia().get(data)?.length ?? 0;
    return n ? Math.min(this.fotoVista().get(data) ?? 0, n - 1) : 0;
  }
  fotoDoDia(data: string) {
    return this.fotosDoDia().get(data)?.[this.indiceFoto(data)];
  }
  mostrarFoto(data: string, i: number) {
    const n = this.fotosDoDia().get(data)?.length ?? 0;
    if (n) this.fotoVista.update((m) => new Map(m).set(data, ((i % n) + n) % n));
  }
  readonly livros = signal<Livro[]>([]);
  readonly filmes = signal<Filme[]>([]);
  readonly albuns = signal<Album[]>([]);
  readonly materias = signal<string[]>([]);
  readonly sessoes = signal<Sessao[]>([]);
  readonly tarefasEstudo = signal<TarefaEstudo[]>([]);
  readonly compromissos = signal<Compromisso[]>([]);
  readonly itens = signal<ItemChecklist[]>([]);
  readonly notas = signal<Nota[]>([]);
  readonly metas = signal<Meta[]>([]);
  readonly riscos = signal<ReadonlyMap<string, Riscos>>(new Map());
  readonly jogos = signal<Jogo[]>([]);

  constructor() {
    this.carregar();
  }

  async carregar() {
    this.carregando.set(true);
    try {
      const e = await firstValueFrom(this.http.get<Estado>('/api/estado'));
      this.treinos.set(new Map(e.academia.map((t) => [t.data, t])));
      this.fotos.set(e.fotos);
      this.livros.set(e.livros);
      this.filmes.set(e.filmes);
      this.albuns.set(e.albuns);
      this.materias.set(e.materias);
      this.sessoes.set(e.sessoes);
      this.tarefasEstudo.set(e.tarefas);
      this.compromissos.set(e.compromissos);
      this.itens.set(e.itens.map((i) => ({ ...i, feitos: new Set(i.feitos) })));
      this.notas.set(e.notas);
      this.metas.set(e.metas);
      this.riscos.set(new Map((e.riscos ?? []).map((r) => [r.aba, r])));
      this.erro.set(null);
      this.carregarJogos();
    } catch {
      this.erro.set(avisoSemDados);
    } finally {
      this.carregando.set(false);
    }
  }

  // jogos vêm ao vivo das APIs esportivas (via backend), separados do resto para não atrasar a abertura
  async carregarJogos(atualizar = false) {
    const pedir = async () => {
      const jogos = await firstValueFrom(
        this.http.get<Omit<Jogo, 'data' | 'hora'>[]>('/api/jogos', { params: atualizar ? { atualizar: true } : {} }),
      );
      this.jogos.set(jogos.map(comHorarioLocal));
    };
    try {
      await pedir();
      // no celular, mostra logo os jogos guardados e troca quando chegarem os do dia
      if (!atualizar && (await novidadesDosJogos())) await pedir();
    } catch {
      // sem jogos não é motivo para avisar: o resto do app continua funcionando
    }
  }

  // executa uma chamada à API; se falhar, mostra o erro e desfaz a mudança otimista
  private async chamar<T>(pedido: () => Promise<T>, desfazer?: () => void): Promise<T | undefined> {
    try {
      return await pedido();
    } catch {
      desfazer?.();
      this.erro.set('Não foi possível salvar. Tente de novo.');
      return undefined;
    }
  }
  private post<T>(url: string, corpo: unknown) {
    return () => firstValueFrom(this.http.post<T>(url, corpo));
  }
  private patch<T>(url: string, corpo: unknown) {
    return () => firstValueFrom(this.http.patch<T>(url, corpo));
  }
  private del<T = void>(url: string) {
    return () => firstValueFrom(this.http.delete<T>(url));
  }
  private trocar<T extends { id: number }>(lista: { update: (f: (l: T[]) => T[]) => void }, novo: T) {
    lista.update((l) => l.map((x) => (x.id === novo.id ? novo : x)));
  }
  private async apagarDe<T extends { id: number }>(lista: { update: (f: (l: T[]) => T[]) => void }, url: string, id: number) {
    const ok = await this.chamar(async () => (await this.del(url)(), true));
    if (ok) lista.update((l) => l.filter((x) => x.id !== id));
  }
  private alternarRemoto(url: string, marcar: boolean) {
    return () => firstValueFrom(marcar ? this.http.put<void>(url, null) : this.http.delete<void>(url));
  }

  // ---------- academia: um treino por dia (título, descrição e foto opcionais) ----------
  async salvarTreino({ data, ...dados }: Treino) {
    const salvo = await this.chamar(() => firstValueFrom(this.http.put<Treino>(`/api/academia/${data}`, dados)));
    if (salvo) this.treinos.update((m) => new Map(m).set(salvo.data, salvo));
    return salvo;
  }
  async apagarTreino(data: string) {
    const ok = await this.chamar(async () => (await this.del(`/api/academia/${data}`)(), true));
    if (ok)
      this.treinos.update((m) => {
        const novo = new Map(m);
        novo.delete(data);
        return novo;
      });
  }

  // ---------- fotos do dia ----------
  async adicionarFotoDoDia(data: string, foto: string) {
    const nova = await this.chamar(this.post<FotoDia>('/api/fotos-do-dia', { data, foto }));
    if (nova) {
      this.fotos.update((l) => [...l, nova]);
      this.mostrarFoto(data, (this.fotosDoDia().get(data)?.length ?? 1) - 1); // a foto nova fica à vista
    }
    return nova;
  }
  apagarFotoDoDia(id: number) {
    return this.apagarDe(this.fotos, `/api/fotos-do-dia/${id}`, id);
  }

  // ---------- livros ----------
  async registrarLivro(l: Omit<Livro, 'id'>) {
    const livro = await this.chamar(this.post<Livro>('/api/livros', l));
    if (livro) this.livros.update((lista) => [...lista, livro]);
  }
  apagarLivro(id: number) {
    return this.apagarDe(this.livros, `/api/livros/${id}`, id);
  }
  buscarLivros(q: string) {
    return firstValueFrom(this.http.get<LivroEncontrado[]>('/api/busca/livros', { params: { q } }));
  }
  async atualizarLivro(id: number, mudancas: Partial<Livro>) {
    const livro = await this.chamar(this.patch<Livro>(`/api/livros/${id}`, mudancas));
    if (livro) this.livros.update((l) => l.map((b) => (b.id === id ? livro : b)));
  }

  // ---------- filmes ----------
  async registrarFilme(f: { data: string; titulo: string; estrelas: number; comentario: string; ano?: number | null; poster?: string; tmdb_id?: number | null }) {
    const filme = await this.chamar(this.post<Filme>('/api/filmes', f));
    if (filme) this.filmes.update((l) => [...l, filme]);
  }
  async atualizarFilme(id: number, mudancas: Partial<Filme>) {
    const filme = await this.chamar(this.patch<Filme>(`/api/filmes/${id}`, mudancas));
    if (filme) this.filmes.update((l) => l.map((f) => (f.id === id ? filme : f)));
  }

  apagarFilme(id: number) {
    return this.apagarDe(this.filmes, `/api/filmes/${id}`, id);
  }
  buscarFilmes(q: string) {
    return firstValueFrom(this.http.get<FilmeEncontrado[]>('/api/busca/filmes', { params: { q } }));
  }

  // ---------- álbuns ----------
  async registrarAlbum(a: Omit<Album, 'id' | 'faixas'>) {
    const album = await this.chamar(this.post<Album>('/api/albuns', a));
    if (album) this.albuns.update((l) => [...l, album]);
    return album;
  }
  async atualizarAlbum(id: number, mudancas: Partial<Pick<Album, 'data' | 'estrelas' | 'comentario'>>) {
    const album = await this.chamar(this.patch<Album>(`/api/albuns/${id}`, mudancas));
    if (album) this.trocar(this.albuns, album);
  }
  // observação da música na posição n; texto vazio apaga
  async anotarFaixa(id: number, n: number, obs: string) {
    const album = await this.chamar(() => firstValueFrom(this.http.put<Album>(`/api/albuns/${id}/faixas/${n}`, { obs })));
    if (album) this.trocar(this.albuns, album);
    return album;
  }
  async buscarFaixas(id: number) {
    const album = await this.chamar(this.post<Album>(`/api/albuns/${id}/faixas`, null));
    if (album) this.trocar(this.albuns, album);
    return album;
  }
  async apagarAlbum(id: number) {
    await this.apagarDe(this.albuns, `/api/albuns/${id}`, id);
    if (!this.albuns().some((a) => a.id === id)) this.apagarRiscosDe(`musicas-${id}`);
  }
  buscarAlbuns(q: string) {
    return firstValueFrom(this.http.get<AlbumEncontrado[]>('/api/busca/albuns', { params: { q } }));
  }

  // ---------- estudo ----------
  async editarEstudo(id: number, mudancas: Partial<Sessao>) {
    const s = await this.chamar(this.patch<Sessao>(`/api/sessoes/${id}`, mudancas));
    if (s) this.trocar(this.sessoes, s);
  }
  apagarEstudo(id: number) {
    return this.apagarDe(this.sessoes, `/api/sessoes/${id}`, id);
  }
  async adicionarMateria(nome: string) {
    const m = await this.chamar(this.post<string>('/api/materias', { nome }));
    if (m && !this.materias().includes(m)) this.materias.update((l) => [...l, m]);
    return m;
  }
  apagarTarefa(id: number) {
    return this.apagarDe(this.tarefasEstudo, `/api/tarefas/${id}`, id);
  }
  async registrarEstudo(s: Omit<Sessao, 'id'>) {
    const sessao = await this.chamar(this.post<Sessao>('/api/sessoes', s));
    if (sessao) this.sessoes.update((l) => [...l, sessao]);
  }
  readonly minutosPorMateria = computed(() =>
    this.materias().map((m) => ({
      nome: m,
      minutos: this.sessoes().filter((s) => s.materia === m).reduce((t, s) => t + s.minutos, 0),
    })),
  );
  async alternarTarefa(id: number) {
    const atual = this.tarefasEstudo().find((t) => t.id === id);
    if (!atual) return;
    const inverter = () => this.tarefasEstudo.update((l) => l.map((t) => (t.id === id ? { ...t, feito: !t.feito } : t)));
    inverter();
    this.chamar(this.patch<TarefaEstudo>(`/api/tarefas/${id}`, { feito: !atual.feito }), inverter);
  }
  async adicionarTarefa(materia: string, titulo: string) {
    const tarefa = await this.chamar(this.post<TarefaEstudo>('/api/tarefas', { materia, titulo }));
    if (tarefa) this.tarefasEstudo.update((l) => [...l, tarefa]);
  }

  // ---------- compromissos ----------
  async registrarCompromisso(c: Omit<Compromisso, 'id'>) {
    const novo = await this.chamar(this.post<Compromisso>('/api/compromissos', c));
    if (novo) this.compromissos.update((l) => [...l, novo]);
  }

  async editarCompromisso(id: number, mudancas: Partial<Compromisso>) {
    const c = await this.chamar(this.patch<Compromisso>(`/api/compromissos/${id}`, mudancas));
    if (c) this.trocar(this.compromissos, c);
  }
  apagarCompromisso(id: number) {
    return this.apagarDe(this.compromissos, `/api/compromissos/${id}`, id);
  }

  // ---------- checklist (diário e semanal) ----------
  private comSet(i: Omit<ItemChecklist, 'feitos'> & { feitos: string[] }): ItemChecklist {
    return { ...i, feitos: new Set(i.feitos) };
  }
  async adicionarItem(titulo: string, frequencia: Frequencia) {
    const i = await this.chamar(this.post<Omit<ItemChecklist, 'feitos'> & { feitos: string[] }>('/api/checklist', { titulo, frequencia }));
    if (i) this.itens.update((l) => [...l, this.comSet(i)]);
  }
  async renomearItem(id: number, titulo: string) {
    const i = await this.chamar(this.patch<Omit<ItemChecklist, 'feitos'> & { feitos: string[] }>(`/api/checklist/${id}`, { titulo }));
    if (i) this.trocar(this.itens, this.comSet(i));
  }
  removerItem(id: number) {
    return this.apagarDe(this.itens, `/api/checklist/${id}`, id);
  }
  readonly diarios = computed(() => this.itens().filter((i) => i.frequencia === 'diario'));
  readonly semanais = computed(() => this.itens().filter((i) => i.frequencia === 'semanal'));
  private trocarFeitos(id: number, feitos: ReadonlySet<string>) {
    this.itens.update((l) => l.map((i) => (i.id === id ? { ...i, feitos } : i)));
  }
  alternarItem(id: number, data: string) {
    const item = this.itens().find((i) => i.id === id);
    if (!item) return;
    const antes = item.feitos;
    const marcar = !antes.has(data);
    this.trocarFeitos(id, alternarNoSet(antes, data));
    this.chamar(this.alternarRemoto(`/api/checklist/${id}/marcacoes/${data}`, marcar), () => this.trocarFeitos(id, antes));
  }
  private daSemana(item: ItemChecklist, data: string) {
    const semana = inicioDaSemana(data);
    return [...item.feitos].filter((d) => inicioDaSemana(d) === semana);
  }
  feitoNaSemana(item: ItemChecklist, data: string) {
    return this.daSemana(item, data).length > 0;
  }
  // item semanal: desmarcar apaga as marcações da semana; marcar registra no dia escolhido
  alternarSemanal(id: number, data: string) {
    const item = this.itens().find((i) => i.id === id);
    if (!item) return;
    const antes = item.feitos;
    const daSemanaAtual = this.daSemana(item, data);
    const depois = new Set(antes);
    if (daSemanaAtual.length) daSemanaAtual.forEach((d) => depois.delete(d));
    else depois.add(data);
    this.trocarFeitos(id, depois);
    const pedidos = async () => {
      if (daSemanaAtual.length) await Promise.all(daSemanaAtual.map((d) => this.alternarRemoto(`/api/checklist/${id}/marcacoes/${d}`, false)()));
      else await this.alternarRemoto(`/api/checklist/${id}/marcacoes/${data}`, true)();
    };
    this.chamar(pedidos, () => this.trocarFeitos(id, antes));
  }

  // ---------- leitura do calendário ----------
  // tudo que aconteceu num dia, por categoria
  doDia(data: string) {
    return {
      academia: this.academia().has(data),
      treino: this.treinos().get(data),
      fotos: this.fotosDoDia().get(data) ?? [],
      livros: this.livros().filter((l) => l.data === data),
      filmes: this.filmes().filter((f) => f.data === data),
      albuns: this.albuns().filter((a) => a.data === data),
      sessoes: this.sessoes().filter((s) => s.data === data),
      compromissos: this.compromissos()
        .filter((c) => ocorreEm(c, data))
        .sort((a, b) => a.hora.localeCompare(b.hora)),
      jogos: this.jogos().filter((j) => j.data === data),
      habitosFeitos: this.diarios().filter((i) => i.feitos.has(data)).length,
    };
  }
  // categorias com algo registrado no dia (para as marcas do calendário)
  categoriasDoDia(data: string): Categoria[] {
    const d = this.doDia(data);
    const cats: Categoria[] = [];
    if (d.academia) cats.push('academia');
    if (d.livros.length) cats.push('leitura');
    if (d.filmes.length) cats.push('filme');
    if (d.albuns.length) cats.push('album');
    if (d.sessoes.length) cats.push('estudo');
    if (d.compromissos.length) cats.push('compromisso');
    if (d.jogos.length) cats.push('jogo');
    if (d.habitosFeitos && d.habitosFeitos === this.diarios().length) cats.push('habitos');
    return cats;
  }

  // dias seguidos até hoje (ou até ontem, se hoje ainda não teve)
  private sequenciaDe(temNoDia: (d: string) => boolean) {
    let n = 0;
    let i = temNoDia(this.hoje) ? 0 : 1;
    while (temNoDia(diasAtras(i))) {
      n++;
      i++;
    }
    return n;
  }
  readonly sequencias = computed(() => {
    const sessoes = new Set(this.sessoes().map((s) => s.data));
    const diarios = this.diarios();
    return [
      { cat: 'academia' as Categoria, n: this.sequenciaDe((d) => this.academia().has(d)) },
      { cat: 'estudo' as Categoria, n: this.sequenciaDe((d) => sessoes.has(d)) },
      { cat: 'habitos' as Categoria, n: diarios.length ? this.sequenciaDe((d) => diarios.every((i) => i.feitos.has(d))) : 0 },
    ];
  });

  readonly proximosJogos = computed(() => {
    const agora = new Date().toISOString();
    return this.jogos()
      .filter((j) => !j.encerrado && (j.inicio.endsWith('Z') ? j.inicio : j.inicio + 'Z') >= agora)
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
  });

  // ---------- notas ----------
  async salvarNota(n: { id?: number; titulo: string; tags: string[]; blocos: Bloco[] }) {
    // o texto dos blocos vai junto em "conteudo", para a busca e o resumo na lista
    const conteudo = n.blocos
      .map((b) =>
        b.tipo === 'texto'
          ? b.texto
          : b.tipo === 'checklist'
            ? b.itens
                .filter((it) => it.texto.trim())
                .map((it) => `${it.feito ? '☑' : '☐'} ${it.texto}`)
                .join('\n')
            : b.tipo === 'imagem'
              ? b.legenda
              : '',
      )
      .filter((t) => t.trim())
      .join('\n');
    const corpo = { titulo: n.titulo, tags: n.tags, blocos: n.blocos, conteudo };
    if (n.id) {
      const nota = await this.chamar(this.patch<Nota>(`/api/notas/${n.id}`, corpo));
      if (nota) this.trocar(this.notas, nota);
      return nota;
    }
    const nota = await this.chamar(this.post<Nota>('/api/notas', { ...corpo, data: this.hoje }));
    if (nota) this.notas.update((l) => [nota, ...l]);
    return nota;
  }
  // a imagem vai como data URL (já reduzida no navegador) e volta como endereço /api/imagens/...
  async enviarImagem(dados: string) {
    const r = await this.chamar(this.post<{ url: string }>('/api/imagens', { dados }));
    return r?.url;
  }
  async apagarNota(id: number) {
    await this.apagarDe(this.notas, `/api/notas/${id}`, id);
    if (!this.notas().some((n) => n.id === id)) this.apagarRiscosDe(`notas-${id}`);
  }

  // ---------- canetinha ----------
  mostrarRiscos(r: Riscos) {
    this.riscos.update((m) => new Map(m).set(r.aba, r));
  }
  // grava a aba inteira; se ela mudar durante a gravação, grava de novo no fim (sempre o mais novo por último)
  private readonly gravandoRiscos = new Map<string, boolean>(); // aba → mudou enquanto gravava?
  async salvarRiscos(aba: string) {
    if (this.gravandoRiscos.has(aba)) {
      this.gravandoRiscos.set(aba, true);
      return;
    }
    do {
      this.gravandoRiscos.set(aba, false);
      const r = this.riscos().get(aba);
      if (r) await this.chamar(() => firstValueFrom(this.http.put<void>(`/api/riscos/${aba}`, { largura: r.largura, tracos: r.tracos })));
    } while (this.gravandoRiscos.get(aba));
    this.gravandoRiscos.delete(aba);
  }
  // a página do álbum ou da nota deixou de existir
  private apagarRiscosDe(pagina: string) {
    for (const aba of [`largo-${pagina}`, `estreito-${pagina}`]) {
      const r = this.riscos().get(aba);
      if (!r) continue;
      this.mostrarRiscos({ ...r, tracos: [] });
      this.salvarRiscos(aba);
    }
  }

  // ---------- metas (manuais) ----------
  async salvarMeta(m: { id?: number; titulo: string; atual: number; alvo: number }) {
    const { id, ...corpo } = m;
    const meta = await this.chamar(id ? this.patch<Meta>(`/api/metas/${id}`, corpo) : this.post<Meta>('/api/metas', corpo));
    if (!meta) return;
    if (id) this.trocar(this.metas, meta);
    else this.metas.update((l) => [...l, meta]);
  }
  apagarMeta(id: number) {
    return this.apagarDe(this.metas, `/api/metas/${id}`, id);
  }
}
