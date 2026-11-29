import { Injectable } from '@nestjs/common';
import { Frequencia, intervaloDoMes } from '../../acesso/application/frequencia';
import { OcupacaoDasAulasNoPeriodo, PresencasEmAulas } from '../../aulas/application/leituras';
import type { DataCivil } from '../../platform/domain/relogio';
import type { Presenca } from '../domain/financeiro';
import { Funcionarios } from '../../funcionarios/application/funcionarios';
import {
  type EquipeDoFinanceiro,
  EquipeParaOFinanceiro,
  OcupacaoDasAulas,
  type OcupacaoDeAula,
  PresencasParaORateio,
  type PresencasDoMesParaORateio,
} from '../application/portas';

/** Folha do Financeiro: o custo mensal dos funcionários ativos (T26a). */
@Injectable()
export class EquipeParaOFinanceiroAdapter extends EquipeParaOFinanceiro {
  constructor(private readonly funcionarios: Funcionarios) {
    super();
  }

  async equipe(): Promise<EquipeDoFinanceiro> {
    const { itens, totalCentavos } = await this.funcionarios.custoDaEquipe();
    return { itens, totalCentavos };
  }
}

/**
 * Presenças do rateio: os check-ins do mês vêm do Acesso (T23a) e as presenças em aula, do módulo
 * Aulas (T28), com o setor (aulas ou lutas), a aula e o professor do dia.
 */
@Injectable()
export class PresencasParaORateioAdapter extends PresencasParaORateio {
  constructor(
    private readonly frequencia: Frequencia,
    private readonly emAulas: PresencasEmAulas,
  ) {
    super();
  }

  async doMes(mes: string): Promise<PresencasDoMesParaORateio> {
    const { alunos } = await this.frequencia.presencasDoMes(mes);
    const { de, ate } = intervaloDoMes(mes);
    const porAluno = new Map<string, Presenca[]>();
    for (const presenca of await this.emAulas.entre(de, ate)) {
      porAluno.set(presenca.alunoId, [
        ...(porAluno.get(presenca.alunoId) ?? []),
        {
          setor: presenca.modalidade === 'luta' ? 'lutas' : 'aulas',
          aulaId: presenca.aulaId,
          aulaNome: presenca.aulaNome,
          professorId: presenca.professorId,
        },
      ]);
    }
    return {
      checkins: new Map(alunos.map(({ alunoId, presencas }) => [alunoId, presencas])),
      emAulas: porAluno,
    };
  }
}

/** Ocupação das aulas no período (T28). */
@Injectable()
export class OcupacaoDasAulasAdapter extends OcupacaoDasAulas {
  constructor(private readonly ocupacao: OcupacaoDasAulasNoPeriodo) {
    super();
  }

  async doPeriodo(de: DataCivil, ate: DataCivil): Promise<OcupacaoDeAula[]> {
    const { aulas } = await this.ocupacao.doPeriodo(de, ate);
    return aulas.map(({ aulaId, nome, modalidade, ocupacaoPontosBase }) => ({
      aulaId,
      nome,
      tipo: modalidade,
      ocupacaoPontosBase,
    }));
  }
}
