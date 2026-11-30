import type { BadgeVariant } from '@gymos/ui';
import type { SessaoDePersonal, SituacaoDaSessao } from '../models/personal';
import { horaDaConsulta, quandoDaConsulta, somarDias } from './nutricao';

// Só apresentação: saldos, situações e o que se pode fazer vêm prontos da API.

export const SITUACAO_DA_SESSAO: Readonly<
  Record<SituacaoDaSessao, { texto: string; tom: BadgeVariant }>
> = {
  aguardando: { texto: 'Aguardando', tom: 'soon' },
  confirmada: { texto: 'Confirmada', tom: 'ok' },
  realizada: { texto: 'Realizada', tom: 'ok' },
  cancelada: { texto: 'Cancelada', tom: 'late' },
};

/** Até onde o nome do dia basta ("Sex 08h00"); depois disso, vai a data. */
const DIAS_SO_COM_O_NOME = 8;

/** "Hoje 17h00", "Amanhã 07h00", "Sex 08h00" ou "04/12 08h00". */
export function quandoDaSessao(
  sessao: Pick<SessaoDePersonal, 'dia' | 'data' | 'horario'>,
  hoje: string,
): string {
  if (sessao.dia !== 'outro') {
    return quandoDaConsulta(sessao);
  }
  const hora = horaDaConsulta(sessao.horario);
  if (hoje && sessao.data > somarDias(hoje, DIAS_SO_COM_O_NOME)) {
    return `${sessao.data.slice(8)}/${sessao.data.slice(5, 7)} ${hora}`;
  }
  return `${quandoDaConsulta(sessao).split(' ')[0]} ${hora}`;
}

export const sessoesRestantes = (restantes: number): string =>
  `${restantes} ${restantes === 1 ? 'restante' : 'restantes'}`;
