import type { Env } from '../../../config/env';

export interface ConfiguracaoDaPlataforma {
  ambiente: Env['NODE_ENV'];
  /** Conexão do papel gymos_app (sem BYPASSRLS). */
  urlDoBanco: string;
  /** Domínio sob o qual cada academia tem o seu subdomínio (`localhost` em dev). */
  dominioBase: string;
  /** Academia usada quando o Host não tem subdomínio; só fora de produção (demo). */
  tenantPadrao?: string | undefined;
  /** Demonstração pública (APP_ENV=demo): liga a página de pagamento simulada. */
  demonstracao?: boolean;
  /**
   * Academia demo com a entrada ligada (DEMO_LOGIN_ENABLED): o cabeçalho x-gymos-demo escolhe ela
   * mesmo num domínio só. Ausente, o cabeçalho é ignorado.
   */
  academiaDemoAberta?: string | undefined;
  /** Chave do endpoint interno de operação; sem ela, o endpoint responde 404. */
  chaveDeOperacao: string | undefined;
  /** Endereço do painel com `{tenant}` no lugar do slug. */
  urlDoPainel: string;
}

export const CONFIGURACAO_DA_PLATAFORMA = Symbol('ConfiguracaoDaPlataforma');

export function configuracaoDoAmbiente(env: Env): ConfiguracaoDaPlataforma {
  return {
    ambiente: env.NODE_ENV,
    urlDoBanco: env.DATABASE_URL,
    dominioBase: env.TENANT_BASE_DOMAIN,
    tenantPadrao: env.TENANT_PADRAO,
    demonstracao: env.APP_ENV === 'demo',
    academiaDemoAberta: env.DEMO_LOGIN_ENABLED ? env.DEMO_TENANT_ID : undefined,
    chaveDeOperacao: env.OPERACAO_API_KEY,
    urlDoPainel: env.STAFF_WEB_URL,
  };
}

/** Cabeçalhos de apoio (x-tenant, x-relogio) e o provedor de webhook fake: só fora de produção. */
export function permiteRecursosDeDesenvolvimento(config: ConfiguracaoDaPlataforma): boolean {
  return config.ambiente !== 'production';
}
