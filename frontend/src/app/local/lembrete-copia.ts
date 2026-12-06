import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PersonaStore } from '../persona.store';
import { copiaDaContaGoogle, esquecerCopiaDaContaGoogle } from './conta-google';
import { Copia, abrirCopia, horaDeLembrar, lembrarDepois } from './copias';

// Avisos no topo do app: a cópia que o Android trouxe da conta Google e, uma vez por mês, o lembrete da cópia completa.
@Component({
  selector: 'app-lembrete-copia',
  imports: [RouterLink],
  template: `
    @if (achada(); as c) {
      <div class="lembrete folha" role="status">
        <strong>Encontrei seus dados de {{ dia(c.quando) }} na sua conta Google.</strong>
        <span>As fotos não vêm junto. Se tiver uma cópia completa, abra por ela.</span>
        @if (falhou()) {
          <span role="alert">Não foi possível trazer os dados. Tente de novo.</span>
        }
        <div class="botoes">
          <button type="button" class="btn btn-primario" [disabled]="ocupado()" (click)="trazer(c)">Trazer de volta</button>
          <a class="btn" routerLink="/backup">Abrir cópia completa</a>
          <button type="button" class="btn" [disabled]="ocupado()" (click)="dispensar()">Não usar</button>
        </div>
      </div>
    } @else if (mostrar()) {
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
    .btn { display: inline-flex; align-items: center; min-height: 44px; text-decoration: none; font-weight: 700; color: var(--tinta); }
    .btn-primario { color: var(--branco); }
  `,
})
export class LembreteCopia {
  private readonly store = inject(PersonaStore);
  protected readonly mostrar = signal(horaDeLembrar());
  protected readonly achada = signal<Copia | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly falhou = signal(false);

  constructor() {
    copiaDaContaGoogle().then((c) => this.achada.set(c), console.error);
  }
  protected dia(quando: number) {
    return new Date(quando).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  protected async trazer(c: Copia) {
    this.ocupado.set(true);
    this.falhou.set(false);
    try {
      await (await abrirCopia(c)).trocar();
      await esquecerCopiaDaContaGoogle();
      await this.store.carregar();
    } catch (e) {
      console.error(e);
      this.falhou.set(true);
    } finally {
      this.ocupado.set(false);
    }
  }
  protected async dispensar() {
    await esquecerCopiaDaContaGoogle();
    this.achada.set(null);
  }
  protected fechar() {
    lembrarDepois();
    this.mostrar.set(false);
  }
}
