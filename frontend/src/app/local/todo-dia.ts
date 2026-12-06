// O que o app busca na internet uma vez por dia: os jogos e as capas que ficaram faltando.
import { completarTudo } from './buscas';
import { atualizarJogos } from './jogos';

const QUANDO = 'persona-atualizado-em';
const TENTEI = 'persona-tentou-atualizar-em';
const INTERVALO = 24 * 3600 * 1000;
const ENTRE_TENTATIVAS = 15 * 60 * 1000; // não insiste com uma fonte que está fora do ar

function foiHaMenosDe(chave: string, tempo: number): boolean {
  const passou = Date.now() - (Number(localStorage.getItem(chave)) || 0);
  return passou >= 0 && passou < tempo;
}

// aberto sem internet: tenta de novo sozinho, cada vez com mais espera (o navegador do Android nem sempre avisa que a internet voltou)
const ESPERA_INICIAL = 20_000;
const ESPERA_MAXIMA = 10 * 60 * 1000;

let rodando: Promise<boolean> | undefined;

// devolve true se os jogos mudaram. Se uma fonte falhar, tenta de novo outra vez que o app abrir, depois de 15 minutos.
export function novidadesDosJogos(): Promise<boolean> {
  if (rodando) return rodando;
  if (foiHaMenosDe(QUANDO, INTERVALO) || foiHaMenosDe(TENTEI, ENTRE_TENTATIVAS)) return Promise.resolve(false);
  return (rodando = (async () => {
    try {
      let r = await atualizarJogos();
      for (let espera = ESPERA_INICIAL; r.semInternet; espera = Math.min(espera * 2, ESPERA_MAXIMA)) {
        await new Promise((pronto) => setTimeout(pronto, espera));
        r = await atualizarJogos();
      }
      const { trouxe, completo } = r;
      localStorage.setItem(TENTEI, String(Date.now()));
      if (completo) localStorage.setItem(QUANDO, String(Date.now()));
      completarTudo().catch((e) => console.error('Não foi possível completar as capas', e));
      return trouxe;
    } finally {
      rodando = undefined;
    }
  })());
}
