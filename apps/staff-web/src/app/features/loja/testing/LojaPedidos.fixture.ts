import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';
import { idDaLoja, respostasDaSessao } from './sessao.fixture';

const resumo: Schemas['ResumoDaLojaDto'] = {
  kpis: {
    vendasNoMesCentavos: 660000,
    pedidosNoMes: 74,
    aguardandoRetirada: 1,
    ticketMedioCentavos: 8900,
    estoqueBaixo: { quantidade: 2, produtos: ['Camiseta dry', 'barra'] },
  },
  estoque: [
    { produtoId: idDaLoja(3), nome: 'Camiseta dry', estoque: 6, percentual: 20 },
    { produtoId: idDaLoja(6), nome: 'Luva de treino', estoque: 11, percentual: 37 },
    { produtoId: idDaLoja(2), nome: 'Creatina 300 g', estoque: 18, percentual: 60 },
    { produtoId: idDaLoja(1), nome: 'Whey protein 900 g', estoque: 24, percentual: 80 },
    { produtoId: idDaLoja(5), nome: 'Barra de proteína', estoque: 0, percentual: 0 },
  ],
};

const pedido = (
  numero: number,
  alunoNome: string,
  resumoDosItens: string,
  totalCentavos: number,
  situacao: Schemas['PedidoDoPainelDto']['situacao'],
  nota: Schemas['PedidoDoPainelDto']['nota'],
): Schemas['PedidoDoPainelDto'] => ({
  id: idDaLoja(numero),
  numero,
  alunoNome,
  resumo: resumoDosItens,
  itens: [
    {
      produtoId: idDaLoja(1),
      nome: resumoDosItens,
      quantidade: 1,
      precoUnitarioCentavos: totalCentavos,
      precoComDescontoCentavos: totalCentavos,
      totalCentavos,
    },
  ],
  subtotalCentavos: totalCentavos,
  descontoCentavos: 0,
  totalCentavos,
  desconto: null,
  entrega: 'retirada',
  forma: 'pix',
  situacao,
  motivoDoCancelamento: null,
  pago: situacao !== 'pagamento_pendente',
  nota,
  criadoEm: '2026-11-19T11:00:00.000Z',
  pagoEm: situacao === 'pagamento_pendente' ? null : '2026-11-19T11:01:00.000Z',
  retirarAte: situacao === 'aguardando_retirada' ? '2026-11-22T11:01:00.000Z' : null,
  entregueEm: null,
  canceladoEm: null,
});

/** Os pedidos recentes de `LojaPedidos.html`. */
const pagina: Schemas['PaginaDePedidosDto'] = {
  proximoCursor: null,
  itens: [
    pedido(1042, 'Marina Costa', 'Whey protein 900 g', 12900, 'aguardando_retirada', 'emitida'),
    pedido(1041, 'Paulo Reis', 'Creatina 300 g + Coqueteleira', 11400, 'entregue', 'emitida'),
    pedido(1040, 'Larissa Nunes', 'Camiseta dry', 5900, 'entregue', 'emitida'),
    pedido(
      1039,
      'Bruno Lima',
      'Barra de proteína x3',
      2700,
      'pagamento_pendente',
      'aguardando_pagamento',
    ),
  ],
};

const fixture: FixtureDeTela = {
  respostas: [
    ...respostasDaSessao,
    { caminho: '/loja/pedidos/resumo', corpo: resumo },
    { caminho: '/loja/pedidos', corpo: pagina },
  ],
};

export default fixture;
