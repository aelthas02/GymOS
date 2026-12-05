import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { Modal } from '@gymos/ui';
import { RestaurarDemo } from './restaurar-demo';

/** Faixa fixa "Modo demonstração" acima das telas; o toque explica e oferece restaurar. */
@Component({
  selector: 'app-faixa-da-demo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Modal, RestaurarDemo],
  styles: `
    .faixa {
      display: block;
      width: 100%;
      min-height: 44px;
      padding: calc(var(--safe-top) + 6px) 20px 6px;
      border: 0;
      border-bottom: 1px solid var(--state-warn-border);
      background: var(--badge-soon-bg);
      color: var(--state-warn-fg);
      font: var(--font-weight-bold) 12px var(--font);
      cursor: pointer;
    }
  `,
  template: `
    <button type="button" class="faixa" aria-haspopup="dialog" (click)="aberta.set(true)">
      Modo demonstração
    </button>
    @if (aberta()) {
      <ui-modal [open]="true" (openChange)="aberta.set(false)" heading="Modo demonstração">
        <div class="pilha">
          <p class="recado">
            Os dados são fictícios e nada é cobrado nem enviado. Reserve, compre e renove à vontade:
            dá para voltar tudo ao estado original.
          </p>
          <app-restaurar-demo />
        </div>
      </ui-modal>
    }
  `,
})
export class FaixaDaDemo {
  protected readonly aberta = signal(false);
}
