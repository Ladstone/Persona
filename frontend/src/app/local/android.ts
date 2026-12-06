// Jeito de app no Android: botão Voltar e virada do dia.
import { App } from '@capacitor/app';
import { noAndroid } from './arquivos';

function voltar() {
  const desenho = document.querySelector<HTMLButtonElement>('app-tela-desenho .btn-primario');
  const painel = document.querySelector('[role=dialog]');
  const canetinha = document.querySelector<HTMLButtonElement>('app-canetinha .caneta[aria-pressed=true]');
  if (desenho) desenho.click(); // "Pronto": voltar sem querer não pode perder o desenho
  else if (painel) painel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  else if (canetinha) canetinha.click(); // guarda a canetinha
  else if (location.pathname === '/') App.minimizeApp();
  else history.back();
}

// O app pode ficar dias aberto em segundo plano. Se o dia virou, recarrega, para "hoje" ser hoje.
const abertoEm = new Date().toDateString();
function conferirDia() {
  const escrevendo = document.activeElement?.matches('input, textarea, select');
  if (document.visibilityState === 'visible' && new Date().toDateString() !== abertoEm && !escrevendo) location.reload();
}

export function prepararAndroid() {
  document.addEventListener('visibilitychange', conferirDia);
  if (noAndroid) App.addListener('backButton', voltar);
}
