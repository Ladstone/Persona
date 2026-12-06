import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { horaDeLembrar, lembrarDepois } from './copias';

// Uma vez por mês, lembra de guardar uma cópia completa fora do celular.
@Component({
  selector: 'app-lembrete-copia',
  imports: [RouterLink],
  template: `
    @if (mostrar()) {
      <div class="lembrete folha" role="status">
        <strong>Faz mais de um mês que você não salva uma cópia completa.</strong>
        <div class="botoes">
          <a class="btn btn-primario" routerLink="/backup" (click)="fechar()">Ir para o backup</a>
          <button type="button" class="btn" (click)="fechar()">Agora não</button>
        </div>
      </div>
    }
  `,
  styles: `
    .lembrete { display: grid; gap: 0.75rem; margin-bottom: 1.25rem; }
    .botoes { display: flex; flex-wrap: wrap; gap: 0.75rem; }
    .btn { display: inline-flex; align-items: center; min-height: 44px; text-decoration: none; font-weight: 700; }
    a.btn { color: var(--branco); }
  `,
})
export class LembreteCopia {
  protected readonly mostrar = signal(horaDeLembrar());
  protected fechar() {
    lembrarDepois();
    this.mostrar.set(false);
  }
}
