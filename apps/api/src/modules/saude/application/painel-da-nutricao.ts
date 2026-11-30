import { Injectable } from '@nestjs/common';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { somarDias } from '../../alunos/domain/datas';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import {
  diaDaSemanaDe,
  diaEHorarioDe,
  emMinutos,
  horaDeAlmoco,
  instanteDaAgenda,
  segundaDe,
} from '../domain/agenda';
import {
  DIAS_PARA_O_RETORNO,
  emAberto,
  retornoPendente,
  type SituacaoDaConsulta,
} from '../domain/consulta';
import { AgendaDaNutricao, type Nutricionista } from './agenda-da-nutricao';
import {
  type Consulta,
  ReceitaDeNutricao,
  RepositorioDeConsultas,
  RepositorioDePlanosAlimentares,
} from './portas-da-nutricao';

export interface ResumoDaNutricao {
  /** Realizadas e a realizar nesta semana (as canceladas e as faltas vêm à parte). */
  consultasNaSemana: number;
  canceladasOuFaltas: number;
  planosAtivos: number;
  receitaNoMesCentavos: number;
  /** Primeiro dia do mês da receita. */
  mes: DataCivil;
  retornosPendentes: number;
  diasParaORetorno: number;
}

export type EstadoDaCelula = 'livre' | 'almoco' | SituacaoDaConsulta;

export interface CelulaDaGrade {
  estado: EstadoDaCelula;
  consultaId: string | null;
  /** Primeiro nome do aluno. */
  nome: string | null;
  /** Outras consultas que começam na mesma hora (além da mostrada). */
  outras: number;
}

export interface TotaisDaSemana {
  realizadas: number;
  aRealizar: number;
  canceladas: number;
  naoCompareceu: number;
}

export interface GradeDaSemana {
  profissional: Nutricionista | null;
  diasDeAtendimento: number[];
  inicio: string;
  fim: string;
  semana: DataCivil;
  hoje: DataCivil;
  dias: DataCivil[];
  linhas: { hora: number; celulas: CelulaDaGrade[] }[];
  totais: TotaisDaSemana;
}

function totaisDe(consultas: readonly Consulta[]): TotaisDaSemana {
  const com = (filtro: (situacao: SituacaoDaConsulta) => boolean): number =>
    consultas.filter((consulta) => filtro(consulta.situacao)).length;
  return {
    realizadas: com((situacao) => situacao === 'realizada'),
    aRealizar: com(emAberto),
    canceladas: com((situacao) => situacao === 'cancelada'),
    naoCompareceu: com((situacao) => situacao === 'nao_compareceu'),
  };
}

/** Indicadores e a agenda da semana da tela Nutrição (T30b). Nada aqui lê dado de saúde. */
@Injectable()
export class PainelDaNutricao {
  constructor(
    private readonly consultas: RepositorioDeConsultas,
    private readonly planos: RepositorioDePlanosAlimentares,
    private readonly receita: ReceitaDeNutricao,
    private readonly agenda: AgendaDaNutricao,
    private readonly alunos: RepositorioDeAlunos,
    private readonly relogio: Relogio,
  ) {}

  async resumo(): Promise<ResumoDaNutricao> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const semana = totaisDe(await this.daSemana(segundaDe(hoje)));
    const mes = `${hoje.slice(0, 7)}-01` as DataCivil;
    // O dia 1º do mês seguinte: 31 dias depois do dia 1º sempre cai nele.
    const proximoMes = `${somarDias(mes, 31).slice(0, 7)}-01` as DataCivil;
    return {
      consultasNaSemana: semana.realizadas + semana.aRealizar,
      canceladasOuFaltas: semana.canceladas + semana.naoCompareceu,
      planosAtivos: await this.planos.contarAtivos(),
      receitaNoMesCentavos: await this.receita.entre(
        instanteDaAgenda(mes, '00:00'),
        instanteDaAgenda(proximoMes, '00:00'),
      ),
      mes,
      retornosPendentes: (await this.retornosPendentes()).length,
      diasParaORetorno: DIAS_PARA_O_RETORNO,
    };
  }

  /** Os alunos sem consulta há mais de 30 dias e sem outra marcada. */
  async retornosPendentes(): Promise<string[]> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const ultimas = await this.consultas.ultimasRealizadas();
    const marcadas = await this.consultas.alunosComConsultaMarcada(this.relogio.agora());
    return [...ultimas]
      .filter(([alunoId, inicio]) =>
        retornoPendente(diaEHorarioDe(inicio).data, hoje, marcadas.has(alunoId)),
      )
      .map(([alunoId]) => alunoId);
  }

  /** A grade (hora × dia) da semana que contém `dia` (sem valor, a de hoje). */
  async grade(dia?: DataCivil): Promise<GradeDaSemana> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const semana = segundaDe(dia ?? hoje);
    const regras = await this.agenda.regras();
    const profissional = await this.agenda.profissional();
    const consultas = profissional ? await this.daSemana(semana, profissional.id) : [];
    const nomes = await this.alunos.resumos(consultas.map((consulta) => consulta.alunoId));
    const situadas = consultas.map((consulta) => {
      const { data, horario } = diaEHorarioDe(consulta.inicio);
      return { consulta, data, hora: Math.floor(emMinutos(horario) / 60) };
    });

    // Os dias e as horas da regra, mais os que têm consulta (a regra pode ter mudado depois).
    const dias = Array.from({ length: 7 }, (_, indice) => somarDias(semana, indice)).filter(
      (data) =>
        regras.diasDeAtendimento.includes(diaDaSemanaDe(data)) ||
        situadas.some((item) => item.data === data),
    );
    const horas = new Set(situadas.map((item) => item.hora));
    const ultima = Math.floor(emMinutos(regras.fim) / 60);
    for (let hora = Math.floor(emMinutos(regras.inicio) / 60); hora <= ultima; hora += 1) {
      horas.add(hora);
    }

    const celula = (data: DataCivil, hora: number): CelulaDaGrade => {
      const naHora = situadas
        .filter((item) => item.data === data && item.hora === hora)
        .map((item) => item.consulta);
      const ativas = naHora.filter((consulta) => consulta.situacao !== 'cancelada');
      const mostrada = ativas[0] ?? naHora[0];
      if (!mostrada) {
        return {
          estado: horaDeAlmoco(regras, hora) ? 'almoco' : 'livre',
          consultaId: null,
          nome: null,
          outras: 0,
        };
      }
      const nome = nomes.get(mostrada.alunoId)?.nome ?? '';
      return {
        estado: mostrada.situacao,
        consultaId: mostrada.id,
        nome: nome.split(' ')[0] ?? nome,
        outras: Math.max(0, ativas.length - 1),
      };
    };

    return {
      profissional: profissional ? { id: profissional.id, nome: profissional.nome } : null,
      diasDeAtendimento: regras.diasDeAtendimento,
      inicio: regras.inicio,
      fim: regras.fim,
      semana,
      hoje,
      dias,
      linhas: [...horas]
        .sort((a, b) => a - b)
        .map((hora) => ({ hora, celulas: dias.map((data) => celula(data, hora)) })),
      totais: totaisDe(consultas),
    };
  }

  private daSemana(segunda: DataCivil, profissionalId?: string): Promise<Consulta[]> {
    return this.consultas.entre(
      instanteDaAgenda(segunda, '00:00'),
      instanteDaAgenda(somarDias(segunda, 7), '00:00'),
      profissionalId,
    );
  }
}
