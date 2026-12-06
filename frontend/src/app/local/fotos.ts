// Fotos guardadas no aparelho. Os registros continuam usando o endereço /api/imagens/<nome>, igual ao do backend
// (assim os dados podem passar de um lado para o outro); aqui ele vira um endereço que a tela consegue mostrar.
import { Dados, Registro, apagar, gravar, lerTudo, todos } from './banco';

export interface Imagem {
  nome: string;
  arquivo: Blob;
  soltaDesde?: number; // quando deixou de ser usada (a foto só some depois de 30 dias)
}

export const PASTA = '/api/imagens/';
const TIPOS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const LIMITE = 8 * 1024 * 1024;
const GUARDAR_POR = 30 * 24 * 3600 * 1000;

const enderecos = new Map<string, string>(); // nome → endereço blob: (aponta para o arquivo, não ocupa memória com ele)

export function enderecoFoto(url: string): string {
  return url.startsWith(PASTA) ? (enderecos.get(url.slice(PASTA.length)) ?? '') : url;
}

export async function carregarFotos() {
  for (const i of await todos<Imagem>('imagens')) {
    if (!enderecos.has(i.nome)) enderecos.set(i.nome, URL.createObjectURL(i.arquivo));
  }
}

// recebe a foto como data URL (já reduzida) e devolve o endereço para guardar no registro
export async function guardarFoto(dados: string): Promise<{ url: string }> {
  const [, tipo, base64] = /^data:([^;,]+);base64,(.+)$/.exec(dados) ?? [];
  if (!TIPOS[tipo]) throw new Error('Envie uma imagem JPEG, PNG ou WebP.');
  const arquivo = new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: tipo });
  if (arquivo.size > LIMITE) throw new Error('A imagem passa de 8 MB.');
  const nome = `${crypto.randomUUID().replaceAll('-', '')}.${TIPOS[tipo]}`;
  await gravar('imagens', { nome, arquivo });
  enderecos.set(nome, URL.createObjectURL(arquivo));
  return { url: PASTA + nome };
}

// nomes dos arquivos de foto que os registros usam
export function fotosUsadas(dados: Dados): Set<string> {
  const enderecos = [
    ...(dados.notas ?? []).flatMap((n) => (n['blocos'] ?? []).map((b: Registro) => b['imagem'])),
    ...(dados.academia ?? []).map((t) => t['foto']),
    ...(dados.fotos ?? []).map((f) => f['foto']),
  ];
  return new Set(enderecos.filter((u) => String(u ?? '').startsWith(PASTA)).map((u) => u.slice(PASTA.length)));
}

// Roda ao abrir o app: marca as fotos que nenhum registro usa e apaga as que estão assim há mais de 30 dias.
export async function limparFotosSoltas(agora = Date.now()) {
  const imagens = await todos<Imagem>('imagens');
  const usadas = fotosUsadas(await lerTudo());
  for (const i of imagens) {
    if (usadas.has(i.nome)) {
      if (i.soltaDesde) await gravar('imagens', { nome: i.nome, arquivo: i.arquivo });
    } else if (!i.soltaDesde) {
      await gravar('imagens', { ...i, soltaDesde: agora });
    } else if (agora - i.soltaDesde > GUARDAR_POR) {
      await apagar('imagens', i.nome);
    }
  }
}
