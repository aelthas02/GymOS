// Fórmulas dos Relatórios (T22). Tudo em contagens inteiras; taxas em pontos-base (money).
//
// TAXA DE RENOVAÇÃO do intervalo = contratos renovados ÷ contratos com término no intervalo.
//   Um "término" é o fim de um período de contrato que cai no intervalo. Renovar troca o fim do
//   contrato, então o término renovado vem do histórico de renovações; o que não foi renovado é o fim
//   atual do contrato. Contrato encerrado antes do intervalo não tinha mais término nele.
//
// SALDO DE ADESÕES = novas adesões − encerramentos. Reativação não conta (ADR-018): o contrato
//   reativado volta a ser o mesmo, não é adesão nova, e deixa de constar como encerrado.
//
// INADIMPLÊNCIA = alunos em atraso ÷ alunos ativos (a mesma do Financeiro), no último dia do
//   intervalo, ou hoje quando ele ainda não acabou.
import { type PontosBase, pontosBase } from '@gymos/shared-money';
import type { DataCivil } from '../../platform/domain/relogio';

export { inadimplencia } from '../../financeiro/domain/financeiro';

export interface Intervalo {
  de: DataCivil;
  /** Inclusivo. */
  ate: DataCivil;
}

export interface TerminoDeContrato {
  contratoId: string;
  alunoId: string;
  /** Fim atual do contrato. */
  fim: DataCivil;
  inicio: DataCivil;
  encerradoEm: DataCivil | null;
}

export interface TerminoRenovado {
  contratoId: string;
  fimAnterior: DataCivil;
}

const dentro = (dia: DataCivil, { de, ate }: Intervalo): boolean => dia >= de && dia <= ate;

export interface ContagemDeRenovacao {
  renovados: number;
  comTermino: number;
}

export function contarRenovacoes(
  contratos: readonly TerminoDeContrato[],
  renovacoes: readonly TerminoRenovado[],
  intervalo: Intervalo,
): ContagemDeRenovacao {
  const conhecidos = new Set(contratos.map((contrato) => contrato.contratoId));
  const renovados = new Set(
    renovacoes
      .filter((r) => conhecidos.has(r.contratoId) && dentro(r.fimAnterior, intervalo))
      .map((r) => `${r.contratoId}:${r.fimAnterior}`),
  );
  const semRenovar = contratos.filter(
    (contrato) =>
      dentro(contrato.fim, intervalo) &&
      !renovados.has(`${contrato.contratoId}:${contrato.fim}`) &&
      (contrato.encerradoEm === null || contrato.encerradoEm >= intervalo.de),
  );
  return { renovados: renovados.size, comTermino: renovados.size + semRenovar.length };
}

/** 22 renovados de 25 → 8800 (88%). Nula sem contrato com término. */
export function taxaDeRenovacao({ renovados, comTermino }: ContagemDeRenovacao): PontosBase | null {
  return comTermino <= 0 ? null : pontosBase(Math.round((renovados * 10_000) / comTermino));
}

/** 20 novas e 12 encerramentos → +8, quaisquer que sejam as reativações. */
export const saldoDeAdesoes = (novas: number, encerramentos: number): number =>
  novas - encerramentos;

export function contarAdesoes(
  contratos: readonly Pick<TerminoDeContrato, 'inicio' | 'encerradoEm'>[],
  intervalo: Intervalo,
): { novas: number; encerramentos: number } {
  return {
    novas: contratos.filter((contrato) => dentro(contrato.inicio, intervalo)).length,
    encerramentos: contratos.filter(
      (contrato) => contrato.encerradoEm !== null && dentro(contrato.encerradoEm, intervalo),
    ).length,
  };
}

/** Alunos com contrato valendo no dia (um aluno conta uma vez). */
export function alunosAtivosNoDia(
  contratos: readonly TerminoDeContrato[],
  dia: DataCivil,
): Set<string> {
  return new Set(
    contratos
      .filter(
        (contrato) =>
          contrato.inicio <= dia &&
          contrato.fim >= dia &&
          (contrato.encerradoEm === null || contrato.encerradoEm > dia),
      )
      .map((contrato) => contrato.alunoId),
  );
}
