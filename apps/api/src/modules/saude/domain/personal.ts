import { somarDias } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';
import { ConfiguracaoDaSaudeInvalidaError } from './configuracao';
import { cancelamentoGeraFalta } from './consulta';

// Personal trainer (T30c): pacotes de sessões e sessões individuais. TypeScript puro.

/** Bloco "Personal trainer" de SaudeConfig. */
export interface ConfiguracaoDePersonal {
  duracaoMinutos: number;
  /** Dias, a partir da compra, até as sessões não usadas vencerem. */
  validadeDias: number;
  /** Cancelar até N horas antes devolve a sessão ao pacote. */
  cancelamentoSemPerderHoras: number;
  /** Lembrete ao aluno M horas antes; 0 desliga. */
  lembreteHorasAntes: number;
}

export const CONFIGURACAO_PADRAO_DE_PERSONAL: ConfiguracaoDePersonal = {
  duracaoMinutos: 60,
  validadeDias: 90,
  cancelamentoSemPerderHoras: 12,
  lembreteHorasAntes: 2,
};

function inteiroEntre(valor: number, minimo: number, maximo: number, nome: string): number {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new ConfiguracaoDaSaudeInvalidaError(`${nome}: use um número de ${minimo} a ${maximo}.`);
  }
  return valor;
}

export function validarConfiguracaoDePersonal(
  config: ConfiguracaoDePersonal,
): ConfiguracaoDePersonal {
  return {
    duracaoMinutos: inteiroEntre(config.duracaoMinutos, 10, 240, 'Duração da sessão'),
    validadeDias: inteiroEntre(config.validadeDias, 1, 730, 'Validade dos pacotes'),
    cancelamentoSemPerderHoras: inteiroEntre(
      config.cancelamentoSemPerderHoras,
      0,
      168,
      'Cancelar sem perder a sessão',
    ),
    lembreteHorasAntes: inteiroEntre(config.lembreteHorasAntes, 0, 168, 'Lembrete ao aluno'),
  };
}

export const LIMITES_DO_PACOTE = { sessoes: 100, valorCentavos: 10_000_000 } as const;
/** "Pacotes acabando": N sessões ou menos. */
export const SESSOES_DE_PACOTE_ACABANDO = 1;

/** O que fica gravado. "Esgotado" e "vencido" saem das sessões restantes e da data. */
export const SITUACOES_DO_PACOTE = ['aguardando_pagamento', 'ativo', 'cancelado'] as const;
export type SituacaoDoPacote = (typeof SITUACOES_DO_PACOTE)[number];

export const SITUACOES_DA_SESSAO = ['aguardando', 'confirmada', 'realizada', 'cancelada'] as const;
export type SituacaoDaSessao = (typeof SITUACOES_DA_SESSAO)[number];

/** As que ainda vão acontecer (ou esperam o registro da presença). */
export const SESSOES_EM_ABERTO: readonly SituacaoDaSessao[] = ['confirmada', 'aguardando'];

export const sessaoEmAberto = (situacao: SituacaoDaSessao): boolean =>
  SESSOES_EM_ABERTO.includes(situacao);

export interface SaldoDoPacote {
  situacao: SituacaoDoPacote;
  restantes: number;
  /** Último dia em que o pacote vale. */
  venceEm: DataCivil;
}

/** O último dia de validade: a compra mais N dias. */
export const validadeDoPacote = (compra: DataCivil, dias: number): DataCivil =>
  somarDias(compra, dias);

/** No próprio dia do vencimento as sessões ainda valem. */
export const pacoteVencido = (pacote: Pick<SaldoDoPacote, 'venceEm'>, hoje: DataCivil): boolean =>
  hoje > pacote.venceEm;

/** Sessões que ainda podem ser agendadas e as que venceram sem uso. */
export function saldoDoPacote(
  pacote: SaldoDoPacote,
  hoje: DataCivil,
): { disponiveis: number; vencidas: number } {
  if (pacote.situacao !== 'ativo') {
    return { disponiveis: 0, vencidas: 0 };
  }
  return pacoteVencido(pacote, hoje)
    ? { disponiveis: 0, vencidas: pacote.restantes }
    : { disponiveis: pacote.restantes, vencidas: 0 };
}

/** Pacote que cobre uma sessão no dia pedido: pago, com saldo e válido hoje e no dia da sessão. */
export const pacoteCobre = (pacote: SaldoDoPacote, dia: DataCivil, hoje: DataCivil): boolean =>
  saldoDoPacote(pacote, hoje).disponiveis > 0 && dia <= pacote.venceEm;

/**
 * Pacotes ativos e dentro da validade com 1 sessão ou menos. Quem já tem outro pacote com saldo
 * maior (renovou) não conta.
 */
export function pacotesAcabando(
  pacotes: ReadonlyArray<SaldoDoPacote & { alunoId: string }>,
  hoje: DataCivil,
): number {
  const vigentes = pacotes.filter((p) => p.situacao === 'ativo' && !pacoteVencido(p, hoje));
  const renovados = new Set(
    vigentes.filter((p) => p.restantes > SESSOES_DE_PACOTE_ACABANDO).map((p) => p.alunoId),
  );
  return vigentes.filter(
    (p) => p.restantes <= SESSOES_DE_PACOTE_ACABANDO && !renovados.has(p.alunoId),
  ).length;
}

/** Cancelar com N horas ou mais devolve a sessão; com menos, ela é consumida. */
export const sessaoDevolvida = (inicio: Date, agora: Date, horas: number): boolean =>
  !cancelamentoGeraFalta(inicio, agora, horas);

export type MotivoDaSessaoRecusada =
  | 'sem_pacote'
  | 'pacote_nao_pago'
  | 'horario_ocupado'
  | 'aluno_ocupado'
  | 'horario_invalido'
  | 'no_passado'
  | 'muito_distante'
  | 'professor_invalido'
  | 'fora_da_validade'
  | 'fora_do_prazo'
  | 'mesmo_horario'
  | 'situacao'
  | 'cedo_para_a_presenca';

const TEXTO_DA_RECUSA: Readonly<Record<MotivoDaSessaoRecusada, string>> = {
  sem_pacote: 'O aluno não tem pacote com sessões válidas nesse dia.',
  pacote_nao_pago: 'O pacote ainda não foi pago. Ele libera as sessões após o pagamento.',
  horario_ocupado: 'O professor já tem uma sessão nesse horário. Escolha outro.',
  aluno_ocupado: 'O aluno já tem outra sessão nesse horário. Escolha outro.',
  fora_da_validade: 'O pacote da sessão vence antes desse dia. Escolha um dia até o vencimento.',
  fora_do_prazo: 'O prazo para remarcar já passou. Fale com a recepção.',
  mesmo_horario: 'Escolha um dia ou horário diferente do atual.',
  horario_invalido: 'Informe um dia e um horário válidos.',
  no_passado: 'Escolha um horário que ainda não passou.',
  muito_distante: 'Escolha um dia mais próximo.',
  professor_invalido: 'Escolha um professor ativo da equipe.',
  situacao: 'A situação não permite essa ação.',
  cedo_para_a_presenca: 'A presença abre 60 minutos antes da sessão.',
};

export class SessaoRecusadaError extends Error {
  constructor(readonly motivo: MotivoDaSessaoRecusada) {
    super(TEXTO_DA_RECUSA[motivo]);
    this.name = 'SessaoRecusadaError';
  }
}

export class PacoteInvalidoError extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'PacoteInvalidoError';
  }
}
