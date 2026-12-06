// Entrega um arquivo para a pessoa guardar onde quiser. No navegador é um download.
export async function entregarArquivo(nome: string, arquivo: Blob): Promise<void> {
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
