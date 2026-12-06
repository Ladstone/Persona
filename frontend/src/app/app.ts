import { NgComponentOutlet } from '@angular/common';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { PersonaStore } from './persona.store';
import { CamadaRiscos } from './riscos/camada-riscos';
import { Canetinha } from './riscos/canetinha';
import { RiscosService } from './riscos/riscos.service';
import { lembrete, temBackup } from './servidor';
import { TemaService } from './tema';

interface Secao {
  rota: string;
  nome: string;
  icone: string;
  movel?: boolean;
}

@Component({
  selector: 'app-root',
  imports: [CamadaRiscos, Canetinha, NgComponentOutlet, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly router = inject(Router);
  protected readonly store = inject(PersonaStore);
  protected readonly tema = inject(TemaService);
  protected readonly riscos = inject(RiscosService);
  protected readonly lembrete = lembrete;

  protected readonly secoes: Secao[] = [
    { rota: '/', nome: 'Calendário', icone: 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5M8 14h2M14 14h2M8 17h2', movel: true },
    { rota: '/academia', nome: 'Academia', icone: 'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12', movel: true },
    { rota: '/estudo', nome: 'Estudo', icone: 'M3 8l9-4 9 4-9 4zM7 10v5c0 1.5 2.5 3 5 3s5-1.5 5-3v-5', movel: true },
    { rota: '/livros', nome: 'Livros', icone: 'M5 4h6a2 2 0 012 2v14a2 2 0 00-2-2H5zM19 4h-6a2 2 0 00-2 2v14a2 2 0 012-2h6z', movel: true },
    { rota: '/filmes', nome: 'Filmes', icone: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4', movel: true },
    { rota: '/musicas', nome: 'Músicas', icone: 'M9 18V6l11-2v12M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z' },
    { rota: '/notas', nome: 'Notas', icone: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5' },
    { rota: '/metas', nome: 'Metas', icone: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8z' },
    ...(temBackup ? [{ rota: '/backup', nome: 'Backup', icone: 'M4 4h16v5H4zM5 9v11h14V9M10 13h4' }] : []),
  ];
  protected readonly secoesMovel = this.secoes.filter((s) => s.movel);

  // a página do calendário usa uma largura maior no desktop
  protected readonly largo = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => !!this.router.routerState.snapshot.root.firstChild?.data['largo']),
    ),
    { initialValue: false },
  );
}
