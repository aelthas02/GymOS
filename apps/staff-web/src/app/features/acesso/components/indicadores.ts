import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface Indicador {
  rotulo: string;
  valor: string;
  legenda: string;
  tom?: 'ok' | 'alerta';
}

/** A faixa de quatro indicadores das abas (valor de 28 px, como nas referências). */
@Component({
  selector: 'app-indicadores',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
    }
    section {
      box-sizing: border-box;
      flex: 1 1 200px;
      min-width: 0;
      padding: 16px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .rotulo {
      color: var(--muted);
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .valor {
      margin-top: 2px;
      font-size: 28px;
      font-weight: var(--font-weight-bold);
    }
    .valor--ok {
      color: var(--badge-ok-fg);
    }
    .valor--alerta {
      color: var(--badge-late-fg);
    }
    .legenda {
      margin-top: 2px;
      color: var(--muted);
      font-size: 12px;
    }
  `,
  template: `
    @for (item of itens(); track item.rotulo) {
      <section>
        <div class="rotulo">{{ item.rotulo }}</div>
        <div
          class="valor"
          [class.valor--ok]="item.tom === 'ok'"
          [class.valor--alerta]="item.tom === 'alerta'"
        >
          {{ item.valor }}
        </div>
        <div class="legenda">{{ item.legenda }}</div>
      </section>
    }
  `,
})
export class Indicadores {
  readonly itens = input.required<readonly Indicador[]>();
}
