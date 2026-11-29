import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { catchError, map, of } from 'rxjs';

export const ENDERECO_DO_INSTALADOR = '/api/public/tenant/agente-catraca/instalador';

/**
 * "Baixar agente" (Passo 4 e Configurações, T24b). Só aparece com um instalador publicado: sem ele, ou
 * se a consulta falhar, não há link quebrado.
 */
@Component({
  selector: 'app-baixar-agente',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    a {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      min-height: 40px;
      padding: 0 16px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 13px var(--font);
      text-decoration: none;
      white-space: nowrap;
    }
    a:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
  `,
  template: `
    @if (disponivel()) {
      <a [href]="endereco" download>Baixar agente</a>
    }
  `,
})
export class BaixarAgente {
  protected readonly endereco = ENDERECO_DO_INSTALADOR;
  protected readonly disponivel = toSignal(
    inject(CLIENTE_DA_API)
      .get('/api/public/tenant/agente-catraca')
      .pipe(
        map((instalador) => instalador.disponivel),
        catchError(() => of(false)),
      ),
    { initialValue: false },
  );
}
