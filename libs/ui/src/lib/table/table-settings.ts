import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { Icon } from '../icon/icon';
import type { TableColumn, TableDensity } from './table';

let proximo = 0;

const DENSIDADES: readonly { valor: TableDensity; rotulo: string }[] = [
  { valor: 'comfortable', rotulo: 'Confortável' },
  { valor: 'compact', rotulo: 'Compacta' },
];

/**
 * Botão "Exibição" de uma `ui-table`: densidade das linhas e colunas visíveis. Não guarda nada;
 * quem usa liga `density` e `hidden` na tabela e decide onde salvar a preferência.
 */
@Component({
  selector: 'ui-table-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: {
    '(document:click)': 'cliqueFora($event)',
    '(keydown.escape)': 'fecharEDevolverFoco()',
  },
  styles: `
    :host {
      position: relative;
      display: inline-block;
    }
    .ui-ts__gatilho {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 40px;
      padding: 0 14px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 13px var(--font);
      cursor: pointer;
    }
    .ui-ts__gatilho:hover {
      background: var(--page);
    }
    .ui-ts__painel {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 30;
      display: flex;
      flex-direction: column;
      gap: 14px;
      width: 240px;
      padding: 14px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      box-shadow: 0 12px 32px color-mix(in srgb, var(--scrim) 18%, transparent);
    }
    fieldset {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-bottom: 6px;
      padding: 0;
      color: var(--muted);
      font-size: 11px;
      font-weight: var(--font-weight-semibold);
      letter-spacing: 0.8px;
      text-transform: uppercase;
    }
    .ui-ts__segmentos {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      padding: 3px;
      border-radius: var(--radius-control);
      background: var(--page);
    }
    .ui-ts__segmentos button {
      min-height: 34px;
      border: 0;
      border-radius: 8px;
      background: none;
      color: var(--muted);
      font: var(--font-weight-semibold) 13px var(--font);
      cursor: pointer;
    }
    .ui-ts__segmentos button[aria-pressed='true'] {
      background: var(--surface);
      color: var(--ink);
      box-shadow: 0 1px 3px color-mix(in srgb, var(--scrim) 16%, transparent);
    }
    label {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 32px;
      font-size: 14px;
      cursor: pointer;
    }
    input {
      width: 16px;
      height: 16px;
      margin: 0;
      accent-color: var(--accent);
    }
    .ui-ts__gatilho:focus-visible,
    .ui-ts__segmentos button:focus-visible,
    input:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
  `,
  template: `
    <button
      type="button"
      class="ui-ts__gatilho"
      aria-haspopup="true"
      [attr.aria-expanded]="aberto()"
      [attr.aria-controls]="aberto() ? id : null"
      (click)="aberto.set(!aberto())"
    >
      <ui-icon name="colunas" [size]="16" />
      {{ label() }}
    </button>
    @if (aberto()) {
      <div class="ui-ts__painel" role="group" [id]="id" [attr.aria-label]="label()">
        <fieldset>
          <legend>Densidade</legend>
          <div class="ui-ts__segmentos">
            @for (opcao of densidades; track opcao.valor) {
              <button
                type="button"
                [attr.aria-pressed]="density() === opcao.valor"
                (click)="density.set(opcao.valor)"
              >
                {{ opcao.rotulo }}
              </button>
            }
          </div>
        </fieldset>
        @if (opcionais().length > 0) {
          <fieldset>
            <legend>Colunas</legend>
            @for (coluna of opcionais(); track coluna.key) {
              <label>
                <input
                  type="checkbox"
                  [checked]="!escondida(coluna.key)"
                  (change)="alternar(coluna.key)"
                />
                {{ coluna.label }}
              </label>
            }
          </fieldset>
        }
      </div>
    }
  `,
})
export class TableSettings {
  readonly columns = input.required<readonly TableColumn[]>();
  readonly density = model<TableDensity>('comfortable');
  /** Chaves das colunas escondidas. */
  readonly hidden = model<readonly string[]>([]);
  readonly label = input('Exibição');

  protected readonly id = `ui-table-settings-${++proximo}`;
  protected readonly densidades = DENSIDADES;
  protected readonly aberto = signal(false);
  protected readonly opcionais = computed(() =>
    this.columns().filter((coluna) => coluna.hideable !== false && coluna.label.trim() !== ''),
  );

  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  protected escondida(chave: string): boolean {
    return this.hidden().includes(chave);
  }

  protected alternar(chave: string): void {
    const atuais = this.hidden();
    this.hidden.set(
      atuais.includes(chave) ? atuais.filter((item) => item !== chave) : [...atuais, chave],
    );
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (this.aberto() && !this.elemento.nativeElement.contains(evento.target as Node)) {
      this.aberto.set(false);
    }
  }

  protected fecharEDevolverFoco(): void {
    if (!this.aberto()) return;
    this.aberto.set(false);
    this.elemento.nativeElement.querySelector<HTMLElement>('.ui-ts__gatilho')?.focus();
  }
}
