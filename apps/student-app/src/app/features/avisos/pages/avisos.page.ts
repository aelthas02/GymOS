import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  type OnInit,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { type ConfiguracaoDeTutorial, EmptyState } from '@gymos/ui';
import { firstValueFrom } from 'rxjs';
import { ContadorDeAvisos } from '../../../core/avisos/contador-de-avisos';
import { Tela } from '../../../core/componentes/tela';
import { quandoFoi } from '../../../core/datas';
import { ehLinkInterno } from '../../../core/link-interno';
import { criarRecurso } from '../../../core/recurso';

type Aviso = Schemas['AvisoDto'];

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'filtros', numero: 1, texto: 'Veja só os não lidos' },
    { alvo: 'lista', numero: 2, texto: 'Toque para abrir e marcar como lido' },
  ],
};

@Component({
  selector: 'app-avisos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Tela],
  styles: `
    .marcar {
      align-self: flex-end;
      min-height: 44px;
      margin: -4px 0;
      padding: 0 4px;
      border: 0;
      background: none;
      color: var(--accent-text);
      font: var(--font-weight-semibold) 14px var(--font);
      cursor: pointer;
    }
    .marcar:disabled {
      opacity: 0.6;
      cursor: default;
    }
    .marcar:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .lista {
      padding: 4px 16px;
    }
    li:first-child {
      border-top: 0;
    }
    li button {
      display: flex;
      gap: 12px;
      width: 100%;
      min-height: 56px;
      padding: 12px 0;
      border: 0;
      background: none;
      color: var(--ink);
      font-family: var(--font);
      text-align: left;
      cursor: pointer;
    }
    .ponto {
      flex: none;
      width: 12px;
      height: 12px;
      margin-top: 4px;
      border-radius: 50%;
    }
    .ponto--novo {
      background: var(--accent-graphic);
    }
    .conteudo {
      flex: 1;
      min-width: 0;
    }
    .topo {
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    .topo b {
      font-size: 16px;
      line-height: 20px;
    }
    .quando {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
    }
    .texto {
      display: block;
      margin-top: 4px;
    }
  `,
  template: `
    <app-tela
      [tutorial]="tutorial"
      titulo="Avisos"
      voltar="/mais"
      [estado]="recurso.estado()"
      (tentar)="recurso.carregar()"
    >
      <div class="chips" role="group" aria-label="Filtro dos avisos" data-tutorial="filtros">
        <button
          type="button"
          class="chip"
          [attr.aria-pressed]="!soNaoLidos()"
          (click)="filtrar(false)"
        >
          Todos
        </button>
        <button
          type="button"
          class="chip"
          [attr.aria-pressed]="soNaoLidos()"
          (click)="filtrar(true)"
        >
          Não lidos {{ recurso.dados()?.naoLidos || '' }}
        </button>
      </div>
      @if (recurso.dados()?.naoLidos) {
        <button type="button" class="marcar" [disabled]="marcando()" (click)="marcarTodas()">
          Marcar todas como lidas
        </button>
      }

      @if (linhas().length) {
        <section class="cartao lista" data-tutorial="lista">
          <ul class="itens">
            @for (linha of linhas(); track linha.aviso.id) {
              <li>
                <button type="button" (click)="abrir(linha.aviso)">
                  <span class="ponto" [class.ponto--novo]="!linha.lido" aria-hidden="true"></span>
                  <span class="conteudo">
                    <span class="topo">
                      <b>{{ linha.aviso.titulo }}</b>
                      <span class="quando">{{ linha.quando }}</span>
                    </span>
                    <span class="apagado texto">{{ linha.aviso.texto }}</span>
                    @if (!linha.lido) {
                      <span class="ui-sr-only">Não lido. Toque para marcar como lido.</span>
                    }
                  </span>
                </button>
              </li>
            }
          </ul>
        </section>
        @if (recurso.dados()?.proximoCursor) {
          <button type="button" class="botao" (click)="carregarMais()">Carregar mais</button>
        }
      } @else {
        <ui-empty-state
          [heading]="soNaoLidos() ? 'Tudo lido' : 'Nenhum aviso por enquanto'"
          description="Os avisos da academia aparecem aqui."
        />
      }
    </app-tela>
  `,
})
export class AvisosPage implements OnInit {
  protected readonly tutorial = TUTORIAL;
  private readonly api = inject(CLIENTE_DA_API);
  private readonly router = inject(Router);
  private readonly contador = inject(ContadorDeAvisos);
  protected readonly marcando = signal(false);

  protected readonly soNaoLidos = signal(false);
  /** Quantas páginas foram pedidas com "Carregar mais". */
  private readonly anteriores = signal<Aviso[]>([]);
  private readonly cursor = signal<string | undefined>(undefined);

  protected readonly recurso = criarRecurso(() =>
    this.api.get('/api/app/avisos', {
      consulta: {
        ...(this.soNaoLidos() ? { naoLidos: true } : {}),
        ...(this.cursor() ? { cursor: this.cursor() } : {}),
      },
    }),
  );

  protected readonly linhas = computed(() => {
    const agora = new Date();
    return [...this.anteriores(), ...(this.recurso.dados()?.itens ?? [])].map((aviso) => ({
      aviso,
      lido: aviso.lido,
      quando: quandoFoi(aviso.criadoEm, agora),
    }));
  });

  constructor() {
    // A lista já traz o total de não lidos: o selo do sino acompanha sem outra chamada.
    effect(() => {
      const naoLidos = this.recurso.dados()?.naoLidos;
      if (naoLidos !== undefined) {
        untracked(() => this.contador.definir(naoLidos));
      }
    });
  }

  ngOnInit(): void {
    void this.recurso.carregar();
  }

  protected filtrar(soNaoLidos: boolean): void {
    this.soNaoLidos.set(soNaoLidos);
    void this.recarregar();
  }

  protected async carregarMais(): Promise<void> {
    const pagina = this.recurso.dados();
    if (!pagina?.proximoCursor) {
      return;
    }
    this.anteriores.update((itens) => [...itens, ...pagina.itens]);
    this.cursor.set(pagina.proximoCursor);
    await this.recurso.carregar();
  }

  protected async abrir(aviso: Aviso): Promise<void> {
    if (!aviso.lido) {
      try {
        await firstValueFrom(
          this.api.post('/api/app/avisos/{id}/lido', undefined as never, {
            caminho: { id: aviso.id },
          }),
        );
      } catch {
        // Sem conexão: o aviso continua como não lido.
        return;
      }
      this.contador.definir(Math.max(0, this.contador.naoLidos() - 1));
    }
    const destino = ehLinkInterno(aviso.link) ? aviso.link : null;
    if (destino && destino !== '/avisos') {
      await this.router.navigateByUrl(destino);
    } else {
      await this.recarregar();
    }
  }

  protected async marcarTodas(): Promise<void> {
    this.marcando.set(true);
    try {
      await firstValueFrom(this.api.post('/api/app/avisos/lidos', undefined as never));
      this.contador.definir(0);
      await this.recarregar();
    } catch {
      // Sem conexão: nada muda; o aluno tenta de novo.
    } finally {
      this.marcando.set(false);
    }
  }

  private async recarregar(): Promise<void> {
    this.anteriores.set([]);
    this.cursor.set(undefined);
    await this.recurso.carregar();
  }
}
