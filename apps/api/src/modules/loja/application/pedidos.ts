import { Injectable, Logger } from '@nestjs/common';
import type { PayloadDoEvento } from '@gymos/shared-events';
import { centavos, formatarBrl } from '@gymos/shared-money';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { fimDoDiaEm, somarDias } from '../../alunos/domain/datas';
import { Pagamentos } from '../../cobranca/application/pagamentos';
import type { FormaDoBalcao } from '../../cobranca/domain/pagamento';
import { celulaDoCsv } from '../../platform/domain/atividade-csv';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { disponivelDe, percentualDaBarra, type Produto } from '../domain/catalogo';
import type { ConfiguracaoDaLoja } from '../domain/configuracao';
import {
  type MotivoDoCancelamento,
  type Pedido,
  prazoDeRetirada,
  reservaVenceu,
  resumoDosItens,
  retiradaVenceu,
  type SituacaoDoPedido,
  TEXTO_DO_CANCELAMENTO,
} from '../domain/pedido';
import { AvisosDaLoja } from './avisos';
import { ConflitoError, NaoEncontradoError } from './erros';
import {
  AlunosDaLoja,
  NotasDaLoja,
  RepositorioDeConfiguracaoDaLoja,
  RepositorioDeMovimentos,
  RepositorioDePedidos,
  RepositorioDeProdutos,
  type SituacaoDaNotaDoPedido,
  type TipoDeMovimento,
} from './portas';

export interface PedidoDoPainel extends Pedido {
  alunoNome: string;
  nota: SituacaoDaNotaDoPedido;
}

export interface ResumoDaLoja {
  kpis: {
    vendasNoMesCentavos: number;
    pedidosNoMes: number;
    aguardandoRetirada: number;
    ticketMedioCentavos: number;
    estoqueBaixo: { quantidade: number; produtos: string[] };
  };
  estoque: Array<{ produtoId: string; nome: string; estoque: number; percentual: number }>;
}

const PRODUTOS_NO_RESUMO = 5;
/** Para o Excel ler o CSV como UTF-8. */
const BOM_DO_UTF8 = String.fromCharCode(0xfeff);
const TITULAR_REMOVIDO = 'Titular removido';

const NOME_DA_SITUACAO: Readonly<Record<SituacaoDoPedido, string>> = {
  pagamento_pendente: 'Pagamento pendente',
  aguardando_retirada: 'Aguardando retirada',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const porProduto = (a: { produtoId: string }, b: { produtoId: string }): number =>
  a.produtoId.localeCompare(b.produtoId);

/**
 * A vida do pedido: pagamento confirmado, entrega, cancelamento, prazos e estorno. Toda transição
 * trava o pedido antes de mexer no estoque, sempre na ordem pedido → produtos.
 */
@Injectable()
export class PedidosDaLoja {
  private readonly logger = new Logger(PedidosDaLoja.name);

  constructor(
    private readonly pedidos: RepositorioDePedidos,
    private readonly produtos: RepositorioDeProdutos,
    private readonly movimentos: RepositorioDeMovimentos,
    private readonly configuracoes: RepositorioDeConfiguracaoDaLoja,
    private readonly alunos: AlunosDaLoja,
    private readonly notas: NotasDaLoja,
    private readonly pagamentos: Pagamentos,
    private readonly avisos: AvisosDaLoja,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  // ---------- Eventos de pagamento ----------

  /**
   * Consumidor de PagamentoConfirmado com origem `loja`: a reserva vira baixa. Se a reserva já tinha
   * vencido, tenta baixar direto; sem estoque (ou com o pedido cancelado por outro motivo), estorna.
   */
  async aoConfirmarPagamento(pagamento: PayloadDoEvento<'PagamentoConfirmado'>): Promise<void> {
    if (pagamento.origem !== 'loja' || !pagamento.cobrancaId) {
      return;
    }
    if (await this.pedidos.porPagamento(pagamento.pagamentoId)) {
      return;
    }
    const achado = await this.pedidos.porCobranca(pagamento.cobrancaId);
    const pedido = achado && (await this.pedidos.travar(achado.id));
    if (!pedido) {
      this.logger.warn(
        { pagamentoId: pagamento.pagamentoId },
        'Pagamento da loja sem pedido correspondente',
      );
      return;
    }
    // Reentrega do mesmo pagamento, vista só depois da trava: nada a fazer (e nunca estornar).
    if (pedido.pagamentoId === pagamento.pagamentoId) {
      return;
    }
    if (pedido.pagamentoId) {
      await this.pagamentos.estornar(
        null,
        pagamento.pagamentoId,
        `Pagamento repetido do pedido #${pedido.numero}`,
      );
      return;
    }
    const config = await this.configuracoes.obter();
    const confirmadoEm = new Date(pagamento.confirmadoEm);
    const pagoPorInteiro = pagamento.valorEmCentavos >= pedido.totalCentavos;
    const reservado = pedido.situacao === 'pagamento_pendente' && pedido.reservaAtiva;
    const atendido =
      pagoPorInteiro &&
      (reservado
        ? await this.baixar(pedido, config, null)
        : pedido.motivoDoCancelamento === 'reserva_expirada' &&
          (await this.baixarSemReserva(pedido, config)));
    if (atendido) {
      const pago = await this.pedidos.atualizar(pedido.id, {
        situacao: 'aguardando_retirada',
        motivoDoCancelamento: null,
        canceladoEm: null,
        reservaAtiva: false,
        pagamentoId: pagamento.pagamentoId,
        pagoEm: confirmadoEm,
        retirarAte:
          pedido.entrega === 'retirada'
            ? prazoDeRetirada(confirmadoEm, config.prazoDeRetiradaDias)
            : null,
      });
      await this.avisos.pedidoPronto(pago);
      return;
    }
    // Quem não é atendido não fica segurando estoque: a cobrança já consta como paga e a rotina não
    // voltaria a este pedido.
    if (pedido.reservaAtiva) {
      await this.liberar(pedido);
    }
    const motivo: MotivoDoCancelamento = !pagoPorInteiro
      ? 'estornado'
      : pedido.motivoDoCancelamento === 'reserva_expirada'
        ? 'sem_estoque'
        : (pedido.motivoDoCancelamento ?? 'sem_estoque');
    const cancelado = await this.pedidos.atualizar(pedido.id, {
      situacao: 'cancelado',
      motivoDoCancelamento: motivo,
      canceladoEm: pedido.canceladoEm ?? this.relogio.agora(),
      reservaAtiva: false,
      pagamentoId: pagamento.pagamentoId,
      pagoEm: confirmadoEm,
    });
    await this.pagamentos.estornar(
      null,
      pagamento.pagamentoId,
      `Pedido #${pedido.numero} da loja: ${TEXTO_DO_CANCELAMENTO[motivo]}`,
    );
    await this.avisos.pedidoCancelado(cancelado, motivo, pagamento.valorEmCentavos);
  }

  /** Estorno feito fora da Loja (Financeiro): o pedido ainda não entregue é cancelado. */
  async aoEstornar(estorno: PayloadDoEvento<'PagamentoEstornado'>): Promise<void> {
    if (!estorno.total) {
      return;
    }
    const achado = await this.pedidos.porPagamento(estorno.pagamentoId);
    const pedido = achado && (await this.pedidos.travar(achado.id));
    if (pedido?.situacao !== 'aguardando_retirada') {
      return;
    }
    await this.devolver(pedido, null);
    const cancelado = await this.pedidos.atualizar(pedido.id, {
      situacao: 'cancelado',
      motivoDoCancelamento: 'estornado',
      canceladoEm: this.relogio.agora(),
    });
    await this.avisos.pedidoCancelado(cancelado, 'estornado', estorno.valorEmCentavos);
  }

  // ---------- Ações da equipe ----------

  /** "Marcar como entregue". O pedido pago no balcão registra o pagamento aqui e dá a baixa. */
  async entregar(
    executor: Executor,
    id: string,
    formaDoPagamento?: FormaDoBalcao,
  ): Promise<PedidoDoPainel> {
    const pedido = await this.travar(id);
    if (pedido.situacao !== 'aguardando_retirada') {
      throw new ConflitoError('Só o pedido aguardando retirada pode ser entregue.');
    }
    let pagamento: { pagamentoId: string; pagoEm: Date } | null = null;
    if (!pedido.pagamentoId) {
      if (!formaDoPagamento || !pedido.alunoId) {
        throw new ConflitoError('Informe como o aluno pagou no balcão.');
      }
      const registrado = await this.pagamentos.registrarNoBalcao(executor, {
        alunoId: pedido.alunoId,
        parcelaId: null,
        valorCentavos: pedido.totalCentavos,
        forma: formaDoPagamento,
        origem: 'loja',
      });
      pagamento = { pagamentoId: registrado.id, pagoEm: registrado.confirmadoEm };
      await this.baixar(pedido, await this.configuracoes.obter(), executor.usuarioId);
    }
    await this.pedidos.atualizar(id, {
      ...pagamento,
      situacao: 'entregue',
      reservaAtiva: false,
      entregueEm: this.relogio.agora(),
    });
    await this.atividade.registrar(executor, {
      acao: 'entregou-pedido',
      detalhe: `Pedido #${pedido.numero}: ${resumoDosItens(pedido.itens)}`,
    });
    return this.detalhe(id);
  }

  async cancelar(executor: Executor, id: string): Promise<PedidoDoPainel> {
    const pedido = await this.travar(id);
    if (pedido.situacao === 'entregue' || pedido.situacao === 'cancelado') {
      throw new ConflitoError('Este pedido não pode mais ser cancelado.');
    }
    await this.encerrar(pedido, 'pela_equipe', executor);
    await this.atividade.registrar(executor, {
      acao: 'cancelou-pedido',
      detalhe: `Pedido #${pedido.numero}: ${formatarBrl(centavos(pedido.totalCentavos))}`,
    });
    return this.detalhe(id);
  }

  // ---------- Prazos ----------

  vencidos(): Promise<string[]> {
    return this.pedidos.vencidos(this.relogio.agora());
  }

  /**
   * Reserva do PIX vencida (o estoque volta) ou prazo de retirada vencido (cancela, devolve o estoque
   * e estorna o que foi pago). Idempotente: confere de novo com o pedido travado.
   */
  async processarVencido(id: string): Promise<boolean> {
    const pedido = await this.pedidos.travar(id);
    if (!pedido) {
      return false;
    }
    const agora = this.relogio.agora();
    if (reservaVenceu(pedido, agora)) {
      const cobranca = pedido.cobrancaId ? await this.pagamentos.cobranca(pedido.cobrancaId) : null;
      // Já pago: o consumidor do pagamento vai dar a baixa.
      if (cobranca?.situacao === 'paga') {
        return false;
      }
      await this.encerrar(pedido, 'reserva_expirada', null);
      return true;
    }
    if (retiradaVenceu(pedido, agora)) {
      await this.encerrar(pedido, 'retirada_vencida', null);
      return true;
    }
    return false;
  }

  // ---------- Leituras do painel ----------

  async listar(paginacao: {
    limite: number;
    cursor?: string;
  }): Promise<{ itens: PedidoDoPainel[]; proximoCursor: string | null }> {
    const pagina = await this.pedidos.listar(paginacao);
    return { itens: await this.apresentar(pagina.itens), proximoCursor: pagina.proximoCursor };
  }

  async detalhe(id: string): Promise<PedidoDoPainel> {
    const pedido = await this.pedidos.porId(id);
    if (!pedido) {
      throw new NaoEncontradoError('Pedido');
    }
    const [apresentado] = await this.apresentar([pedido]);
    return apresentado as PedidoDoPainel;
  }

  async resumo(): Promise<ResumoDaLoja> {
    const [de, ate] = this.limitesDoMes(this.mesAtual());
    const vendas = (await this.pedidos.pagosEntre(de, ate)).filter(
      (pedido) => pedido.situacao !== 'cancelado',
    );
    const vendido = vendas.reduce((soma, pedido) => soma + pedido.totalCentavos, 0);
    const todos = await this.produtos.todos();
    const config = await this.configuracoes.obter();
    const baixos = todos.filter(
      (produto) =>
        produto.ativo &&
        (disponivelDe(produto) <= 0 || disponivelDe(produto) < produto.estoqueMinimo),
    );
    const semEstoqueNoFim = (a: Produto, b: Produto): number =>
      Number(a.estoque <= 0) - Number(b.estoque <= 0) || a.estoque - b.estoque;
    return {
      kpis: {
        vendasNoMesCentavos: vendido,
        pedidosNoMes: (await this.pedidos.criadosEntre(de, ate)).filter(
          (pedido) => pedido.situacao !== 'cancelado',
        ).length,
        aguardandoRetirada: await this.pedidos.contarComSituacao('aguardando_retirada'),
        ticketMedioCentavos: vendas.length === 0 ? 0 : Math.round(vendido / vendas.length),
        estoqueBaixo: { quantidade: baixos.length, produtos: baixos.map((p) => p.nome) },
      },
      // Os que estão acabando; os já zerados ficam no fim da lista.
      estoque: [...todos]
        .sort((a, b) => a.estoque - b.estoque)
        .slice(0, PRODUTOS_NO_RESUMO)
        .sort(semEstoqueNoFim)
        .map((produto) => ({
          produtoId: produto.id,
          nome: produto.nome,
          estoque: produto.estoque,
          percentual: percentualDaBarra(produto.estoque, config.estoqueMinimoPadrao),
        })),
    };
  }

  /** "Exportar vendas": CSV (`;`, UTF-8 com BOM) dos pedidos criados no mês. */
  async exportarCsv(mes: string = this.mesAtual()): Promise<{ nome: string; conteudo: string }> {
    const [de, ate] = this.limitesDoMes(mes);
    const pedidos = await this.apresentar(await this.pedidos.criadosEntre(de, ate));
    const linhas = pedidos.map((pedido) =>
      [
        `#${pedido.numero}`,
        formatarDataBr(pedido.criadoEm, 'dataHora'),
        pedido.alunoNome,
        resumoDosItens(pedido.itens),
        formatarBrl(centavos(pedido.totalCentavos)),
        pedido.entrega === 'retirada' ? 'Retirar no balcão' : 'Entrega na academia',
        NOME_DA_SITUACAO[pedido.situacao],
        pedido.pagoEm ? formatarDataBr(pedido.pagoEm, 'dataHora') : '',
      ]
        .map(celulaDoCsv)
        .join(';'),
    );
    return {
      nome: `vendas-da-loja-${mes}.csv`,
      conteudo: `${BOM_DO_UTF8}${['Pedido;Data;Aluno;Itens;Total;Entrega;Situação;Pago em', ...linhas].join('\r\n')}\r\n`,
    };
  }

  private mesAtual(): string {
    return this.relogio.hojeEm(FUSO_PADRAO).slice(0, 7);
  }

  /** [início, fim) do mês no calendário de São Paulo. */
  private limitesDoMes(mes: string): [Date, Date] {
    const [ano = 0, numero = 0] = mes.split('-').map(Number);
    const inicioDe = (a: number, m: number): Date => {
      const primeiro = `${a}-${String(m).padStart(2, '0')}-01` as DataCivil;
      return new Date(fimDoDiaEm(somarDias(primeiro, -1), FUSO_PADRAO).getTime() + 1000);
    };
    return [
      inicioDe(ano, numero),
      inicioDe(numero === 12 ? ano + 1 : ano, numero === 12 ? 1 : numero + 1),
    ];
  }

  private async apresentar(pedidos: readonly Pedido[]): Promise<PedidoDoPainel[]> {
    const nomes = await this.alunos.nomes(
      pedidos.flatMap((pedido) => (pedido.alunoId ? [pedido.alunoId] : [])),
    );
    const resultado: PedidoDoPainel[] = [];
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const pedido of pedidos) {
      resultado.push({
        ...pedido,
        alunoNome: (pedido.alunoId && nomes.get(pedido.alunoId)) || TITULAR_REMOVIDO,
        nota: await this.notaDo(pedido),
      });
    }
    return resultado;
  }

  private async notaDo(pedido: Pedido): Promise<SituacaoDaNotaDoPedido> {
    if (!pedido.pagamentoId) {
      return pedido.situacao === 'cancelado' ? 'sem_nota' : 'aguardando_pagamento';
    }
    return (await this.notas.doPagamento(pedido.pagamentoId)) ?? 'pendente';
  }

  // ---------- Estoque ----------

  /**
   * Cancela o pedido, devolve o que estava reservado ou baixado, cancela o PIX em aberto, estorna o
   * que foi pago (o T20 cancela a NFC-e pelo PagamentoEstornado) e avisa o aluno.
   */
  async encerrar(
    pedido: Pedido,
    motivo: MotivoDoCancelamento,
    executor: Executor | null,
    avisar = true,
  ): Promise<void> {
    if (pedido.reservaAtiva) {
      await this.liberar(pedido);
    } else if (pedido.situacao === 'aguardando_retirada') {
      await this.devolver(pedido, executor?.usuarioId ?? null);
    }
    if (pedido.situacao === 'pagamento_pendente' && pedido.cobrancaId) {
      await this.pagamentos.cancelarCobranca(pedido.cobrancaId);
    }
    const cancelado = await this.pedidos.atualizar(pedido.id, {
      situacao: 'cancelado',
      motivoDoCancelamento: motivo,
      canceladoEm: this.relogio.agora(),
      reservaAtiva: false,
    });
    const pago = pedido.situacao === 'aguardando_retirada' && pedido.pagamentoId !== null;
    if (pago) {
      await this.pagamentos.estornar(
        executor,
        pedido.pagamentoId as string,
        `Pedido #${pedido.numero} da loja: ${TEXTO_DO_CANCELAMENTO[motivo]}`,
      );
    }
    if (avisar) {
      await this.avisos.pedidoCancelado(cancelado, motivo, pago ? pedido.totalCentavos : 0);
    }
  }

  private async travar(id: string): Promise<Pedido> {
    const pedido = await this.pedidos.travar(id);
    if (!pedido) {
      throw new NaoEncontradoError('Pedido');
    }
    return pedido;
  }

  private async baixar(
    pedido: Pedido,
    config: ConfiguracaoDaLoja,
    usuarioId: string | null,
  ): Promise<true> {
    for (const item of [...pedido.itens].sort(porProduto)) {
      const depois = await this.produtos.baixarReserva(item.produtoId, item.quantidade);
      await this.registrarSaida(pedido, item, depois, config, usuarioId);
    }
    return true;
  }

  /** Todos os itens ou nenhum: o que já saiu volta se um deles não couber. */
  private async baixarSemReserva(pedido: Pedido, config: ConfiguracaoDaLoja): Promise<boolean> {
    const baixados: Array<{ item: Pedido['itens'][number]; depois: number }> = [];
    for (const item of [...pedido.itens].sort(porProduto)) {
      const depois = await this.produtos.baixarSemReserva(
        item.produtoId,
        item.quantidade,
        config.bloquearVendaSemEstoque,
      );
      if (depois === null) {
        for (const feito of baixados) {
          await this.produtos.devolver(feito.item.produtoId, feito.item.quantidade);
        }
        return false;
      }
      baixados.push({ item, depois });
    }
    for (const { item, depois } of baixados) {
      await this.registrarSaida(pedido, item, depois, config, null);
    }
    return true;
  }

  private async registrarSaida(
    pedido: Pedido,
    item: Pedido['itens'][number],
    depois: number,
    config: ConfiguracaoDaLoja,
    usuarioId: string | null,
  ): Promise<void> {
    await this.movimentar(pedido, item.produtoId, 'venda', -item.quantidade, depois, usuarioId);
    const produto = await this.produtos.porId(item.produtoId);
    if (produto) {
      await this.avisos.estoqueMudou(produto, depois + item.quantidade, depois, config);
    }
  }

  private async liberar(pedido: Pedido): Promise<void> {
    for (const item of [...pedido.itens].sort(porProduto)) {
      await this.produtos.liberar(item.produtoId, item.quantidade);
    }
  }

  private async devolver(pedido: Pedido, usuarioId: string | null): Promise<void> {
    for (const item of [...pedido.itens].sort(porProduto)) {
      const depois = await this.produtos.devolver(item.produtoId, item.quantidade);
      await this.movimentar(
        pedido,
        item.produtoId,
        'devolucao',
        item.quantidade,
        depois,
        usuarioId,
      );
    }
  }

  private movimentar(
    pedido: Pedido,
    produtoId: string,
    tipo: TipoDeMovimento,
    quantidade: number,
    estoqueDepois: number,
    usuarioId: string | null,
  ): Promise<void> {
    return this.movimentos.registrar({
      produtoId,
      tipo,
      quantidade,
      estoqueDepois,
      pedidoId: pedido.id,
      usuarioId,
      ocorridoEm: this.relogio.agora(),
    });
  }
}
