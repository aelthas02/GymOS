import { Injectable } from '@nestjs/common';
import { somarDias } from '../../alunos/domain/datas';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import {
  acontece,
  type Aula,
  AulaInvalidaError,
  type DadosDaAula,
  diaPorExtenso,
  diaDaSemana,
  horarioDaTela,
  instanteEmSaoPaulo,
  proximaCor,
  segundaDaSemanaDe,
  validarAula,
} from '../domain/aula';
import {
  type ConfiguracaoDeAulas,
  MENSAGEM_DE_FALTA_PADRAO,
  validarConfiguracaoDasAulas,
} from '../domain/configuracao';
import { contarOcupadas, ocupaVaga } from '../domain/reserva';
import { AgendaDasAulas, type ItemDaAgenda } from './agenda';
import { AutoriaDasAulas, type Executor } from './autoria';
import { AvisosDasAulas } from './avisos';
import { ConflitoError, NaoEncontradoError } from './erros';
import { OcupacaoDasAulasNoPeriodo } from './leituras';
import {
  AlunosDasAulas,
  type Ocorrencia,
  ProfessoresDasAulas,
  RepositorioDeAulas,
  RepositorioDeConfiguracaoDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDeReservas,
} from './portas';
import { posicaoNaFila, Reservas } from './reservas';

/** Janela da ocupação média da tabela "Aulas cadastradas". */
export const DIAS_DA_OCUPACAO = 30;

export type SubstituicaoDoDia =
  { tipo: 'padrao' } | { tipo: 'sem_professor' } | { tipo: 'substituto'; professorId: string };

export interface KpisDasAulas {
  ativas: number;
  coletivas: number;
  lutas: number;
  /** Percentual inteiro das vagas ocupadas; nulo sem aula nos últimos 30 dias. */
  ocupacaoMedia: number | null;
  semProfessor: number;
  semProfessorDetalhe: string;
  naFila: number;
  naFilaDetalhe: string;
}

export interface AulaDaLista {
  aula: Aula;
  professorNome: string | null;
  ocupacao: number | null;
}

const emLista = (nomes: readonly string[]): string =>
  nomes.length <= 1
    ? (nomes[0] ?? '')
    : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;

const percentual = (pontosBase: number | null): number | null =>
  pontosBase === null ? null : Math.round(pontosBase / 100);

/** Cadastro das aulas, grade da semana, detalhe do dia e as regras (T28). */
@Injectable()
export class Aulas {
  constructor(
    private readonly repositorio: RepositorioDeAulas,
    private readonly ocorrencias: RepositorioDeOcorrencias,
    private readonly reservas: RepositorioDeReservas,
    private readonly configuracoes: RepositorioDeConfiguracaoDeAulas,
    private readonly professores: ProfessoresDasAulas,
    private readonly alunos: AlunosDasAulas,
    private readonly agenda: AgendaDasAulas,
    private readonly ocupacao: OcupacaoDasAulasNoPeriodo,
    private readonly motorDeReservas: Reservas,
    private readonly avisos: AvisosDasAulas,
    private readonly autoria: AutoriaDasAulas,
    private readonly relogio: Relogio,
  ) {}

  // ---------- Leituras ----------

  async grade(semana?: DataCivil) {
    const inicio = segundaDaSemanaDe(semana ?? this.relogio.hojeEm(FUSO_PADRAO));
    const fim = somarDias(inicio, 6);
    const itens = await this.agenda.entre(inicio, fim);
    const dias = Array.from({ length: 7 }, (_, i) => {
      const data = somarDias(inicio, i);
      return {
        data,
        diaDaSemana: i + 1,
        aulas: itens.filter((item) => item.data === data),
      };
    });
    return {
      inicio,
      fim,
      anterior: somarDias(inicio, -7),
      proxima: somarDias(inicio, 7),
      // O domingo só aparece quando tem aula.
      dias: dias.filter((dia) => dia.diaDaSemana < 7 || dia.aulas.length > 0),
    };
  }

  async cadastradas(): Promise<{ kpis: KpisDasAulas; itens: AulaDaLista[] }> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const ativas = (await this.repositorio.todas()).filter((aula) => !aula.excluidaEm);
    const professores = new Map((await this.professores.ativos()).map((p) => [p.id, p.nome]));
    const ocupacao = await this.ocupacao.doPeriodo(somarDias(hoje, -DIAS_DA_OCUPACAO), hoje);
    const porAula = new Map(ocupacao.aulas.map((a) => [a.aulaId, a.ocupacaoPontosBase]));
    const descobertas = await this.agenda.semProfessorNosProximosDias();
    const semProfessor = [
      ...new Set([
        ...descobertas.map((item) => item.aula.id),
        ...ativas.filter((a) => !a.professorId || !professores.has(a.professorId)).map((a) => a.id),
      ]),
    ];
    const naFila = (await this.agenda.entre(hoje, somarDias(hoje, 14))).filter(
      (item) =>
        item.inicio.getTime() > this.relogio.agora().getTime() &&
        item.reservas.some((r) => r.situacao === 'na_fila'),
    );
    return {
      kpis: {
        ativas: ativas.length,
        coletivas: ativas.filter((a) => a.modalidade === 'coletiva').length,
        lutas: ativas.filter((a) => a.modalidade === 'luta').length,
        ocupacaoMedia: percentual(ocupacao.mediaPontosBase),
        semProfessor: semProfessor.length,
        semProfessorDetalhe: this.detalheSemProfessor(descobertas),
        naFila: naFila.reduce(
          (soma, item) => soma + item.reservas.filter((r) => r.situacao === 'na_fila').length,
          0,
        ),
        naFilaDetalhe: emLista([...new Set(naFila.map((item) => item.aula.nome))]),
      },
      itens: ativas.map((aula) => ({
        aula,
        professorNome: (aula.professorId ? professores.get(aula.professorId) : undefined) ?? null,
        ocupacao: percentual(porAula.get(aula.id) ?? null),
      })),
    };
  }

  /** A aula escolhida em "Reservas e presença": quem reservou, quem veio e a fila. */
  async detalheDoDia(aulaId: string, data: DataCivil) {
    const item = (await this.agenda.entre(data, data)).find((i) => i.aula.id === aulaId);
    if (!item) {
      throw new NaoEncontradoError('Aula nesse dia');
    }
    const visiveis = item.reservas.filter((r) => r.situacao !== 'cancelada');
    const nomes = await this.alunos.nomes(visiveis.map((r) => r.alunoId));
    const ordem = (r: (typeof visiveis)[number]) => (r.situacao === 'na_fila' ? 1 : 0);
    return {
      item,
      reservas: visiveis
        .sort((a, b) => ordem(a) - ordem(b) || a.entrouEm.getTime() - b.entrouEm.getTime())
        .map((reserva) => ({
          reserva,
          alunoNome: nomes.get(reserva.alunoId) ?? 'Aluno removido',
          posicaoNaFila: posicaoNaFila(item.reservas, reserva.id),
        })),
    };
  }

  // ---------- Cadastro ----------

  async criar(executor: Executor, dados: DadosDaAula): Promise<Aula> {
    const validos = validarAula(dados);
    await this.exigirProfessorAtivo(validos.professorId);
    const ativas = (await this.repositorio.todas()).filter((aula) => !aula.excluidaEm);
    const aula = await this.repositorio.criar({
      ...validos,
      cor: proximaCor(ativas.map((a) => a.cor)),
      criadoEm: this.relogio.agora(),
    });
    await this.autoria.registrar(executor, { acao: 'cadastrou-aula', detalhe: aula.nome });
    return aula;
  }

  async buscar(id: string): Promise<Aula> {
    const aula = await this.repositorio.porId(id);
    if (!aula || aula.excluidaEm) {
      throw new NaoEncontradoError('Aula');
    }
    return aula;
  }

  /**
   * Edita a aula e acerta os dias que ainda vão acontecer: dia que saiu da grade tem as reservas
   * canceladas, o resto muda de horário (e o lembrete junto), vaga nova chama a fila e quem reservou
   * é avisado.
   */
  async editar(executor: Executor, id: string, dados: DadosDaAula): Promise<Aula> {
    const anterior = await this.buscar(id);
    const validos = validarAula(dados);
    if (validos.professorId !== anterior.professorId) {
      await this.exigirProfessorAtivo(validos.professorId);
    }
    const aula = await this.repositorio.atualizar(id, validos);
    const config = await this.configuracoes.obter();
    const mudouParaOAluno =
      aula.horario !== anterior.horario ||
      aula.professorId !== anterior.professorId ||
      aula.duracaoMinutos !== anterior.duracaoMinutos;
    for (const futura of await this.ocorrencias.futurasDaAula(id, this.relogio.agora())) {
      const travada = await this.ocorrencias.travar(futura);
      if (!acontece(aula, travada.data)) {
        await this.cancelarOcorrencia(anterior, travada, config);
        continue;
      }
      const inicio = instanteEmSaoPaulo(travada.data, aula.horario);
      await this.ocorrencias.atualizar(travada.id, { inicio });
      const nova = { ...travada, inicio };
      const doDia = await this.reservas.daOcorrencia(travada.id);
      if (contarOcupadas(doDia) > aula.vagas) {
        throw new ConflitoError(
          `Já há ${contarOcupadas(doDia)} reservas num dos próximos dias: não dá para reduzir as vagas para ${aula.vagas}.`,
        );
      }
      for (const reserva of doDia) {
        if (reserva.situacao === 'reservada') {
          await this.avisos.agendarLembrete(aula, nova, reserva);
        }
        if (mudouParaOAluno && config.avisarAulaAlterada && reserva.situacao !== 'cancelada') {
          await this.avisos.aulaAlterada(aula, nova, reserva.alunoId);
        }
      }
      await this.motorDeReservas.promover(aula, nova, config, aula.vagas > anterior.vagas);
    }
    await this.autoria.registrar(executor, { acao: 'editou-aula', detalhe: aula.nome });
    return aula;
  }

  /** Sai da grade; o histórico de presenças fica. */
  async excluir(executor: Executor, id: string): Promise<void> {
    const aula = await this.buscar(id);
    const config = await this.configuracoes.obter();
    for (const futura of await this.ocorrencias.futurasDaAula(id, this.relogio.agora())) {
      await this.cancelarOcorrencia(aula, await this.ocorrencias.travar(futura), config);
    }
    await this.repositorio.excluir(id, this.relogio.agora());
    await this.autoria.registrar(executor, { acao: 'excluiu-aula', detalhe: aula.nome });
  }

  /** Professor substituto (ou aula sem professor) só naquele dia. */
  async definirProfessorDoDia(
    executor: Executor,
    aulaId: string,
    data: DataCivil,
    substituicao: SubstituicaoDoDia,
  ): Promise<void> {
    const aula = await this.buscar(aulaId);
    if (!acontece(aula, data)) {
      throw new NaoEncontradoError('Aula nesse dia');
    }
    if (data < this.relogio.hojeEm(FUSO_PADRAO)) {
      throw new ConflitoError('Não dá para trocar o professor de uma aula que já passou.');
    }
    if (substituicao.tipo === 'substituto') {
      await this.exigirProfessorAtivo(substituicao.professorId);
    }
    const ocorrencia = await this.ocorrencias.travar({
      aulaId,
      data,
      inicio: instanteEmSaoPaulo(data, aula.horario),
    });
    await this.ocorrencias.atualizar(ocorrencia.id, {
      semProfessor: substituicao.tipo === 'sem_professor',
      professorSubstitutoId: substituicao.tipo === 'substituto' ? substituicao.professorId : null,
    });
    const config = await this.configuracoes.obter();
    if (config.avisarAulaAlterada) {
      for (const reserva of await this.reservas.daOcorrencia(ocorrencia.id)) {
        if (ocupaVaga(reserva.situacao) || reserva.situacao === 'na_fila') {
          await this.avisos.aulaAlterada(aula, ocorrencia, reserva.alunoId);
        }
      }
    }
    await this.autoria.registrar(executor, {
      acao: 'editou-aula',
      detalhe: `Professor de ${aula.nome} em ${data}`,
    });
  }

  // ---------- Regras ----------

  configuracao(): Promise<ConfiguracaoDeAulas> {
    return this.configuracoes.obter();
  }

  /** Sem `mensagemDeFalta` (cliente antigo), mantém a salva; vazia volta ao texto padrão. */
  async salvarConfiguracao(
    executor: Executor,
    dados: Omit<ConfiguracaoDeAulas, 'mensagemDeFalta'> & { mensagemDeFalta?: string },
  ): Promise<ConfiguracaoDeAulas> {
    const mensagem = (
      dados.mensagemDeFalta ?? (await this.configuracoes.obter()).mensagemDeFalta
    ).trim();
    const config = { ...dados, mensagemDeFalta: mensagem || MENSAGEM_DE_FALTA_PADRAO };
    validarConfiguracaoDasAulas(config);
    await this.configuracoes.salvar(config);
    await this.autoria.registrar(executor, {
      acao: 'alterou-regras-das-aulas',
      detalhe: 'Regras de reserva, presença e avisos',
    });
    return this.configuracoes.obter();
  }

  // ---------- internos ----------

  private async exigirProfessorAtivo(professorId: string | null): Promise<void> {
    if (professorId === null) {
      return;
    }
    if (!(await this.professores.ativos()).some((professor) => professor.id === professorId)) {
      throw new AulaInvalidaError('Escolha um professor ativo da equipe.');
    }
  }

  private async cancelarOcorrencia(
    aula: Aula,
    ocorrencia: Ocorrencia,
    config: ConfiguracaoDeAulas,
  ): Promise<void> {
    const agora = this.relogio.agora();
    for (const reserva of await this.reservas.daOcorrencia(ocorrencia.id)) {
      if (reserva.situacao === 'cancelada') {
        continue;
      }
      await this.reservas.atualizar(reserva.id, {
        situacao: 'cancelada',
        canceladaEm: agora,
        motivoDoCancelamento: 'aula_alterada',
        confirmarAte: null,
      });
      await this.avisos.cancelarLembrete(reserva.id);
      if (config.avisarAulaAlterada) {
        await this.avisos.aulaCancelada(aula, ocorrencia, reserva.alunoId);
      }
    }
  }

  private detalheSemProfessor(descobertas: readonly ItemDaAgenda[]): string {
    const [primeira, ...resto] = descobertas;
    if (!primeira) {
      return 'Nos próximos 7 dias';
    }
    const dia = diaPorExtenso(diaDaSemana(primeira.data));
    const texto = `${primeira.aula.nome} de ${dia}, ${horarioDaTela(primeira.horario)}`;
    return resto.length === 0 ? texto : `${texto} e mais ${resto.length}`;
  }
}
