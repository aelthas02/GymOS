import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { KeyboardSafe } from '@gymos/shared-forms';
import { Button, Modal, Select, type SelectOption } from '@gymos/ui';
import type { RecebimentoDoPacote } from '../models/personal';
import { ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { lerCentavos, reais } from '../utils/nutricao';

type Forma = RecebimentoDoPacote['forma'];

const FORMAS: readonly SelectOption[] = [
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'pix', label: 'PIX' },
  { value: 'cartao_debito', label: 'Cartão de débito (maquininha)' },
  { value: 'cartao_credito', label: 'Cartão de crédito (maquininha)' },
];

/** O pacote que espera pagamento, como a lista o mostra. */
export interface PacoteAReceber {
  id: string;
  aluno: string;
  sessoes: number;
  valorCentavos: number;
}

/**
 * "Receber no balcão" (E4, tela sem referência): o valor da venda, a forma e, no cartão, a taxa da
 * maquininha. O pagamento entra no Financeiro como receita de personal do professor da venda.
 */
@Component({
  selector: 'app-janela-receber-pacote',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyboardSafe, Button, Modal, Select],
  styles: [ESTILOS_DAS_JANELAS, ESTILOS_DOS_CONTROLES],
  template: `
    <ui-modal heading="Receber no balcão" [open]="pacote() !== null" (openChange)="aoMudar($event)">
      @if (pacote(); as atual) {
        <dl>
          <dt>Aluno</dt>
          <dd>{{ atual.aluno }}</dd>
          <dt>Pacote</dt>
          <dd>{{ atual.sessoes }} {{ atual.sessoes === 1 ? 'sessão' : 'sessões' }}</dd>
          <dt>Valor</dt>
          <dd>
            <b>{{ valor() }}</b>
          </dd>
        </dl>
        <form class="campos" novalidate appKeyboardSafe (submit)="gravar($event)">
          <div class="rotulado">
            <span class="rotulo">Forma de pagamento</span>
            <ui-select ariaLabel="Forma de pagamento" [options]="formas" [(value)]="forma" />
          </div>
          @if (noCartao()) {
            <div class="rotulado">
              <label for="pacote-taxa">Taxa da maquininha (R$, opcional)</label>
              <input
                id="pacote-taxa"
                class="campo"
                inputmode="decimal"
                autocomplete="off"
                enterkeyhint="done"
                maxlength="9"
                [value]="taxa()"
                (input)="taxa.set(valorDe($event))"
              />
            </div>
          }
          <p class="nota">
            O pacote libera as sessões na hora. O link de pagamento enviado ao aluno deixa de valer.
          </p>
        </form>
      }
      @if (aviso() ?? erro(); as mensagem) {
        <p class="erro" role="alert">{{ mensagem }}</p>
      }
      <ui-button footer variant="outline" (click)="fechar.emit()">Voltar</ui-button>
      <ui-button footer variant="accent" [loading]="salvando()" (click)="gravar()">
        Registrar pagamento
      </ui-button>
    </ui-modal>
  `,
})
export class JanelaReceberPacote {
  readonly pacote = input<PacoteAReceber | null>(null);
  readonly salvando = input(false);
  readonly erro = input<string | null>(null);

  readonly receber = output<RecebimentoDoPacote>();
  readonly fechar = output<void>();

  protected readonly formas = FORMAS;
  protected readonly forma = signal<string>('dinheiro');
  protected readonly taxa = signal('');
  protected readonly aviso = signal<string | null>(null);

  protected readonly valor = computed(() => reais(this.pacote()?.valorCentavos ?? 0));
  protected readonly noCartao = computed(() => this.forma().startsWith('cartao'));

  constructor() {
    // Cada pacote começa limpo.
    effect(() => {
      this.pacote();
      untracked(() => {
        this.forma.set('dinheiro');
        this.taxa.set('');
        this.aviso.set(null);
      });
    });
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected gravar(evento?: Event): void {
    evento?.preventDefault();
    const atual = this.pacote();
    if (!atual) {
      return;
    }
    let taxaCentavos: number | undefined;
    if (this.noCartao() && this.taxa().trim()) {
      const lida = lerCentavos(this.taxa());
      if (lida === null || lida > atual.valorCentavos) {
        this.aviso.set('Informe uma taxa válida, menor que o valor do pacote.');
        return;
      }
      taxaCentavos = lida;
    }
    this.aviso.set(null);
    this.receber.emit({
      forma: this.forma() as Forma,
      ...(taxaCentavos === undefined ? {} : { taxaCentavos }),
    });
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }
}
