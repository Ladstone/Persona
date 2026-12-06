// Arquivo .zip sem biblioteca: basta para a cópia completa, que junta um arquivo de dados e as fotos.
// Grava sem comprimir (foto já é comprimida); lê também os comprimidos, caso alguém refaça o zip no computador.

const TABELA_CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// monta um cabeçalho: cada item é [valor, quantos bytes ocupa]
function cabecalho(...campos: [number, 2 | 4][]): Uint8Array<ArrayBuffer> {
  const bytes = new DataView(new ArrayBuffer(campos.reduce((t, [, n]) => t + n, 0)));
  let p = 0;
  for (const [valor, n] of campos) {
    if (n === 2) bytes.setUint16(p, valor, true);
    else bytes.setUint32(p, valor, true);
    p += n;
  }
  return new Uint8Array(bytes.buffer);
}

export async function criarZip(arquivos: { nome: string; arquivo: Blob }[], quando = new Date()): Promise<Blob> {
  const hora = (quando.getHours() << 11) | (quando.getMinutes() << 5) | (quando.getSeconds() >> 1);
  const dia = ((quando.getFullYear() - 1980) << 9) | ((quando.getMonth() + 1) << 5) | quando.getDate();
  const partes: BlobPart[] = [];
  const indice: BlobPart[] = [];
  let posicao = 0;
  let tamanhoIndice = 0;
  for (const { nome, arquivo } of arquivos) {
    const nomeBytes = new TextEncoder().encode(nome);
    const crc = crc32(new Uint8Array(await arquivo.arrayBuffer()));
    // versão, opções (nome em UTF-8), sem compressão, hora, dia, crc, tamanho, tamanho, nome, extra
    const comum: [number, 2 | 4][] = [[20, 2], [0x800, 2], [0, 2], [hora, 2], [dia, 2], [crc, 4], [arquivo.size, 4], [arquivo.size, 4], [nomeBytes.length, 2], [0, 2]];
    partes.push(cabecalho([0x04034b50, 4], ...comum), nomeBytes, arquivo);
    indice.push(cabecalho([0x02014b50, 4], [20, 2], ...comum, [0, 2], [0, 2], [0, 2], [0, 4], [posicao, 4]), nomeBytes);
    posicao += 30 + nomeBytes.length + arquivo.size;
    tamanhoIndice += 46 + nomeBytes.length;
  }
  const n = arquivos.length;
  const fim = cabecalho([0x06054b50, 4], [0, 2], [0, 2], [n, 2], [n, 2], [tamanhoIndice, 4], [posicao, 4], [0, 2]);
  return new Blob([...partes, ...indice, fim], { type: 'application/zip' });
}

// nome → função que lê o arquivo (só na hora, para não carregar todas as fotos na memória)
export async function lerZip(zip: Blob): Promise<Map<string, () => Promise<Blob>>> {
  const ler = async (de: number, ate: number) => new DataView(await zip.slice(de, ate).arrayBuffer());
  const inicioFinal = Math.max(0, zip.size - 65557);
  const final = await ler(inicioFinal, zip.size);
  let f = final.byteLength - 22;
  while (f >= 0 && final.getUint32(f, true) !== 0x06054b50) f--;
  if (f < 0) throw new Error('O arquivo não é um zip ou está incompleto');

  const inicioIndice = final.getUint32(f + 16, true);
  const indice = await ler(inicioIndice, inicioIndice + final.getUint32(f + 12, true));
  const arquivos = new Map<string, () => Promise<Blob>>();
  for (let p = 0, i = final.getUint16(f + 10, true); i > 0; i--) {
    if (indice.getUint32(p, true) !== 0x02014b50) throw new Error('O arquivo zip está estragado');
    const metodo = indice.getUint16(p + 10, true);
    const crc = indice.getUint32(p + 16, true);
    const tamanho = indice.getUint32(p + 20, true);
    const tamanhoNome = indice.getUint16(p + 28, true);
    const posicao = indice.getUint32(p + 42, true);
    const nome = new TextDecoder().decode(new Uint8Array(indice.buffer, p + 46, tamanhoNome));
    arquivos.set(nome, async () => {
      const local = await ler(posicao, posicao + 30);
      const inicio = posicao + 30 + local.getUint16(26, true) + local.getUint16(28, true);
      let conteudo = zip.slice(inicio, inicio + tamanho);
      if (metodo === 8) conteudo = await new Response(conteudo.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      else if (metodo !== 0) throw new Error('Tipo de zip desconhecido');
      if (crc32(new Uint8Array(await conteudo.arrayBuffer())) !== crc) throw new Error(`${nome} está estragado`);
      return conteudo;
    });
    p += 46 + tamanhoNome + indice.getUint16(p + 30, true) + indice.getUint16(p + 32, true);
  }
  return arquivos;
}
