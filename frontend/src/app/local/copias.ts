// Cópias de segurança.
// - Automática: uma por dia, dentro do app, só com os dados (comprimidos, poucos KB). As fotos não entram:
//   cada uma já fica guardada uma vez só, e continua por 30 dias depois de apagada (fotos.ts).
// - Conta Google: o Android leva os mesmos dados para fora do aparelho (conta-google.ts).
// - Completa: um arquivo .zip com os dados e as fotos, para guardar fora do celular.
import { Dados, TABELAS_DA_COPIA, apagar, gravar, lerTudo, substituirTudo, todos } from './banco';
import { Imagem, PASTA, fotosUsadas } from './fotos';
import { criarZip, lerZip } from './zip';

export interface Copia {
  id: string; // o dia ("2026-12-06") ou, na cópia feita antes de restaurar, "antes-<quando>"
  quando: number;
  arquivo: Blob; // JSON comprimido (gzip)
}
interface Conteudo {
  formato: 'persona';
  versao: 1;
  quando: number;
  dados: Dados;
}

const DIAS = 7; // cópias diárias guardadas
const MESES = 12; // depois delas, uma por mês
const FOTO = /^[0-9a-f]{32}\.(jpg|png|webp)$/;
const DIA_MS = 24 * 3600 * 1000;

export class CopiaInvalida extends Error {}

function diaDe(quando: number): string {
  const d = new Date(quando);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
export function temAlgo(dados: Dados) {
  return TABELAS_DA_COPIA.some((t) => dados[t]?.length);
}
function embrulhar(dados: Dados, quando: number): string {
  return JSON.stringify({ formato: 'persona', versao: 1, quando, dados } satisfies Conteudo);
}
function desembrulhar(texto: string): Conteudo {
  let c: Conteudo;
  try {
    c = JSON.parse(texto);
  } catch {
    throw new CopiaInvalida('Esta cópia está estragada.');
  }
  if (c?.formato !== 'persona' || !c.dados) throw new CopiaInvalida('Este arquivo não é uma cópia do Persona.');
  if (c.versao !== 1) throw new CopiaInvalida('Esta cópia é de uma versão mais nova do Persona. Atualize o app para abrir.');
  if (TABELAS_DA_COPIA.some((t) => c.dados[t] !== undefined && !Array.isArray(c.dados[t]))) throw new CopiaInvalida('Esta cópia está estragada.');
  return c;
}

// JSON comprimido (gzip), poucos KB
export function empacotar(dados: Dados, quando: number): Promise<Blob> {
  return new Response(new Blob([embrulhar(dados, quando)]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
}

// ---------- automáticas ----------
async function guardarCopia(id: string, quando: number): Promise<void> {
  const dados = await lerTudo();
  if (!temAlgo(dados)) return;
  await gravar('copias', { id, quando, arquivo: await empacotar(dados, quando) });
}

// quais apagar: ficam as 7 mais recentes, a primeira de cada um dos últimos 12 meses e, por 7 dias, as feitas antes de restaurar
export function copiasVelhas(copias: Pick<Copia, 'id' | 'quando'>[], agora: number): string[] {
  const antes = copias.filter((c) => c.id.startsWith('antes-'));
  const diarias = copias.filter((c) => !c.id.startsWith('antes-')).sort((a, b) => b.id.localeCompare(a.id));
  const ficam = new Set(diarias.slice(0, DIAS).map((c) => c.id));
  const primeiraDoMes = new Map<string, string>();
  for (const c of diarias) primeiraDoMes.set(c.id.slice(0, 7), c.id); // da mais nova para a mais velha: sobra a primeira do mês
  [...primeiraDoMes.values()].slice(0, MESES).forEach((id) => ficam.add(id));
  return [...diarias.filter((c) => !ficam.has(c.id)), ...antes.filter((c) => agora - c.quando > DIAS * DIA_MS)].map((c) => c.id);
}

export async function fazerCopiaDoDia(agora = Date.now()): Promise<void> {
  const copias = await todos<Copia>('copias');
  const hoje = diaDe(agora);
  if (copias.some((c) => c.id === hoje)) return;
  await guardarCopia(hoje, agora);
  for (const id of copiasVelhas(await todos<Copia>('copias'), agora)) await apagar('copias', id);
}

export async function listarCopias(): Promise<Copia[]> {
  return (await todos<Copia>('copias')).sort((a, b) => b.quando - a.quando);
}

// ---------- restaurar ----------
// Dados prontos para entrar no lugar dos atuais. Nada muda até chamar "trocar".
export interface Restauracao {
  quando: number;
  registros: number;
  fotos: number;
  fotosPerdidas: number; // apagadas há mais de 30 dias: não voltam
  trocar: () => Promise<number>; // devolve quantas fotos estavam estragadas no arquivo (o resto volta mesmo assim)
}

async function preparar({ quando, dados }: Conteudo, novas = new Map<string, () => Promise<Blob>>()): Promise<Restauracao> {
  const noAparelho = new Set((await todos<Imagem>('imagens')).map((i) => i.nome));
  const usadas = [...fotosUsadas(dados)];
  const perdidas = new Set(usadas.filter((n) => !noAparelho.has(n) && !novas.has(n)).map((n) => PASTA + n));
  return {
    quando,
    registros: TABELAS_DA_COPIA.reduce((t, tabela) => t + (dados[tabela]?.length ?? 0), 0),
    fotos: usadas.length - perdidas.size,
    fotosPerdidas: perdidas.size,
    trocar: async () => {
      const agora = Date.now();
      let estragadas = 0;
      await guardarCopia(`antes-${agora}`, agora); // para poder desfazer
      for (const nome of usadas) {
        const ler = novas.get(nome);
        if (!ler || noAparelho.has(nome)) continue;
        const foto = await ler().catch(() => null);
        if (foto) {
          await gravar('imagens', { nome, arquivo: new Blob([foto], { type: `image/${nome.endsWith('jpg') ? 'jpeg' : nome.split('.')[1]}` }) });
        } else {
          perdidas.add(PASTA + nome);
          estragadas++;
        }
      }
      await substituirTudo({
        ...dados,
        ...(dados.fotos && { fotos: dados.fotos.filter((f) => !perdidas.has(f['foto'])) }),
        ...(dados.academia && { academia: dados.academia.map((t) => (perdidas.has(t['foto']) ? { ...t, foto: '' } : t)) }),
      });
      return estragadas;
    },
  };
}

export async function abrirCopia(copia: Copia): Promise<Restauracao> {
  const texto = await new Response(copia.arquivo.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return preparar(desembrulhar(texto));
}

// ---------- completa ----------
const ULTIMA_COMPLETA = 'persona-copia-completa';
const LEMBRAR_DEPOIS = 'persona-lembrar-copia';

export async function criarCopiaCompleta(agora = Date.now()): Promise<{ nome: string; arquivo: Blob }> {
  const dados = await lerTudo();
  const usadas = fotosUsadas(dados);
  const imagens = (await todos<Imagem>('imagens')).filter((i) => usadas.has(i.nome));
  const arquivo = await criarZip([
    { nome: 'persona.json', arquivo: new Blob([embrulhar(dados, agora)]) },
    ...imagens.map((i) => ({ nome: `fotos/${i.nome}`, arquivo: i.arquivo })),
  ]);
  return { nome: `persona-${diaDe(agora)}.zip`, arquivo };
}

export async function abrirCopiaCompleta(zip: Blob): Promise<Restauracao> {
  let arquivos: Map<string, () => Promise<Blob>>;
  try {
    arquivos = await lerZip(zip);
  } catch {
    throw new CopiaInvalida('Este arquivo não é uma cópia do Persona ou está incompleto.');
  }
  const json = arquivos.get('persona.json');
  if (!json) throw new CopiaInvalida('Este arquivo não é uma cópia do Persona.');
  const conteudo = desembrulhar(await (await json()).text());
  const fotos = new Map([...arquivos].filter(([n]) => n.startsWith('fotos/') && FOTO.test(n.slice(6))).map(([n, ler]) => [n.slice(6), ler]));
  return preparar(conteudo, fotos);
}

export function ultimaCompleta(): number | null {
  return Number(localStorage.getItem(ULTIMA_COMPLETA)) || null;
}
export function anotarCompleta(agora = Date.now()) {
  localStorage.setItem(ULTIMA_COMPLETA, String(agora));
}
// lembra no máximo uma vez por mês, contando do primeiro uso, da última cópia completa ou do último "Agora não"
export function horaDeLembrar(agora = Date.now()): boolean {
  const desde = Math.max(ultimaCompleta() ?? 0, Number(localStorage.getItem(LEMBRAR_DEPOIS)) || 0);
  if (!desde) lembrarDepois(agora);
  return !!desde && agora - desde > 30 * DIA_MS;
}
export function lembrarDepois(agora = Date.now()) {
  localStorage.setItem(LEMBRAR_DEPOIS, String(agora));
}

export async function espacoUsado(): Promise<{ copias: number; fotos: number }> {
  const soma = (l: { arquivo: Blob }[]) => l.reduce((t, x) => t + x.arquivo.size, 0);
  return { copias: soma(await todos<Copia>('copias')), fotos: soma(await todos<Imagem>('imagens')) };
}
