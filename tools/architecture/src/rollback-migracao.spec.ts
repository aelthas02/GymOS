import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { reverterMigracao } from '../ci/rollback-migracao.ts';

const raiz = join(import.meta.dirname, '..', '..', '..');
const EXEMPLO = '99999999999999_exemplo_de_rollback';
const executarIntegracaoBanco = process.env['RUN_DATABASE_INTEGRATION_TESTS'] === 'true';
const describeIntegracaoBanco = executarIntegracaoBanco ? describe : describe.skip;

describeIntegracaoBanco('rollback de migração (portão do T03)', () => {
  const urlAdmin = process.env['TEST_DATABASE_ADMIN_URL'];
  if (executarIntegracaoBanco && !urlAdmin) {
    throw new Error('TEST_DATABASE_ADMIN_URL ausente: copie .env.example para .env (ver README).');
  }

  const obterUrlAdmin = (): string => {
    if (!urlAdmin) {
      throw new Error(
        'TEST_DATABASE_ADMIN_URL ausente: copie .env.example para .env (ver README).',
      );
    }
    return urlAdmin;
  };

  const nomeDoBanco = `gymos_rollback_${randomBytes(4).toString('hex')}`;
  const dirTemporario = join(raiz, 'tmp', nomeDoBanco);
  const migracoes = join(dirTemporario, 'prisma', 'migrations');
  let urlDoBanco: string | undefined;

  const obterUrlDoBanco = (): string => {
    if (!urlDoBanco) {
      throw new Error('O banco temporário ainda não foi configurado.');
    }
    return urlDoBanco;
  };

  async function sql<T extends object>(consulta: string, url = obterUrlDoBanco()): Promise<T[]> {
    const client = new Client({ connectionString: url });
    await client.connect();
    try {
      return (await client.query(consulta)).rows as T[];
    } finally {
      await client.end();
    }
  }

  // Falha no desmonte vira aviso. O FORCE falha enquanto há no banco um backend que este papel não pode
  // encerrar (autovacuum, por exemplo); por isso há novas tentativas.
  async function apagarBancoTemporario(): Promise<void> {
    for (let tentativa = 1; ; tentativa++) {
      try {
        await sql(
          `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
           WHERE datname = '${nomeDoBanco}' AND usename = current_user AND pid <> pg_backend_pid()`,
          obterUrlAdmin(),
        );
        await sql(`DROP DATABASE IF EXISTS ${nomeDoBanco} WITH (FORCE)`, obterUrlAdmin());
        return;
      } catch (error) {
        if (tentativa === 5) {
          console.warn(`Não apaguei o banco ${nomeDoBanco}:`, error);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 200 * tentativa));
      }
    }
  }

  function aplicarMigracoes(): void {
    execFileSync(
      process.execPath,
      [join(raiz, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
      {
        cwd: dirTemporario,
        env: {
          ...process.env,
          DATABASE_MIGRATOR_URL: obterUrlDoBanco(),
          PRISMA_HIDE_UPDATE_MESSAGE: '1',
        },
        stdio: 'pipe',
      },
    );
  }

  const existeTabela = async (): Promise<boolean> =>
    (await sql(`SELECT 1 FROM information_schema.tables WHERE table_name = 'exemplo_rollback'`))
      .length === 1;
  const migracoesAplicadas = async (): Promise<string[]> =>
    (
      await sql<{ migration_name: string }>(
        'SELECT migration_name FROM _prisma_migrations ORDER BY 1',
      )
    ).map((linha) => linha.migration_name);

  beforeAll(async () => {
    const url = new URL(obterUrlAdmin());
    url.pathname = `/${nomeDoBanco}`;
    urlDoBanco = url.toString();

    await sql(`CREATE DATABASE ${nomeDoBanco}`, obterUrlAdmin());
    // Cópia do Prisma da API numa pasta temporária (tmp/ é ignorada pelo git) com uma migração de exemplo.
    mkdirSync(dirTemporario, { recursive: true });
    cpSync(join(raiz, 'apps/api/prisma'), join(dirTemporario, 'prisma'), { recursive: true });
    cpSync(join(raiz, 'apps/api/prisma.config.ts'), join(dirTemporario, 'prisma.config.ts'));
    mkdirSync(join(migracoes, EXEMPLO));
    writeFileSync(
      join(migracoes, EXEMPLO, 'migration.sql'),
      'CREATE TABLE "exemplo_rollback" ("id" INTEGER PRIMARY KEY);',
    );
    writeFileSync(join(migracoes, EXEMPLO, 'down.sql'), 'DROP TABLE "exemplo_rollback";');
    aplicarMigracoes();
  });

  it('a migração de exemplo foi aplicada', async () => {
    expect(await existeTabela()).toBe(true);
    expect((await migracoesAplicadas()).at(-1)).toBe(EXEMPLO);
  });

  it('recusa reverter uma migração que não é a última aplicada', async () => {
    const [primeira] = (await migracoesAplicadas()) as [string];
    writeFileSync(join(migracoes, primeira, 'down.sql'), 'SELECT 1;');

    await expect(
      reverterMigracao({ url: obterUrlDoBanco(), diretorio: migracoes, nome: primeira }),
    ).rejects.toThrow(/última/);
    expect(await existeTabela()).toBe(true);
  });

  it('recusa reverter uma migração sem down.sql', async () => {
    mkdirSync(join(migracoes, '99999999999998_sem_down'));
    await expect(
      reverterMigracao({
        url: obterUrlDoBanco(),
        diretorio: migracoes,
        nome: '99999999999998_sem_down',
      }),
    ).rejects.toThrow(/down\.sql/);
    rmSync(join(migracoes, '99999999999998_sem_down'), { recursive: true });
  });

  it('reverte a última migração e a deixa pendente para novo deploy', async () => {
    await reverterMigracao({ url: obterUrlDoBanco(), diretorio: migracoes, nome: EXEMPLO });

    expect(await existeTabela()).toBe(false);
    expect(await migracoesAplicadas()).not.toContain(EXEMPLO);

    aplicarMigracoes();
    expect(await existeTabela()).toBe(true);
  });

  afterAll(async () => {
    rmSync(dirTemporario, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    if (urlDoBanco) {
      await apagarBancoTemporario();
    }
  });
});
