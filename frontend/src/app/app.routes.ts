import { Routes } from '@angular/router';
import { Inicio } from './pages/inicio';
import { rotasBackup } from './servidor';

export const routes: Routes = [
  { path: '', component: Inicio, title: 'Persona', data: { largo: true } },
  { path: 'academia', loadComponent: () => import('./pages/academia').then((m) => m.Academia), title: 'Academia · Persona', data: { largo: true } },
  { path: 'estudo', loadComponent: () => import('./pages/estudo').then((m) => m.Estudo), title: 'Estudo · Persona' },
  { path: 'livros', loadComponent: () => import('./pages/livros').then((m) => m.Livros), title: 'Livros · Persona' },
  { path: 'filmes', loadComponent: () => import('./pages/filmes').then((m) => m.Filmes), title: 'Filmes · Persona' },
  { path: 'musicas', loadComponent: () => import('./pages/musicas').then((m) => m.Musicas), title: 'Músicas · Persona', data: { largo: true } },
  { path: 'musicas/:id', loadComponent: () => import('./pages/album').then((m) => m.PaginaAlbum), title: 'Álbum · Persona', data: { largo: true } },
  { path: 'notas', loadComponent: () => import('./pages/notas').then((m) => m.Notas), title: 'Notas · Persona' },
  { path: 'notas/:id', loadComponent: () => import('./pages/nota').then((m) => m.NotaEditor), title: 'Nota · Persona' },
  { path: 'metas', loadComponent: () => import('./pages/metas').then((m) => m.Metas), title: 'Metas · Persona' },
  { path: 'mais', loadComponent: () => import('./pages/mais').then((m) => m.Mais), title: 'Mais · Persona' },
  ...rotasBackup,
  { path: '**', redirectTo: '' },
];
