import { Injectable } from '@nestjs/common';
import { somarDias } from '../../alunos/domain/datas';
import { type DataCivil, Relogio } from '../../platform/domain/relogio';
import { instanteEmSaoPaulo, type ModalidadeDeAula } from '../domain/aula';
import { AgendaDasAulas } from './agenda';
import { type AulaNoPeriodo, RepositorioDeAulas, RepositorioDeReservas } from './portas';

export interface OcupacaoNoPeriodo {
  aulas: AulaNoPeriodo[];
  /** Vagas ocupadas sobre vagas oferecidas, em pontos-base; nulo sem aula no período. */
  mediaPontosBase: number | null;
}

/** Ocupação das aulas já iniciadas: Aulas cadastradas, Financeiro (T21) e Relatórios (T22). */
@Injectable()
export class OcupacaoDasAulasNoPeriodo {
  constructor(
    private readonly agenda: AgendaDasAulas,
    private readonly relogio: Relogio,
  ) {}

  async doPeriodo(de: DataCivil, ate: DataCivil): Promise<OcupacaoNoPeriodo> {
    const agora = this.relogio.agora().getTime();
    const dadas = (await this.agenda.entre(de, ate)).filter(
      (item) => item.inicio.getTime() <= agora,
    );
    const porAula = new Map<
      string,
      { nome: string; modalidade: ModalidadeDeAula; ocupadas: number; vagas: number }
    >();
    for (const { aula, ocupadas } of dadas) {
      const soma = porAula.get(aula.id) ?? {
        nome: aula.nome,
        modalidade: aula.modalidade,
        ocupadas: 0,
        vagas: 0,
      };
      soma.ocupadas += ocupadas;
      soma.vagas += aula.vagas;
      porAula.set(aula.id, soma);
    }
    const aulas = [...porAula].map(([aulaId, soma]) => ({
      aulaId,
      nome: soma.nome,
      modalidade: soma.modalidade,
      ocupacaoPontosBase: Math.round((soma.ocupadas * 10_000) / soma.vagas),
    }));
    const somas = [...porAula.values()];
    const vagas = somas.reduce((total, soma) => total + soma.vagas, 0);
    return {
      aulas,
      mediaPontosBase:
        vagas === 0
          ? null
          : Math.round((somas.reduce((t, s) => t + s.ocupadas, 0) * 10_000) / vagas),
    };
  }
}

export interface PresencaEmAula {
  alunoId: string;
  aulaId: string;
  aulaNome: string;
  modalidade: ModalidadeDeAula;
  /** Professor do dia em que a presença foi marcada. */
  professorId: string | null;
  inicio: Date;
}

/** Presenças em aula, para o rateio da receita (T21) e para os Relatórios (T22). */
@Injectable()
export class PresencasEmAulas {
  constructor(
    private readonly aulas: RepositorioDeAulas,
    private readonly reservas: RepositorioDeReservas,
  ) {}

  /** De `de` a `ate`, inclusive, pelos dias de São Paulo. */
  async entre(de: DataCivil, ate: DataCivil): Promise<PresencaEmAula[]> {
    const aulas = new Map((await this.aulas.todas()).map((aula) => [aula.id, aula]));
    const presencas = await this.reservas.presencasEntre(
      instanteEmSaoPaulo(de, '00:00'),
      instanteEmSaoPaulo(somarDias(ate, 1), '00:00'),
    );
    return presencas.flatMap((presenca) => {
      const aula = aulas.get(presenca.ocorrencia.aulaId);
      return aula
        ? [
            {
              alunoId: presenca.alunoId,
              aulaId: aula.id,
              aulaNome: aula.nome,
              modalidade: aula.modalidade,
              professorId: presenca.professorId,
              inicio: presenca.ocorrencia.inicio,
            },
          ]
        : [];
    });
  }
}
