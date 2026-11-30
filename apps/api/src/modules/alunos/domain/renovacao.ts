import type { DataCivil } from '../../platform/domain/relogio';
import type { EstadoDoContrato } from './contrato';
import { diasEntre } from './datas';

/** Com quantos dias do fim da vigência o app avisa o aluno para renovar. */
export const DIAS_DO_AVISO_DE_RENOVACAO = 30;

/** O aviso "Seu plano vence em…" do app: só com contrato em curso, a 30 dias ou menos do fim. */
export function avisoDeRenovacao(
  fim: DataCivil | null,
  estado: EstadoDoContrato | null,
  hoje: DataCivil,
): { diasParaOFim: number | null; avisarRenovacao: boolean } {
  const dias = fim ? diasEntre(hoje, fim) : null;
  const emCurso = estado === 'ativo' || estado === 'tolerancia';
  return {
    diasParaOFim: dias,
    avisarRenovacao: emCurso && dias !== null && dias >= 0 && dias <= DIAS_DO_AVISO_DE_RENOVACAO,
  };
}
