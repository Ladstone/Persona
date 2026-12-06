import { Component, ElementRef, Injector, OnDestroy, afterNextRender, computed, inject, linkedSignal, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PersonaStore } from '../persona.store';
import { Estrelas } from '../components/estrelas';
import { MenuAcoes } from '../components/menu-acoes';

// Página do álbum: capa, estrelas, o que achei e uma observação embaixo de cada música.
@Component({
  selector: 'app-album',
  imports: [RouterLink, Estrelas, MenuAcoes],
  styleUrl: './album.css',
  template: `
    <div class="topo">
      <a class="voltar" routerLink="/musicas">‹ Todos os álbuns</a>
      @if (album(); as a) {
        <app-menu-acoes [editavel]="false" [oque]="a.titulo" (apagar)="apagar(a.id)" />
      }
    </div>

    @if (album(); as a) {
      <div class="colunas">
        <section class="ficha" aria-label="Álbum">
          @if (a.capa && !semCapa()) {
            <img class="capa" [src]="a.capa" [alt]="'Capa de ' + a.titulo" (error)="semCapa.set(true)" />
          } @else {
            <div class="capa capa-falsa" aria-hidden="true">{{ a.titulo }}</div>
          }
          <div>
            <h1>{{ a.titulo }}</h1>
            <p class="muted">{{ a.artista }}</p>
          </div>
          <app-estrelas class="estrelas" [valor]="a.estrelas" (valorChange)="store.atualizarAlbum(a.id, { estrelas: $event })" />
          <label class="data">
            Escutei em
            <input #dia class="campo" type="date" [value]="a.data" [max]="store.hoje" (change)="mudarData(a.id, dia)" />
          </label>
        </section>

        <div class="textos">
          <label class="achei">
            O que achei
            <textarea #t class="campo" rows="4" [value]="comentario()" (input)="digitou(t.value)" (change)="salvarComentario()"></textarea>
          </label>

          <section aria-label="Músicas do álbum">
            <h2>Músicas</h2>
            @if (a.faixas.length) {
              <ol class="faixas">
                @for (f of a.faixas; track $index; let n = $index) {
                  <li>
                    <div class="faixa">
                      <span class="n muted">{{ n + 1 }}</span>
                      <span class="nome">{{ f.nome }}</span>
                      @if (f.segundos) {
                        <span class="tempo muted">{{ tempo(f.segundos) }}</span>
                      }
                      <button
                        type="button"
                        class="anotar"
                        [class.oculto]="f.obs || anotando() === n"
                        [attr.aria-label]="'Escrever observação de ' + f.nome"
                        title="Observação"
                        (click)="anotar(n, f.obs)"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11h-9l-4 4v-4H4zM12 8v5M9.5 10.5h5" /></svg>
                      </button>
                    </div>
                    @if (anotando() === n) {
                      <form class="editar" (submit)="$event.preventDefault(); salvarObs(a.id, n, o.value)">
                        <textarea #o class="campo" rows="3" maxlength="5000" [attr.aria-label]="'Observação de ' + f.nome" [value]="f.obs" (keydown.escape)="anotando.set(null)"></textarea>
                        <div class="botoes">
                          <button type="submit" class="btn btn-primario" [disabled]="salvando()">Salvar</button>
                          <button type="button" class="btn" (click)="anotando.set(null)">Cancelar</button>
                        </div>
                      </form>
                    } @else if (f.obs) {
                      <button type="button" class="obs" [attr.aria-label]="'Editar observação de ' + f.nome + ': ' + f.obs" (click)="anotar(n, f.obs)">{{ f.obs }}</button>
                    }
                  </li>
                }
              </ol>
            } @else {
              <div class="sem-faixas">
                <p class="muted" role="status">{{ avisoFaixas() }}</p>
                <button type="button" class="btn" [disabled]="buscandoFaixas()" (click)="buscarFaixas(a.id)">{{ buscandoFaixas() ? 'Buscando…' : 'Buscar músicas' }}</button>
              </div>
            }
          </section>
        </div>
      </div>
    } @else if (!store.carregando()) {
      <p class="muted">Este álbum não existe mais.</p>
    }
  `,
})
export class PaginaAlbum implements OnDestroy {
  protected readonly store = inject(PersonaStore);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly album = computed(() => this.store.albuns().find((a) => a.id === this.id));
  protected readonly semCapa = signal(false);

  protected mudarData(id: number, campo: HTMLInputElement) {
    if (campo.value) this.store.atualizarAlbum(id, { data: campo.value });
    else campo.value = this.album()?.data ?? '';
  }
  protected tempo(s: number) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  protected async apagar(id: number) {
    clearTimeout(this.espera);
    this.pendente = false;
    await this.store.apagarAlbum(id);
    if (!this.album()) this.router.navigate(['/musicas']);
  }

  // ---------- o que achei: salva sozinho, como as notas ----------
  // rascunho local: a resposta de um salvamento não pode apagar o que foi digitado depois
  private readonly carregado = computed(() => !!this.album());
  protected readonly comentario = linkedSignal({ source: this.carregado, computation: () => untracked(this.album)?.comentario ?? '' });
  private espera?: ReturnType<typeof setTimeout>;
  private pendente = false;
  protected digitou(texto: string) {
    this.comentario.set(texto);
    this.pendente = true;
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.salvarComentario(), 800);
  }
  protected salvarComentario() {
    clearTimeout(this.espera);
    if (!this.pendente) return;
    this.pendente = false;
    this.store.atualizarAlbum(this.id, { comentario: this.comentario() });
  }
  ngOnDestroy() {
    this.salvarComentario();
  }

  // ---------- observação de cada música ----------
  protected readonly anotando = signal<number | null>(null);
  protected readonly salvando = signal(false);
  protected anotar(n: number, obs: string) {
    this.anotando.set(n);
    afterNextRender(
      () => {
        const campo = this.el.nativeElement.querySelector<HTMLTextAreaElement>('.editar textarea');
        campo?.focus();
        campo?.setSelectionRange(obs.length, obs.length);
      },
      { injector: this.injector },
    );
  }
  protected async salvarObs(id: number, n: number, obs: string) {
    this.salvando.set(true);
    const ok = await this.store.anotarFaixa(id, n, obs);
    this.salvando.set(false);
    // se falhou, o campo continua aberto com o texto; se já abriu outra música, não fecha a outra
    if (ok && this.anotando() === n) this.anotando.set(null);
  }

  // ---------- álbum que ficou sem músicas (sem internet, ou registrado só pelo nome) ----------
  protected readonly buscandoFaixas = signal(false);
  protected readonly avisoFaixas = signal('As músicas deste álbum não foram encontradas.');
  protected async buscarFaixas(id: number) {
    this.buscandoFaixas.set(true);
    const a = await this.store.buscarFaixas(id);
    this.buscandoFaixas.set(false);
    if (a && !a.faixas.length) this.avisoFaixas.set('A busca não achou as músicas deste álbum.');
  }
}
