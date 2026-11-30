// Período dos Relatórios: intervalo livre, agrupado por mês, trimestre ou ano do calendário.
import { diasEntre, ehDataCivil, somarDias } from '../../alunos/domain/datas';
import {
  intervaloDoMes,
  mesDaData,
  rotuloCurtoDoMes,
  somarMesesCivis,
} from '../../financeiro/domain/financeiro';
import type { DataCivil } from '../../platform/domain/relogio';
import type { Intervalo } from './formulas';

export const AGRUPAMENTOS = ['mes', 'trimestre', 'ano'] as const;
export type Agrupamento = (typeof AGRUPAMENTOS)[number];

export const ROTULO_DO_AGRUPAMENTO: Readonly<Record<Agrupamento, string>> = {
  mes: 'Mês',
  trimestre: 'Trimestre',
  ano: 'Ano',
};

/** O período padrão da tela tem seis meses civis e termina no mês de hoje. */
export const MESES_DO_PERIODO_PADRAO = 6;
/** Limite do intervalo, para uma consulta não varrer anos de dados. */
export const MAXIMO_DE_DIAS = 731;

export function periodoPadrao(hoje: DataCivil): Intervalo {
  const mes = mesDaData(hoje);
  return {
    de: intervaloDoMes(somarMesesCivis(mes, 1 - MESES_DO_PERIODO_PADRAO)).de,
    ate: intervaloDoMes(mes).ate,
  };
}

export class PeriodoInvalidoError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'PeriodoInvalidoError';
  }
}

export function validarPeriodo(de: string, ate: string): Intervalo {
  if (!ehDataCivil(de) || !ehDataCivil(ate)) {
    throw new PeriodoInvalidoError('Informe o início e o fim do período.');
  }
  if (ate < de) {
    throw new PeriodoInvalidoError('O fim do período vem antes do início.');
  }
  if (diasEntre(de, ate) > MAXIMO_DE_DIAS) {
    throw new PeriodoInvalidoError('O período pode ter no máximo 2 anos.');
  }
  return { de, ate };
}

export interface Grupo extends Intervalo {
  /** "Jun", "Jun/26" (período com mais de um ano), "3º tri/26" ou "2026". */
  rotulo: string;
  /** "junho", "3º trimestre" ou "2026", para o texto de apoio. */
  extenso: string;
}

const NOMES_DOS_MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

export const nomeDoMes = (dia: DataCivil): string =>
  NOMES_DOS_MESES[Number(dia.slice(5, 7)) - 1] as string;

/** Os grupos do intervalo, recortados nas bordas, sem os que ainda não começaram em `hoje`. */
export function agrupar(periodo: Intervalo, por: Agrupamento, hoje: DataCivil): Grupo[] {
  const variosAnos = periodo.de.slice(0, 4) !== periodo.ate.slice(0, 4);
  const grupos: Grupo[] = [];
  let inicio = periodo.de;
  while (inicio <= periodo.ate && inicio <= hoje) {
    const ano = inicio.slice(0, 4);
    const mes = mesDaData(inicio);
    const numero = Number(inicio.slice(5, 7));
    const trimestre = Math.ceil(numero / 3);
    const ultimoMes =
      por === 'mes' ? mes : `${ano}-${String(por === 'ano' ? 12 : trimestre * 3).padStart(2, '0')}`;
    const fim = intervaloDoMes(ultimoMes).ate;
    const rotulos = {
      mes: {
        rotulo: variosAnos ? `${rotuloCurtoDoMes(mes)}/${ano.slice(2)}` : rotuloCurtoDoMes(mes),
        extenso: nomeDoMes(inicio),
      },
      trimestre: {
        rotulo: `${trimestre}º tri/${ano.slice(2)}`,
        extenso: `${trimestre}º trimestre`,
      },
      ano: { rotulo: ano, extenso: ano },
    }[por];
    grupos.push({ de: inicio, ate: fim < periodo.ate ? fim : periodo.ate, ...rotulos });
    inicio = somarDias(fim, 1);
  }
  return grupos;
}

export const TURNOS = ['Manhã', 'Tarde', 'Noite'] as const;

/** Turno do mapa de calor pela hora de São Paulo: manhã até 12h, tarde até 18h, depois noite. */
export function turnoDaHora(hora: number): number {
  return hora < 12 ? 0 : hora < 18 ? 1 : 2;
}

export const DIAS_DA_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

/** 0 é segunda-feira. */
export const indiceNaSemana = (dia: DataCivil): number =>
  (new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7;
