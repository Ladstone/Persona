// De onde vêm os dados. Esta é a versão do computador: os pedidos a /api vão para o backend (FastAPI).
// Na versão do celular, o build troca este arquivo por servidor.celular.ts (veja "celular" no angular.json).
import { HttpInterceptorFn } from '@angular/common/http';

export const interceptadores: HttpInterceptorFn[] = [];
export const usarServiceWorker = true;
export const avisoSemDados = 'Não foi possível carregar seus dados. Verifique se o servidor está rodando e recarregue a página.';

// endereço para mostrar na tela uma foto guardada como /api/imagens/<nome>
export function enderecoFoto(url: string): string {
  return url;
}
