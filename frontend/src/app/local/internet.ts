// Pedidos do app às fontes da internet (livros, pôsteres, álbuns e jogos). Todos têm tempo máximo, para não prender a tela.
// Várias fontes não aceitam pedidos vindos de páginas (CORS). No celular quem pede é o Android, que não tem essa trava;
// no navegador, o "ng serve" repassa (proxy.conf.json, com os mesmos nomes e endereços daqui).
import { Capacitor, CapacitorHttp } from '@capacitor/core';

const FONTES = {
  deezer: 'https://api.deezer.com',
  espn: 'https://site.api.espn.com',
  openlibrary: 'https://openlibrary.org',
  thesportsdb: 'https://www.thesportsdb.com',
  wikipedia: 'https://pt.wikipedia.org',
};
const ESPERA = 15_000;

// a fonte nem respondeu: sem internet, ou lenta demais
export class SemResposta extends Error {}

async function pedir(promessa: Promise<any>) {
  try {
    return await promessa;
  } catch (e) {
    throw new SemResposta(String((e as Error)?.message ?? e));
  }
}

export async function buscarJson(fonte: keyof typeof FONTES, caminho: string, params: Record<string, string | number> = {}): Promise<any> {
  const textos = Object.fromEntries(Object.entries(params).map(([c, v]) => [c, String(v)]));
  let status: number;
  let dados: any;
  if (Capacitor.isNativePlatform()) {
    const r = await pedir(CapacitorHttp.get({
      url: `${FONTES[fonte]}/${caminho}`,
      params: textos,
      headers: { 'User-Agent': 'persona-app', Accept: 'application/json' }, // a Wikipédia recusa quem não se identifica
      responseType: 'json',
      connectTimeout: ESPERA,
      readTimeout: ESPERA,
    }));
    ({ status, data: dados } = r);
  } else {
    const r = await pedir(fetch(`/externo/${fonte}/${caminho}?${new URLSearchParams(textos)}`, { signal: AbortSignal.timeout(ESPERA) }));
    status = r.status;
    dados = r.ok ? await r.json() : null;
  }
  if (status !== 200 || !dados || typeof dados !== 'object') throw new Error(`${fonte} respondeu ${status}`);
  return dados;
}
