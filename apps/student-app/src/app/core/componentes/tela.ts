import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type ConfiguracaoDeTutorial,
  ErrorState,
  Icon,
  NoPermissionState,
  Skeleton,
  TutorialOverlay,
} from '@gymos/ui';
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
      padding: 28px 20px 14px;
    }
    .inicio {
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }
    .voltar {
      flex: none;
      width: 44px;
      height: 44px;
      margin-left: -14px;
      padding: 0 0 4px;
      border: 0;
      border-radius: 14px;
      background: none;
      color: var(--ink);
      font: 30px/1 var(--font);
      cursor: pointer;
    }
    .sobre {
      font-size: 13px;
      color: var(--muted);
    }
    h1 {
      margin: 2px 0 0;
      font-size: 24px;
      font-weight: var(--font-weight-bold);
    }
    .acoes {
      display: flex;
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
      border-radius: 14px;
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 16px var(--font);
      text-decoration: none;
      cursor: pointer;
    }
    .corpo {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 0 20px 12px;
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
        <div>
          @if (sobretitulo()) {
            <div class="sobre">{{ sobretitulo() }}</div>
          }
          <h1>{{ titulo() }}</h1>
        </div>
      </div>
      <div class="acoes">
        @if (sino()) {
          <a routerLink="/avisos" aria-label="Avisos"><ui-icon name="sino" [size]="20" /></a>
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
            <br />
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
  readonly sino = input(false);
  readonly ajuda = input(true);
  readonly tutorial = input<ConfiguracaoDeTutorial>();
  /** Nas telas fora das 5 abas: a aba de origem, para quando não há tela anterior. */
  readonly voltar = input<string>();
  readonly tentar = output<void>();

  protected readonly historico = inject(Historico);
  protected readonly explicando = signal(false);
}
