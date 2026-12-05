import { Component, ElementRef, inject, input, output, signal } from '@angular/core';

// Botão de três pontinhos (⋮) que abre "Editar" e "Apagar".
// Apagar pede confirmação dentro do próprio menu.
@Component({
  selector: 'app-menu-acoes',
  host: {
    '(document:click)': 'cliqueFora($event)',
    '(keydown.escape)': 'fechar(true)',
  },
  template: `
    <button
      #gatilho
      type="button"
      class="pontos"
      aria-haspopup="menu"
      [attr.aria-expanded]="aberto()"
      [attr.aria-label]="'Opções de ' + oque()"
      (click)="alternar()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="5" r="2.2" /><circle cx="12" cy="12" r="2.2" /><circle cx="12" cy="19" r="2.2" />
      </svg>
    </button>
    @if (aberto()) {
      <div class="menu" role="menu">
        @if (!confirmando()) {
          @if (editavel()) {
            <button type="button" role="menuitem" (click)="escolherEditar()">Editar</button>
          }
          <button type="button" role="menuitem" class="perigo" (click)="confirmando.set(true)">Apagar</button>
        } @else {
          <p class="pergunta">Apagar {{ oque() }}?</p>
          <div class="sim-nao">
            <button type="button" role="menuitem" class="sim" (click)="confirmarApagar()">Sim</button>
            <button type="button" role="menuitem" (click)="confirmando.set(false)">Não</button>
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host { position: relative; display: inline-flex; }
    .pontos {
      width: 36px;
      height: 36px;
      display: grid;
      place-items: center;
      padding: 0;
      border: 2px solid transparent;
      background: none;
      color: var(--tinta);
    }
    .pontos:hover, .pontos[aria-expanded='true'] {
      border-color: var(--tinta);
      background: var(--superficie);
      box-shadow: 2px 2px 0 var(--tinta);
    }
    svg { width: 20px; height: 20px; fill: currentColor; }
    .menu {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 30;
      min-width: 9.5rem;
      display: flex;
      flex-direction: column;
      background: var(--superficie);
      border: 3px solid var(--tinta);
      box-shadow: var(--sombra);
    }
    .menu > button, .sim-nao button {
      border: 0;
      background: none;
      padding: 0.65rem 0.9rem;
      min-height: 44px;
      text-align: left;
      font-weight: 700;
    }
    .menu > button + button { border-top: 2px solid var(--tinta); }
    .menu button:hover { background: var(--marca); color: var(--sobre-cor); }
    .perigo { color: var(--tinta-clara); }
    .pergunta { padding: 0.6rem 0.9rem 0.3rem; font-weight: 700; font-size: 0.9rem; }
    .sim-nao { display: flex; border-top: 2px solid var(--tinta); }
    .sim-nao button { flex: 1; text-align: center; }
    .sim-nao button + button { border-left: 2px solid var(--tinta); }
    .sim-nao .sim { background: var(--vermelho); color: var(--branco); }
    .sim-nao .sim:hover { background: var(--tinta); color: var(--inverso); }
  `,
})
export class MenuAcoes {
  private readonly el = inject(ElementRef<HTMLElement>);

  readonly oque = input('');
  readonly editavel = input(true);
  readonly editar = output<void>();
  readonly apagar = output<void>();

  protected readonly aberto = signal(false);
  protected readonly confirmando = signal(false);

  protected alternar() {
    if (this.aberto()) this.fechar();
    else this.aberto.set(true);
  }
  protected escolherEditar() {
    this.fechar();
    this.editar.emit();
  }
  protected confirmarApagar() {
    this.fechar();
    this.apagar.emit();
  }
  protected fechar(focarBotao = false) {
    if (!this.aberto()) return;
    this.aberto.set(false);
    this.confirmando.set(false);
    if (focarBotao) this.el.nativeElement.querySelector('.pontos')?.focus();
  }
  protected cliqueFora(e: Event) {
    // composedPath guarda o caminho do clique mesmo se o botão clicado sumir da tela (ex.: Apagar → Sim/Não)
    if (!e.composedPath().includes(this.el.nativeElement)) this.fechar();
  }
}
