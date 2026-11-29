import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { KeyboardSafe, MascaraData } from '@gymos/shared-forms';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { Button, Field, FieldControl, ToastService } from '@gymos/ui';
import { finalize } from 'rxjs';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { FalarStore } from '../data-access/falar.store';
import { dataParaIso } from '../utils/datas';
import { ESTILOS_DO_FORMULARIO } from './estilos-do-formulario';

/** "Combinar nova data" (T19): adia o vencimento da parcela; hoje ou depois. */
@Component({
  selector: 'app-formulario-de-nova-data',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, KeyboardSafe, MascaraData, Button, Field, FieldControl],
  styles: ESTILOS_DO_FORMULARIO,
  template: `
    <form [formGroup]="form" appKeyboardSafe novalidate (ngSubmit)="enviar()">
      <ui-field label="Novo vencimento" [error]="erro()">
        <input uiFieldControl appData class="campo" formControlName="data" enterkeyhint="next" />
      </ui-field>
      <ui-field label="Motivo (opcional)" hint="Fica registrado no log de atividades.">
        <input
          uiFieldControl
          class="campo"
          formControlName="motivo"
          maxlength="200"
          autocomplete="off"
          enterkeyhint="done"
        />
      </ui-field>
      @if (falha()) {
        <p class="falha" role="alert">{{ falha() }}</p>
      }
      <div class="acoes">
        <ui-button variant="outline" (click)="concluido.emit()">Cancelar</ui-button>
        <ui-button type="submit" variant="accent" [loading]="enviando()">Combinar data</ui-button>
      </div>
    </form>
  `,
})
export class FormularioDeNovaData {
  private readonly store = inject(FalarStore);
  private readonly toast = inject(ToastService);

  readonly parcelaId = input.required<string>();
  readonly concluido = output<void>();

  protected readonly form = new FormGroup({
    data: new FormControl(''),
    motivo: new FormControl(''),
  });
  protected readonly erro = signal<string | undefined>(undefined);
  protected readonly falha = signal('');
  protected readonly enviando = signal(false);

  protected enviar(): void {
    const { data, motivo } = this.form.getRawValue();
    const vencimento = dataParaIso(data ?? '');
    const [dia, mes, ano] = formatarDataBr(new Date()).split('/');
    this.erro.set(
      vencimento === null
        ? 'Informe uma data válida.'
        : vencimento < `${ano}-${mes}-${dia}`
          ? 'Escolha hoje ou uma data futura.'
          : undefined,
    );
    if (vencimento === null || this.erro() || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set('');
    this.store
      .combinarNovaData(this.parcelaId(), vencimento, motivo?.trim() || undefined)
      .pipe(finalize(() => this.enviando.set(false)))
      .subscribe({
        next: () => {
          this.toast.show({ message: `Vencimento adiado para ${data}.`, tone: 'success' });
          this.concluido.emit();
        },
        error: (erro: unknown) =>
          this.falha.set(mensagemDaApi(erro, 'Não foi possível combinar a nova data.')),
      });
  }
}
