// Jogos do Brooklyn Nets e do Santa Cruz, iguais aos do backend (backend/app/jogos.py): ESPN e TheSportsDB.
// Ficam guardados no aparelho e são atualizados uma vez por dia; os antigos continuam no histórico.
import type { Jogo } from '../persona.store';
import { gravarVarios } from './banco';
import { SemResposta, buscarJson } from './internet';

export type JogoSalvo = Omit<Jogo, 'data' | 'hora'>;

const ESPN = 'apis/site/v2/sports';
const TSDB = 'api/v1/json/123';
const SANTA_CRUZ_ESPN = '4929';
const SANTA_CRUZ_TSDB = '134735';
const SANTA_CRUZ_LIGAS = ['5768', '4625', '4725']; // Pernambucano, Série C, Copa do Brasil

function numero(v: unknown): number | null {
  return v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Math.trunc(Number(v));
}

export function jogosDaEspn(dados: any, time: Jogo['time']): JogoSalvo[] {
  return (dados.events ?? []).flatMap((ev: any) => {
    const comp = ev.competitions[0];
    const lado = (qual: string) => comp.competitors.find((c: any) => c.homeAway === qual);
    const casa = lado('home');
    const fora = lado('away');
    if (!casa || !fora) return [];
    const nome = (c: any) => c.team.shortDisplayName || c.team.displayName;
    const encerrado = !!(comp.status ?? ev.status)?.type?.completed;
    const placar = (c: any) => (encerrado ? numero(c.score && typeof c.score === 'object' ? (c.score.value ?? c.score.displayValue) : c.score) : null);
    return [
      {
        id: `espn:${ev.id}`,
        time,
        inicio: new Date(ev.date).toISOString(),
        mandante: nome(casa),
        visitante: nome(fora),
        competicao: ev.league?.name || (time === 'nets' ? 'NBA' : ''),
        placar_mandante: placar(casa),
        placar_visitante: placar(fora),
        encerrado,
      },
    ];
  });
}

export function jogosDoTsdb(eventos: any[], time: Jogo['time']): JogoSalvo[] {
  return eventos.flatMap((ev) => {
    // os horários vêm em UTC, sem dizer
    const quando = ev.strTimestamp ? ev.strTimestamp.slice(0, 19) : ev.dateEvent ? `${ev.dateEvent}T${(ev.strTime || '00:00:00').slice(0, 8)}` : '';
    if (!ev.idEvent || !quando) return [];
    const temPlacar = numero(ev.intHomeScore) !== null;
    const encerrado = temPlacar || ['match finished', 'ft', 'aet', 'pen'].includes((ev.strStatus ?? '').toLowerCase());
    return [
      {
        id: `tsdb:${ev.idEvent}`,
        time,
        inicio: new Date(`${quando}Z`).toISOString(),
        mandante: ev.strHomeTeam || '',
        visitante: ev.strAwayTeam || '',
        competicao: ev.strLeague || '',
        placar_mandante: encerrado ? numero(ev.intHomeScore) : null,
        placar_visitante: encerrado ? numero(ev.intAwayScore) : null,
        encerrado,
      },
    ];
  });
}

// um jogo por id; ignora o do TheSportsDB quando a ESPN já tem jogo do mesmo time no mesmo dia
export function semRepetidos(jogos: JogoSalvo[]): JogoSalvo[] {
  const unicos = [...new Map(jogos.map((j) => [j.id, j])).values()];
  const dia = (j: JogoSalvo) => `${j.time} ${j.inicio.slice(0, 10)}`;
  const daEspn = new Set(unicos.filter((j) => j.id.startsWith('espn:')).map(dia));
  return unicos.filter((j) => j.id.startsWith('espn:') || !daEspn.has(dia(j)));
}

// "completo" é false se alguma fonte falhou; as outras valem mesmo assim. "semInternet": nenhuma chegou a responder
async function buscarJogos(): Promise<{ jogos: JogoSalvo[]; completo: boolean; semInternet: boolean }> {
  let completo = true;
  let respondeu = false;
  const foraDoAr = new Set<string>(); // falhou uma vez: não pede de novo à mesma fonte agora
  const tentar = async (...pedido: Parameters<typeof buscarJson>) => {
    if (foraDoAr.has(pedido[0])) return {};
    try {
      const dados = await buscarJson(...pedido);
      respondeu = true;
      return dados;
    } catch (e) {
      if (!(e instanceof SemResposta)) respondeu = true;
      console.warn('Jogos:', e);
      completo = false;
      foraDoAr.add(pedido[0]);
      return {};
    }
  };
  const espn = async (time: Jogo['time'], caminho: string, params = {}) => jogosDaEspn(await tentar('espn', `${ESPN}/${caminho}/schedule`, params), time);
  const tsdb = async (caminho: string, params: Record<string, string | number>): Promise<any[]> => {
    const dados = await tentar('thesportsdb', `${TSDB}/${caminho}.php`, params);
    return dados.events ?? dados.results ?? [];
  };
  // um pedido por vez: a chave gratuita do TheSportsDB limita quantos por minuto
  const santaCruzNoTsdb = async () => {
    const eventos = [...(await tsdb('eventsnext', { id: SANTA_CRUZ_TSDB })), ...(await tsdb('eventslast', { id: SANTA_CRUZ_TSDB }))];
    const ano = new Date().getFullYear();
    for (const id of SANTA_CRUZ_LIGAS) {
      for (const s of [ano, ano + 1]) {
        eventos.push(...(await tsdb('eventsseason', { id, s })).filter((ev) => `${ev.strHomeTeam ?? ''}${ev.strAwayTeam ?? ''}`.includes('Santa Cruz')));
      }
    }
    return jogosDoTsdb(eventos, 'santa-cruz');
  };
  const partes = await Promise.all([
    // Nets: pré-temporada (1), temporada regular (2), playoffs (3)
    ...[1, 2, 3].map((seasontype) => espn('nets', 'basketball/nba/teams/bkn', { seasontype })),
    // Santa Cruz: resultados e próximos jogos
    espn('santa-cruz', `soccer/all/teams/${SANTA_CRUZ_ESPN}`),
    espn('santa-cruz', `soccer/all/teams/${SANTA_CRUZ_ESPN}`, { fixture: 'true' }),
    santaCruzNoTsdb(),
  ]);
  return { jogos: semRepetidos(partes.flat()), completo, semInternet: !respondeu };
}

export async function atualizarJogos(): Promise<{ trouxe: boolean; completo: boolean; semInternet: boolean }> {
  const { jogos, completo, semInternet } = await buscarJogos();
  await gravarVarios('jogos', jogos);
  return { trouxe: jogos.length > 0, completo, semInternet };
}
