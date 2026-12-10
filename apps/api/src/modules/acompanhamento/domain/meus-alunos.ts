import { diasEntre } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';

// Meus alunos (painel do professor): regras puras sobre o desempenho que os Treinos já calculam.

/** Sem treinar há tantos dias ou mais: entra em "Sem treinar" e em "Em risco". */
export const DIAS_PARA_SEM_TREINAR = 7;
/** Diferença mínima de pontos do índice para a tendência sair de "estável". */
const PONTOS_DA_TENDENCIA = 3;

/** O aviso no app tem até 500 caracteres de texto (T13e). */
export const LIMITE_DA_MENSAGEM = 500;

export class MensagemInvalidaError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'MensagemInvalidaError';
  }
}

/** "Falar com o aluno": texto sem espaços nas pontas, de 1 a 500 caracteres. */
export function validarMensagem(texto: string): string {
  const limpo = texto.trim();
  if (!limpo) {
    throw new MensagemInvalidaError('Escreva a mensagem.');
  }
  if (limpo.length > LIMITE_DA_MENSAGEM) {
    throw new MensagemInvalidaError(`A mensagem tem no máximo ${LIMITE_DA_MENSAGEM} caracteres.`);
  }
  return limpo;
}

export type Tendencia = 'subindo' | 'caindo' | 'estavel';

export interface SinaisDoAluno {
  /** Dias desde o último treino; nulo quando nunca treinou. */
  diasSemTreinar: number | null;
  semTreinar: boolean;
  tendencia: Tendencia;
  /** O índice caiu nas duas últimas semanas seguidas (a em curso conta, como no app). */
  indiceCaindo: boolean;
  emRisco: boolean;
}

/**
 * Os sinais de atenção de um aluno. `semanas` é o índice das 8 semanas, da mais antiga à em curso
 * (a em curso já é cobrada na proporção dos dias passados, então se compara com as fechadas).
 */
export function sinaisDoAluno(dados: {
  hoje: DataCivil;
  ultimoTreino: DataCivil | null;
  semanas: readonly { valor: number }[];
}): SinaisDoAluno {
  const diasSemTreinar = dados.ultimoTreino ? diasEntre(dados.ultimoTreino, dados.hoje) : null;
  const semTreinar = diasSemTreinar === null || diasSemTreinar >= DIAS_PARA_SEM_TREINAR;
  const [antes, anterior, atual] = dados.semanas.slice(-3).map((semana) => semana.valor);
  const diferenca = atual !== undefined && anterior !== undefined ? atual - anterior : 0;
  const tendencia: Tendencia =
    diferenca >= PONTOS_DA_TENDENCIA
      ? 'subindo'
      : diferenca <= -PONTOS_DA_TENDENCIA
        ? 'caindo'
        : 'estavel';
  const indiceCaindo =
    antes !== undefined &&
    anterior !== undefined &&
    atual !== undefined &&
    anterior < antes &&
    atual < anterior;
  return {
    diasSemTreinar,
    semTreinar,
    tendencia,
    indiceCaindo,
    emRisco: semTreinar || indiceCaindo,
  };
}
