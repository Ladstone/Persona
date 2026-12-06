import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { temBackup } from '../servidor';
import { Tema, TemaService } from '../tema';

@Component({
  selector: 'app-mais',
  imports: [RouterLink],
  styleUrl: './mais.css',
  template: `
    <h1>Mais</h1>
    <ul class="folha">
      <li><a routerLink="/musicas">Músicas</a></li>
      <li><a routerLink="/notas">Notas</a></li>
      <li><a routerLink="/metas">Metas</a></li>
      @if (temBackup) {
        <li><a routerLink="/backup">Backup</a></li>
      }
    </ul>

    <h2 class="sub">Aparência</h2>
    <div class="opcoes" role="radiogroup" aria-label="Aparência">
      @for (o of opcoes; track o.valor) {
        <button type="button" role="radio" [attr.aria-checked]="tema.escolha() === o.valor" [class.ativa]="tema.escolha() === o.valor" (click)="tema.escolha.set(o.valor)">
          {{ o.nome }}
        </button>
      }
    </div>
  `,
})
export class Mais {
  protected readonly temBackup = temBackup;
  protected readonly tema = inject(TemaService);
  protected readonly opcoes: { valor: Tema; nome: string }[] = [
    { valor: 'sistema', nome: 'Automático' },
    { valor: 'claro', nome: 'Claro' },
    { valor: 'escuro', nome: 'Escuro' },
  ];
}
