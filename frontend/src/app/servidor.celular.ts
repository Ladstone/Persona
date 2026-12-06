// Versão do celular: não há servidor. Os pedidos a /api são respondidos dentro do app, com os dados guardados no aparelho.
import { HttpInterceptorFn } from '@angular/common/http';
import { Type } from '@angular/core';
import { Routes } from '@angular/router';
import { LembreteCopia } from './local/lembrete-copia';
import { servidorLocal } from './local/servidor-local';

export { enderecoFoto } from './local/fotos';
export { novidadesDosJogos } from './local/todo-dia';
export const interceptadores: HttpInterceptorFn[] = [servidorLocal];
export const usarServiceWorker = false; // os arquivos do app já estão no aparelho
export const temBackup: boolean = true;
export const rotasBackup: Routes = [{ path: 'backup', loadComponent: () => import('./local/backup').then((m) => m.Backup), title: 'Backup · Persona' }];
export const lembrete: Type<unknown> | null = LembreteCopia;
export const avisoSemDados = 'Não foi possível abrir os dados guardados neste aparelho. Feche o app e abra de novo.';
