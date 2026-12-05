import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-mais',
  imports: [RouterLink],
  styleUrl: './mais.css',
  template: `
    <h1>Mais</h1>
    <ul class="folha">
      <li><a routerLink="/notas">Notas</a></li>
      <li><a routerLink="/metas">Metas</a></li>
    </ul>
  `,
})
export class Mais {}
