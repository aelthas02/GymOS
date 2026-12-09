import { somenteDigitos, validarCpf, validarEmail } from '@gymos/shared-validation';

export type IdentificadorDoAluno = { tipo: 'cpf'; cpf: string } | { tipo: 'email'; email: string };

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** O campo único do login do aluno: CPF com ou sem pontuação, ou e-mail. */
export function interpretarIdentificador(texto: string): IdentificadorDoAluno | null {
  const valor = texto.trim();
  if (validarCpf(valor)) {
    return { tipo: 'cpf', cpf: somenteDigitos(valor) };
  }
  if (validarEmail(valor)) {
    return { tipo: 'email', email: normalizarEmail(valor) };
  }
  return null;
}

/** Chave da conta no limite de tentativas: o identificador normalizado. */
export function chaveDoIdentificador(identificador: IdentificadorDoAluno): string {
  return identificador.tipo === 'cpf' ? `cpf:${identificador.cpf}` : `email:${identificador.email}`;
}

/** Quem usa a sessão: a equipe no painel ou o aluno no app. Cada um tem cookie e caminho próprios. */
export type Publico = 'staff' | 'aluno';

/** Papel do aluno da demonstração: um aluno comum com a claim `demo` no token. */
export const PAPEL_DEMO = 'student_demo';

export const DURACAO_DO_ACESSO_MS = 10 * 60 * 1000;
export const DURACAO_DO_REFRESH_MS: Readonly<Record<Publico, number>> = {
  staff: 7 * 24 * 60 * 60 * 1000,
  aluno: 30 * 24 * 60 * 60 * 1000,
};
export const DURACAO_DO_CONVITE_MS = 7 * 24 * 60 * 60 * 1000;
export const DURACAO_DA_REDEFINICAO_MS = 60 * 60 * 1000;
export const DURACAO_DO_CODIGO_DE_PRIMEIRO_ACESSO_MS = 7 * 24 * 60 * 60 * 1000;

/** Tentativas erradas por janela antes do bloqueio: por conta e, mais folgado, por IP. */
export const LIMITE_DE_TENTATIVAS = { janelaMs: 15 * 60 * 1000, porConta: 5, porIp: 20 } as const;

export interface RegistroDeUsoUnico {
  expiraEm: Date;
  usadoEm: Date | null;
}

/** Convite, redefinição de senha e código de primeiro acesso: válidos uma vez e até expirar. */
export function usoUnicoDisponivel(registro: RegistroDeUsoUnico, agora: Date): boolean {
  return registro.usadoEm === null && agora.getTime() < registro.expiraEm.getTime();
}

export interface EstadoDoRefresh extends RegistroDeUsoUnico {
  revogadoEm: Date | null;
}

export type UsoDoRefresh = 'valido' | 'reuso' | 'expirado';

/**
 * Um refresh já usado ou revogado que volta é reuso (token vazado ou roubado): a família inteira é
 * revogada. Expirado só é recusado.
 */
export function avaliarRefresh(refresh: EstadoDoRefresh, agora: Date): UsoDoRefresh {
  if (refresh.usadoEm !== null || refresh.revogadoEm !== null) {
    return 'reuso';
  }
  return agora.getTime() < refresh.expiraEm.getTime() ? 'valido' : 'expirado';
}

export function emMs(instante: Date, ms: number): Date {
  return new Date(instante.getTime() + ms);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Login único sem subdomínio: refresh, convite e redefinição de senha levam a academia à frente do
 * segredo (`<tenantId>.<segredo>`), para a API achar o tenant sem Host nem cabeçalho. O hash
 * guardado é o do token inteiro; trocar o prefixo leva a outra academia, onde o hash não existe.
 */
export function tokenDaAcademia(tenantId: string, segredo: string): string {
  return `${tenantId}.${segredo}`;
}

/** A academia do prefixo do token, ou null (token antigo, sem prefixo). */
export function academiaDoToken(token: string | null | undefined): string | null {
  const ponto = token?.indexOf('.') ?? -1;
  const id = token && ponto > 0 ? token.slice(0, ponto) : '';
  return UUID.test(id) ? id.toLowerCase() : null;
}

/** O token de escolha da academia (login com 2+ academias) vale 5 minutos e uma vez só. */
export const DURACAO_DA_ESCOLHA_MS = 5 * 60 * 1000;
/** Mais do que isso de academias para o mesmo e-mail ou CPF é ignorado (a função SQL corta em 20). */
export const MAXIMO_DE_ACADEMIAS = 20;
