// De onde vêm os dados. Esta é a versão do computador: os pedidos a /api vão para o backend (FastAPI).
// Na versão do celular, o build troca este arquivo por servidor.celular.ts (veja "celular" no angular.json).
import { HttpInterceptorFn } from '@angular/common/http';
import { Type } from '@angular/core';
import { Routes } from '@angular/router';

export const interceptadores: HttpInterceptorFn[] = [];
export const usarServiceWorker = true;
// a página Backup e o lembrete de salvar uma cópia só existem no celular
export const temBackup: boolean = false;
export const rotasBackup: Routes = [];
export const lembrete: Type<unknown> | null = null;
export const avisoSemDados = 'Não foi possível carregar seus dados. Verifique se o servidor está rodando e recarregue a página.';

// no computador, quem atualiza os jogos é o backend
export async function novidadesDosJogos(): Promise<boolean> {
  return false;
}

// endereço para mostrar na tela uma foto guardada como /api/imagens/<nome>
export function enderecoFoto(url: string): string {
  return url;
}
