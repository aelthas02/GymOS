import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  type OnInit,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { KeyboardSafe, MascaraBrl } from '@gymos/shared-forms';
import { Button, Field, FieldControl, Select, type SelectOption, ToastService } from '@gymos/ui';
import { finalize } from 'rxjs';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { FalarStore } from '../data-access/falar.store';
import type { PagamentoNoBalcao } from '../models/recepcao';
import { reais } from '../utils/apresentacao';
import { ESTILOS_DO_FORMULARIO } from './estilos-do-formulario';

const FORMAS: readonly SelectOption[] = [
  { value: 'pix', label: 'PIX' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'cartao_debito', label: 'Cartão de débito' },
  { value: 'cartao_credito', label: 'Cartão de crédito' },
];

/** "Registrar pagamento no balcão" (T19): baixa a parcela; menos que o saldo fica como parcial. */
@Component({
  selector: 'app-formulario-de-pagamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, KeyboardSafe, MascaraBrl, Button, Field, FieldControl, Select],
  styles: ESTILOS_DO_FORMULARIO,
  template: `
    <form [formGroup]="form" appKeyboardSafe novalidate (ngSubmit)="enviar()">
      <ui-field
        label="Valor recebido"
        [hint]="'Saldo da parcela: ' + saldo()"
        [error]="erroDoValor()"
      >
        <input uiFieldControl appBrl class="campo" formControlName="valor" enterkeyhint="done" />
      </ui-field>
      <ui-field label="Forma de pagamento">
        <ui-select [options]="formas" [value]="forma()" (valueChange)="forma.set($event)" />
      </ui-field>
      @if (forma().startsWith('cartao')) {
        <ui-field label="Taxa da maquininha (opcional)">
          <input uiFieldControl appBrl class="campo" formControlName="taxa" enterkeyhint="done" />
        </ui-field>
      }
      @if (falha()) {
        <p class="falha" role="alert">{{ falha() }}</p>
      }
      <div class="acoes">
        <ui-button variant="outline" (click)="concluido.emit()">Cancelar</ui-button>
        <ui-button type="submit" variant="accent" [loading]="enviando()">
          Registrar pagamento
        </ui-button>
      </div>
    </form>
  `,
})
export class FormularioDePagamento implements OnInit {
  private readonly store = inject(FalarStore);
  private readonly toast = inject(ToastService);

  readonly alunoId = input.required<string>();
  readonly parcelaId = input.required<string>();
  readonly saldoCentavos = input.required<number>();
  readonly concluido = output<void>();

  protected readonly formas = FORMAS;
  protected readonly forma = signal('pix');
  protected readonly form = new FormGroup({
    valor: new FormControl<number | null>(null),
    taxa: new FormControl<number | null>(null),
  });
  protected readonly saldo = signal('');
  protected readonly erroDoValor = signal<string | undefined>(undefined);
  protected readonly falha = signal('');
  protected readonly enviando = signal(false);

  ngOnInit(): void {
    this.saldo.set(reais(this.saldoCentavos()));
    this.form.controls.valor.setValue(this.saldoCentavos());
  }

  protected enviar(): void {
    const { valor, taxa } = this.form.getRawValue();
    this.erroDoValor.set(
      !valor
        ? 'Informe o valor.'
        : valor > this.saldoCentavos()
          ? 'O valor passa do saldo da parcela.'
          : undefined,
    );
    if (!valor || this.erroDoValor() || this.enviando()) {
      return;
    }
    const forma = this.forma() as PagamentoNoBalcao['forma'];
    this.enviando.set(true);
    this.falha.set('');
    this.store
      .registrarPagamento({
        alunoId: this.alunoId(),
        parcelaId: this.parcelaId(),
        valorCentavos: valor,
        forma,
        ...(forma.startsWith('cartao') && taxa ? { taxaCentavos: taxa } : {}),
      })
      .pipe(finalize(() => this.enviando.set(false)))
      .subscribe({
        next: () => {
          this.toast.show({ message: `Pagamento de ${reais(valor)} registrado.`, tone: 'success' });
          this.concluido.emit();
        },
        error: (erro: unknown) =>
          this.falha.set(mensagemDaApi(erro, 'Não foi possível registrar o pagamento.')),
      });
  }
}
