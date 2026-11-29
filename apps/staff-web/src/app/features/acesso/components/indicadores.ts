import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface Indicador {
  rotulo: string;
  valor: string;
  legenda: string;
  tom?: 'ok' | 'alerta';
  /** Com ela a legenda é um botão; o texto diz o que ele faz (para leitor de tela). */
  acao?: string;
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
    button.legenda {
      display: block;
      padding: 0;
      border: 0;
      background: none;
      font-family: inherit;
      text-align: left;
      cursor: pointer;
    }
    button.legenda:hover {
      text-decoration: underline;
    }
    button.legenda:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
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
        @if (item.acao) {
          <button type="button" class="legenda" [title]="item.acao" (click)="acionar.emit()">
            {{ item.legenda }} <span class="ui-sr-only">({{ item.acao }})</span>
          </button>
        } @else {
          <div class="legenda">{{ item.legenda }}</div>
        }
      </section>
    }
  `,
})
export class Indicadores {
  readonly itens = input.required<readonly Indicador[]>();
  /** A legenda com ação foi tocada (só um indicador por tela tem). */
  readonly acionar = output<void>();
}
