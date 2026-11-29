import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { Toggle } from '@gymos/ui';

/** Linha de regra: título e explicação à esquerda, interruptor à direita. */
@Component({
  selector: 'app-linha-com-chave',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Toggle],
  styles: `
    :host {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 10px 0;
      border-top: 1px solid var(--divider);
    }
    .linha__titulo {
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
    .linha__descricao {
      color: var(--muted);
      font-size: 12px;
    }
    ui-toggle {
      flex: none;
    }
    /* A chave do protótipo (42 × 24, acento com o botão em tinta). */
    :host ::ng-deep ui-toggle button {
      min-height: 24px;
      gap: 0;
    }
    :host ::ng-deep ui-toggle .ui-toggle__track {
      width: 42px;
      height: 24px;
    }
    :host ::ng-deep ui-toggle .ui-toggle__thumb {
      width: 18px;
      height: 18px;
      background: var(--ink);
    }
    /* A classe repetida passa a especificidade das regras do próprio ui-toggle. */
    :host ::ng-deep ui-toggle button .ui-toggle__track.ui-toggle__track {
      background: color-mix(in srgb, var(--muted) 27%, var(--surface));
    }
    :host ::ng-deep ui-toggle button[aria-checked='true'] .ui-toggle__track.ui-toggle__track {
      background: var(--accent);
    }
  `,
  template: `
    <div>
      <div class="linha__titulo">{{ titulo() }}</div>
      <div class="linha__descricao">{{ descricao() }}</div>
    </div>
    <ui-toggle
      [label]="titulo()"
      [hideLabel]="true"
      [disabled]="desabilitada()"
      [(checked)]="ligada"
    />
  `,
})
export class LinhaComChave {
  readonly titulo = input.required<string>();
  readonly descricao = input.required<string>();
  readonly desabilitada = input(false);
  readonly ligada = model(false);
}
