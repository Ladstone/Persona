// Conversa com o armazenamento do Android (Capacitor). No navegador, só o download funciona.
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const noAndroid = Capacitor.isNativePlatform();

function paraBase64(b: Blob): Promise<string> {
  return new Promise((ok, falhou) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(',')[1] ?? '');
    leitor.onerror = () => falhou(leitor.error);
    leitor.readAsDataURL(b);
  });
}

// em pedaços, para uma cópia com muitas fotos não lotar a memória (múltiplo de 3: o base64 emenda certinho)
const PEDACO = 3 * 512 * 1024;
async function escrever(path: string, directory: Directory, conteudo: Blob) {
  await Filesystem.writeFile({ path, directory, recursive: true, data: await paraBase64(conteudo.slice(0, PEDACO)) });
  for (let i = PEDACO; i < conteudo.size; i += PEDACO) {
    await Filesystem.appendFile({ path, directory, data: await paraBase64(conteudo.slice(i, i + PEDACO)) });
  }
}

// ---------- pasta do app (a única que o backup do Android leva para a conta Google: res/xml/backup_*.xml) ----------
const PASTA = 'copias';
const directory = Directory.Data;

export async function gravarNaPasta(nome: string, conteudo: Blob) {
  // grava ao lado e só então troca: se o app fechar no meio, a cópia anterior continua inteira
  await escrever(`${PASTA}/nova`, directory, conteudo);
  await renomearNaPasta('nova', nome);
}
export async function renomearNaPasta(de: string, para: string) {
  await Filesystem.rename({ from: `${PASTA}/${de}`, to: `${PASTA}/${para}`, directory, toDirectory: directory });
}
export async function lerDaPasta(nome: string): Promise<Blob | null> {
  try {
    const { data } = await Filesystem.readFile({ path: `${PASTA}/${nome}`, directory });
    return new Blob([Uint8Array.from(atob(String(data)), (c) => c.charCodeAt(0))]);
  } catch (e) {
    if ((e as { code?: string }).code === 'OS-PLUG-FILE-0008') return null; // não existe
    throw e; // existe, mas não deu para ler: quem chamou não pode gravar por cima
  }
}
export async function apagarDaPasta(nome: string) {
  await Filesystem.deleteFile({ path: `${PASTA}/${nome}`, directory });
}

// ---------- entregar um arquivo para a pessoa guardar onde quiser ----------
// No Android abre a tela de compartilhar (Drive, e-mail...); no navegador é um download. Devolve false se a pessoa desistiu.
export async function entregarArquivo(nome: string, arquivo: Blob): Promise<boolean> {
  if (!noAndroid) {
    const url = URL.createObjectURL(arquivo);
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  }
  const temporaria = { path: 'compartilhar', directory: Directory.Cache };
  await Filesystem.rmdir({ ...temporaria, recursive: true }).catch(() => {}); // a da última vez
  await escrever(`compartilhar/${nome}`, Directory.Cache, arquivo);
  const { uri } = await Filesystem.getUri({ path: `compartilhar/${nome}`, directory: Directory.Cache });
  try {
    await Share.share({ files: [uri], dialogTitle: 'Guardar cópia do Persona' });
    return true;
  } catch (e) {
    if (String((e as Error)?.message).toLowerCase().includes('cancel')) return false;
    throw e;
  }
}
