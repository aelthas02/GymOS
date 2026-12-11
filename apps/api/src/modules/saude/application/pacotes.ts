import { Injectable, Logger } from '@nestjs/common';
import { centavos, formatarBrl } from '@gymos/shared-money';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { Pagamentos } from '../../cobranca/application/pagamentos';
import { RepositorioDePagamentos } from '../../cobranca/application/portas';
import { MAXIMO_DE_PARCELAS_DO_PERSONAL, parcelasPermitidas } from '../../cobranca/domain/cartao';
import type { FormaDeCobranca, FormaDoBalcao } from '../../cobranca/domain/pagamento';
import { FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import {
  LIMITES_DO_PACOTE,
  PacoteInvalidoError,
  saldoDoPacote,
  SessaoRecusadaError,
  sessaoEmAberto,
  validadeDoPacote,
} from '../domain/personal';
import { NOME_DE_ALUNO_REMOVIDO } from './consultas';
import { NaoEncontradoError } from './erros';
import { LembretesDeSessao } from './lembretes-de-sessao';
import { RepositorioDeConfiguracaoDaSaude } from './portas';
import { type Pacote, RepositorioDePacotes, RepositorioDeSessoes } from './portas-do-personal';
import { SessoesDePersonal } from './sessoes';

export const FORMAS_DA_VENDA_DE_PACOTE = ['pix', 'boleto', 'link'] as const;
export type FormaDaVendaDePacote = Extract<
  FormaDeCobranca,
  (typeof FORMAS_DA_VENDA_DE_PACOTE)[number]
>;

export interface PedidoDeVenda {
  alunoId: string;
  professorId: string;
  sessoes: number;
  valorCentavos: number;
  forma: FormaDaVendaDePacote;
}

/** O que mandar ao aluno para pagar. */
export interface ComoPagar {
  url: string | null;
  pixCopiaECola: string | null;
}

export interface PacoteVendido extends ComoPagar {
  id: string;
}

export interface PacoteDaLista {
  id: string;
  alunoId: string;
  alunoNome: string;
  sessoes: number;
  restantes: number;
  venceEm: string;
  aguardandoPagamento: boolean;
  /** O preço da venda: o valor recebido no balcão. */
  valorCentavos: number;
  professorId: string;
}

export interface PaginaDePacotes {
  itens: PacoteDaLista[];
  proximoCursor: string | null;
}

interface PagamentoDoPacote {
  pagamentoId: string;
}

/**
 * Pacotes de sessões (T30c). A venda cria uma cobrança de origem `personal` (T19), atribuída ao
 * professor; o pacote só libera sessões quando o pagamento é confirmado, e o estorno total o cancela.
 */
@Injectable()
export class PacotesDePersonal {
  private readonly logger = new Logger(PacotesDePersonal.name);

  constructor(
    private readonly pacotes: RepositorioDePacotes,
    private readonly sessoes: RepositorioDeSessoes,
    private readonly agenda: SessoesDePersonal,
    private readonly configuracoes: RepositorioDeConfiguracaoDaSaude,
    private readonly lembretes: LembretesDeSessao,
    private readonly alunos: RepositorioDeAlunos,
    private readonly pagamentos: Pagamentos,
    private readonly pagamentosGravados: RepositorioDePagamentos,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  async vender(executor: Executor, pedido: PedidoDeVenda): Promise<PacoteVendido> {
    const nome = await this.alunos.nome(pedido.alunoId);
    if (nome === null) {
      throw new NaoEncontradoError('Aluno');
    }
    const inteiroAte = (valor: number, maximo: number): boolean =>
      Number.isInteger(valor) && valor >= 1 && valor <= maximo;
    if (!inteiroAte(pedido.sessoes, LIMITES_DO_PACOTE.sessoes)) {
      throw new PacoteInvalidoError(`Informe de 1 a ${LIMITES_DO_PACOTE.sessoes} sessões.`);
    }
    if (!inteiroAte(pedido.valorCentavos, LIMITES_DO_PACOTE.valorCentavos)) {
      throw new PacoteInvalidoError('Informe o valor do pacote.');
    }
    if (!(await this.agenda.professores()).some((p) => p.id === pedido.professorId)) {
      throw new SessaoRecusadaError('professor_invalido');
    }
    const { validadeDias } = await this.configuracoes.personal();
    const compradoEm = this.relogio.hojeEm(FUSO_PADRAO);
    const cobranca = await this.pagamentos.criarCobrancaAvulsa({
      alunoId: pedido.alunoId,
      origem: 'personal',
      forma: pedido.forma,
      valorCentavos: pedido.valorCentavos,
      descricao: `Pacote de ${pedido.sessoes} sessões de personal`,
      profissionalId: pedido.professorId,
    });
    const pacote = await this.pacotes.criar({
      alunoId: pedido.alunoId,
      professorId: pedido.professorId,
      sessoes: pedido.sessoes,
      restantes: pedido.sessoes,
      valorCentavos: pedido.valorCentavos,
      compradoEm,
      venceEm: validadeDoPacote(compradoEm, validadeDias),
      situacao: 'aguardando_pagamento',
      cobrancaId: cobranca.id,
      criadoEm: this.relogio.agora(),
    });
    await this.atividade.registrar(executor, {
      acao: 'vendeu-pacote',
      detalhe: `${nome}: ${pedido.sessoes} sessões por ${formatarBrl(centavos(pedido.valorCentavos))}`,
    });
    return {
      id: pacote.id,
      url: cobranca.dados.url ?? null,
      pixCopiaECola: cobranca.dados.pixCopiaECola ?? null,
    };
  }

  /** Desiste de uma venda ainda não paga e cancela a cobrança. */
  async cancelarVenda(executor: Executor, id: string): Promise<void> {
    const pacote = await this.pacotes.travar(id);
    if (!pacote) {
      throw new NaoEncontradoError('Pacote');
    }
    if (pacote.situacao !== 'aguardando_pagamento') {
      throw new SessaoRecusadaError('situacao');
    }
    if (pacote.cobrancaId) {
      await this.pagamentos.cancelarCobranca(pacote.cobrancaId);
    }
    await this.pacotes.atualizar(id, { situacao: 'cancelado' });
    await this.atividade.registrar(executor, {
      acao: 'cancelou-venda-de-pacote',
      detalhe: `${(await this.alunos.nome(pacote.alunoId)) ?? NOME_DE_ALUNO_REMOVIDO}: ${pacote.sessoes} sessões`,
    });
  }

  /**
   * Receber no balcão (E4): o pacote que espera pagamento é pago em dinheiro, PIX ou cartão na
   * maquininha. A cobrança do provedor é cancelada (o link deixa de valer), a baixa avulsa do T19
   * registra o pagamento de origem `personal` atribuído ao professor da venda, e o pacote passa a
   * valer na hora, sem esperar o evento. A linha travada impede receber duas vezes.
   */
  async receberNoBalcao(
    executor: Executor,
    id: string,
    pedido: { forma: FormaDoBalcao; taxaCentavos?: number },
  ): Promise<{ pagamentoId: string }> {
    const pacote = await this.pacotes.travar(id);
    if (!pacote) {
      throw new NaoEncontradoError('Pacote');
    }
    if (pacote.situacao !== 'aguardando_pagamento') {
      throw new SessaoRecusadaError('situacao');
    }
    if ((pedido.taxaCentavos ?? 0) > pacote.valorCentavos) {
      throw new PacoteInvalidoError('A taxa passa do valor do pacote.');
    }
    if (pacote.cobrancaId) {
      await this.pagamentos.cancelarCobranca(pacote.cobrancaId);
    }
    const pagamento = await this.pagamentos.registrarNoBalcao(executor, {
      alunoId: pacote.alunoId,
      parcelaId: null,
      valorCentavos: pacote.valorCentavos,
      forma: pedido.forma,
      ...(pedido.taxaCentavos === undefined ? {} : { taxaCentavos: pedido.taxaCentavos }),
      origem: 'personal',
      profissionalId: pacote.professorId,
    });
    await this.pacotes.atualizar(id, { situacao: 'ativo', pagamentoId: pagamento.id });
    await this.atividade.registrar(executor, {
      acao: 'recebeu-pacote-no-balcao',
      detalhe: `${(await this.alunos.nome(pacote.alunoId)) ?? NOME_DE_ALUNO_REMOVIDO}: ${pacote.sessoes} sessões por ${formatarBrl(centavos(pacote.valorCentavos))}`,
    });
    return { pagamentoId: pagamento.id };
  }

  /**
   * "Pagar com cartão" do pacote no app (E5): cobra na hora no cartão salvo do aluno, até 3x. Recusado,
   * nada muda (a transação desfaz). Aprovado, a cobrança anterior (PIX ou link) é cancelada e o
   * pacote passa a valer na hora, ligado à cobrança do cartão; o evento depois não faz nada.
   */
  async pagarComCartao(
    alunoId: string,
    id: string,
    pedido: { cartaoId: string; parcelas: number },
  ): Promise<{ pagamentoId: string }> {
    const pacote = await this.pacotes.travar(id);
    if (!pacote || pacote.alunoId !== alunoId) {
      throw new NaoEncontradoError('Pacote');
    }
    if (pacote.situacao !== 'aguardando_pagamento') {
      throw new SessaoRecusadaError('situacao');
    }
    if (
      pedido.parcelas > parcelasPermitidas(pacote.valorCentavos, MAXIMO_DE_PARCELAS_DO_PERSONAL)
    ) {
      throw new PacoteInvalidoError('Este pacote não pode ser parcelado assim.');
    }
    const { cobranca, pagamento } = await this.pagamentos.cobrarNoCartao({
      alunoId,
      cartaoId: pedido.cartaoId,
      parcelas: pedido.parcelas,
      valorCentavos: pacote.valorCentavos,
      descricao: `Pacote de ${pacote.sessoes} sessões de personal`,
      origem: 'personal',
      profissionalId: pacote.professorId,
    });
    if (pacote.cobrancaId) {
      await this.pagamentos.cancelarCobranca(pacote.cobrancaId);
    }
    await this.pacotes.atualizar(id, {
      situacao: 'ativo',
      pagamentoId: pagamento.id,
      cobrancaId: cobranca.id,
    });
    return { pagamentoId: pagamento.id };
  }

  /** `PagamentoConfirmado` de origem `personal`: o pacote passa a valer. */
  async aoConfirmarPagamento(
    payload: PagamentoDoPacote & { cobrancaId: string | null; origem: string },
  ): Promise<void> {
    if (payload.origem !== 'personal' || !payload.cobrancaId) {
      return;
    }
    const encontrado = await this.pacotes.porCobranca(payload.cobrancaId);
    const pacote = encontrado && (await this.pacotes.travar(encontrado.id));
    if (!pacote) {
      return;
    }
    if (pacote.situacao !== 'aguardando_pagamento') {
      if (pacote.pagamentoId !== payload.pagamentoId) {
        this.logger.warn(
          { pacoteId: pacote.id, pagamentoId: payload.pagamentoId },
          'Pagamento de um pacote que não esperava pagamento: estorne no Financeiro',
        );
      }
      return;
    }
    // O estorno pode ter sido processado antes desta entrega.
    const pagamento = await this.pagamentosGravados.porId(payload.pagamentoId);
    await this.pacotes.atualizar(pacote.id, {
      situacao: pagamento?.situacao === 'estornado' ? 'cancelado' : 'ativo',
      pagamentoId: payload.pagamentoId,
    });
  }

  /** Estorno total: o pacote é cancelado, com as sessões ainda marcadas. */
  async aoEstornar(payload: PagamentoDoPacote & { total: boolean }): Promise<void> {
    if (!payload.total) {
      return;
    }
    const encontrado = await this.pacotes.porPagamento(payload.pagamentoId);
    const pacote = encontrado && (await this.pacotes.travar(encontrado.id));
    if (!pacote || pacote.situacao === 'cancelado') {
      return;
    }
    await this.pacotes.atualizar(pacote.id, { situacao: 'cancelado' });
    const agora = this.relogio.agora();
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const sessao of await this.sessoes.proximas(agora, undefined, pacote.alunoId)) {
      if (sessao.pacoteId !== pacote.id || !sessaoEmAberto(sessao.situacao)) {
        continue;
      }
      await this.sessoes.atualizar(sessao.id, {
        situacao: 'cancelada',
        canceladaEm: agora,
        canceladaPor: 'equipe',
      });
      await this.lembretes.cancelar(sessao.id);
    }
  }

  /** "Pacotes de sessões": os na validade (pagos ou aguardando), do que vence primeiro, por cursor. */
  async listar(limite: number, cursor?: string): Promise<PaginaDePacotes> {
    const vigentes = await this.pacotes.vigentes(this.relogio.hojeEm(FUSO_PADRAO));
    const inicio = cursor ? vigentes.findIndex((pacote) => pacote.id === cursor) + 1 : 0;
    const pagina = cursor && inicio === 0 ? [] : vigentes.slice(inicio, inicio + limite);
    const nomes = await this.alunos.resumos(pagina.map((pacote) => pacote.alunoId));
    return {
      itens: pagina.map((pacote) =>
        this.naLista(pacote, nomes.get(pacote.alunoId)?.nome ?? NOME_DE_ALUNO_REMOVIDO),
      ),
      proximoCursor:
        pagina.length > 0 && inicio + limite < vigentes.length ? (pagina.at(-1)?.id ?? null) : null,
    };
  }

  /** Como pagar um pacote que ainda espera o pagamento (app do aluno). */
  async comoPagar(pacote: Pacote): Promise<ComoPagar | null> {
    if (pacote.situacao !== 'aguardando_pagamento' || !pacote.cobrancaId) {
      return null;
    }
    const cobranca = await this.pagamentos.cobranca(pacote.cobrancaId);
    return cobranca?.situacao === 'pendente'
      ? {
          url: cobranca.dados.url ?? null,
          pixCopiaECola: cobranca.dados.pixCopiaECola ?? null,
        }
      : null;
  }

  private naLista(pacote: Pacote, alunoNome: string): PacoteDaLista {
    const aguardando = pacote.situacao === 'aguardando_pagamento';
    return {
      id: pacote.id,
      alunoId: pacote.alunoId,
      alunoNome,
      sessoes: pacote.sessoes,
      restantes: aguardando
        ? pacote.restantes
        : saldoDoPacote(pacote, this.relogio.hojeEm(FUSO_PADRAO)).disponiveis,
      venceEm: pacote.venceEm,
      aguardandoPagamento: aguardando,
      valorCentavos: pacote.valorCentavos,
      professorId: pacote.professorId,
    };
  }
}
