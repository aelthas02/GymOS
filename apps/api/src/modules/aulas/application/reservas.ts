import { Injectable } from '@nestjs/common';
import { type DataCivil, dataCivilEm, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { acontece, type Aula, instanteEmSaoPaulo, planoIncluiAula } from '../domain/aula';
import type { ConfiguracaoDeAulas } from '../domain/configuracao';
import {
  bloqueioPorFaltas,
  cancelamentoGeraFalta,
  contarOcupadas,
  dentroDaAntecedencia,
  destinoDaReserva,
  fechamentoDaPresenca,
  filaDeEspera,
  MINUTOS_ANTES_PARA_A_CATRACA,
  ocupaVaga,
  passagemValeParaAula,
  prazoDeConfirmacao,
} from '../domain/reserva';
import { AutoriaDasAulas, type Executor } from './autoria';
import { AvisosDasAulas } from './avisos';
import { ConflitoError, NaoEncontradoError, ReservaRecusadaError } from './erros';
import {
  AlunosDasAulas,
  type Ocorrencia,
  type OrigemDaPresenca,
  type OrigemDaReserva,
  RepositorioDeAulas,
  RepositorioDeConfiguracaoDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDePenalidades,
  RepositorioDeReservas,
  type Reserva,
} from './portas';

export interface MinhaReserva {
  id: string;
  situacao: Reserva['situacao'];
  posicaoNaFila: number | null;
  confirmarAte: Date | null;
  posto?: string | null;
}

export interface PedidoDeReserva {
  aulaId: string;
  data: DataCivil;
  alunoId: string;
  origem: OrigemDaReserva;
}

export const posicaoNaFila = (reservas: readonly Reserva[], id: string): number | null => {
  const indice = filaDeEspera(reservas).findIndex((reserva) => reserva.id === id);
  return indice < 0 ? null : indice + 1;
};

export const professorDoDia = (aula: Aula, ocorrencia: Ocorrencia | null): string | null =>
  ocorrencia?.semProfessor ? null : (ocorrencia?.professorSubstitutoId ?? aula.professorId);

/**
 * Reservas, lista de espera, presença e faltas (T28). Tudo o que muda as vagas de uma ocorrência
 * começa travando a linha dela (`FOR UPDATE`) e relendo as reservas depois da trava: duas reservas,
 * ou um cancelamento e uma reserva, nunca passam do número de vagas nem furam a fila.
 */
@Injectable()
export class Reservas {
  constructor(
    private readonly aulas: RepositorioDeAulas,
    private readonly ocorrencias: RepositorioDeOcorrencias,
    private readonly reservas: RepositorioDeReservas,
    private readonly penalidades: RepositorioDePenalidades,
    private readonly configuracoes: RepositorioDeConfiguracaoDeAulas,
    private readonly alunos: AlunosDasAulas,
    private readonly avisos: AvisosDasAulas,
    private readonly autoria: AutoriaDasAulas,
    private readonly relogio: Relogio,
  ) {}

  async reservar(pedido: PedidoDeReserva): Promise<MinhaReserva> {
    const { alunoId, data, origem } = pedido;
    const aula = await this.aulaDoDia(pedido.aulaId, data);
    const config = await this.configuracoes.obter();
    const agora = this.relogio.agora();
    const inicio = instanteEmSaoPaulo(data, aula.horario);
    if (origem === 'app' && !config.reservaPeloApp) {
      throw new ReservaRecusadaError('reserva_pelo_app_desligada');
    }
    // A recepção ainda encaixa quem chegou, até a presença fechar.
    const limite = origem === 'app' ? inicio : fechamentoDaPresenca(inicio, config);
    if (agora.getTime() >= limite.getTime()) {
      throw new ReservaRecusadaError('aula_ja_comecou');
    }
    if (!dentroDaAntecedencia(this.relogio.hojeEm(FUSO_PADRAO), data, config)) {
      throw new ReservaRecusadaError('fora_da_antecedencia');
    }
    const aluno = await this.alunos.contexto(alunoId);
    if (!aluno) {
      throw new NaoEncontradoError('Aluno');
    }
    const bloqueio = await this.penalidades.vigenteDoAluno(alunoId, agora);
    if (bloqueio) {
      const [ano, mes, dia] = dataCivilEm(bloqueio.ate, FUSO_PADRAO).split('-');
      throw new ReservaRecusadaError('aluno_bloqueado', ` Libera em ${dia}/${mes}/${ano}.`);
    }
    if (!aluno.podeFrequentar) {
      throw new ReservaRecusadaError('sem_contrato');
    }
    if (!planoIncluiAula(aluno.modalidadesDoPlano, aula)) {
      throw new ReservaRecusadaError('modalidade_fora_do_plano');
    }

    const ocorrencia = await this.ocorrencias.travar({ aulaId: aula.id, data, inicio });
    const atuais = await this.organizar(aula, ocorrencia, config);
    const minha = atuais.find((r) => r.alunoId === alunoId && r.situacao !== 'cancelada');
    const ocupadas = contarOcupadas(atuais);
    let reserva: Reserva;
    if (minha) {
      // Com a promoção desligada, quem está na fila pega a vaga aberta reservando de novo.
      const pegaAVaga = minha.situacao === 'na_fila' && ocupadas < aula.vagas;
      if (!pegaAVaga && minha.situacao !== 'aguardando_confirmacao') {
        throw new ReservaRecusadaError('ja_reservada');
      }
      reserva = await this.reservas.atualizar(minha.id, {
        situacao: 'reservada',
        confirmarAte: null,
      });
    } else {
      const destino = destinoDaReserva(
        ocupadas,
        aula.vagas,
        aula.listaDeEspera && config.listaDeEsperaAtiva,
      );
      if (destino === 'lotada') {
        throw new ReservaRecusadaError('aula_lotada');
      }
      reserva = await this.reservas.criar({
        ocorrenciaId: ocorrencia.id,
        alunoId,
        situacao: destino,
        origem,
        entrouEm: this.chegada(atuais),
      });
    }
    if (reserva.situacao === 'reservada') {
      await this.avisos.agendarLembrete(aula, ocorrencia, reserva);
    }
    return this.comoMinha(reserva, await this.reservas.daOcorrencia(ocorrencia.id));
  }

  /** "Reservar para aluno" (recepção), com auditoria. */
  async reservarParaAluno(
    executor: Executor,
    pedido: Omit<PedidoDeReserva, 'origem'>,
  ): Promise<MinhaReserva> {
    const reserva = await this.reservar({ ...pedido, origem: 'recepcao' });
    const aula = await this.aulaDoDia(pedido.aulaId, pedido.data);
    const aluno = await this.alunos.contexto(pedido.alunoId);
    await this.autoria.registrar(executor, {
      acao: 'reservou-aula-para-aluno',
      detalhe: `${aluno?.nome ?? 'Aluno'}: ${aula.nome} em ${pedido.data}`,
    });
    return reserva;
  }

  /** O primeiro da fila, chamado para a vaga, confirma. */
  async confirmar(reservaId: string, alunoId: string): Promise<MinhaReserva> {
    const { aula, ocorrencia, reserva, atuais } = await this.travarReserva(reservaId, alunoId);
    if (reserva.situacao !== 'aguardando_confirmacao') {
      throw new ConflitoError(
        reserva.motivoDoCancelamento === 'sem_confirmacao'
          ? 'O prazo para confirmar a vaga acabou.'
          : 'Não há vaga esperando a sua confirmação.',
      );
    }
    const confirmada = await this.reservas.atualizar(reserva.id, {
      situacao: 'reservada',
      confirmarAte: null,
    });
    await this.avisos.agendarLembrete(aula, ocorrencia, confirmada);
    return this.comoMinha(confirmada, atuais);
  }

  /**
   * Cancela a reserva. Quando é o próprio aluno, fora do prazo conta falta; pela recepção, não há
   * penalidade. A vaga liberada vai para a fila antes de a transação terminar.
   */
  async cancelar(
    reservaId: string,
    quem: { tipo: 'aluno'; alunoId: string } | { tipo: 'recepcao' },
  ): Promise<{ geraFalta: boolean }> {
    const { aula, ocorrencia, reserva, config } = await this.travarReserva(
      reservaId,
      quem.tipo === 'aluno' ? quem.alunoId : null,
    );
    if (['cancelada', 'presente', 'falta'].includes(reserva.situacao)) {
      throw new ConflitoError('Esta reserva não pode mais ser cancelada.');
    }
    const agora = this.relogio.agora();
    const geraFalta =
      quem.tipo === 'aluno' &&
      cancelamentoGeraFalta(reserva.situacao, agora, ocorrencia.inicio, config);
    await this.reservas.atualizar(reserva.id, {
      situacao: 'cancelada',
      canceladaEm: agora,
      motivoDoCancelamento: quem.tipo,
      confirmarAte: null,
      faltaEm: geraFalta ? agora : null,
    });
    await this.avisos.cancelarLembrete(reserva.id);
    if (geraFalta) {
      await this.registrarFalta(aula, ocorrencia, reserva.alunoId, config);
    }
    await this.promover(aula, ocorrencia, config, ocupaVaga(reserva.situacao));
    return { geraFalta };
  }

  async marcarPresenca(executor: Executor, reservaId: string): Promise<void> {
    const { aula, ocorrencia, reserva, atuais } = await this.travarReserva(reservaId, null);
    if (reserva.situacao === 'cancelada') {
      throw new ConflitoError('Esta reserva foi cancelada.');
    }
    if (ocorrencia.data > this.relogio.hojeEm(FUSO_PADRAO)) {
      throw new ConflitoError('A presença só pode ser marcada no dia da aula.');
    }
    if (reserva.situacao === 'na_fila' && contarOcupadas(atuais) >= aula.vagas) {
      throw new ConflitoError('A aula está lotada: não há vaga para quem está na fila.');
    }
    await this.confirmarPresenca(aula, ocorrencia, reserva, 'equipe');
    const aluno = await this.alunos.contexto(reserva.alunoId);
    await this.autoria.registrar(executor, {
      acao: 'marcou-presenca-em-aula',
      detalhe: `${aluno?.nome ?? 'Aluno'}: ${aula.nome} em ${ocorrencia.data}`,
    });
  }

  /**
   * Passagem de entrada liberada na catraca (`AcessoRegistrado`, T23a): vale como presença na aula
   * reservada mais próxima, de 60 min antes do início até a presença fechar. Uma sincronização
   * atrasada corrige a falta já lançada.
   */
  async presencaPelaCatraca(alunoId: string, passagem: Date): Promise<boolean> {
    const config = await this.configuracoes.obter();
    if (config.quemMarcaPresenca === 'professor') {
      return false;
    }
    const candidatas = (
      await this.reservas.doAlunoEntre(
        alunoId,
        new Date(passagem.getTime() - config.fecharPresencaMinutos * 60_000),
        new Date(passagem.getTime() + MINUTOS_ANTES_PARA_A_CATRACA * 60_000),
      )
    )
      .filter((r) => ['reservada', 'aguardando_confirmacao', 'falta'].includes(r.situacao))
      .filter((r) => passagemValeParaAula(passagem, r.ocorrencia.inicio, config))
      .sort(
        (a, b) =>
          Math.abs(a.ocorrencia.inicio.getTime() - passagem.getTime()) -
          Math.abs(b.ocorrencia.inicio.getTime() - passagem.getTime()),
      );
    const escolhida = candidatas[0];
    if (!escolhida) {
      return false;
    }
    const aula = await this.aulas.porId(escolhida.ocorrencia.aulaId);
    if (!aula) {
      return false;
    }
    await this.ocorrencias.travar(escolhida.ocorrencia);
    const reserva = await this.reservas.porId(escolhida.id);
    if (!reserva || !['reservada', 'aguardando_confirmacao', 'falta'].includes(reserva.situacao)) {
      return false;
    }
    await this.confirmarPresenca(aula, escolhida.ocorrencia, reserva, 'catraca');
    return true;
  }

  // ---------- Jobs ----------

  /** Vagas chamadas sem resposta no prazo passam para o próximo da fila. */
  async expirarConfirmacoes(): Promise<number> {
    const vencidas = await this.reservas.comConfirmacaoVencida(this.relogio.agora());
    const config = await this.configuracoes.obter();
    for (const ocorrencia of vencidas) {
      const aula = await this.aulas.porId(ocorrencia.aulaId);
      if (aula) {
        const travada = await this.ocorrencias.travar(ocorrencia);
        await this.organizar(aula, travada, config);
      }
    }
    return vencidas.length;
  }

  /**
   * "Fechar presença N min depois do início": quem tinha vaga e não apareceu leva falta; quem ficou
   * na fila sai sem penalidade.
   */
  async fecharPresencas(): Promise<number> {
    const config = await this.configuracoes.obter();
    const agora = this.relogio.agora();
    const limite = new Date(agora.getTime() - config.fecharPresencaMinutos * 60_000);
    let fechadas = 0;
    for (const pendente of await this.ocorrencias.aFechar(limite)) {
      const aula = await this.aulas.porId(pendente.aulaId);
      const ocorrencia = await this.ocorrencias.travar(pendente);
      if (!aula || ocorrencia.presencaFechadaEm) {
        continue;
      }
      for (const reserva of await this.reservas.daOcorrencia(ocorrencia.id)) {
        if (reserva.situacao === 'reservada') {
          await this.reservas.atualizar(reserva.id, { situacao: 'falta', faltaEm: agora });
          await this.avisos.cancelarLembrete(reserva.id);
          await this.registrarFalta(aula, ocorrencia, reserva.alunoId, config);
        } else if (['na_fila', 'aguardando_confirmacao'].includes(reserva.situacao)) {
          await this.reservas.atualizar(reserva.id, {
            situacao: 'cancelada',
            canceladaEm: agora,
            motivoDoCancelamento: 'presenca_fechada',
            confirmarAte: null,
          });
        }
      }
      await this.ocorrencias.atualizar(ocorrencia.id, { presencaFechadaEm: agora });
      fechadas += 1;
    }
    return fechadas;
  }

  // ---------- Usado também pela edição da aula ----------

  /**
   * Com a ocorrência travada: expira as vagas chamadas sem resposta e preenche o que sobrou com a
   * fila. Devolve as reservas já atualizadas.
   */
  async organizar(
    aula: Aula,
    ocorrencia: Ocorrencia,
    config: ConfiguracaoDeAulas,
  ): Promise<Reserva[]> {
    const agora = this.relogio.agora();
    let expirou = false;
    for (const reserva of await this.reservas.daOcorrencia(ocorrencia.id)) {
      if (
        reserva.situacao === 'aguardando_confirmacao' &&
        reserva.confirmarAte &&
        reserva.confirmarAte.getTime() <= agora.getTime()
      ) {
        await this.reservas.atualizar(reserva.id, {
          situacao: 'cancelada',
          canceladaEm: agora,
          motivoDoCancelamento: 'sem_confirmacao',
          confirmarAte: null,
        });
        expirou = true;
      }
    }
    // Sem vaga recém-liberada não se avisa de novo quem está na fila com a promoção desligada.
    await this.promover(aula, ocorrencia, config, expirou);
    return this.reservas.daOcorrencia(ocorrencia.id);
  }

  /** Chama o primeiro da fila para cada vaga livre; só antes de a aula começar. */
  async promover(
    aula: Aula,
    ocorrencia: Ocorrencia,
    config: ConfiguracaoDeAulas,
    vagaRecemLiberada: boolean,
  ): Promise<void> {
    const agora = this.relogio.agora();
    if (agora.getTime() >= ocorrencia.inicio.getTime()) {
      return;
    }
    const atuais = await this.reservas.daOcorrencia(ocorrencia.id);
    const fila = filaDeEspera(atuais);
    const livres = aula.vagas - contarOcupadas(atuais);
    if (livres <= 0 || fila.length === 0) {
      return;
    }
    if (!config.promoverPrimeiroDaFila) {
      if (vagaRecemLiberada && config.avisarVagaLiberada) {
        for (const reserva of fila) {
          await this.avisos.vagaAberta(aula, ocorrencia, reserva.alunoId);
        }
      }
      return;
    }
    const confirmarAte = prazoDeConfirmacao(agora, ocorrencia.inicio, config);
    for (const reserva of fila.slice(0, livres)) {
      await this.reservas.atualizar(reserva.id, {
        situacao: 'aguardando_confirmacao',
        confirmarAte,
      });
      if (config.avisarVagaLiberada) {
        await this.avisos.vagaParaConfirmar(aula, ocorrencia, reserva.alunoId, confirmarAte);
      }
    }
  }

  // ---------- internos ----------

  private async aulaDoDia(aulaId: string, data: DataCivil): Promise<Aula> {
    const aula = await this.aulas.porId(aulaId);
    if (!aula || aula.excluidaEm || !acontece(aula, data)) {
      throw new NaoEncontradoError('Aula nesse dia');
    }
    return aula;
  }

  /** Trava a ocorrência da reserva e relê a reserva já organizada. */
  private async travarReserva(reservaId: string, alunoId: string | null) {
    const antes = await this.reservas.porId(reservaId);
    if (!antes || (alunoId !== null && antes.alunoId !== alunoId)) {
      throw new NaoEncontradoError('Reserva');
    }
    const conhecida = await this.ocorrencias.porId(antes.ocorrenciaId);
    const aula = conhecida ? await this.aulas.porId(conhecida.aulaId) : null;
    if (!conhecida || !aula) {
      throw new NaoEncontradoError('Reserva');
    }
    const config = await this.configuracoes.obter();
    const ocorrencia = await this.ocorrencias.travar(conhecida);
    const atuais = await this.organizar(aula, ocorrencia, config);
    const reserva = atuais.find((item) => item.id === reservaId);
    if (!reserva) {
      throw new NaoEncontradoError('Reserva');
    }
    return { aula, ocorrencia, reserva, atuais, config };
  }

  private async confirmarPresenca(
    aula: Aula,
    ocorrencia: Ocorrencia,
    reserva: Reserva,
    origem: OrigemDaPresenca,
  ): Promise<void> {
    // Falta corrigida: o bloqueio que ela ajudou a criar deixa de valer.
    if (reserva.penalidadeId) {
      await this.reservas.liberarDaPenalidade(reserva.penalidadeId);
      await this.penalidades.excluir(reserva.penalidadeId);
    }
    await this.reservas.atualizar(reserva.id, {
      situacao: 'presente',
      presencaEm: this.relogio.agora(),
      presencaOrigem: origem,
      professorId: professorDoDia(aula, ocorrencia),
      faltaEm: null,
      penalidadeId: null,
      confirmarAte: null,
    });
    await this.avisos.cancelarLembrete(reserva.id);
  }

  private async registrarFalta(
    aula: Aula,
    ocorrencia: Ocorrencia,
    alunoId: string,
    config: ConfiguracaoDeAulas,
  ): Promise<void> {
    const pendentes = await this.reservas.faltasPendentes(alunoId);
    const bloqueio = bloqueioPorFaltas(pendentes.length, this.relogio.agora(), config);
    if (bloqueio) {
      const penalidade = await this.penalidades.criar({ alunoId, ...bloqueio });
      await this.reservas.atribuirPenalidade(pendentes, penalidade.id);
    }
    if (config.avisarACadaFalta) {
      await this.avisos.falta(
        aula,
        ocorrencia,
        alunoId,
        bloqueio?.ate ?? null,
        config.mensagemDeFalta,
      );
    }
  }

  /**
   * Instante de chegada, tomado já com a trava: sempre depois do último da ocorrência, para a ordem
   * da fila ser a ordem em que cada um foi atendido, mesmo com o mesmo relógio.
   */
  private chegada(atuais: readonly Reserva[]): Date {
    const ultimo = Math.max(0, ...atuais.map((reserva) => reserva.entrouEm.getTime()));
    return new Date(Math.max(this.relogio.agora().getTime(), ultimo + 1));
  }

  private comoMinha(reserva: Reserva, atuais: readonly Reserva[]): MinhaReserva {
    return {
      id: reserva.id,
      situacao: reserva.situacao,
      posicaoNaFila: posicaoNaFila(atuais, reserva.id),
      confirmarAte: reserva.confirmarAte,
      posto: reserva.posto ?? null,
    };
  }
}
