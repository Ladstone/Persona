// Buscas de livros (Open Library), pôsteres (Wikipédia) e álbuns (Deezer), iguais às do backend (backend/app/busca.py).
import type { AlbumEncontrado, Faixa, LivroEncontrado } from '../persona.store';
import { Registro, Tabela, mudar, todos } from './banco';
import { buscarJson } from './internet';

export async function buscarLivros(q: string): Promise<LivroEncontrado[]> {
  const dados = await buscarJson('openlibrary', 'search.json', { q, limit: 12, fields: 'title,author_name,number_of_pages_median,cover_i,first_publish_year' });
  return (dados.docs ?? []).map((d: any) => ({
    titulo: d.title ?? '',
    autor: d.author_name?.[0] ?? '',
    paginas: d.number_of_pages_median || 0,
    ano: d.first_publish_year ?? null,
    capa: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '',
  }));
}

// imagem principal da página achada na Wikipédia (normalmente o pôster do filme)
async function buscarPoster(titulo: string, ano: number | null): Promise<string> {
  const dados = await buscarJson('wikipedia', 'w/api.php', {
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrsearch: `${titulo} filme ${ano ?? ''}`.trim(),
    gsrlimit: 1,
    prop: 'pageimages',
    piprop: 'thumbnail',
    pithumbsize: 400,
  });
  const [pagina] = Object.values<any>(dados.query?.pages ?? {});
  return (pagina?.thumbnail?.source ?? '').split('?')[0];
}

async function buscarNoDeezer(caminho: string, params: Record<string, string | number>) {
  const dados = await buscarJson('deezer', caminho, params);
  if (dados.error) throw new Error('O Deezer recusou o pedido'); // ele responde 200 mesmo quando dá erro
  return dados;
}

export async function buscarAlbuns(q: string): Promise<AlbumEncontrado[]> {
  const dados = await buscarNoDeezer('search/album', { q, limit: 20 });
  return (dados.data ?? []).map((a: any) => ({
    deezer_id: a.id,
    titulo: a.title ?? '',
    artista: a.artist?.name ?? '',
    capa: a.cover_big || '',
    tipo: a.record_type === 'single' ? 'Single' : a.record_type === 'ep' ? 'EP' : '',
  }));
}
async function buscarFaixas(deezerId: number): Promise<Faixa[]> {
  const dados = await buscarNoDeezer(`album/${deezerId}/tracks`, { limit: 300 });
  return (dados.data ?? []).map((m: any) => ({ nome: m.title ?? '', segundos: m.duration ?? 0, obs: '' }));
}

// só letras e números, sem acento e sem o que vem entre parênteses ("(Remastered 2009)")
function simples(t: string): string {
  return (t.replace(/[([].*?[)\]]/g, '') || t).toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
}
// álbum digitado à mão: o resultado com o mesmo título (e artista, se houver)
async function acharAlbum(titulo: string, artista: string): Promise<AlbumEncontrado | undefined> {
  const t = simples(titulo);
  const quem = simples(artista);
  return (await buscarAlbuns(`${titulo} ${artista}`.trim())).find((a) => {
    const dele = simples(a.artista);
    return simples(a.titulo) === t && (!quem || dele.includes(quem) || quem.includes(dele));
  });
}

// ---------- completar o que já foi salvo ----------
// Devolve o que falta no registro (capa, pôster, músicas), ou nada se já está completo.
const FALTA: Partial<Record<Tabela, (r: Registro) => Promise<Registro>>> = {
  livros: async (l) => (l['capa'] ? {} : { capa: (await buscarLivros(`${l['titulo']} ${l['autor']}`.trim())).find((x) => x.capa)?.capa ?? '' }),
  filmes: async (f) => (f['poster'] ? {} : { poster: await buscarPoster(f['titulo'], f['ano']) }),
  albuns: async (a) => {
    const novo: Registro = {};
    if (a['deezer_id'] === null) {
      const achado = await acharAlbum(a['titulo'], a['artista']);
      if (!achado) return {};
      Object.assign(novo, { deezer_id: achado.deezer_id, artista: a['artista'] || achado.artista, capa: a['capa'] || achado.capa });
    }
    if (!a['faixas'].length) novo['faixas'] = await buscarFaixas(novo['deezer_id'] ?? a['deezer_id']).catch(() => []);
    return novo;
  },
};

// O registro já está salvo: se a internet falhar, ele só fica sem a capa, e "completarTudo" tenta de novo outro dia.
export async function completar(tabela: Tabela, registro: Registro): Promise<Registro> {
  try {
    const novo = await FALTA[tabela]?.(registro);
    if (!novo || !Object.values(novo).some((v) => (Array.isArray(v) ? v.length : v))) return registro;
    // enquanto a busca rodava, o título pode ter mudado (aí a capa já não serve) ou o registro pode ter sido apagado
    return (await mudar(tabela, registro['id'], (agora) => (agora['titulo'] === registro['titulo'] ? { ...agora, ...novo } : agora))) ?? registro;
  } catch (e) {
    console.warn(`Sem capa para ${registro['titulo']}:`, e);
    return registro;
  }
}

// Para quem acabou de salvar: se a internet estiver lenta, o registro aparece logo e a capa é gravada quando chegar.
export function completarSemPrender(tabela: Tabela, registro: Registro): Promise<Registro> {
  return Promise.race([completar(tabela, registro), new Promise<Registro>((ok) => setTimeout(() => ok(registro), 4000))]);
}

export async function completarTudo(): Promise<void> {
  for (const tabela of Object.keys(FALTA) as Tabela[]) {
    for (const r of await todos(tabela)) await completar(tabela, r);
  }
}
