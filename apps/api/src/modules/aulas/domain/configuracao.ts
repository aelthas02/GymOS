import { AulaInvalidaError } from './aula';

// Regras de AulasConfig.html, uma linha por academia.

export const QUEM_MARCA_PRESENCA = ['professor', 'catraca', 'professor_e_catraca'] as const;
export type QuemMarcaPresenca = (typeof QUEM_MARCA_PRESENCA)[number];

export interface ConfiguracaoDeAulas {
  /** Desligada, só a recepção reserva. */
  reservaPeloApp: boolean;
  antecedenciaMaximaDias: number;
  cancelarSemPenalidadeHoras: number;
  /** "Reserva abre": quantos dias antes de cada aula. */
  aberturaDias: number;
  /** Zero desliga o bloqueio. */
  bloquearAposFaltas: number;
  diasDeBloqueio: number;
  avisarACadaFalta: boolean;
  listaDeEsperaAtiva: boolean;
  promoverPrimeiroDaFila: boolean;
  minutosParaConfirmar: number;
  /** Padrão de "notificar N min antes" para aulas novas. */
  lembreteMinutos: number;
  avisarAulaAlterada: boolean;
  avisarVagaLiberada: boolean;
  resumoDiarioAoProfessor: boolean;
  quemMarcaPresenca: QuemMarcaPresenca;
  /** Depois do início da aula. */
  fecharPresencaMinutos: number;
}

export const CONFIGURACAO_PADRAO_DAS_AULAS: ConfiguracaoDeAulas = {
  reservaPeloApp: true,
  antecedenciaMaximaDias: 7,
  cancelarSemPenalidadeHoras: 2,
  aberturaDias: 7,
  bloquearAposFaltas: 3,
  diasDeBloqueio: 7,
  avisarACadaFalta: true,
  listaDeEsperaAtiva: true,
  promoverPrimeiroDaFila: true,
  minutosParaConfirmar: 15,
  lembreteMinutos: 15,
  avisarAulaAlterada: true,
  avisarVagaLiberada: true,
  resumoDiarioAoProfessor: false,
  quemMarcaPresenca: 'professor_e_catraca',
  fecharPresencaMinutos: 20,
};

export const LIMITES_DA_CONFIGURACAO = {
  antecedenciaMaximaDias: [1, 60],
  cancelarSemPenalidadeHoras: [0, 72],
  aberturaDias: [1, 60],
  bloquearAposFaltas: [0, 20],
  diasDeBloqueio: [1, 90],
  minutosParaConfirmar: [1, 240],
  lembreteMinutos: [1, 1440],
  fecharPresencaMinutos: [0, 240],
} as const;

export function validarConfiguracaoDasAulas(config: ConfiguracaoDeAulas): void {
  for (const [campo, [minimo, maximo]] of Object.entries(LIMITES_DA_CONFIGURACAO)) {
    const valor = config[campo as keyof typeof LIMITES_DA_CONFIGURACAO];
    if (!Number.isSafeInteger(valor) || valor < minimo || valor > maximo) {
      throw new AulaInvalidaError(`${campo} vai de ${minimo} a ${maximo}.`);
    }
  }
  if (!(QUEM_MARCA_PRESENCA as readonly string[]).includes(config.quemMarcaPresenca)) {
    throw new AulaInvalidaError('Escolha quem marca a presença.');
  }
}
