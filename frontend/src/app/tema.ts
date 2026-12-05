import { Injectable, computed, effect, signal } from '@angular/core';

export type Tema = 'sistema' | 'claro' | 'escuro';
const CHAVE = 'persona-tema';

// Tema claro/escuro. "sistema" segue o que o celular ou computador estiver usando.
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly consulta = matchMedia('(prefers-color-scheme: dark)');
  private readonly sistemaEscuro = signal(this.consulta.matches);

  readonly escolha = signal<Tema>(this.ler());
  readonly ativo = computed(() => {
    const e = this.escolha();
    return e === 'sistema' ? (this.sistemaEscuro() ? 'escuro' : 'claro') : e;
  });

  constructor() {
    this.consulta.addEventListener('change', (e) => this.sistemaEscuro.set(e.matches));
    effect(() => {
      document.documentElement.dataset['tema'] = this.ativo();
      localStorage.setItem(CHAVE, this.escolha());
    });
  }

  alternar() {
    this.escolha.set(this.ativo() === 'escuro' ? 'claro' : 'escuro');
  }

  private ler(): Tema {
    const t = localStorage.getItem(CHAVE);
    return t === 'claro' || t === 'escuro' ? t : 'sistema';
  }
}
