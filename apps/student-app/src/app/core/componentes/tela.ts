import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ErrorState, Icon, NoPermissionState, Skeleton } from '@gymos/ui';
import type { EstadoDoRecurso } from '../recurso';

/**
 * Moldura das telas do app: o cabeçalho (com o "?" que leva à Ajuda) e os estados de carregando,
 * erro e sem permissão. O conteúdo só aparece com a tela pronta.
 */
@Component({
  selector: 'app-tela',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, Skeleton, ErrorState, NoPermissionState],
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
    .acoes a {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border: 1px solid var(--border);
      border-radius: 14px;
      background: var(--surface);
      color: var(--ink);
      font-size: 16px;
      font-weight: var(--font-weight-semibold);
      text-decoration: none;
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
      <div>
        @if (sobretitulo()) {
          <div class="sobre">{{ sobretitulo() }}</div>
        }
        <h1>{{ titulo() }}</h1>
      </div>
      <div class="acoes">
        @if (sino()) {
          <a routerLink="/avisos" aria-label="Avisos"><ui-icon name="bell" [size]="20" /></a>
        }
        @if (ajuda()) {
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
  `,
})
export class Tela {
  readonly titulo = input.required<string>();
  readonly sobretitulo = input<string>();
  readonly estado = input<EstadoDoRecurso>('pronto');
  readonly sino = input(false);
  readonly ajuda = input(true);
  readonly tentar = output<void>();
}
