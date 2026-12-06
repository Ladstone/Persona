// Versão do celular: não há servidor. Os pedidos a /api são respondidos dentro do app, com os dados guardados no aparelho.
import { HttpInterceptorFn } from '@angular/common/http';
import { servidorLocal } from './local/servidor-local';

export { enderecoFoto } from './local/fotos';
export const interceptadores: HttpInterceptorFn[] = [servidorLocal];
export const usarServiceWorker = false; // os arquivos do app já estão no aparelho
export const avisoSemDados = 'Não foi possível abrir os dados guardados neste aparelho. Feche o app e abra de novo.';
