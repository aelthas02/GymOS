import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { Button, Field, FieldControl, ToastService } from '@gymos/ui';
import { finalize } from 'rxjs';
import { AoVivoStore } from '../data-access/ao-vivo.store';
import { mensagemDaApi } from '../utils/apresentacao';

const CAPACIDADE_MAXIMA = 100_000;

/** Janela "Capacidade da academia", aberta pela legenda de "Na academia agora". */
@Component({
  selector: 'app-formulario-de-capacidade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Field, FieldControl],
  styles: `
    form {
      display: flex;
      flex-direction: column;
      gap: 14px;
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
    input:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
  template: `
    <form novalidate (submit)="enviar($event, campo.value)">
      <ui-field
        label="Pessoas ao mesmo tempo"
        hint="Só informativa: ninguém é barrado por lotação. Deixe vazio para não mostrar."
        [error]="erro()"
      >
        <input
          #campo
          uiFieldControl
          type="number"
          inputmode="numeric"
          enterkeyhint="done"
          min="1"
          [value]="atual() ?? ''"
        />
      </ui-field>
      <div class="acoes">
        <ui-button variant="outline" (click)="concluido.emit()">Cancelar</ui-button>
        <ui-button type="submit" variant="accent" [loading]="salvando()">Salvar</ui-button>
      </div>
    </form>
  `,
})
export class FormularioDeCapacidade {
  private readonly store = inject(AoVivoStore);
  private readonly toast = inject(ToastService);

  readonly atual = input<number | null>(null);
  readonly concluido = output<void>();

  protected readonly erro = signal<string | undefined>(undefined);
  protected readonly salvando = signal(false);

  protected enviar(evento: Event, texto: string): void {
    evento.preventDefault();
    const valor = texto.trim() === '' ? null : Number(texto);
    if (valor !== null && !(Number.isInteger(valor) && valor >= 1 && valor <= CAPACIDADE_MAXIMA)) {
      this.erro.set(`Use um número inteiro de 1 a ${CAPACIDADE_MAXIMA}.`);
      return;
    }
    this.erro.set(undefined);
    this.salvando.set(true);
    this.store
      .salvarCapacidade(valor)
      .pipe(finalize(() => this.salvando.set(false)))
      .subscribe({
        next: () => {
          this.toast.show({ message: 'Capacidade salva.', tone: 'success' });
          this.concluido.emit();
        },
        error: (falha: unknown) =>
          this.erro.set(mensagemDaApi(falha, 'Não foi possível salvar a capacidade.')),
      });
  }
}
