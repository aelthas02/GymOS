import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { centavos, formatarBrl } from '@gymos/shared-money';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { Mensageria } from '../../integracoes/application/mensageria';
import type { ResultadoDoEnvio } from '../../integracoes/application/portas';
import { PublicadorDeEventos } from '../../platform/application/eventos';
import { FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { CartaoRecusadoError, cartaoVencido, MAXIMO_DE_CARTOES_SALVOS } from '../domain/cartao';
import {
  type FormaDeCobranca,
  type FormaDoBalcao,
  type FormaPreferida,
  OperacaoDePagamentoInvalidaError,
  type Origem,
  type Pagamento,
  estornar,
  setorDaOrigem,
} from '../domain/pagamento';
import {
  aplicarPagamento,
  estornarNaParcela,
  type Parcela,
  saldo,
  SITUACOES_A_RECEBER,
} from '../domain/parcela';
import { NaoEncontradoError } from './erros';
import {
  AlunosDaCobranca,
  type CartaoSalvo,
  type Cobranca,
  type DadosDoCartao,
  type EventoDoProvedor,
  type FormaDePagamentoDoAluno,
  GatewayDePagamento,
  type NovoPagamento,
  ReferenciasExternas,
  RepositorioDeCartoes,
  RepositorioDeCobrancas,
  RepositorioDeEstornos,
  RepositorioDeFormasDePagamento,
  RepositorioDePagamentos,
  RepositorioDeParcelas,
} from './portas';

export interface PagamentoNoBalcao {
  alunoId: string;
  /** Sem parcela, é um pagamento avulso (aula avulsa, personal, nutrição, loja). */
  parcelaId: string | null;
  valorCentavos: number;
  forma: FormaDoBalcao;
  /** Taxa da maquininha; dinheiro e PIX no balcão não têm taxa. */
  taxaCentavos?: number;
  origem?: Origem;
  /** Quem atendeu, no pagamento avulso (consulta de nutrição, sessão de personal). */
  profissionalId?: string;
}

export interface NovaFormaDePagamento {
  forma: FormaPreferida;
  tokenDoCartao?: string | null;
  finalDoCartao?: string | null;
}

/** A troca feita pelo próprio aluno no app: o cartão é um dos salvos, nunca um token avulso. */
export interface FormaEscolhidaNoApp {
  forma: FormaPreferida;
  cartaoId?: string;
}

/** Pagamento imediato com um cartão salvo (E5): mensalidade, loja ou pacote de personal. */
export interface PagamentoNoCartao {
  alunoId: string;
  cartaoId: string;
  /** Parcelas no cartão (1 = à vista); quem chama já conferiu o máximo. */
  parcelas: number;
  valorCentavos: number;
  descricao: string;
  origem: Origem;
  parcelaId?: string | null;
  profissionalId?: string | null;
}

export interface CartaoAprovado {
  cobranca: Cobranca;
  pagamento: Pagamento;
}

/** Cobrança sem parcela (ex.: pedido da Loja). */
export interface CobrancaAvulsa {
  alunoId: string;
  origem: Exclude<Origem, 'mensalidade'>;
  forma: FormaDeCobranca;
  valorCentavos: number;
  descricao: string;
  /** Quem atende, na cobrança de um serviço: o pagamento herda e o Financeiro lhe atribui. */
  profissionalId?: string;
}

export type ResultadoDoProvedor = 'processado' | 'recurso-nao-encontrado';

/** A cobrança e, quando ela foi mandada ao aluno, o que a Mensageria respondeu. */
export type CobrancaEnviada = Cobranca & { envio?: ResultadoDoEnvio };

type DadosDaConfirmacao = Omit<NovoPagamento, 'emDuplicidade' | 'setor' | 'contratoId'>;

/**
 * Cobranças no provedor, pagamentos (balcão e webhook) e estornos (T19, ADR-009). A baixa trava a
 * linha da parcela: balcão e webhook da mesma parcela ao mesmo tempo dão um só PagamentoConfirmado, e
 * o segundo fica "em duplicidade" para estorno.
 */
@Injectable()
export class Pagamentos {
  private readonly logger = new Logger(Pagamentos.name);

  constructor(
    private readonly parcelas: RepositorioDeParcelas,
    private readonly cobrancas: RepositorioDeCobrancas,
    private readonly pagamentos: RepositorioDePagamentos,
    private readonly estornos: RepositorioDeEstornos,
    private readonly formas: RepositorioDeFormasDePagamento,
    private readonly cartoes: RepositorioDeCartoes,
    private readonly alunos: AlunosDaCobranca,
    private readonly referencias: ReferenciasExternas,
    private readonly gateway: GatewayDePagamento,
    private readonly mensageria: Mensageria,
    private readonly publicador: PublicadorDeEventos,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  // ---------- Cobranças ----------

  /** Enviar link de pagamento: reaproveita a cobrança pendente da mesma forma e valor. */
  async enviarLink(parcelaId: string, forma: FormaDeCobranca = 'link'): Promise<CobrancaEnviada> {
    const parcela = await this.aReceber(parcelaId);
    const cobranca = await this.cobrancaPendente(parcela, forma);
    return { ...cobranca, envio: await this.enviarAoAluno(parcela, cobranca) };
  }

  /**
   * "Lembrar vencimento" (Falar com aluno, T18): o link da parcela num texto de lembrete, no tempo
   * certo para a parcela que vence ou que já venceu. Finalidade transacional.
   */
  async lembrarVencimento(parcelaId: string): Promise<CobrancaEnviada> {
    const parcela = await this.aReceber(parcelaId);
    const cobranca = await this.cobrancaPendente(parcela, 'link');
    const venceu = parcela.vencimento < this.relogio.hojeEm(FUSO_PADRAO);
    return {
      ...cobranca,
      envio: await this.enviarAoAluno(
        parcela,
        cobranca,
        `Olá, {nome}! Lembrete: sua mensalidade de {valor} ${venceu ? 'venceu' : 'vence'} em {vencimento}. Pague por aqui: {link}`,
      ),
    };
  }

  private async cobrancaPendente(parcela: Parcela, forma: FormaDeCobranca): Promise<Cobranca> {
    const pendente = (await this.cobrancas.pendentesDaParcela(parcela.id)).find(
      (cobranca) => cobranca.forma === forma && cobranca.valorCentavos === saldo(parcela),
    );
    return pendente ?? (await this.criarCobranca(parcela, forma));
  }

  /**
   * Segunda via: cancela as cobranças pendentes da parcela e emite outra pelo saldo, com vencimento
   * a partir de hoje. `doAluno` restringe à parcela do próprio aluno (app).
   */
  async segundaVia(
    parcelaId: string,
    forma: FormaDeCobranca,
    opcoes: { enviar: boolean; doAluno?: string },
  ): Promise<CobrancaEnviada> {
    const parcela = await this.aReceber(parcelaId, opcoes.doAluno);
    for (const pendente of await this.cobrancas.pendentesDaParcela(parcela.id)) {
      await this.gateway.cancelar(pendente.idExterno);
      await this.cobrancas.atualizarSituacao(pendente.id, 'cancelada');
    }
    const cobranca = await this.criarCobranca(parcela, forma);
    return opcoes.enviar
      ? { ...cobranca, envio: await this.enviarAoAluno(parcela, cobranca) }
      : cobranca;
  }

  /**
   * Cobrança em lote (Mensageria, finalidade transacional): a parcela vencida mais antiga de cada
   * aluno. Aluno sem parcela vencida fica de fora.
   */
  async cobrancaEmLote(
    executor: Executor,
    alunoIds: readonly string[],
  ): Promise<{ enviadas: number; semPendencia: string[] }> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const semPendencia: string[] = [];
    let enviadas = 0;
    for (const alunoId of new Set(alunoIds)) {
      const vencida = (await this.parcelas.doAluno(alunoId)).find(
        (parcela) => SITUACOES_A_RECEBER.includes(parcela.situacao) && parcela.vencimento < hoje,
      );
      if (!vencida) {
        semPendencia.push(alunoId);
        continue;
      }
      await this.enviarLink(vencida.id);
      enviadas += 1;
    }
    if (enviadas > 0) {
      await this.atividade.registrar(executor, {
        acao: 'enviou-cobranca-em-lote',
        detalhe: `${enviadas} ${enviadas === 1 ? 'cobrança enviada' : 'cobranças enviadas'}`,
      });
    }
    return { enviadas, semPendencia };
  }

  /** Cria no provedor uma cobrança que não é de parcela; o webhook confirma com a origem dela. */
  async criarCobrancaAvulsa(pedido: CobrancaAvulsa): Promise<Cobranca> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const id = randomUUID();
    const noProvedor = await this.gateway.criarCobranca({
      referencia: id,
      forma: pedido.forma,
      valorCentavos: pedido.valorCentavos,
      vencimento: hoje,
      descricao: pedido.descricao,
      tokenDoCartao: null,
    });
    const cobranca = await this.cobrancas.criar({
      id,
      parcelaId: null,
      alunoId: pedido.alunoId,
      forma: pedido.forma,
      valorCentavos: pedido.valorCentavos,
      vencimento: hoje,
      provedor: this.gateway.provedor,
      idExterno: noProvedor.idExterno,
      situacao: 'pendente',
      dados: noProvedor.dados,
      origem: pedido.origem,
      profissionalId: pedido.profissionalId ?? null,
    });
    await this.referencias.registrar(this.gateway.provedor, noProvedor.idExterno, cobranca.id);
    await this.publicador.publicar({
      tipo: 'CobrancaCriada',
      payload: {
        cobrancaId: cobranca.id,
        alunoId: pedido.alunoId,
        contratoId: null,
        parcelaId: null,
        forma: pedido.forma,
        valorEmCentavos: cobranca.valorCentavos,
        vencimento: hoje,
      },
    });
    return cobranca;
  }

  cobranca(id: string): Promise<Cobranca | null> {
    return this.cobrancas.porId(id);
  }

  /** Cancela a cobrança que ainda está pendente (o que ela cobrava deixou de existir). */
  async cancelarCobranca(id: string): Promise<void> {
    const cobranca = await this.cobrancas.porId(id);
    if (cobranca?.situacao === 'pendente') {
      await this.gateway.cancelar(cobranca.idExterno);
      await this.cobrancas.atualizarSituacao(cobranca.id, 'cancelada');
    }
  }

  /** Variável `{link}` das mensagens de cobrança (T13d): link da parcela a receber mais antiga. */
  async linkDoAluno(alunoId: string): Promise<string | null> {
    const parcela = (await this.parcelas.doAluno(alunoId)).find((candidata) =>
      SITUACOES_A_RECEBER.includes(candidata.situacao),
    );
    if (!parcela) {
      return null;
    }
    const pendente = (await this.cobrancas.pendentesDaParcela(parcela.id)).find(
      (cobranca) => cobranca.forma === 'link' && cobranca.valorCentavos === saldo(parcela),
    );
    return (pendente ?? (await this.criarCobranca(parcela, 'link'))).dados.url ?? null;
  }

  cobrancasDoAluno(alunoId: string): Promise<Cobranca[]> {
    return this.cobrancas.doAluno(alunoId);
  }

  private async aReceber(parcelaId: string, doAluno?: string): Promise<Parcela> {
    const parcela = await this.parcelas.porId(parcelaId);
    if (!parcela || (doAluno !== undefined && parcela.alunoId !== doAluno) || !parcela.alunoId) {
      throw new NaoEncontradoError('Parcela');
    }
    if (!SITUACOES_A_RECEBER.includes(parcela.situacao) || saldo(parcela) === 0) {
      throw new OperacaoDePagamentoInvalidaError('A parcela não está em aberto.');
    }
    return parcela;
  }

  private async criarCobranca(parcela: Parcela, forma: FormaDeCobranca): Promise<Cobranca> {
    const alunoId = parcela.alunoId as string;
    let tokenDoCartao: string | null = null;
    if (forma === 'cartao') {
      tokenDoCartao = (await this.formas.doAluno(alunoId))?.tokenDoCartao ?? null;
      if (!tokenDoCartao) {
        throw new OperacaoDePagamentoInvalidaError('O aluno não tem cartão cadastrado.');
      }
    }
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const vencimento = parcela.vencimento < hoje ? hoje : parcela.vencimento;
    const id = randomUUID();
    const noProvedor = await this.gateway.criarCobranca({
      referencia: id,
      forma,
      valorCentavos: saldo(parcela),
      vencimento,
      descricao: `Parcela ${parcela.numero}/${parcela.totalDeParcelas}`,
      tokenDoCartao,
    });
    const cobranca = await this.cobrancas.criar({
      id,
      parcelaId: parcela.id,
      alunoId,
      forma,
      valorCentavos: saldo(parcela),
      vencimento,
      provedor: this.gateway.provedor,
      idExterno: noProvedor.idExterno,
      situacao: 'pendente',
      dados: noProvedor.dados,
      origem: 'mensalidade',
    });
    await this.referencias.registrar(this.gateway.provedor, noProvedor.idExterno, cobranca.id);
    await this.publicador.publicar({
      tipo: 'CobrancaCriada',
      payload: {
        cobrancaId: cobranca.id,
        alunoId,
        contratoId: parcela.contratoId,
        parcelaId: parcela.id,
        forma,
        valorEmCentavos: cobranca.valorCentavos,
        vencimento,
      },
    });
    return cobranca;
  }

  private async enviarAoAluno(
    parcela: Parcela,
    cobranca: Cobranca,
    modelo?: string,
  ): Promise<ResultadoDoEnvio> {
    const alunoId = parcela.alunoId as string;
    const nome = (await this.alunos.nomes([alunoId])).get(alunoId) ?? '';
    return this.mensageria.enviar({
      alunoId,
      finalidade: 'transacional',
      contexto: 'cobranca',
      ...(modelo ? { modelo } : {}),
      variaveis: {
        nome: nome.split(' ')[0] ?? nome,
        valor: formatarBrl(centavos(cobranca.valorCentavos)),
        vencimento: formatarDataBr(parcela.vencimento),
        link: cobranca.dados.url ?? cobranca.dados.pixCopiaECola ?? '',
      },
    });
  }

  // ---------- Pagamentos ----------

  /** Baixa no balcão: dinheiro, PIX ou cartão na maquininha. */
  async registrarNoBalcao(
    executor: Executor | null,
    pedido: PagamentoNoBalcao,
  ): Promise<Pagamento> {
    let parcela: Parcela | null = null;
    if (pedido.parcelaId) {
      parcela = await this.parcelas.travar(pedido.parcelaId);
      if (!parcela || parcela.alunoId !== pedido.alunoId) {
        throw new NaoEncontradoError('Parcela');
      }
      if (saldo(parcela) > 0 && pedido.valorCentavos > saldo(parcela)) {
        throw new OperacaoDePagamentoInvalidaError(
          `O valor passa do saldo da parcela (${formatarBrl(centavos(saldo(parcela)))}).`,
        );
      }
    } else if (!pedido.origem || pedido.origem === 'mensalidade') {
      throw new OperacaoDePagamentoInvalidaError('Pagamento avulso precisa de origem.');
    }
    const pagamento = await this.confirmar(
      {
        parcelaId: pedido.parcelaId,
        cobrancaId: null,
        alunoId: pedido.alunoId,
        valorCentavos: pedido.valorCentavos,
        taxaCentavos: pedido.taxaCentavos ?? 0,
        forma: pedido.forma,
        canal: 'balcao',
        origem: parcela ? 'mensalidade' : (pedido.origem as Origem),
        profissionalId: parcela ? null : (pedido.profissionalId ?? null),
        provedor: null,
        idEventoExterno: null,
        confirmadoEm: this.relogio.agora(),
      },
      parcela,
    );
    if (executor) {
      const nome = (await this.alunos.nomes([pedido.alunoId])).get(pedido.alunoId) ?? 'aluno';
      await this.atividade.registrar(executor, {
        acao: 'registrou-pagamento',
        detalhe: `${nome}: ${formatarBrl(centavos(pedido.valorCentavos))} (${pedido.forma})${pagamento.emDuplicidade ? ', em duplicidade' : ''}`,
      });
    }
    return pagamento;
  }

  /**
   * Webhook do provedor, já com a assinatura conferida e em runAsTenant. Idempotente pelo id do
   * evento: o mesmo evento repetido não duplica o pagamento nem o evento de domínio.
   */
  async aoReceberDoProvedor(evento: EventoDoProvedor): Promise<ResultadoDoProvedor> {
    const provedor = this.gateway.provedor;
    const cobranca = await this.cobrancas.porIdExterno(provedor, evento.idCobranca);
    if (!cobranca) {
      return 'recurso-nao-encontrado';
    }
    if (evento.tipo === 'pagamento_estornado') {
      await this.aoEstornarNoProvedor(cobranca, evento);
      return 'processado';
    }
    if (await this.pagamentos.porEventoExterno(provedor, evento.idEvento)) {
      return 'processado';
    }
    // Trava a parcela e confere de novo: dois webhooks iguais ao mesmo tempo ficam em fila.
    const parcela = cobranca.parcelaId ? await this.parcelas.travar(cobranca.parcelaId) : null;
    if (await this.pagamentos.porEventoExterno(provedor, evento.idEvento)) {
      return 'processado';
    }
    if (!cobranca.alunoId) {
      return 'recurso-nao-encontrado';
    }
    await this.confirmar(
      {
        parcelaId: cobranca.parcelaId,
        cobrancaId: cobranca.id,
        alunoId: cobranca.alunoId,
        valorCentavos: evento.valorCentavos,
        taxaCentavos: evento.taxaCentavos,
        forma: evento.forma,
        canal: 'provedor',
        origem: cobranca.origem,
        profissionalId: cobranca.profissionalId ?? null,
        provedor,
        idEventoExterno: evento.idEvento,
        confirmadoEm: evento.ocorridoEm,
      },
      parcela,
    );
    return 'processado';
  }

  /** Registra o pagamento; com a parcela já travada pelo chamador quando houver. */
  private async confirmar(dados: DadosDaConfirmacao, parcela: Parcela | null): Promise<Pagamento> {
    const setor = setorDaOrigem(dados.origem);
    const contratoId = parcela?.contratoId ?? null;
    if (parcela && (!SITUACOES_A_RECEBER.includes(parcela.situacao) || saldo(parcela) === 0)) {
      const duplicado = await this.pagamentos.criar({
        ...dados,
        setor,
        contratoId,
        emDuplicidade: true,
      });
      this.logger.warn(
        { pagamentoId: duplicado.id, parcelaId: parcela.id, canal: dados.canal },
        'Pagamento em duplicidade: a parcela já estava quitada; estorne o valor',
      );
      if (dados.cobrancaId) {
        await this.cobrancas.atualizarSituacao(dados.cobrancaId, 'paga');
      }
      return duplicado;
    }
    if (parcela) {
      const resultado = aplicarPagamento(parcela, dados.valorCentavos);
      await this.parcelas.atualizar(parcela.id, {
        pagoCentavos: resultado.pagoCentavos,
        situacao: resultado.situacao,
      });
      if (resultado.situacao === 'paga') {
        await this.cancelarPendentes(parcela.id, dados.cobrancaId);
      }
    }
    const pagamento = await this.pagamentos.criar({
      ...dados,
      setor,
      contratoId,
      emDuplicidade: false,
    });
    if (dados.cobrancaId) {
      await this.cobrancas.atualizarSituacao(dados.cobrancaId, 'paga');
    }
    await this.publicador.publicar({
      tipo: 'PagamentoConfirmado',
      payload: {
        pagamentoId: pagamento.id,
        cobrancaId: dados.cobrancaId,
        parcelaId: dados.parcelaId,
        contratoId,
        alunoId: dados.alunoId,
        valorEmCentavos: dados.valorCentavos,
        taxaEmCentavos: dados.taxaCentavos,
        meio: dados.forma,
        origem: dados.origem,
        setor,
        confirmadoEm: dados.confirmadoEm.toISOString(),
      },
    });
    return pagamento;
  }

  /** Parcela quitada: as outras cobranças pendentes dela deixam de valer. */
  private async cancelarPendentes(parcelaId: string, exceto: string | null): Promise<void> {
    for (const pendente of await this.cobrancas.pendentesDaParcela(parcelaId)) {
      if (pendente.id !== exceto) {
        await this.gateway.cancelar(pendente.idExterno);
        await this.cobrancas.atualizarSituacao(pendente.id, 'cancelada');
      }
    }
  }

  pagamentosDoAluno(alunoId: string): Promise<Pagamento[]> {
    return this.pagamentos.doAluno(alunoId);
  }

  // ---------- Estornos ----------

  /**
   * Estorno total (sem valor) ou parcial; o do provedor passa por ele, o do balcão é devolução. Sem
   * `executor` é o estorno automático do sistema, que não entra no log de atividades da equipe.
   */
  async estornar(
    executor: Executor | null,
    pagamentoId: string,
    motivo: string,
    valorCentavos?: number,
  ): Promise<Pagamento> {
    const pagamento = await this.pagamentos.porId(pagamentoId);
    if (!pagamento) {
      throw new NaoEncontradoError('Pagamento');
    }
    const calculo = estornar(pagamento, valorCentavos);
    let idEvento: string | null = null;
    if (pagamento.canal === 'provedor' && pagamento.cobrancaId) {
      const cobranca = await this.cobrancas.porId(pagamento.cobrancaId);
      if (cobranca) {
        idEvento = (await this.gateway.estornar(cobranca.idExterno, calculo.valorCentavos))
          .idEstorno;
      }
    }
    const estornado = await this.registrarEstorno(pagamento, {
      valorCentavos: calculo.valorCentavos,
      motivo,
      provedor: idEvento ? this.gateway.provedor : null,
      idEventoExterno: idEvento,
      estornadoEm: this.relogio.agora(),
    });
    if (!executor) {
      this.logger.log({ pagamentoId, motivo }, 'Estorno automático');
      return estornado;
    }
    const nome = pagamento.alunoId
      ? ((await this.alunos.nomes([pagamento.alunoId])).get(pagamento.alunoId) ?? 'aluno')
      : 'aluno';
    await this.atividade.registrar(executor, {
      acao: 'estornou-pagamento',
      detalhe: `${nome}: ${formatarBrl(centavos(calculo.valorCentavos))} (${motivo.trim()})`,
    });
    return estornado;
  }

  private async aoEstornarNoProvedor(
    cobranca: Cobranca,
    evento: Extract<EventoDoProvedor, { tipo: 'pagamento_estornado' }>,
  ): Promise<void> {
    const provedor = this.gateway.provedor;
    if (await this.estornos.porEventoExterno(provedor, evento.idEvento)) {
      return;
    }
    const pagamento = (await this.pagamentos.daCobranca(cobranca.id)).find(
      (candidato) => candidato.valorCentavos > candidato.estornadoCentavos,
    );
    if (!pagamento) {
      return;
    }
    await this.registrarEstorno(pagamento, {
      valorCentavos: Math.min(
        evento.valorCentavos,
        pagamento.valorCentavos - pagamento.estornadoCentavos,
      ),
      motivo: 'Estorno no provedor',
      provedor,
      idEventoExterno: evento.idEvento,
      estornadoEm: evento.ocorridoEm,
    });
  }

  private async registrarEstorno(
    pagamento: Pagamento,
    estorno: {
      valorCentavos: number;
      motivo: string;
      provedor: string | null;
      idEventoExterno: string | null;
      estornadoEm: Date;
    },
  ): Promise<Pagamento> {
    const calculo = estornar(pagamento, estorno.valorCentavos);
    await this.estornos.criar({ pagamentoId: pagamento.id, ...estorno });
    const atualizado = await this.pagamentos.atualizarEstorno(pagamento.id, {
      estornadoCentavos: calculo.estornadoCentavos,
      situacao: calculo.situacao,
    });
    if (pagamento.parcelaId && !pagamento.emDuplicidade) {
      const parcela = await this.parcelas.travar(pagamento.parcelaId);
      if (parcela) {
        await this.parcelas.atualizar(
          parcela.id,
          estornarNaParcela(parcela, calculo.valorCentavos),
        );
      }
    }
    if (pagamento.alunoId) {
      await this.publicador.publicar({
        tipo: 'PagamentoEstornado',
        payload: {
          pagamentoId: pagamento.id,
          cobrancaId: pagamento.cobrancaId,
          parcelaId: pagamento.parcelaId,
          alunoId: pagamento.alunoId,
          valorEmCentavos: calculo.valorCentavos,
          total: calculo.situacao === 'estornado',
          estornadoEm: estorno.estornadoEm.toISOString(),
        },
      });
    }
    return atualizado;
  }

  // ---------- Forma de pagamento ----------

  formaDoAluno(alunoId: string): Promise<FormaDePagamentoDoAluno | null> {
    return this.formas.doAluno(alunoId);
  }

  /** Troca da forma de pagamento: cartão só com o token do provedor, nunca o número. */
  async trocarFormaDePagamento(
    executor: Executor,
    alunoId: string,
    nova: NovaFormaDePagamento,
  ): Promise<FormaDePagamentoDoAluno> {
    const salva = await this.salvarForma(alunoId, nova);
    await this.atividade.registrar(executor, await this.atividadeDaTroca(salva));
    return salva;
  }

  /** O "Trocar" do app: o autor registrado é o próprio aluno. */
  async trocarMinhaFormaDePagamento(
    alunoId: string,
    escolha: FormaEscolhidaNoApp,
  ): Promise<FormaDePagamentoDoAluno> {
    let nova: NovaFormaDePagamento = { forma: escolha.forma };
    if (escolha.forma === 'cartao') {
      if (!escolha.cartaoId) {
        throw new OperacaoDePagamentoInvalidaError('Escolha um cartão salvo.');
      }
      const cartao = await this.cartaoDoAluno(alunoId, escolha.cartaoId);
      nova = { forma: 'cartao', tokenDoCartao: cartao.token, finalDoCartao: cartao.final };
    }
    const salva = await this.salvarForma(alunoId, nova);
    await this.atividade.registrarDoAluno(
      { id: alunoId, nome: await this.nomeDoPagador(alunoId) },
      await this.atividadeDaTroca(salva),
    );
    return salva;
  }

  private async nomeDoPagador(alunoId: string): Promise<string> {
    return (await this.alunos.nomes([alunoId])).get(alunoId) ?? 'aluno';
  }

  private async atividadeDaTroca(salva: FormaDePagamentoDoAluno) {
    const final = salva.finalDoCartao ? ` final ${salva.finalDoCartao}` : '';
    return {
      acao: 'trocou-forma-de-pagamento' as const,
      detalhe: `${await this.nomeDoPagador(salva.alunoId)}: ${salva.forma}${final}`,
    };
  }

  private async salvarForma(
    alunoId: string,
    nova: NovaFormaDePagamento,
  ): Promise<FormaDePagamentoDoAluno> {
    const cartao = nova.forma === 'cartao';
    if (cartao && !nova.tokenDoCartao) {
      throw new OperacaoDePagamentoInvalidaError('Cartão precisa do token do provedor.');
    }
    const salva = await this.formas.salvar({
      alunoId,
      forma: nova.forma,
      tokenDoCartao: cartao ? (nova.tokenDoCartao ?? null) : null,
      finalDoCartao: cartao ? (nova.finalDoCartao ?? null) : null,
      atualizadoEm: this.relogio.agora(),
    });
    return salva;
  }

  // ---------- Cartão de crédito no app (E5) ----------

  cartoesDoAluno(alunoId: string): Promise<CartaoSalvo[]> {
    return this.cartoes.doAluno(alunoId);
  }

  /**
   * Cadastra o cartão: o provedor tokeniza e só o token, a bandeira, o final e a validade ficam
   * gravados. Número e CVV não saem desta chamada. `usarComoForma` já troca a forma de pagamento.
   */
  async cadastrarCartao(
    alunoId: string,
    dados: DadosDoCartao,
    usarComoForma: boolean,
  ): Promise<CartaoSalvo> {
    if (cartaoVencido(dados, this.relogio.hojeEm(FUSO_PADRAO))) {
      throw new CartaoRecusadoError('Cartão vencido.');
    }
    if ((await this.cartoes.doAluno(alunoId)).length >= MAXIMO_DE_CARTOES_SALVOS) {
      throw new OperacaoDePagamentoInvalidaError(
        `Você já tem ${MAXIMO_DE_CARTOES_SALVOS} cartões salvos. Remova um para cadastrar outro.`,
      );
    }
    const tokenizado = await this.gateway.tokenizarCartao(dados);
    const cartao = await this.cartoes.criar({
      alunoId,
      token: tokenizado.token,
      bandeira: tokenizado.bandeira,
      final: tokenizado.final,
      validadeMes: dados.validadeMes,
      validadeAno: dados.validadeAno,
    });
    if (usarComoForma) {
      await this.trocarMinhaFormaDePagamento(alunoId, { forma: 'cartao', cartaoId: cartao.id });
    }
    return cartao;
  }

  /** Remove um cartão salvo; o que é a forma de pagamento atual fica até a forma ser trocada. */
  async removerCartao(alunoId: string, cartaoId: string): Promise<void> {
    const cartao = await this.cartaoDoAluno(alunoId, cartaoId);
    const forma = await this.formas.doAluno(alunoId);
    if (forma?.forma === 'cartao' && forma.tokenDoCartao === cartao.token) {
      throw new OperacaoDePagamentoInvalidaError(
        'Este cartão é a sua forma de pagamento. Troque a forma antes de removê-lo.',
      );
    }
    await this.cartoes.excluir(cartao.id);
  }

  /** "Pagar com cartão" da mensalidade no app: sempre à vista, pelo saldo da parcela. */
  async pagarParcelaComCartao(
    alunoId: string,
    parcelaId: string,
    cartaoId: string,
  ): Promise<CartaoAprovado> {
    const parcela = await this.aReceber(parcelaId, alunoId);
    return this.cobrarNoCartao({
      alunoId,
      cartaoId,
      parcelas: 1,
      valorCentavos: saldo(parcela),
      descricao: `Parcela ${parcela.numero}/${parcela.totalDeParcelas}`,
      origem: 'mensalidade',
      parcelaId: parcela.id,
    });
  }

  /**
   * Cobra na hora no cartão salvo. Recusado, lança `CartaoRecusadoError` e nada é gravado (a
   * transação desfaz). Aprovado, grava a cobrança e confirma o pagamento pelo mesmo caminho do
   * webhook, com o id do evento da aprovação: o webhook que o provedor real mandar depois é ignorado.
   */
  async cobrarNoCartao(pedido: PagamentoNoCartao): Promise<CartaoAprovado> {
    const cartao = await this.cartaoDoAluno(pedido.alunoId, pedido.cartaoId);
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    if (cartaoVencido(cartao, hoje)) {
      throw new CartaoRecusadoError('Cartão vencido. Cadastre outro cartão.');
    }
    const id = randomUUID();
    const resultado = await this.gateway.cobrarNoCartao({
      referencia: id,
      valorCentavos: pedido.valorCentavos,
      descricao: pedido.descricao,
      tokenDoCartao: cartao.token,
      parcelas: pedido.parcelas,
    });
    if (!resultado.aprovado) {
      this.logger.log({ alunoId: pedido.alunoId, origem: pedido.origem }, 'Cartão recusado');
      throw new CartaoRecusadoError(resultado.motivo);
    }
    const provedor = this.gateway.provedor;
    const cobranca = await this.cobrancas.criar({
      id,
      parcelaId: pedido.parcelaId ?? null,
      alunoId: pedido.alunoId,
      forma: 'cartao',
      valorCentavos: pedido.valorCentavos,
      vencimento: hoje,
      provedor,
      idExterno: resultado.idExterno,
      situacao: 'pendente',
      dados: {
        cartao: { bandeira: cartao.bandeira, final: cartao.final, parcelas: pedido.parcelas },
      },
      origem: pedido.origem,
      profissionalId: pedido.profissionalId ?? null,
    });
    await this.referencias.registrar(provedor, resultado.idExterno, cobranca.id);
    await this.publicador.publicar({
      tipo: 'CobrancaCriada',
      payload: {
        cobrancaId: cobranca.id,
        alunoId: pedido.alunoId,
        contratoId: null,
        parcelaId: cobranca.parcelaId,
        forma: 'cartao',
        valorEmCentavos: cobranca.valorCentavos,
        vencimento: hoje,
      },
    });
    await this.aoReceberDoProvedor({
      tipo: 'pagamento_confirmado',
      idEvento: resultado.idEvento,
      idCobranca: resultado.idExterno,
      valorCentavos: pedido.valorCentavos,
      taxaCentavos: resultado.taxaCentavos,
      forma: 'cartao',
      ocorridoEm: resultado.ocorridoEm,
    });
    const pagamento = await this.pagamentos.porEventoExterno(provedor, resultado.idEvento);
    if (!pagamento) {
      throw new OperacaoDePagamentoInvalidaError('O pagamento no cartão não foi registrado.');
    }
    return { cobranca: { ...cobranca, situacao: 'paga' }, pagamento };
  }

  private async cartaoDoAluno(alunoId: string, cartaoId: string): Promise<CartaoSalvo> {
    const cartao = await this.cartoes.porId(cartaoId);
    if (!cartao || cartao.alunoId !== alunoId) {
      throw new NaoEncontradoError('Cartão');
    }
    return cartao;
  }
}
