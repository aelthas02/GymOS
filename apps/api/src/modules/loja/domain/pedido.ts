import type { ItemCotado, TipoDeDesconto } from './cotacao';

// Pedido da Loja: situações, prazos e o motivo do cancelamento.

export const SITUACOES_DO_PEDIDO = [
  'pagamento_pendente',
  'aguardando_retirada',
  'entregue',
  'cancelado',
] as const;
export type SituacaoDoPedido = (typeof SITUACOES_DO_PEDIDO)[number];

export const ENTREGAS = ['retirada', 'entrega'] as const;
export type Entrega = (typeof ENTREGAS)[number];

/** PIX ou cartão salvo pelo app (E5), ou pagamento no balcão, na retirada. */
export const FORMAS_DO_PEDIDO = ['pix', 'balcao', 'cartao'] as const;
export type FormaDoPedido = (typeof FORMAS_DO_PEDIDO)[number];

export const MOTIVOS_DE_CANCELAMENTO = [
  'reserva_expirada',
  'sem_estoque',
  'retirada_vencida',
  'pela_equipe',
  'estornado',
  'exclusao_do_titular',
] as const;
export type MotivoDoCancelamento = (typeof MOTIVOS_DE_CANCELAMENTO)[number];

export type ItemDoPedido = Omit<ItemCotado, 'temEstoque'>;

export interface Pedido {
  id: string;
  /** "#1042", em sequência dentro da academia. */
  numero: number;
  /** Nulo depois da exclusão do titular: o registro da venda fica. */
  alunoId: string | null;
  itens: ItemDoPedido[];
  subtotalCentavos: number;
  descontoCentavos: number;
  totalCentavos: number;
  desconto: TipoDeDesconto | null;
  entrega: Entrega;
  forma: FormaDoPedido;
  situacao: SituacaoDoPedido;
  motivoDoCancelamento: MotivoDoCancelamento | null;
  /** O estoque dos itens está reservado e ainda não deu baixa. */
  reservaAtiva: boolean;
  /** Só do PIX: depois disso a reserva volta. */
  reservaExpiraEm: Date | null;
  cobrancaId: string | null;
  pagamentoId: string | null;
  pagoEm: Date | null;
  retirarAte: Date | null;
  entregueEm: Date | null;
  canceladoEm: Date | null;
  criadoEm: Date;
}

export const MINUTOS_DA_RESERVA = 15;
/** Pedidos em aberto que um aluno pode ter ao mesmo tempo, para ninguém segurar o estoque todo. */
export const MAXIMO_DE_PEDIDOS_PENDENTES = 3;

const UM_DIA_MS = 24 * 60 * 60 * 1000;

export const expiracaoDaReserva = (agora: Date): Date =>
  new Date(agora.getTime() + MINUTOS_DA_RESERVA * 60_000);

export const prazoDeRetirada = (desde: Date, dias: number): Date =>
  new Date(desde.getTime() + dias * UM_DIA_MS);

export const reservaVenceu = (
  pedido: Pick<Pedido, 'situacao' | 'reservaExpiraEm'>,
  agora: Date,
): boolean =>
  pedido.situacao === 'pagamento_pendente' &&
  pedido.reservaExpiraEm !== null &&
  pedido.reservaExpiraEm.getTime() <= agora.getTime();

/** A entrega na academia não vence: o prazo é de quem vem buscar. */
export const retiradaVenceu = (
  pedido: Pick<Pedido, 'situacao' | 'retirarAte'>,
  agora: Date,
): boolean =>
  pedido.situacao === 'aguardando_retirada' &&
  pedido.retirarAte !== null &&
  pedido.retirarAte.getTime() <= agora.getTime();

/** "Creatina 300 g + Coqueteleira", "Barra de proteína x3". */
export function resumoDosItens(
  itens: readonly Pick<ItemDoPedido, 'nome' | 'quantidade'>[],
): string {
  return itens
    .map(({ nome, quantidade }) => (quantidade > 1 ? `${nome} x${quantidade}` : nome))
    .join(' + ');
}

export const TEXTO_DO_CANCELAMENTO: Readonly<Record<MotivoDoCancelamento, string>> = {
  reserva_expirada: 'O PIX não foi pago em 15 minutos.',
  sem_estoque: 'O produto acabou antes de o pagamento chegar.',
  retirada_vencida: 'O prazo de retirada acabou.',
  pela_equipe: 'Cancelado pela academia.',
  estornado: 'O pagamento foi estornado.',
  exclusao_do_titular: 'Conta excluída.',
};
