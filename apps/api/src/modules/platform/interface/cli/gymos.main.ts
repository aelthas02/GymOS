import { NestFactory } from '@nestjs/core';
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { AppModule } from '../../../../app/app.module';
import { loadEnv } from '../../../../config/env';
import type { ModuloDeSeed } from '../../../../seed/modulo-de-seed';
import { MODULOS_DE_SEED } from '../../../../seed/modulos';
import { executarSeed } from '../../../../seed/runner';
import { ReindexacaoDeAcessos } from '../../../autenticacao/infra/login-unico';
import { LinksDeDemonstracao } from '../../../demo/application/links';
import { CriarAcademia } from '../../application/casos-de-uso';
import { ExecutorDeTenant } from '../../infra/contexto/executor-de-tenant';
import { credenciaisDaUrl, prepararBanco } from '../../infra/database/preparar-banco';

// Comando de operação (dist/apps/api/gymos.js), pela raiz: `pnpm gymos <comando> [opções]`.
//   preparar-banco   cria gymos_migrator e gymos_app, o banco de DATABASE_URL e os privilégios
//   criar-academia   --slug --nome --admin-email [--cor] [--unidade]
//   seed             roda os módulos de seed (T35), em ordem de dependência; idempotente
//   demo-link        gera ou revoga um link de demonstração do app do aluno (D2)
//   indexar-acessos  refaz o índice global de acesso do login único (backfill; idempotente)
const AJUDA = `Uso: pnpm gymos <comando>

  preparar-banco
      Cria os papéis gymos_migrator e gymos_app, o banco de DATABASE_URL e os privilégios
      de schema, com a conta de DATABASE_ADMIN_URL. Depois: pnpm nx run api:migrar.

  criar-academia --slug ritmo --nome "Academia Ritmo" --admin-email adm@ritmo.com.br
                 [--cor "#22C98A"] [--unidade "Unidade Centro"]
      Cria o tenant, a primeira unidade e o convite do administrador (imprime o link).

  seed [--modulo demo]
      Popula a Academia Ritmo e a academia demo com os módulos de seed registrados (só dev, E2E
      e demonstração). Pode rodar de novo: não duplica dados. Com --modulo, só aquele módulo e
      os de que ele depende.

  demo-link [--horas 24]
  demo-link --revogar <id>
      Gera um link de demonstração do app do aluno (imprime o id e o link) ou revoga um. Exige
      DEMO_LOGIN_ENABLED=true; a validade padrão é DEMO_LINK_TTL_HOURS (máximo 168 h).

  indexar-acessos
      Refaz o índice global de acesso do login único (e-mail e CPF da equipe e dos alunos de
      todas as academias, fora a demo). Idempotente: rode depois de migrar um banco existente.`;

const postgres = z.url({ protocol: /^postgres(ql)?$/ });

async function prepararBancoDoAmbiente(): Promise<void> {
  const env = z
    .object({
      DATABASE_ADMIN_URL: postgres,
      DATABASE_URL: postgres,
      DATABASE_MIGRATOR_URL: postgres,
    })
    .parse(process.env);
  const banco = decodeURIComponent(new URL(env.DATABASE_URL).pathname.slice(1));
  const { bancoCriado } = await prepararBanco({
    urlAdmin: env.DATABASE_ADMIN_URL,
    banco,
    migrador: credenciaisDaUrl(env.DATABASE_MIGRATOR_URL),
    app: credenciaisDaUrl(env.DATABASE_URL),
  });
  console.log(
    `Banco ${banco} ${bancoCriado ? 'criado' : 'já existia'}; papéis e privilégios em dia.`,
  );
}

async function criarAcademia(argumentos: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argumentos,
    options: {
      slug: { type: 'string' },
      nome: { type: 'string' },
      'admin-email': { type: 'string' },
      cor: { type: 'string' },
      unidade: { type: 'string' },
    },
  });
  if (!values.slug || !values.nome || !values['admin-email']) {
    throw new Error(`criar-academia exige --slug, --nome e --admin-email.\n\n${AJUDA}`);
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const criada = await app.get(CriarAcademia).executar({
      slug: values.slug,
      nome: values.nome,
      adminEmail: values['admin-email'],
      corDestaque: values.cor,
      nomeDaUnidade: values.unidade,
    });
    console.log(`Academia ${criada.slug} criada (tenant ${criada.tenantId}).`);
    console.log(`Convite do administrador (até o T12, envie este link): ${criada.linkDoConvite}`);
  } finally {
    await app.close();
  }
}

/** O módulo pedido e, antes dele, tudo de que depende; sem pedido, todos. */
function modulosDoSeed(nome: string | undefined): readonly ModuloDeSeed[] {
  if (!nome) {
    return MODULOS_DE_SEED;
  }
  const porNome = new Map(MODULOS_DE_SEED.map((modulo) => [modulo.nome, modulo]));
  const escolhidos = new Map<string, ModuloDeSeed>();
  const incluir = (atual: string): void => {
    const modulo = porNome.get(atual);
    if (!modulo) {
      throw new Error(`Módulo de seed desconhecido: ${atual}.`);
    }
    if (!escolhidos.has(atual)) {
      escolhidos.set(atual, modulo);
      modulo.dependeDe.forEach(incluir);
    }
  };
  incluir(nome);
  return [...escolhidos.values()];
}

async function seed(argumentos: string[]): Promise<void> {
  const { values } = parseArgs({ args: argumentos, options: { modulo: { type: 'string' } } });
  const ambiente = process.env['APP_ENV'];
  if (
    ambiente === 'production' ||
    (process.env['NODE_ENV'] === 'production' && ambiente !== 'demo')
  ) {
    throw new Error('O seed de desenvolvimento não roda em produção.');
  }
  // O seed não precisa dos workers das filas nem do despachante do outbox.
  process.env['FILAS_PROCESSAR'] = 'false';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const executados = await executarSeed(app, modulosDoSeed(values.modulo), {
      aoExecutar: (nome) => console.log(`seed: ${nome}`),
    });
    console.log(`Seed concluído (${executados.length} módulos).`);
    if (!process.env['DEMO_ALUNO_SENHA']) {
      console.log(
        'Academia demo sem senha de aluno: defina DEMO_ALUNO_SENHA e rode o seed de novo.',
      );
    }
  } finally {
    await app.close();
  }
}

/** Autor das linhas de auditoria dos links gerados ou revogados pela linha de comando. */
const OPERACAO = { id: null, nome: 'Operação (linha de comando)', papel: 'Sistema' } as const;

async function linkDeDemonstracao(argumentos: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argumentos,
    options: { horas: { type: 'string' }, revogar: { type: 'string' } },
  });
  const env = loadEnv(process.env);
  if (!env.DEMO_LOGIN_ENABLED) {
    throw new Error('A entrada na demonstração está desligada: defina DEMO_LOGIN_ENABLED=true.');
  }
  const horas = values.horas === undefined ? undefined : Number(values.horas);
  if (horas !== undefined && !(Number.isInteger(horas) && horas >= 1)) {
    throw new Error(`--horas deve ser um número inteiro de horas.\n\n${AJUDA}`);
  }
  process.env['FILAS_PROCESSAR'] = 'false';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const links = app.get(LinksDeDemonstracao);
    const tenantId = env.DEMO_TENANT_ID;
    await app.get(ExecutorDeTenant).runAsTenant(tenantId, async () => {
      if (values.revogar) {
        if ((await links.revogar(tenantId, OPERACAO, values.revogar)) !== 'ok') {
          throw new Error(`Link ${values.revogar} não encontrado na academia demo.`);
        }
        console.log(`Link ${values.revogar} revogado.`);
        return;
      }
      const gerado = await links.gerar(tenantId, OPERACAO, horas);
      if (gerado.tipo !== 'ok') {
        throw new Error('A demonstração está indisponível neste ambiente.');
      }
      console.log(`Link ${gerado.id}, válido até ${gerado.expiraEm.toISOString()}:`);
      console.log(gerado.url);
    });
  } finally {
    await app.close();
  }
}

async function indexarAcessos(): Promise<void> {
  process.env['FILAS_PROCESSAR'] = 'false';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const total = await app.get(ReindexacaoDeAcessos).executar();
    console.log(
      `Índice de acesso refeito: ${total.academias} academias, ${total.equipe} da equipe e ` +
        `${total.alunos} alunos.`,
    );
  } finally {
    await app.close();
  }
}

async function principal([comando, ...argumentos]: string[]): Promise<void> {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  switch (comando) {
    case 'preparar-banco':
      return prepararBancoDoAmbiente();
    case 'criar-academia':
      return criarAcademia(argumentos);
    case 'seed':
      return seed(argumentos);
    case 'demo-link':
      return linkDeDemonstracao(argumentos);
    case 'indexar-acessos':
      return indexarAcessos();
    default:
      console.log(AJUDA);
      if (comando && comando !== '--help') {
        process.exitCode = 1;
      }
  }
}

principal(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
