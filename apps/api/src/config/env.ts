import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65_535);
const required = z.string().trim().min(1);

// Variável opcional: vazia no .env vale como não definida.
function optional<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => (value === '' ? undefined : value), schema.optional());
}

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    // Ambiente de implantação; staging e demo rodam com NODE_ENV=production. A demo é uma
    // demonstração pública com dados fictícios: aceita os adapters fake, a chave local e o seed.
    APP_ENV: z.enum(['development', 'staging', 'demo', 'production']).default('development'),
    API_PORT: port.default(3000),
    // Quantos proxies confiáveis ficam na frente da API (ingress, CDN); define o IP do cliente e,
    // com ele, os limites de login por IP (T12). 0 ignora o X-Forwarded-For.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    SENTRY_DSN: optional(z.url({ protocol: /^https?$/ })),
    SENTRY_RELEASE: optional(required),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    TENANT_BASE_DOMAIN: required.default('localhost'),
    // Academia usada quando o Host não tem subdomínio (demo num domínio só). Não vale em produção.
    TENANT_PADRAO: optional(z.string().regex(/^[a-z0-9-]+$/)),
    STAFF_WEB_URL: required.default('http://{tenant}.localhost:4200'),
    // Vazia desliga o endpoint interno de operação; definida, exige 32 caracteres ou mais.
    OPERACAO_API_KEY: optional(z.string().min(32)),
    // Segredo HS256 do token de acesso (T12); 32 caracteres ou mais, diferente por ambiente.
    AUTH_JWT_SECRET: z.string().min(32),
    // Endereço do app do aluno de cada academia, usado nos links de e-mail; {tenant} vira o slug.
    STUDENT_APP_URL: required.default('http://{tenant}.localhost:4300'),
    // Id fixo da academia de demonstração (slug demo). O seed a cria com este id e o guard recusa
    // sessão `demo` em qualquer outra.
    DEMO_TENANT_ID: z.uuid().default('de300000-0000-4000-8000-000000000001'),
    // Senha do aluno fictício da demonstração, usada pelo seed; vazia, não há login por senha.
    // Não vale em produção. Nunca commite uma senha.
    DEMO_ALUNO_SENHA: optional(z.string().min(8)),
    // Entrada na demonstração pelo botão "Entrar com conta de teste" e pelo link mágico (D2).
    // Vazia: ligada em development e staging, desligada em demo e production.
    DEMO_LOGIN_ENABLED: optional(z.enum(['true', 'false'])),
    // Validade padrão, em horas, do link de demonstração (máximo de 7 dias).
    DEMO_LINK_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    // Cron de 5 campos (fuso de São Paulo) do reset diário dos dados da academia demo.
    DEMO_RESET_CRON: z
      .string()
      .regex(/^([\d*/,-]+ ){4}[\d*/,-]+$/, 'deve ser um cron de 5 campos')
      .default('0 4 * * *'),
    // Slugs, separados por vírgula, das academias cujo painel gera e revoga links de demonstração (D5).
    // Vazia: o bloco não aparece em nenhuma.
    DEMO_TENANTS_VENDEDORES: optional(z.string()),
    // Chave mestra local da cifra de campos (T13c, ADR-015): 32 bytes em base64. Só em dev, teste e
    // staging; produção usa o KMS. Gere com `node -e "console.log(crypto.randomBytes(32).toString('base64'))"`.
    CHAVE_MESTRA_LOCAL: optional(
      z.base64().refine((valor) => Buffer.from(valor, 'base64').length === 32, {
        message: 'deve ter 32 bytes em base64',
      }),
    ),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    // Prefixo de filas, cache e canais no Redis; separa ambientes que dividem o mesmo Redis.
    REDIS_PREFIXO: z
      .string()
      .regex(/^[a-z0-9_-]+$/)
      .default('gymos'),
    // Sobe os workers das filas e o despachante do outbox neste processo.
    FILAS_PROCESSAR: z
      .enum(['true', 'false'])
      .default('false')
      .transform((valor) => valor === 'true'),
    SMTP_HOST: required,
    SMTP_PORT: port,
    // smtp envia pelo SMTP_HOST; fake só guarda em memória (máquina sem Mailpit).
    EMAIL_TRANSPORTE: z.enum(['smtp', 'fake']).default('smtp'),
    EMAIL_REMETENTE: required.default('GymOS <nao-responda@gymos.app>'),
    // Web Push (T13e): vapid assina e envia aos provedores dos navegadores; fake só guarda em memória.
    // O fake não vale em produção. As chaves VAPID são por ambiente: gere um par por ambiente com
    // `generateVAPIDKeys()` do pacote web-push e nunca reaproveite o do dev.
    PUSH_TRANSPORTE: z.enum(['vapid', 'fake']).default('fake'),
    VAPID_PUBLIC_KEY: optional(required),
    VAPID_PRIVATE_KEY: optional(required),
    VAPID_SUBJECT: required.default('mailto:suporte@gymos.app'),
    // Provedor de pagamento (T19, ADR-009). Só o fake até o provedor real ser escolhido.
    PAGAMENTOS_PROVEDOR: z.enum(['fake']).default('fake'),
    // Segredo da assinatura HMAC dos webhooks do provedor; 16 caracteres ou mais.
    PAGAMENTOS_WEBHOOK_SEGREDO: z.string().min(16).default('gymos-dev-segredo-dos-webhooks'),
    // Endereço público da API, usado nas páginas de pagamento simuladas do fake.
    PAGAMENTOS_URL_PUBLICA: required.default('http://localhost:3000'),
    // Emissor fiscal (T20, ADR-008). Só o fake até o fornecedor ser escolhido; o segredo assina os
    // webhooks do emissor (HMAC-SHA256 no cabeçalho x-assinatura).
    FISCAL_PROVEDOR: z.enum(['fake']).default('fake'),
    FISCAL_WEBHOOK_SEGREDO: z.string().min(16).default('gymos-dev-segredo-do-emissor-fiscal'),
    // Integrações de plataforma (T13d). Só adapters fake até haver contas reais (Meta, IA); o segredo
    // assina os webhooks de mensagem (HMAC-SHA256 no cabeçalho x-hub-signature-256).
    META_PROVEDOR: z.enum(['fake']).default('fake'),
    // Publicação e métricas nas redes (T31a, ADR-011): `meta` usa a Graph API no endereço abaixo (com
    // a versão); só faz sentido com contas reais conectadas.
    REDES_SOCIAIS_PROVEDOR: z.enum(['fake', 'meta']).default('fake'),
    META_GRAPH_URL: z.url({ protocol: /^https$/ }).default('https://graph.facebook.com/v23.0'),
    MENSAGERIA_TRANSPORTE: z.enum(['fake']).default('fake'),
    MENSAGERIA_WEBHOOK_SEGREDO: z.string().min(16).default('gymos-dev-segredo-da-mensageria'),
    IA_PROVEDOR: z.enum(['fake']).default('fake'),
    // Pasta com o instalador e a atualização assinada do agente da catraca (T24b), gerados no CI por
    // tools/agente/empacotar.mjs. Vazia ou sem os arquivos: o painel não oferece o download.
    AGENTE_PACOTES_DIR: optional(required),
    // fake guarda os arquivos em memória e serve as URLs assinadas pela própria API; s3 usa o bucket.
    ARMAZENAMENTO: z.enum(['fake', 's3']).default('fake'),
    // Endereço público da API, usado nas URLs assinadas do armazenamento fake.
    ARMAZENAMENTO_URL_PUBLICA: required.default('http://localhost:3000'),
    S3_ENDPOINT: z.url({ protocol: /^https?$/ }),
    S3_REGION: required,
    S3_BUCKET: required,
    S3_ACCESS_KEY_ID: required,
    S3_SECRET_ACCESS_KEY: required,
  })
  .superRefine((env, ctx) => {
    if (env.TENANT_PADRAO && env.APP_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['TENANT_PADRAO'],
        message: 'não vale em produção',
      });
    }
    if (env.DEMO_ALUNO_SENHA && env.APP_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['DEMO_ALUNO_SENHA'],
        message: 'não vale em produção',
      });
    }
    if (env.PUSH_TRANSPORTE === 'fake' && env.APP_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['PUSH_TRANSPORTE'],
        message: 'em produção deve ser vapid',
      });
    }
    if (env.PUSH_TRANSPORTE === 'vapid') {
      for (const variavel of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'] as const) {
        if (!env[variavel]) {
          ctx.addIssue({
            code: 'custom',
            path: [variavel],
            message: 'obrigatória com PUSH_TRANSPORTE=vapid',
          });
        }
      }
    }
  });

type EnvLido = z.infer<typeof envSchema>;

export type Env = Omit<EnvLido, 'DEMO_LOGIN_ENABLED' | 'DEMO_TENANTS_VENDEDORES'> & {
  DEMO_LOGIN_ENABLED: boolean;
  DEMO_TENANTS_VENDEDORES: string[];
};

/** Vazia, a entrada na demonstração segue o ambiente: ligada em development e staging. */
function comPadroes({ DEMO_LOGIN_ENABLED, DEMO_TENANTS_VENDEDORES, ...env }: EnvLido): Env {
  return {
    ...env,
    DEMO_TENANTS_VENDEDORES: (DEMO_TENANTS_VENDEDORES ?? '')
      .split(',')
      .map((slug) => slug.trim())
      .filter(Boolean),
    DEMO_LOGIN_ENABLED:
      DEMO_LOGIN_ENABLED === undefined
        ? env.APP_ENV === 'development' || env.APP_ENV === 'staging'
        : DEMO_LOGIN_ENABLED === 'true',
  };
}

export interface EnvIssue {
  variable: string;
  message: string;
}

export type EnvParseResult = { ok: true; env: Env } | { ok: false; issues: EnvIssue[] };

const portugueseMessages = z.locales.pt().localeError;

export function parseEnv(source: Record<string, string | undefined>): EnvParseResult {
  const result = envSchema.safeParse(source, { error: portugueseMessages });
  if (result.success) {
    return { ok: true, env: comPadroes(result.data) };
  }
  return {
    ok: false,
    issues: result.error.issues.map((issue) => {
      const variable = issue.path.join('.');
      const message = source[variable] === undefined ? 'obrigatória e não definida' : issue.message;
      return { variable, message };
    }),
  };
}

export class InvalidEnvError extends Error {
  constructor(readonly issues: EnvIssue[]) {
    const lines = issues.map((issue) => `  - ${issue.variable}: ${issue.message}`);
    super(['Variáveis de ambiente inválidas ou ausentes:', ...lines].join('\n'));
    this.name = 'InvalidEnvError';
  }
}

export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = parseEnv(source);
  if (!result.ok) {
    throw new InvalidEnvError(result.issues);
  }
  return result.env;
}
