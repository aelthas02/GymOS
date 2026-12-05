// Entrada na demonstração (D2): o aluno fictício, o link mágico e o limite das tentativas.

/** O aluno fictício da academia demo; o seed (D1) o cria com este e-mail. */
export const EMAIL_DO_ALUNO_DEMO = 'pedro.demo@gymos.test';

/** Validade máxima de um link de demonstração: 7 dias. */
export const VALIDADE_MAXIMA_DO_LINK_HORAS = 168;

/** Trocas de link e toques no botão por IP, contadas com ou sem sucesso. */
export const LIMITE_DA_ENTRADA_NA_DEMO = { porIp: 20, janelaMs: 15 * 60 * 1000 } as const;

export interface LinkDeDemonstracao {
  id: string;
  criadoEm: Date;
  expiraEm: Date;
  revogadoEm: Date | null;
  usos: number;
  ultimoUsoEm: Date | null;
  /** Quem gerou, como aparece na auditoria. */
  criadoPor: string;
}

export type SituacaoDoLink = 'valido' | 'expirado' | 'revogado';

/** A revogação vale mais que a validade: um link revogado nunca volta a valer. */
export function situacaoDoLink(link: LinkDeDemonstracao, agora: Date): SituacaoDoLink {
  if (link.revogadoEm) {
    return 'revogado';
  }
  return link.expiraEm.getTime() > agora.getTime() ? 'valido' : 'expirado';
}

/** Horas pedidas, limitadas a 1..168; sem pedido, o padrão do ambiente. */
export function validadeEmHoras(pedidas: number | undefined, padrao: number): number {
  const horas = Math.trunc(pedidas ?? padrao);
  return Math.min(Math.max(horas, 1), VALIDADE_MAXIMA_DO_LINK_HORAS);
}

/** Começo do id, para a auditoria e a lista: identifica o link sem repetir o token. */
export function idCurto(id: string): string {
  return id.slice(0, 8);
}
