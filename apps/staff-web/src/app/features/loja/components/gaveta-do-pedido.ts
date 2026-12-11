import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Permission } from '@gymos/shared-forms';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { Badge, Button, Modal, Select, type SelectOption } from '@gymos/ui';
import type { FormaDoBalcao, PedidoDoPainel } from '../models/loja';
import { NOME_DA_ENTREGA, NOTA_DO_PEDIDO, reais, SITUACAO_DO_PEDIDO } from '../utils/apresentacao';

const FORMAS_DO_BALCAO: readonly SelectOption[] = [
  { value: 'pix', label: 'PIX' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'cartao_credito', label: 'Cartão de crédito' },
  { value: 'cartao_debito', label: 'Cartão de débito' },
];

const dataEHora = (instante: string | null): string | null =>
  instante ? formatarDataBr(new Date(instante), 'dataHora') : null;

/** A gaveta do "Abrir": o pedido, a entrega no balcão e o cancelamento com estorno. */
@Component({
  selector: 'app-gaveta-do-pedido',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Permission, Badge, Button, Modal, Select],
  styles: `
    /* Fechada, a gaveta não ocupa lugar no fluxo da página. */
    :host,
    ui-modal {
      display: contents;
    }
    dl {
      display: grid;
      grid-template-columns: 110px 1fr;
      gap: 8px 12px;
      margin: 0 0 16px;
      font-size: 14px;
    }
    dt {
      color: var(--muted);
    }
    dd {
      margin: 0;
    }
    ul {
      margin: 0 0 16px;
      padding: 0;
      list-style: none;
    }
    li,
    .total {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 0;
      border-top: 1px solid var(--divider);
      font-size: 14px;
    }
    .receber {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-top: 16px;
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .aviso,
    .erro {
      font-size: 13px;
      color: var(--muted);
    }
    .erro {
      color: var(--badge-late-fg);
    }
  `,
  template: `
    <ui-modal
      variant="drawer"
      [open]="pedido() !== null"
      [heading]="titulo()"
      (openChange)="aoMudar($event)"
    >
      @if (pedido(); as atual) {
        <dl>
          <dt>Aluno</dt>
          <dd>{{ atual.alunoNome }}</dd>
          <dt>Situação</dt>
          <dd>
            <ui-badge [variant]="situacao().tom">{{ situacao().texto }}</ui-badge>
          </dd>
          <dt>Entrega</dt>
          <dd>{{ entrega() }}</dd>
          <dt>Pagamento</dt>
          <dd>{{ pagamento() }}</dd>
          <dt>Nota fiscal</dt>
          <dd>{{ nota() }}</dd>
          <dt>Pedido em</dt>
          <dd>{{ datas().criado }}</dd>
          @if (datas().retirar && atual.situacao === 'aguardando_retirada') {
            <dt>Retirar até</dt>
            <dd>{{ datas().retirar }}</dd>
          }
        </dl>
        <ul>
          @for (item of itens(); track item.produtoId) {
            <li>
              <span>{{ item.texto }}</span>
              <b>{{ item.total }}</b>
            </li>
          }
        </ul>
        @if (atual.descontoCentavos > 0) {
          <div class="total">
            <span>Desconto</span>
            <span>- {{ desconto() }}</span>
          </div>
        }
        <div class="total">
          <b>Total</b>
          <b>{{ total() }}</b>
        </div>
        @if (receberNoBalcao()) {
          <div class="receber">
            <span>Como o aluno pagou no balcão</span>
            <ui-select
              ariaLabel="Forma de pagamento no balcão"
              [options]="formas"
              [value]="forma()"
              (valueChange)="forma.set($event)"
            />
          </div>
        }
        @if (confirmando()) {
          <p class="aviso" role="alert">
            O estoque volta{{ atual.pago ? ' e o pagamento é estornado' : '' }}. Confirme o
            cancelamento.
          </p>
        }
        @if (erro()) {
          <p class="erro" role="alert">{{ erro() }}</p>
        }
      }
      @if (pedido()?.situacao === 'aguardando_retirada' && !confirmando()) {
        <ui-button
          *appPermission="'loja:criar'"
          footer
          variant="accent"
          [loading]="processando()"
          (click)="entregar()"
        >
          {{ receberNoBalcao() ? 'Receber e entregar' : 'Marcar como entregue' }}
        </ui-button>
      }
      @if (cancelavel()) {
        <ui-button
          *appPermission="'loja:excluir'"
          footer
          variant="danger"
          [loading]="processando() && confirmando()"
          (click)="cancelar()"
        >
          {{ confirmando() ? 'Confirmar cancelamento' : 'Cancelar pedido' }}
        </ui-button>
      }
    </ui-modal>
  `,
})
export class GavetaDoPedido {
  readonly pedido = input<PedidoDoPainel | null>(null);
  readonly processando = input(false);
  readonly erro = input<string | null>(null);
  readonly fechar = output<void>();
  readonly entregarPedido = output<FormaDoBalcao | undefined>();
  readonly cancelarPedido = output<void>();

  protected readonly formas = FORMAS_DO_BALCAO;
  protected readonly forma = signal('pix');
  protected readonly confirmando = signal(false);

  protected readonly titulo = computed(() => `Pedido #${this.pedido()?.numero ?? ''}`);
  protected readonly situacao = computed(
    () => SITUACAO_DO_PEDIDO[this.pedido()?.situacao ?? 'cancelado'],
  );
  protected readonly nota = computed(() => NOTA_DO_PEDIDO[this.pedido()?.nota ?? 'sem_nota'].texto);
  protected readonly entrega = computed(
    () => NOME_DA_ENTREGA[this.pedido()?.entrega ?? 'retirada'],
  );
  protected readonly pagamento = computed(() => {
    const pedido = this.pedido();
    if (!pedido) {
      return '';
    }
    const onde =
      pedido.forma === 'pix'
        ? 'PIX pelo app'
        : pedido.forma === 'cartao'
          ? 'Cartão pelo app'
          : 'No balcão';
    return `${onde}, ${pedido.pago ? 'pago' : 'não pago'}`;
  });
  protected readonly datas = computed(() => ({
    criado: dataEHora(this.pedido()?.criadoEm ?? null),
    retirar: dataEHora(this.pedido()?.retirarAte ?? null),
  }));
  protected readonly itens = computed(() =>
    (this.pedido()?.itens ?? []).map((item) => ({
      produtoId: item.produtoId,
      texto: `${item.quantidade} x ${item.nome} (${reais(item.precoComDescontoCentavos)})`,
      total: reais(item.totalCentavos),
    })),
  );
  protected readonly desconto = computed(() => reais(this.pedido()?.descontoCentavos ?? 0));
  protected readonly total = computed(() => reais(this.pedido()?.totalCentavos ?? 0));
  protected readonly receberNoBalcao = computed(() => {
    const pedido = this.pedido();
    return pedido?.situacao === 'aguardando_retirada' && !pedido.pago;
  });
  protected readonly cancelavel = computed(() => {
    const situacao = this.pedido()?.situacao;
    return situacao === 'aguardando_retirada' || situacao === 'pagamento_pendente';
  });

  protected aoMudar(aberto: boolean): void {
    if (!aberto) {
      this.confirmando.set(false);
      this.fechar.emit();
    }
  }

  protected entregar(): void {
    this.entregarPedido.emit(this.receberNoBalcao() ? (this.forma() as FormaDoBalcao) : undefined);
  }

  protected cancelar(): void {
    if (!this.confirmando()) {
      this.confirmando.set(true);
      return;
    }
    this.cancelarPedido.emit();
    this.confirmando.set(false);
  }
}
