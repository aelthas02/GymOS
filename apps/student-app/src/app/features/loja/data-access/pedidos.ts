import type { Schemas } from '@gymos/api-contracts';
import { diaCompleto, diaEmSaoPaulo } from '../../../core/datas';

export type Pedido = Schemas['PedidoNoAppDto'];

const dia = (instante: string): string => diaCompleto(diaEmSaoPaulo(new Date(instante)));

/** A situação do pedido e o que o aluno faz agora. */
export function situacaoDoPedido(pedido: Pedido): { texto: string; detalhe: string } {
  const entrega = pedido.entrega === 'entrega';
  switch (pedido.situacao) {
    case 'pagamento_pendente':
      return pedido.forma === 'cartao'
        ? {
            texto: 'Confirmando o pagamento',
            detalhe: 'Cartão aprovado. O pedido é confirmado em instantes.',
          }
        : { texto: 'Aguardando pagamento', detalhe: 'Pague o PIX para confirmar o pedido.' };
    case 'aguardando_retirada': {
      const ate = pedido.retirarAte ? ` até ${dia(pedido.retirarAte)}` : '';
      return {
        texto: entrega ? 'Aguardando entrega' : 'Aguardando retirada',
        detalhe: entrega
          ? 'A academia vai entregar o seu pedido.'
          : `Retire na recepção${ate}.${pedido.pagoEm ? '' : ' Pague no balcão ao retirar.'}`,
      };
    }
    case 'entregue':
      return {
        texto: 'Entregue',
        detalhe: pedido.entregueEm ? `Entregue em ${dia(pedido.entregueEm)}.` : '',
      };
    case 'cancelado':
      return {
        texto: 'Cancelado',
        detalhe:
          pedido.motivoDoCancelamento === 'reserva_expirada'
            ? 'O prazo do PIX acabou.'
            : pedido.motivoDoCancelamento === 'retirada_vencida'
              ? 'O prazo de retirada acabou.'
              : '',
      };
  }
}
