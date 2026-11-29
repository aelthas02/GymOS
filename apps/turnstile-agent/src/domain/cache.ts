import { diaEmSaoPaulo } from '@gymos/shared-acesso';

// Quando o agente refaz a carga completa do cache e por quanto tempo guarda o histórico local.

export const INTERVALO_DA_CARGA_COMPLETA_MS = 60 * 60 * 1000;

/**
 * A carga incremental sozinha não basta (T23b): uma versão menor pode ser confirmada depois de uma
 * maior, e o `diasDeAtraso` guardado não envelhece sem um evento do aluno. Por isso há carga completa
 * de tempos em tempos, na virada do dia em São Paulo e quando o relógio volta atrás.
 */
export function precisaDeCargaCompleta(
  ultima: Date | null,
  agora: Date,
  intervaloMs: number = INTERVALO_DA_CARGA_COMPLETA_MS,
): boolean {
  if (ultima === null) {
    return true;
  }
  const passou = agora.getTime() - ultima.getTime();
  return passou < 0 || passou >= intervaloMs || diaEmSaoPaulo(ultima) !== diaEmSaoPaulo(agora);
}

/**
 * Um aluno que não veio na carga completa só sai do cache na segunda ausência seguida: com versões
 * confirmadas fora de ordem, uma paginação pode pular alguém. Quem foi excluído vem como `removido`
 * e sai na hora.
 */
export const AUSENCIAS_PARA_ESQUECER = 2;

const DIA_MS = 24 * 60 * 60 * 1000;

/** As regras olham no máximo a semana corrente (segunda a domingo). */
export const RETENCAO_DAS_PASSAGENS_MS = 9 * DIA_MS;

/**
 * O QR vale 60 s, mas o nonce fica muito mais: se o relógio do computador voltar atrás, um QR já
 * usado não pode valer de novo.
 */
export const RETENCAO_DOS_NONCES_MS = 30 * DIA_MS;
