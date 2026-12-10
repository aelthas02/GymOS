import { Injectable } from '@nestjs/common';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { ehDataCivil, somarDias } from '../../alunos/domain/datas';
import { type Funcionario, RepositorioDeFuncionarios } from '../../funcionarios/application/portas';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { diaEHorarioDe, FORMATO_DE_HORARIO, instanteDaAgenda } from '../domain/agenda';
import { ANTECEDENCIA_DO_CHECK_IN_MINUTOS, DIAS_MAXIMOS_DE_ANTECEDENCIA } from '../domain/consulta';
import {
  pacoteCobre,
  SessaoRecusadaError,
  sessaoDevolvida,
  sessaoEmAberto,
  type SituacaoDaSessao,
} from '../domain/personal';
import { type DiaRelativo, NOME_DE_ALUNO_REMOVIDO } from './consultas';
import { NaoEncontradoError } from './erros';
import { LembretesDeSessao } from './lembretes-de-sessao';
import { RepositorioDeConfiguracaoDaSaude } from './portas';
import { RepositorioDePacotes, RepositorioDeSessoes, type Sessao } from './portas-do-personal';

export const CARGO_DO_PERSONAL = 'professor';
const SESSOES_NA_LISTA = 10;

/** Quem age: a equipe, no painel, ou o próprio aluno, no app (sujeito ao prazo de cancelamento). */
export type AutorDaSessao = { executor: Executor } | { alunoId: string };

const ehAluno = (autor: AutorDaSessao): autor is { alunoId: string } => 'alunoId' in autor;

export interface PedidoDeHorario {
  professorId: string;
  data: string;
  horario: string;
}

export interface PedidoDeSessao extends PedidoDeHorario {
  alunoId: string;
}

export interface SessaoDaLista {
  id: string;
  alunoId: string;
  alunoNome: string;
  professorNome: string;
  situacao: SituacaoDaSessao;
  data: DataCivil;
  horario: string;
  dia: DiaRelativo;
}

export interface SessaoAberta extends SessaoDaLista {
  duracaoMinutos: number;
  /** "Pacote de 8 sessões": quantas sobraram para agendar e até quando valem. */
  pacoteSessoes: number;
  pacoteRestantes: number;
  pacoteVenceEm: DataCivil;
  podeConfirmar: boolean;
  podeRegistrarPresenca: boolean;
  podeRemarcar: boolean;
  podeCancelar: boolean;
  professorId: string;
}

const checkInAberto = (sessao: Sessao, agora: Date): boolean =>
  sessaoEmAberto(sessao.situacao) &&
  agora.getTime() >= sessao.inicio.getTime() - ANTECEDENCIA_DO_CHECK_IN_MINUTOS * 60_000;

/**
 * Sessões de personal (T30c): agendar, confirmar, registrar presença e cancelar. A sessão sai do
 * saldo do pacote no agendamento e volta se o cancelamento for dentro do prazo. A agenda do
 * professor é travada, e o saldo, tirado por uma instrução condicional.
 */
@Injectable()
export class SessoesDePersonal {
  constructor(
    private readonly sessoes: RepositorioDeSessoes,
    private readonly pacotes: RepositorioDePacotes,
    private readonly configuracoes: RepositorioDeConfiguracaoDaSaude,
    private readonly lembretes: LembretesDeSessao,
    private readonly alunos: RepositorioDeAlunos,
    private readonly funcionarios: RepositorioDeFuncionarios,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  /** Quem pode atender: os professores ativos da equipe. */
  async professores(): Promise<Array<{ id: string; nome: string }>> {
    return (await this.ativos()).map(({ id, nome }) => ({ id, nome }));
  }

  async agendar(autor: AutorDaSessao, pedido: PedidoDeSessao): Promise<{ id: string }> {
    const nome = await this.nomeDoAluno(pedido.alunoId);
    const config = await this.configuracoes.personal();
    const { data, inicio, fim } = await this.reservar(pedido, config.duracaoMinutos);
    const pacoteId = await this.tirarDoPacote(
      pedido.alunoId,
      data,
      this.relogio.hojeEm(FUSO_PADRAO),
    );
    const sessao = await this.sessoes.criar({
      alunoId: pedido.alunoId,
      professorId: pedido.professorId,
      pacoteId,
      inicio,
      fim,
      // O pedido do app espera a confirmação da equipe.
      situacao: ehAluno(autor) ? 'aguardando' : 'confirmada',
      origem: ehAluno(autor) ? 'app' : 'painel',
      criadaEm: this.relogio.agora(),
    });
    await this.lembretes.reagendar(sessao, config.lembreteHorasAntes);
    await this.auditar(autor, 'agendou-sessao', nome, sessao);
    return { id: sessao.id };
  }

  /**
   * Remarcar (E4): novo dia, horário e, se quiser, outro professor, na mesma sessão e no mesmo
   * pacote. O aluno só remarca dentro do prazo de cancelamento sem perda (depois dele, só cancela), e
   * o pedido dele volta a "Aguardando" a confirmação da equipe. Agenda do professor e do aluno
   * conferidas com a agenda travada; o aluno e o professor recebem o aviso.
   */
  async remarcar(autor: AutorDaSessao, id: string, pedido: PedidoDeHorario): Promise<void> {
    const sessao = await this.travada(autor, id);
    const agora = this.relogio.agora();
    if (!sessaoEmAberto(sessao.situacao) || (ehAluno(autor) && sessao.inicio <= agora)) {
      throw new SessaoRecusadaError('situacao');
    }
    const config = await this.configuracoes.personal();
    if (
      ehAluno(autor) &&
      !sessaoDevolvida(sessao.inicio, agora, config.cancelamentoSemPerderHoras)
    ) {
      throw new SessaoRecusadaError('fora_do_prazo');
    }
    const duracaoMinutos = (sessao.fim.getTime() - sessao.inicio.getTime()) / 60_000;
    const vaga = await this.reservar(
      { ...pedido, alunoId: sessao.alunoId },
      duracaoMinutos,
      sessao.id,
    );
    if (
      vaga.inicio.getTime() === sessao.inicio.getTime() &&
      pedido.professorId === sessao.professorId
    ) {
      throw new SessaoRecusadaError('mesmo_horario');
    }
    const pacote = (await this.pacotes.doAluno(sessao.alunoId)).find(
      (candidato) => candidato.id === sessao.pacoteId,
    );
    if (!pacote || pacote.situacao !== 'ativo') {
      throw new SessaoRecusadaError('situacao');
    }
    if (vaga.data > pacote.venceEm) {
      throw new SessaoRecusadaError('fora_da_validade');
    }
    const nova = await this.sessoes.atualizar(id, {
      professorId: pedido.professorId,
      inicio: vaga.inicio,
      fim: vaga.fim,
      situacao: ehAluno(autor) ? 'aguardando' : sessao.situacao,
    });
    await this.lembretes.reagendar(nova, config.lembreteHorasAntes);
    const nome = await this.nomeDoAluno(sessao.alunoId);
    if (!ehAluno(autor)) {
      const antes = diaEHorarioDe(sessao.inicio);
      const depois = diaEHorarioDe(nova.inicio);
      await this.atividade.registrar(autor.executor, {
        acao: 'remarcou-sessao',
        detalhe: `${nome}: de ${formatarDataBr(antes.data, 'data')} às ${antes.horario} para ${formatarDataBr(depois.data, 'data')} às ${depois.horario}`,
      });
      await this.lembretes.remarcadaAoAluno(nova);
    }
    await this.avisarProfessores(autor, nome, sessao, nova);
  }

  /**
   * Cancelamento do aluno com menos de N horas consome a sessão; o da equipe sempre a devolve.
   */
  async cancelar(autor: AutorDaSessao, id: string): Promise<{ sessaoDevolvida: boolean }> {
    const sessao = await this.travada(autor, id);
    const agora = this.relogio.agora();
    if (!sessaoEmAberto(sessao.situacao) || (ehAluno(autor) && sessao.inicio <= agora)) {
      throw new SessaoRecusadaError('situacao');
    }
    const { cancelamentoSemPerderHoras } = await this.configuracoes.personal();
    const devolve =
      !ehAluno(autor) || sessaoDevolvida(sessao.inicio, agora, cancelamentoSemPerderHoras);
    const cancelada = await this.sessoes.atualizar(id, {
      situacao: 'cancelada',
      canceladaEm: agora,
      canceladaPor: ehAluno(autor) ? 'aluno' : 'equipe',
      consumidaNoCancelamento: !devolve,
    });
    if (devolve) {
      await this.pacotes.devolver(sessao.pacoteId);
    }
    await this.lembretes.cancelar(id);
    await this.auditar(autor, 'alterou-sessao', await this.nomeDoAluno(sessao.alunoId), cancelada);
    return { sessaoDevolvida: devolve };
  }

  async confirmar(executor: Executor, id: string): Promise<void> {
    const sessao = await this.travada({ executor }, id);
    if (sessao.situacao !== 'aguardando') {
      throw new SessaoRecusadaError('situacao');
    }
    const confirmada = await this.sessoes.atualizar(id, { situacao: 'confirmada' });
    await this.auditar(
      { executor },
      'alterou-sessao',
      await this.nomeDoAluno(sessao.alunoId),
      confirmada,
    );
  }

  async registrarPresenca(executor: Executor, id: string): Promise<void> {
    const sessao = await this.travada({ executor }, id);
    const agora = this.relogio.agora();
    if (!checkInAberto(sessao, agora)) {
      throw new SessaoRecusadaError(
        sessaoEmAberto(sessao.situacao) ? 'cedo_para_a_presenca' : 'situacao',
      );
    }
    const realizada = await this.sessoes.atualizar(id, { situacao: 'realizada', checkInEm: agora });
    await this.lembretes.cancelar(id);
    await this.auditar(
      { executor },
      'alterou-sessao',
      await this.nomeDoAluno(sessao.alunoId),
      realizada,
    );
  }

  /** As sessões em aberto que ainda não terminaram. */
  async proximas(): Promise<SessaoDaLista[]> {
    const linhas = await this.sessoes.proximas(this.relogio.agora(), SESSOES_NA_LISTA);
    const nomes = await this.alunos.resumos(linhas.map((linha) => linha.alunoId));
    const professores = await this.nomesDosProfessores(linhas.map((linha) => linha.professorId));
    return linhas.map((linha) =>
      this.naLista(
        linha,
        nomes.get(linha.alunoId)?.nome ?? NOME_DE_ALUNO_REMOVIDO,
        professores.get(linha.professorId) ?? '',
      ),
    );
  }

  async abrir(id: string): Promise<SessaoAberta> {
    const sessao = await this.sessoes.porId(id);
    if (!sessao) {
      throw new NaoEncontradoError('Sessão');
    }
    const pacote = (await this.pacotes.doAluno(sessao.alunoId)).find(
      (candidato) => candidato.id === sessao.pacoteId,
    );
    if (!pacote) {
      throw new NaoEncontradoError('Pacote');
    }
    const aberta = sessaoEmAberto(sessao.situacao);
    return {
      ...this.naLista(
        sessao,
        (await this.alunos.nome(sessao.alunoId)) ?? NOME_DE_ALUNO_REMOVIDO,
        await this.nomeDoProfessor(sessao.professorId),
      ),
      duracaoMinutos: (sessao.fim.getTime() - sessao.inicio.getTime()) / 60_000,
      pacoteSessoes: pacote.sessoes,
      pacoteRestantes: pacote.restantes,
      pacoteVenceEm: pacote.venceEm,
      podeConfirmar: sessao.situacao === 'aguardando',
      podeRegistrarPresenca: checkInAberto(sessao, this.relogio.agora()),
      podeRemarcar: aberta && pacote.situacao === 'ativo',
      podeCancelar: aberta,
      professorId: sessao.professorId,
    };
  }

  async nomeDoProfessor(id: string): Promise<string> {
    return (await this.funcionarios.porId(id))?.nome ?? 'Funcionário removido';
  }

  async nomesDosProfessores(ids: readonly string[]): Promise<Map<string, string>> {
    const nomes = new Map<string, string>();
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const id of new Set(ids)) {
      nomes.set(id, await this.nomeDoProfessor(id));
    }
    return nomes;
  }

  /** Tira a sessão do pacote que vence primeiro entre os que cobrem o dia. */
  private async tirarDoPacote(alunoId: string, dia: DataCivil, hoje: DataCivil): Promise<string> {
    const doAluno = await this.pacotes.doAluno(alunoId);
    for (const pacote of doAluno.filter((candidato) => pacoteCobre(candidato, dia, hoje))) {
      if (await this.pacotes.consumir(pacote.id)) {
        return pacote.id;
      }
    }
    const naoPago = doAluno.some((pacote) => pacote.situacao === 'aguardando_pagamento');
    throw new SessaoRecusadaError(naoPago ? 'pacote_nao_pago' : 'sem_pacote');
  }

  /**
   * Confere o dia e o horário e, com as agendas do professor e do aluno travadas (sempre nessa
   * ordem), que os dois estão livres. `excetoId` ignora a própria sessão ao remarcar.
   */
  private async reservar(
    pedido: PedidoDeSessao,
    duracaoMinutos: number,
    excetoId?: string,
  ): Promise<{ data: DataCivil; inicio: Date; fim: Date }> {
    const { data, horario } = pedido;
    if (!ehDataCivil(data) || !FORMATO_DE_HORARIO.test(horario)) {
      throw new SessaoRecusadaError('horario_invalido');
    }
    const inicio = instanteDaAgenda(data, horario);
    const fim = new Date(inicio.getTime() + duracaoMinutos * 60_000);
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    if (inicio <= this.relogio.agora()) {
      throw new SessaoRecusadaError('no_passado');
    }
    if (data > somarDias(hoje, DIAS_MAXIMOS_DE_ANTECEDENCIA)) {
      throw new SessaoRecusadaError('muito_distante');
    }
    if (!(await this.ativos()).some((professor) => professor.id === pedido.professorId)) {
      throw new SessaoRecusadaError('professor_invalido');
    }
    const intervalo = { inicio, fim, ...(excetoId ? { excetoId } : {}) };
    await this.sessoes.travarAgenda(pedido.professorId);
    if (await this.sessoes.ocupado(pedido.professorId, intervalo)) {
      throw new SessaoRecusadaError('horario_ocupado');
    }
    await this.sessoes.travarAgenda(pedido.alunoId);
    if (await this.sessoes.alunoOcupado(pedido.alunoId, intervalo)) {
      throw new SessaoRecusadaError('aluno_ocupado');
    }
    return { data, inicio, fim };
  }

  /** O professor novo (e o antigo, se mudou) recebe o aviso, menos quem fez a mudança. */
  private async avisarProfessores(
    autor: AutorDaSessao,
    alunoNome: string,
    antes: Sessao,
    nova: Sessao,
  ): Promise<void> {
    const quem = ehAluno(autor) ? null : autor.executor.usuarioId;
    for (const professorId of new Set([nova.professorId, antes.professorId])) {
      const usuarioId = (await this.funcionarios.porId(professorId))?.usuarioId;
      if (usuarioId && usuarioId !== quem) {
        await this.lembretes.remarcadaAoProfessor(
          usuarioId,
          alunoNome,
          antes.inicio,
          nova,
          ehAluno(autor),
        );
      }
    }
  }

  private ativos(): Promise<Funcionario[]> {
    return this.funcionarios.ativosPorCargo([CARGO_DO_PERSONAL]);
  }

  /** Trava a sessão; o aluno só alcança as próprias. */
  private async travada(autor: AutorDaSessao, id: string): Promise<Sessao> {
    const sessao = await this.sessoes.travar(id);
    if (!sessao || (ehAluno(autor) && sessao.alunoId !== autor.alunoId)) {
      throw new NaoEncontradoError('Sessão');
    }
    return sessao;
  }

  private naLista(sessao: Sessao, alunoNome: string, professorNome: string): SessaoDaLista {
    const { data, horario } = diaEHorarioDe(sessao.inicio);
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    return {
      id: sessao.id,
      alunoId: sessao.alunoId,
      alunoNome,
      professorNome,
      situacao: sessao.situacao,
      data,
      horario,
      dia: data === hoje ? 'hoje' : data === somarDias(hoje, 1) ? 'amanha' : 'outro',
    };
  }

  private async nomeDoAluno(alunoId: string): Promise<string> {
    const nome = await this.alunos.nome(alunoId);
    if (nome === null) {
      throw new NaoEncontradoError('Aluno');
    }
    return nome;
  }

  /** Só o que a equipe faz entra no log de atividades. */
  private async auditar(
    autor: AutorDaSessao,
    acao: 'agendou-sessao' | 'alterou-sessao',
    nome: string,
    sessao: Sessao,
  ): Promise<void> {
    if (ehAluno(autor)) {
      return;
    }
    const { data, horario } = diaEHorarioDe(sessao.inicio);
    await this.atividade.registrar(autor.executor, {
      acao,
      detalhe: `${nome}, ${formatarDataBr(data, 'data')} às ${horario} (${sessao.situacao})`,
    });
  }
}
