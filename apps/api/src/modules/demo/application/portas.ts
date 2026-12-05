import type { LinkDeDemonstracao } from '../domain/links';

/** Links de demonstração da academia demo. Sempre no cliente transacional do tenant (RLS). */
export abstract class RepositorioDeLinksDeDemonstracao {
  abstract criar(dados: { id: string; expiraEm: Date; criadoPor: string }): Promise<void>;
  abstract porId(id: string): Promise<LinkDeDemonstracao | null>;
  /** Os mais novos primeiro. */
  abstract recentes(limite: number): Promise<LinkDeDemonstracao[]>;
  /** Conta um uso só se o link ainda vale (não revogado e antes de expirar), numa única escrita. */
  abstract registrarUso(id: string, agora: Date): Promise<LinkDeDemonstracao | null>;
  /** Revoga se ainda não foi; devolve o link (revogado agora ou antes) ou null se não existe. */
  abstract revogar(id: string, agora: Date): Promise<LinkDeDemonstracao | null>;
}

export interface ConteudoDoLink {
  linkId: string;
  tenantId: string;
}

export type LinkLido =
  | ({ tipo: 'ok' } & ConteudoDoLink)
  | ({ tipo: 'expirado' } & ConteudoDoLink)
  | { tipo: 'invalido' };

/** Token do link mágico: assinado, com `demo=true`, o tenant demo, a expiração e o id do link. */
export abstract class AssinaturaDeLinks {
  abstract assinar(conteudo: ConteudoDoLink, expiraEm: Date, agora: Date): string;
  /** Assinatura errada, outro emissor ou outro formato: `invalido`. Vencido com assinatura certa: `expirado`. */
  abstract ler(token: string, agora: Date): LinkLido;
}

export interface ConfiguracaoDaDemo {
  /** DEMO_LOGIN_ENABLED: desligada, não há botão nem link. */
  habilitada: boolean;
  /** DEMO_TENANT_ID. */
  tenantId: string;
  /** DEMO_LINK_TTL_HOURS: validade padrão do link. */
  validadePadraoHoras: number;
  /** DEMO_TENANTS_VENDEDORES: slugs das academias cujo painel gera links (D5). */
  vendedores: readonly string[];
}

export const CONFIGURACAO_DA_DEMO = Symbol('ConfiguracaoDaDemo');

/** Apaga as escritas da academia demo antes de semear de novo (D3). */
export abstract class LimpezaDaDemo {
  abstract apagar(tenantId: string): Promise<void>;
}
