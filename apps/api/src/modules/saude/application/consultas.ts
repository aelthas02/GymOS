import { Injectable } from '@nestjs/common';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { ehDataCivil, somarDias } from '../../alunos/domain/datas';
import { Pagamentos } from '../../cobranca/application/pagamentos';
import { RepositorioDePagamentos } from '../../cobranca/application/portas';
import type { FormaDoBalcao } from '../../cobranca/domain/pagamento';
import { RepositorioDeFuncionarios } from '../../funcionarios/application/portas';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import {
  type ConfiguracaoDeNutricao,
  diaEHorarioDe,
  FORMATO_DE_HORARIO,
  horariosDaAgenda,
  instanteDaAgenda,
  motivoForaDaAgenda,
  sobrepoe,
} from '../domain/agenda';
import {
  cancelamentoGeraFalta,
  ConsultaRecusadaError,
  DIAS_MAXIMOS_DE_ANTECEDENCIA,
  emAberto,
  podeFazerCheckIn,
  type SituacaoDaConsulta,
  type TipoDeConsulta,
} from '../domain/consulta';
import { AgendaDaNutricao } from './agenda-da-nutricao';
import { NaoEncontradoError } from './erros';
import { LembretesDeConsulta } from './lembretes-de-consulta';
import { type Consulta, RepositorioDeConsultas } from './portas-da-nutricao';

export const NOME_DE_ALUNO_REMOVIDO = 'Aluno removido';
const CONSULTAS_NA_LISTA = 10;

/** Quem age: a equipe, no painel, ou o próprio aluno, no app (sujeito às regras de prazo). */
export type AutorDaConsulta = { executor: Executor } | { alunoId: string };

const ehAluno = (autor: AutorDaConsulta): autor is { alunoId: string } => 'alunoId' in autor;

export interface PedidoDeHorario {
  data: string;
  horario: string;
}

export interface PedidoDeConsulta extends PedidoDeHorario {
  alunoId: string;
  /** Sem valor: "primeira" para quem nunca teve consulta realizada, senão "retorno". */
  tipo?: TipoDeConsulta;
}

export interface PedidoDePagamentoDaConsulta {
  valorCentavos: number;
  forma: FormaDoBalcao;
  taxaCentavos?: number;
}

export type DiaRelativo = 'hoje' | 'amanha' | 'outro';

export interface ConsultaDaLista {
  id: string;
  alunoId: string;
  alunoNome: string;
  tipo: TipoDeConsulta;
  situacao: SituacaoDaConsulta;
  data: DataCivil;
  horario: string;
  dia: DiaRelativo;
}

export interface PagamentoDaConsulta {
  id: string;
  valorCentavos: number;
  forma: string;
  estornado: boolean;
}

export interface ConsultaAberta extends ConsultaDaLista {
  profissionalNome: string;
  checkInEm: Date | null;
  faltaNoCancelamento: boolean;
  pagamento: PagamentoDaConsulta | null;
  podeConfirmar: boolean;
  podeRegistrarPresenca: boolean;
  podeRemarcar: boolean;
  podeCancelar: boolean;
  podeCobrar: boolean;
}

export interface ConsultaDoApp {
  id: string;
  tipo: TipoDeConsulta;
  situacao: SituacaoDaConsulta;
  data: DataCivil;
  horario: string;
  duracaoMinutos: number;
  profissionalNome: string;
  sala: string | null;
  /** Cancelar agora gera falta. */
  cancelamentoGeraFalta: boolean;
  podeRemarcar: boolean;
}

export interface ProximaConsultaDoApp {
  consulta: ConsultaDoApp | null;
  cancelamentoSemPenalidadeHoras: number;
}

/**
 * Consultas de nutrição (T30b): agendar, confirmar, check-in, remarcar, cancelar, cobrar e a falta
 * automática. A agenda do profissional é travada antes de conferir o horário: de dois agendamentos
 * simultâneos no mesmo horário, um é recusado.
 */
@Injectable()
export class Consultas {
  constructor(
    private readonly consultas: RepositorioDeConsultas,
    private readonly agenda: AgendaDaNutricao,
    private readonly lembretes: LembretesDeConsulta,
    private readonly alunos: RepositorioDeAlunos,
    private readonly funcionarios: RepositorioDeFuncionarios,
    private readonly pagamentos: Pagamentos,
    private readonly pagamentosGravados: RepositorioDePagamentos,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  // ---------- Agendamento ----------

  async agendar(autor: AutorDaConsulta, pedido: PedidoDeConsulta): Promise<{ id: string }> {
    const nome = await this.nomeDoAluno(pedido.alunoId);
    const regras = await this.agenda.regras();
    const vaga = await this.reservarHorario(regras, pedido);
    const consulta = await this.consultas.criar({
      alunoId: pedido.alunoId,
      ...vaga,
      tipo:
        pedido.tipo ??
        ((await this.consultas.temRealizada(pedido.alunoId)) ? 'retorno' : 'primeira'),
      // O pedido do app espera a confirmação da equipe.
      situacao: ehAluno(autor) ? 'aguardando' : 'confirmada',
      origem: ehAluno(autor) ? 'app' : 'painel',
      criadaEm: this.relogio.agora(),
    });
    await this.lembretes.reagendar(consulta, regras.lembreteHorasAntes);
    await this.auditar(autor, 'agendou-consulta', nome, consulta);
    return { id: consulta.id };
  }

  async remarcar(autor: AutorDaConsulta, id: string, pedido: PedidoDeHorario): Promise<void> {
    const consulta = await this.travada(autor, id);
    const regras = await this.agenda.regras();
    if (!emAberto(consulta.situacao)) {
      throw new ConsultaRecusadaError('situacao');
    }
    // Dentro do prazo de penalidade, o aluno só cancela (com falta) e marca outra.
    if (
      ehAluno(autor) &&
      cancelamentoGeraFalta(
        consulta.inicio,
        this.relogio.agora(),
        regras.cancelamentoSemPenalidadeHoras,
      )
    ) {
      throw new ConsultaRecusadaError('fora_do_prazo');
    }
    const vaga = await this.reservarHorario(regras, pedido, consulta.id);
    const nova = await this.consultas.atualizar(consulta.id, {
      ...vaga,
      situacao: ehAluno(autor) ? 'aguardando' : consulta.situacao,
    });
    await this.lembretes.reagendar(nova, regras.lembreteHorasAntes);
    await this.auditar(autor, 'alterou-consulta', await this.nomeDoAluno(nova.alunoId), nova);
  }

  /** Do aluno a menos de N horas, gera falta; da equipe, nunca. */
  async cancelar(autor: AutorDaConsulta, id: string): Promise<{ geraFalta: boolean }> {
    const consulta = await this.travada(autor, id);
    const agora = this.relogio.agora();
    if (!emAberto(consulta.situacao) || (ehAluno(autor) && consulta.inicio <= agora)) {
      throw new ConsultaRecusadaError('situacao');
    }
    const regras = await this.agenda.regras();
    const geraFalta =
      ehAluno(autor) &&
      cancelamentoGeraFalta(consulta.inicio, agora, regras.cancelamentoSemPenalidadeHoras);
    const cancelada = await this.consultas.atualizar(consulta.id, {
      situacao: 'cancelada',
      canceladaEm: agora,
      canceladaPor: ehAluno(autor) ? 'aluno' : 'equipe',
      faltaNoCancelamento: geraFalta,
    });
    await this.lembretes.cancelar(consulta.id);
    await this.auditar(
      autor,
      'alterou-consulta',
      await this.nomeDoAluno(consulta.alunoId),
      cancelada,
    );
    return { geraFalta };
  }

  async confirmar(executor: Executor, id: string): Promise<void> {
    const consulta = await this.travada({ executor }, id);
    if (consulta.situacao !== 'aguardando') {
      throw new ConsultaRecusadaError('situacao');
    }
    const confirmada = await this.consultas.atualizar(id, { situacao: 'confirmada' });
    await this.auditar(
      { executor },
      'alterou-consulta',
      await this.nomeDoAluno(consulta.alunoId),
      confirmada,
    );
  }

  /** Check-in do aluno: a consulta passa a "Realizada". Corrige também a falta já marcada. */
  async registrarPresenca(executor: Executor, id: string): Promise<void> {
    const consulta = await this.travada({ executor }, id);
    const agora = this.relogio.agora();
    if (!podeFazerCheckIn(consulta, agora)) {
      throw new ConsultaRecusadaError(
        emAberto(consulta.situacao) ? 'cedo_para_o_check_in' : 'situacao',
      );
    }
    const realizada = await this.consultas.atualizar(id, {
      situacao: 'realizada',
      checkInEm: agora,
    });
    await this.lembretes.cancelar(id);
    await this.auditar(
      { executor },
      'alterou-consulta',
      await this.nomeDoAluno(consulta.alunoId),
      realizada,
    );
  }

  /**
   * Consulta paga no balcão: pagamento de origem `nutricao` na Cobrança (T19), atribuído à
   * nutricionista da consulta. A linha travada impede cobrar duas vezes.
   */
  async receber(
    executor: Executor,
    id: string,
    pedido: PedidoDePagamentoDaConsulta,
  ): Promise<{ pagamentoId: string }> {
    const consulta = await this.travada({ executor }, id);
    if (consulta.situacao === 'cancelada') {
      throw new ConsultaRecusadaError('situacao');
    }
    if (await this.estaPaga(consulta)) {
      throw new ConsultaRecusadaError('ja_paga');
    }
    const pagamento = await this.pagamentos.registrarNoBalcao(executor, {
      alunoId: consulta.alunoId,
      parcelaId: null,
      valorCentavos: pedido.valorCentavos,
      forma: pedido.forma,
      taxaCentavos: pedido.taxaCentavos,
      origem: 'nutricao',
      profissionalId: consulta.profissionalId,
    });
    await this.consultas.atualizar(id, { pagamentoId: pagamento.id });
    return { pagamentoId: pagamento.id };
  }

  /** Rotina: a consulta que terminou sem check-in vira "Não compareceu" (se a regra estiver ligada). */
  async marcarFaltas(): Promise<number> {
    const { faltaAutomatica } = await this.agenda.regras();
    return faltaAutomatica ? this.consultas.marcarFaltas(this.relogio.agora()) : 0;
  }

  // ---------- Leituras ----------

  /** As consultas em aberto que ainda não terminaram. */
  async proximas(): Promise<ConsultaDaLista[]> {
    const linhas = await this.consultas.proximas(this.relogio.agora(), CONSULTAS_NA_LISTA);
    const nomes = await this.alunos.resumos(linhas.map((linha) => linha.alunoId));
    return linhas.map((linha) =>
      this.naLista(linha, nomes.get(linha.alunoId)?.nome ?? NOME_DE_ALUNO_REMOVIDO),
    );
  }

  async abrir(id: string): Promise<ConsultaAberta> {
    const consulta = await this.consultas.porId(id);
    if (!consulta) {
      throw new NaoEncontradoError('Consulta');
    }
    const nome = await this.alunos.nome(consulta.alunoId);
    const pagamento = consulta.pagamentoId
      ? await this.pagamentosGravados.porId(consulta.pagamentoId)
      : null;
    const aberta = emAberto(consulta.situacao);
    const estornado = pagamento?.situacao === 'estornado';
    return {
      ...this.naLista(consulta, nome ?? NOME_DE_ALUNO_REMOVIDO),
      profissionalNome: await this.nomeDoProfissional(consulta.profissionalId),
      checkInEm: consulta.checkInEm,
      faltaNoCancelamento: consulta.faltaNoCancelamento,
      pagamento: pagamento
        ? {
            id: pagamento.id,
            valorCentavos: pagamento.valorCentavos,
            forma: pagamento.forma,
            estornado,
          }
        : null,
      podeConfirmar: consulta.situacao === 'aguardando',
      podeRegistrarPresenca: podeFazerCheckIn(consulta, this.relogio.agora()),
      podeRemarcar: aberta,
      podeCancelar: aberta,
      podeCobrar: consulta.situacao !== 'cancelada' && (!pagamento || estornado),
    };
  }

  /** Os horários livres e futuros de um dia na agenda da nutricionista. */
  async horariosLivres(data: string): Promise<string[]> {
    const regras = await this.agenda.regras();
    const profissional = await this.agenda.profissional();
    if (!profissional || !this.dentroDaJanela(data)) {
      return [];
    }
    const doDia = (
      await this.consultas.entre(
        instanteDaAgenda(data, '00:00'),
        instanteDaAgenda(somarDias(data, 1), '00:00'),
        profissional.id,
      )
    ).filter((consulta) => consulta.situacao !== 'cancelada');
    const agora = this.relogio.agora();
    return horariosDaAgenda(regras, data).filter((horario) => {
      const intervalo = this.intervalo(regras, data, horario);
      return intervalo.inicio > agora && !doDia.some((outra) => sobrepoe(intervalo, outra));
    });
  }

  /** App do aluno (T34): a próxima consulta e o prazo para cancelar sem falta. */
  async proximaDoAluno(alunoId: string): Promise<ProximaConsultaDoApp> {
    const regras = await this.agenda.regras();
    const agora = this.relogio.agora();
    const [proxima] = await this.consultas.proximas(agora, 1, alunoId);
    const horas = regras.cancelamentoSemPenalidadeHoras;
    if (!proxima) {
      return { consulta: null, cancelamentoSemPenalidadeHoras: horas };
    }
    const geraFalta = cancelamentoGeraFalta(proxima.inicio, agora, horas);
    return {
      cancelamentoSemPenalidadeHoras: horas,
      consulta: {
        id: proxima.id,
        tipo: proxima.tipo,
        situacao: proxima.situacao,
        ...diaEHorarioDe(proxima.inicio),
        duracaoMinutos: (proxima.fim.getTime() - proxima.inicio.getTime()) / 60_000,
        profissionalNome: await this.nomeDoProfissional(proxima.profissionalId),
        sala: proxima.sala ?? null,
        cancelamentoGeraFalta: geraFalta,
        podeRemarcar: !geraFalta,
      },
    };
  }

  // ---------- Apoio ----------

  /** Trava a consulta; o aluno só alcança as próprias. */
  private async travada(autor: AutorDaConsulta, id: string): Promise<Consulta> {
    const consulta = await this.consultas.travar(id);
    if (!consulta || (ehAluno(autor) && consulta.alunoId !== autor.alunoId)) {
      throw new NaoEncontradoError('Consulta');
    }
    return consulta;
  }

  private dentroDaJanela(data: string): data is DataCivil {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    return (
      ehDataCivil(data) && data >= hoje && data <= somarDias(hoje, DIAS_MAXIMOS_DE_ANTECEDENCIA)
    );
  }

  private intervalo(
    regras: ConfiguracaoDeNutricao,
    data: DataCivil,
    horario: string,
  ): { inicio: Date; fim: Date } {
    const inicio = instanteDaAgenda(data, horario);
    return { inicio, fim: new Date(inicio.getTime() + regras.duracaoMinutos * 60_000) };
  }

  /** Confere o horário pelas regras da agenda e, com a agenda travada, que ele está livre. */
  private async reservarHorario(
    regras: ConfiguracaoDeNutricao,
    pedido: PedidoDeHorario,
    excetoId?: string,
  ): Promise<{ profissionalId: string; inicio: Date; fim: Date }> {
    const { data, horario } = pedido;
    if (!ehDataCivil(data) || !FORMATO_DE_HORARIO.test(horario)) {
      throw new ConsultaRecusadaError('fora_do_horario');
    }
    const intervalo = this.intervalo(regras, data, horario);
    if (intervalo.inicio <= this.relogio.agora()) {
      throw new ConsultaRecusadaError('no_passado');
    }
    if (!this.dentroDaJanela(data)) {
      throw new ConsultaRecusadaError('muito_distante');
    }
    const fora = motivoForaDaAgenda(regras, data, horario);
    if (fora) {
      throw new ConsultaRecusadaError(fora);
    }
    const profissional = await this.agenda.profissional();
    if (!profissional) {
      throw new ConsultaRecusadaError('sem_profissional');
    }
    await this.consultas.travarAgenda(profissional.id);
    if (await this.consultas.ocupado(profissional.id, intervalo, excetoId)) {
      throw new ConsultaRecusadaError('horario_ocupado');
    }
    return { profissionalId: profissional.id, ...intervalo };
  }

  private async estaPaga(consulta: Consulta): Promise<boolean> {
    if (!consulta.pagamentoId) {
      return false;
    }
    const pagamento = await this.pagamentosGravados.porId(consulta.pagamentoId);
    return pagamento !== null && pagamento.situacao !== 'estornado';
  }

  private naLista(consulta: Consulta, alunoNome: string): ConsultaDaLista {
    const { data, horario } = diaEHorarioDe(consulta.inicio);
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    return {
      id: consulta.id,
      alunoId: consulta.alunoId,
      alunoNome,
      tipo: consulta.tipo,
      situacao: consulta.situacao,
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

  private async nomeDoProfissional(id: string): Promise<string> {
    return (await this.funcionarios.porId(id))?.nome ?? 'Funcionário removido';
  }

  /** Só o que a equipe faz entra no log de atividades (sem dado de saúde: quem e quando). */
  private async auditar(
    autor: AutorDaConsulta,
    acao: 'agendou-consulta' | 'alterou-consulta',
    nome: string,
    consulta: Consulta,
  ): Promise<void> {
    if (ehAluno(autor)) {
      return;
    }
    const { data, horario } = diaEHorarioDe(consulta.inicio);
    await this.atividade.registrar(autor.executor, {
      acao,
      detalhe: `${nome}, ${formatarDataBr(data, 'data')} às ${horario} (${consulta.situacao.replace('_', ' ')})`,
    });
  }
}
