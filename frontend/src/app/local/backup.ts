import { NgTemplateOutlet } from '@angular/common';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { PersonaStore } from '../persona.store';
import { Copia, CopiaInvalida, Restauracao, abrirCopia, abrirCopiaCompleta, anotarCompleta, criarCopiaCompleta, espacoUsado, listarCopias, ultimaCompleta } from './copias';
import { entregarArquivo } from './arquivos';

// fora do componente: a página é recriada quando os dados são recarregados, e o aviso precisa continuar lá
const aviso = signal<{ texto: string; erro?: boolean } | null>(null);

// Cópias de segurança (só na versão do celular): a completa, num arquivo, e as automáticas de cada dia.
@Component({
  selector: 'app-backup',
  styleUrl: './backup.css',
  template: `
    <h1>Backup</h1>

    @if (aviso(); as a) {
      <p class="folha aviso" [class.erro]="a.erro" [attr.role]="a.erro ? 'alert' : 'status'">{{ a.texto }}</p>
    }

    <section class="folha" aria-labelledby="t-completa">
      <h2 id="t-completa">Cópia completa</h2>
      <p class="muted">{{ ultima() ? 'Última: ' + dia(ultima()!) : 'Nenhuma ainda' }}</p>
      <div class="botoes">
        <button type="button" class="btn btn-primario" [disabled]="ocupado()" (click)="salvarCompleta()">Salvar cópia completa</button>
        <button type="button" class="btn" [disabled]="ocupado()" (click)="arquivo.click()">Abrir cópia</button>
        <input #arquivo type="file" accept=".zip,application/zip" hidden (change)="abrirArquivo(arquivo)" />
      </div>
      @if (escolhida()?.id === 'arquivo') {
        <ng-container [ngTemplateOutlet]="confirmar" />
      }
    </section>

    <section class="folha" aria-labelledby="t-automaticas">
      <h2 id="t-automaticas">Cópias automáticas</h2>
      <ul>
        @for (c of copias(); track c.id) {
          <li>
            <div class="linha">
              <span class="quando">
                <strong>{{ dia(c.quando) }}</strong>
                <span class="muted">{{ c.id.startsWith('antes-') ? 'antes de trocar os dados, ' : '' }}{{ hora(c.quando) }}</span>
              </span>
              <button type="button" class="btn" [disabled]="ocupado()" [attr.aria-label]="'Voltar para ' + dia(c.quando) + ', ' + hora(c.quando)" (click)="escolher(c)">Voltar</button>
            </div>
            @if (escolhida()?.id === c.id) {
              <ng-container [ngTemplateOutlet]="confirmar" />
            }
          </li>
        } @empty {
          <li class="muted vazio">Nenhuma ainda</li>
        }
      </ul>
    </section>

    @if (espaco(); as e) {
      <h2 id="t-espaco">Espaço usado</h2>
      <dl class="espaco" aria-labelledby="t-espaco">
        <div><dt>Cópias automáticas</dt><dd>{{ tamanho(e.copias) }}</dd></div>
        <div><dt>Fotos</dt><dd>{{ tamanho(e.fotos) }}</dd></div>
      </dl>
    }

    <ng-template #confirmar>
      @if (escolhida()?.restauracao; as r) {
        <div class="confirmar" role="group" aria-label="Confirmar">
          <p>
            <strong>Trocar os dados de agora pelos de {{ dia(r.quando) }}, {{ hora(r.quando) }}?</strong>
          </p>
          <p>{{ quantos(r.registros, 'registro', 'registros') }} e {{ quantos(r.fotos, 'foto', 'fotos') }}.</p>
          @if (r.fotosPerdidas) {
            <p>{{ r.fotosPerdidas === 1 ? '1 foto não volta' : r.fotosPerdidas + ' fotos não voltam' }}, porque já saíram deste aparelho.</p>
          }
          <div class="botoes">
            <button type="button" class="btn btn-primario" [disabled]="ocupado()" (click)="trocar(r)">Trocar</button>
            <button type="button" class="btn" [disabled]="ocupado()" (click)="escolhida.set(null)">Cancelar</button>
          </div>
        </div>
      }
    </ng-template>
  `,
  imports: [NgTemplateOutlet],
})
export class Backup implements OnDestroy {
  private readonly store = inject(PersonaStore);
  protected readonly aviso = aviso;
  protected readonly copias = signal<Copia[]>([]);
  protected readonly espaco = signal<{ copias: number; fotos: number } | null>(null);
  protected readonly ultima = signal(ultimaCompleta());
  protected readonly ocupado = signal(false);
  protected readonly escolhida = signal<{ id: string; restauracao: Restauracao } | null>(null);

  constructor() {
    this.atualizar();
  }
  ngOnDestroy() {
    if (!this.store.carregando()) aviso.set(null); // saiu da página
  }
  private async atualizar() {
    this.copias.set(await listarCopias());
    this.espaco.set(await espacoUsado());
  }

  protected dia(quando: number) {
    const d = new Date(quando);
    const outroAno = d.getFullYear() !== new Date().getFullYear();
    return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: outroAno ? 'numeric' : undefined });
  }
  protected hora(quando: number) {
    return new Date(quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  protected tamanho(bytes: number) {
    const mb = bytes / 1024 / 1024;
    return mb >= 1 ? `${mb.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB` : `${Math.ceil(bytes / 1024)} KB`;
  }
  protected quantos(n: number, um: string, varios: string) {
    return `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
  }

  // um trabalho por vez; se falhar, diz o que houve
  private async fazer(trabalho: () => Promise<void>, seFalhar: string) {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    aviso.set(null);
    try {
      await trabalho();
    } catch (e) {
      console.error(e);
      aviso.set({ texto: e instanceof CopiaInvalida ? e.message : seFalhar, erro: true });
    } finally {
      this.ocupado.set(false);
    }
  }

  protected salvarCompleta() {
    return this.fazer(async () => {
      const { nome, arquivo } = await criarCopiaCompleta();
      if (!(await entregarArquivo(nome, arquivo))) return;
      anotarCompleta();
      this.ultima.set(ultimaCompleta());
      aviso.set({ texto: `Cópia salva: ${nome} (${this.tamanho(arquivo.size)}).` });
    }, 'Não foi possível salvar a cópia. Tente de novo.');
  }
  protected abrirArquivo(campo: HTMLInputElement) {
    const arquivo = campo.files?.[0];
    campo.value = ''; // deixa escolher o mesmo arquivo outra vez
    if (!arquivo) return;
    this.escolhida.set(null);
    this.fazer(async () => this.escolhida.set({ id: 'arquivo', restauracao: await abrirCopiaCompleta(arquivo) }), 'Não foi possível abrir este arquivo.');
  }
  protected escolher(c: Copia) {
    this.escolhida.set(null);
    this.fazer(async () => this.escolhida.set({ id: c.id, restauracao: await abrirCopia(c) }), 'Não foi possível abrir esta cópia.');
  }
  protected trocar(r: Restauracao) {
    return this.fazer(async () => {
      const estragadas = await r.trocar();
      const faltou = estragadas ? ` ${this.quantos(estragadas, 'foto estava estragada', 'fotos estavam estragadas')} no arquivo e não ${estragadas === 1 ? 'voltou' : 'voltaram'}.` : '';
      aviso.set({ texto: `Pronto, seus dados são os de ${this.dia(r.quando)}, ${this.hora(r.quando)}.${faltou}` });
      await this.store.carregar();
    }, 'Não foi possível trocar os dados. Os de agora continuam como estavam.');
  }
}
