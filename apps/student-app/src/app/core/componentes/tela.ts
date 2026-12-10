import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type ConfiguracaoDeTutorial,
  ErrorState,
  Icon,
  NoPermissionState,
  Skeleton,
  TutorialOverlay,
} from '@gymos/ui';
import { ContadorDeAvisos } from '../avisos/contador-de-avisos';
import type { EstadoDoRecurso } from '../recurso';
import { Historico } from '../shell/historico';

/**
 * Moldura das telas do app: o cabeçalho (com o "?" e, fora das abas, o "Voltar") e os estados de carregando, erro e sem
 * permissão. Com `tutorial`, o "?" desenha os passos sobre os blocos marcados com `data-tutorial`;
 * sem ele (telas sem referência), leva à Ajuda. O conteúdo só aparece com a tela pronta.
 */
@Component({
  selector: 'app-tela',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, Skeleton, ErrorState, NoPermissionState, TutorialOverlay],
  styles: `
    :host {
      display: block;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 16px 16px 12px;
    }
    .inicio {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .voltar {
      flex: none;
      width: 44px;
      height: 44px;
      margin-left: -8px;
      padding: 0 0 4px;
      border: 0;
      border-radius: var(--radius-control);
      background: none;
      color: var(--ink);
      font: 32px/1 var(--font);
      cursor: pointer;
    }
    .textos {
      min-width: 0;
    }
    .sobre {
      font-size: 14px;
      line-height: 20px;
      color: var(--muted);
    }
    h1 {
      margin: 0;
      font-size: 24px;
      line-height: 32px;
      font-weight: var(--font-weight-bold);
      letter-spacing: -0.01em;
      overflow-wrap: anywhere;
    }
    .acoes {
      display: flex;
      flex: none;
      gap: 8px;
    }
    .acoes a,
    .acoes button {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 16px var(--font);
      text-decoration: none;
      cursor: pointer;
    }
    .acoes .sino {
      position: relative;
    }
    .contador {
      position: absolute;
      top: -6px;
      right: -6px;
      box-sizing: border-box;
      min-width: 20px;
      height: 20px;
      padding: 0 5px;
      border: 2px solid var(--page);
      border-radius: 10px;
      background: var(--accent-strong);
      color: var(--on-accent-strong);
      font: var(--font-weight-bold) 11px/16px var(--font);
      text-align: center;
      animation: contador-entra 240ms cubic-bezier(0.2, 0.9, 0.3, 1.3);
    }
    @keyframes contador-entra {
      from {
        transform: scale(0.4);
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .contador {
        animation: none;
      }
    }
    .corpo {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 0 16px 16px;
    }
    .corpo-carregando {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
  `,
  template: `
    <header>
      <div class="inicio">
        @if (voltar(); as origem) {
          <button
            type="button"
            class="voltar"
            aria-label="Voltar"
            (click)="historico.voltar(origem)"
          >
            ‹
          </button>
        }
        <!-- Só o Início põe o logotipo aqui. -->
        <ng-content select="[marca]" />
        <div class="textos">
          @if (sobretitulo()) {
            <div class="sobre">{{ sobretitulo() }}</div>
          }
          <h1>{{ titulo() }}</h1>
        </div>
      </div>
      <div class="acoes">
        @if (mostrarSino()) {
          <a class="sino" routerLink="/avisos" [attr.aria-label]="rotuloDoSino()">
            <ui-icon name="sino" [size]="20" />
            @if (avisos.naoLidos(); as total) {
              <span class="contador" aria-hidden="true">{{ total > 99 ? '99+' : total }}</span>
            }
          </a>
        }
        @if (tutorial()) {
          <button type="button" aria-label="Ajuda" (click)="explicando.set(true)">?</button>
        } @else if (ajuda()) {
          <a routerLink="/ajuda" aria-label="Ajuda">?</a>
        }
      </div>
    </header>
    <div class="corpo">
      @switch (estado()) {
        @case ('carregando') {
          <div role="status" aria-label="Carregando" class="corpo-carregando">
            <ui-skeleton height="96px" />
            <ui-skeleton height="180px" />
          </div>
        }
        @case ('erro') {
          <ui-error-state
            heading="Não foi possível carregar"
            description="Confira a conexão e tente de novo."
            (retry)="tentar.emit()"
          />
        }
        @case ('sem-permissao') {
          <ui-no-permission-state />
        }
        @default {
          <ng-content />
        }
      }
    </div>
    @if (tutorial(); as passos) {
      <ui-tutorial-overlay [config]="passos" [(open)]="explicando" />
    }
  `,
})
export class Tela {
  readonly titulo = input.required<string>();
  readonly sobretitulo = input<string>();
  readonly estado = input<EstadoDoRecurso>('pronto');
  /** Sino dos avisos com o selo de não lidos; por padrão, só nas telas sem "Voltar" (as abas). */
  readonly sino = input<boolean>();
  readonly ajuda = input(true);
  readonly tutorial = input<ConfiguracaoDeTutorial>();
  /** Nas telas fora das 5 abas: a aba de origem, para quando não há tela anterior. */
  readonly voltar = input<string>();
  readonly tentar = output<void>();

  protected readonly historico = inject(Historico);
  protected readonly explicando = signal(false);
  protected readonly avisos = inject(ContadorDeAvisos);
  protected readonly mostrarSino = computed(() => this.sino() ?? !this.voltar());
  protected readonly rotuloDoSino = computed(() => {
    const total = this.avisos.naoLidos();
    if (total === 0) {
      return 'Avisos';
    }
    return total === 1 ? 'Avisos, 1 não lido' : `Avisos, ${total} não lidos`;
  });
}
