import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Button, Modal } from '@gymos/ui';
import { instanteDoCampo } from '../utils/apresentacao';

/** "Agendar": pede data e hora e devolve o instante em ISO. */
@Component({
  selector: 'app-janela-de-agendamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Modal],
  styles: `
    div {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      height: 44px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
  `,
  template: `
    <ui-modal [open]="aberta()" heading="Agendar" (openChange)="aoMudar($event)">
      <div appKeyboardSafe>
        <label for="agendar-quando">Data e hora (horário de Brasília)</label>
        <input
          id="agendar-quando"
          type="datetime-local"
          enterkeyhint="done"
          [value]="quando()"
          (input)="digitar($event)"
        />
      </div>
      <ui-button footer variant="accent" [disabled]="!quando()" (click)="confirmar()">
        Confirmar agendamento
      </ui-button>
      <ui-button footer variant="outline" (click)="cancelou.emit()">Cancelar</ui-button>
    </ui-modal>
  `,
})
export class JanelaDeAgendamento {
  readonly aberta = input(false);
  readonly confirmou = output<string>();
  readonly cancelou = output<void>();

  protected readonly quando = signal('');

  constructor() {
    effect(() => {
      if (this.aberta()) {
        this.quando.set('');
      }
    });
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.cancelou.emit();
    }
  }

  protected digitar(evento: Event): void {
    this.quando.set((evento.target as HTMLInputElement).value);
  }

  protected confirmar(): void {
    if (this.quando()) {
      this.confirmou.emit(instanteDoCampo(this.quando()));
    }
  }
}
