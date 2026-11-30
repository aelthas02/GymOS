import { Injectable } from '@nestjs/common';
import { minutoDoDiaEmSaoPaulo } from '@gymos/shared-acesso';
import { Frequencia } from '../../acesso/application/frequencia';
import type { PassagemNoPeriodo } from '../../acesso/application/portas';
import { Contratos } from '../../alunos/application/contratos';
import { type ContratoNoHistorico, RepositorioDeContratos } from '../../alunos/application/portas';
import { somarDias } from '../../alunos/domain/datas';
import { Parcelas } from '../../cobranca/application/parcelas';
import { Financeiro } from '../../financeiro/application/financeiro';
import type { FiltroDoFinanceiro } from '../../financeiro/application/portas';
import { type DataCivil, dataCivilEm, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { alunosAtivosNoDia, inadimplencia, type Intervalo } from '../domain/formulas';
import type { Grupo } from '../domain/periodos';
import type { FiltrosDoRelatorio } from './resultados';

export interface Entrada {
  alunoId: string | null;
  dia: DataCivil;
  hora: number;
}

export interface InadimplenciaDoGrupo {
  dia: DataCivil;
  emAtraso: number;
  ativos: number;
  pontosBase: number;
}

export const menor = (a: DataCivil, b: DataCivil): DataCivil => (a < b ? a : b);
export const maior = (a: DataCivil, b: DataCivil): DataCivil => (a > b ? a : b);

/** Os filtros do relatório no formato do Financeiro. */
export const filtroDoFinanceiro = (filtros: FiltrosDoRelatorio): FiltroDoFinanceiro => ({
  unidadeId: filtros.unidadeId,
  planoId: filtros.planoId,
  forma: filtros.forma,
});

/**
 * Leituras comuns aos blocos e às tabelas, sempre pelos casos de uso dos donos (Financeiro, Alunos,
 * Cobrança e Acesso), com os filtros da tela já aplicados.
 */
@Injectable()
export class FontesDosRelatorios {
  constructor(
    private readonly financeiro: Financeiro,
    private readonly frequencia: Frequencia,
    private readonly contratos: Contratos,
    private readonly historicoDeContratos: RepositorioDeContratos,
    private readonly parcelas: Parcelas,
    private readonly relogio: Relogio,
  ) {}

  hoje(): DataCivil {
    return this.relogio.hojeEm(FUSO_PADRAO);
  }

  /** Os limites do período como datas, com o fim que já aconteceu (`ate` ou hoje). */
  limites(filtros: FiltrosDoRelatorio): { de: DataCivil; ate: DataCivil; ateHoje: DataCivil } {
    const de = filtros.de as DataCivil;
    const ate = filtros.ate as DataCivil;
    return { de, ate, ateHoje: menor(ate, this.hoje()) };
  }

  contratosDoFiltro(filtros: FiltrosDoRelatorio): Promise<ContratoNoHistorico[]> {
    return this.historicoDeContratos.historico({
      planoId: filtros.planoId,
      unidadeId: filtros.unidadeId,
    });
  }

  /** Alunos dos filtros de plano e unidade; `null` quando não há filtro (todos). */
  async alunosDoFiltro(filtros: FiltrosDoRelatorio): Promise<Set<string> | null> {
    if (!filtros.planoId && !filtros.unidadeId) {
      return null;
    }
    return new Set((await this.contratosDoFiltro(filtros)).map((contrato) => contrato.alunoId));
  }

  renovacoes(intervalo: Intervalo) {
    return this.historicoDeContratos.renovacoesComFimEntre(intervalo.de, intervalo.ate);
  }

  passagens(de: DataCivil, ate: DataCivil): Promise<PassagemNoPeriodo[]> {
    return de > ate ? Promise.resolve([]) : this.frequencia.passagensNoPeriodo(de, ate);
  }

  /** Check-ins (entradas liberadas) do intervalo, na unidade e no plano dos filtros. */
  async entradas(filtros: FiltrosDoRelatorio, de: DataCivil, ate: DataCivil): Promise<Entrada[]> {
    const planos = filtros.planoId ? await this.contratos.planosVigentes() : null;
    return (await this.passagens(de, ate))
      .filter(
        (p) =>
          p.direcao === 'entrada' &&
          p.resultado !== 'negado' &&
          (!filtros.unidadeId || p.unidadeId === filtros.unidadeId) &&
          (!planos || (p.alunoId !== null && planos.get(p.alunoId) === filtros.planoId)),
      )
      .map((p) => ({
        alunoId: p.alunoId,
        dia: dataCivilEm(p.registradoEm, FUSO_PADRAO),
        hora: Math.floor(minutoDoDiaEmSaoPaulo(p.registradoEm) / 60),
      }));
  }

  /** Último dia do período que entra na média de frequência: hoje ainda não acabou. */
  ultimoDiaEncerrado(filtros: FiltrosDoRelatorio): DataCivil {
    return menor(filtros.ate as DataCivil, somarDias(this.hoje(), -1));
  }

  /**
   * Inadimplência no fim de cada grupo. No grupo que contém hoje vale a mesma conta do Financeiro;
   * nos anteriores, os ativos daquele dia e quem tinha parcela vencida e não paga até ele.
   */
  async inadimplenciaPorGrupo(
    filtros: FiltrosDoRelatorio,
    grupos: readonly Grupo[],
  ): Promise<InadimplenciaDoGrupo[]> {
    const hoje = this.hoje();
    const dias = grupos.map((grupo) => menor(grupo.ate, hoje));
    const passados = dias.filter((dia) => dia < hoje);
    const atrasados = await this.parcelas.alunosEmAtrasoNosDias(passados);
    const contratos = await this.contratosDoFiltro(filtros);
    const resultado: InadimplenciaDoGrupo[] = [];
    for (const dia of dias) {
      let emAtraso: number;
      let ativos: number;
      if (dia === hoje) {
        const base = await this.financeiro.baseDeAlunos(filtroDoFinanceiro(filtros));
        ({ emAtraso, ativos } = base);
      } else {
        const noDia = alunosAtivosNoDia(contratos, dia);
        const emAtrasoNoDia = atrasados[passados.indexOf(dia)] ?? new Set<string>();
        emAtraso = [...noDia].filter((id) => emAtrasoNoDia.has(id)).length;
        ativos = noDia.size;
      }
      resultado.push({ dia, emAtraso, ativos, pontosBase: inadimplencia(emAtraso, ativos) });
    }
    return resultado;
  }
}
