// Públicos dinâmicos (T31a): quem entra é recalculado a cada envio. TypeScript puro.
import { diasEntre, somarDias } from '../../alunos/domain/datas';
import type { EstadoDoContrato } from '../../alunos/domain/contrato';
import type { DataCivil } from '../../platform/domain/relogio';
import { DadosDoMarketingInvalidosError } from './erros';

export const TIPOS_DE_PUBLICO = [
  'vencem_em',
  'novos_alunos',
  'sem_vir',
  'aniversariantes',
  'leads',
] as const;
export type TipoDePublico = (typeof TIPOS_DE_PUBLICO)[number];

export interface Publico {
  tipo: TipoDePublico;
  /** Só em `vencem_em`, `novos_alunos` e `sem_vir`. */
  dias: number | null;
}

/** Os dias padrão de cada público que os usa (os das telas). */
export const DIAS_PADRAO: Readonly<Record<TipoDePublico, number | null>> = {
  vencem_em: 3,
  novos_alunos: 30,
  sem_vir: 15,
  aniversariantes: null,
  leads: null,
};

export const DIAS_MAXIMOS = 365;

export function validarPublico(publico: { tipo: TipoDePublico; dias?: number | null }): Publico {
  if (!TIPOS_DE_PUBLICO.includes(publico.tipo)) {
    throw new DadosDoMarketingInvalidosError('Público inválido.');
  }
  const padrao = DIAS_PADRAO[publico.tipo];
  if (padrao === null) {
    return { tipo: publico.tipo, dias: null };
  }
  const dias = publico.dias ?? padrao;
  if (!Number.isInteger(dias) || dias < 1 || dias > DIAS_MAXIMOS) {
    throw new DadosDoMarketingInvalidosError(`Informe de 1 a ${DIAS_MAXIMOS} dias.`);
  }
  return { tipo: publico.tipo, dias };
}

export function nomeDoPublico({ tipo, dias }: Publico): string {
  const n = dias ?? DIAS_PADRAO[tipo] ?? 0;
  switch (tipo) {
    case 'vencem_em':
      return `Vencem em ${n} ${n === 1 ? 'dia' : 'dias'}`;
    case 'novos_alunos':
      return 'Novos alunos';
    case 'sem_vir':
      return `${n} dias sem vir`;
    case 'aniversariantes':
      return 'Aniversariantes';
    case 'leads':
      return 'Leads';
  }
}

export interface CandidatoAoPublico {
  alunoId: string;
  cadastradoEm: DataCivil;
  /** Contrato vigente ainda não encerrado; `null` sem um. */
  contrato: {
    estado: EstadoDoContrato;
    proximoVencimento: DataCivil | null;
    vencimentoEmAtraso: DataCivil | null;
  } | null;
  /** Último dia com entrada liberada na catraca ou recepção. */
  ultimaEntrada: DataCivil | null;
}

const treinando = (candidato: CandidatoAoPublico): boolean =>
  candidato.contrato !== null &&
  candidato.contrato.estado !== 'trancado' &&
  candidato.contrato.estado !== 'encerrado';

/**
 * Aniversários que contam hoje, em `MM-DD`: quem nasceu em 29/02 comemora em 28/02 nos anos que não
 * são bissextos.
 */
export function diasDeAniversario(hoje: DataCivil): string[] {
  const diaDoAno = hoje.slice(5);
  return diaDoAno === '02-28' && somarDias(hoje, 1).slice(5) !== '02-29'
    ? [diaDoAno, '02-29']
    : [diaDoAno];
}

/**
 * Os alunos que a regra do público alcança (antes do consentimento e do limite semanal).
 * Aniversariantes vêm do cadastro (data de nascimento) e os leads não são alunos.
 */
export function selecionarAlunos(
  publico: Publico,
  candidatos: readonly CandidatoAoPublico[],
  hoje: DataCivil,
): string[] {
  const dias = publico.dias ?? DIAS_PADRAO[publico.tipo] ?? 0;
  const entra = (candidato: CandidatoAoPublico): boolean => {
    switch (publico.tipo) {
      case 'vencem_em': {
        // Quem já está em atraso não "vence": é assunto da cobrança.
        const proximo = candidato.contrato?.proximoVencimento;
        if (!treinando(candidato) || !proximo || candidato.contrato?.vencimentoEmAtraso) {
          return false;
        }
        const faltam = diasEntre(hoje, proximo);
        return faltam >= 0 && faltam <= dias;
      }
      case 'novos_alunos':
        return candidato.contrato !== null && diasEntre(candidato.cadastradoEm, hoje) <= dias;
      case 'sem_vir':
        // Sem nenhuma entrada, a ausência conta desde o cadastro.
        return (
          treinando(candidato) &&
          diasEntre(candidato.ultimaEntrada ?? candidato.cadastradoEm, hoje) >= dias
        );
      default:
        return false;
    }
  };
  return candidatos.filter(entra).map((candidato) => candidato.alunoId);
}
