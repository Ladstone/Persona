// Cópia dos dados que o próprio Android leva para a conta Google (sem as fotos: o limite é de 25 MB por app).
// O app só deixa o arquivo numa pasta; quem envia, normalmente uma vez por dia e no Wi-Fi, é o Android.
// Num celular novo ou depois de reinstalar, o Android devolve o arquivo e o app pergunta se é para usar.
import { apagarDaPasta, gravarNaPasta, lerDaPasta, noAndroid, renomearNaPasta } from './arquivos';
import { lerTudo } from './banco';
import { Copia, abrirCopia, empacotar, temAlgo } from './copias';

const ATUAL = 'atual.json.gz';
const ACHADA = 'achada.json.gz'; // devolvida pelo Android, esperando a pessoa decidir

let procura: Promise<Copia | null> | undefined;

// App vazio com uma cópia na pasta: ela veio da conta Google. Sai do caminho para não ser trocada pela próxima.
export function copiaDaContaGoogle(): Promise<Copia | null> {
  return (procura ??= (async () => {
    if (!noAndroid) return null;
    if (!temAlgo(await lerTudo()) && (await lerDaPasta(ATUAL))) await renomearNaPasta(ATUAL, ACHADA);
    const arquivo = await lerDaPasta(ACHADA);
    if (!arquivo) return null;
    const copia = { id: ACHADA, quando: 0, arquivo };
    try {
      return { ...copia, quando: (await abrirCopia(copia)).quando };
    } catch (e) {
      console.error('A cópia da conta Google está estragada', e);
      return null;
    }
  })());
}
export async function esquecerCopiaDaContaGoogle() {
  await apagarDaPasta(ACHADA);
  procura = Promise.resolve(null);
}

let gravando = Promise.resolve();
export function deixarCopiaParaContaGoogle(): Promise<void> {
  if (!noAndroid) return Promise.resolve();
  return (gravando = gravando
    .catch(() => {})
    .then(async () => {
      await copiaDaContaGoogle(); // nunca por cima de uma que ainda não foi vista
      const dados = await lerTudo();
      if (temAlgo(dados)) await gravarNaPasta(ATUAL, await empacotar(dados, Date.now()));
    }));
}
