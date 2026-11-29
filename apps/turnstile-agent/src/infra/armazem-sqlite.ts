import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type {
  ConfiguracaoDeAcesso,
  DirecaoDeAcesso,
  PassagemLiberada,
  RegistroDeNonces,
} from '@gymos/shared-acesso';
import type { Armazem, CargaCompleta, SituacaoDoArmazem } from '../application/portas';
import {
  AUSENCIAS_PARA_ESQUECER,
  RETENCAO_DAS_PASSAGENS_MS,
  RETENCAO_DOS_NONCES_MS,
} from '../domain/cache';
import type {
  AlunoDaPagina,
  AlunoEmCache,
  ChavesDaAcademia,
  Dispositivo,
  ItemDaFila,
  PaginaDoCache,
  RegistroDeAcesso,
} from '../domain/modelos';

// O banco local (SQLite do próprio Node). `synchronous=FULL`: nonce de QR e fila sobrevivem a uma
// queda de energia logo depois de a catraca abrir. Os nomes dos alunos ficam aqui, então o arquivo
// mora na pasta de dados do usuário do agente.

const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS aluno (
    aluno_id TEXT PRIMARY KEY,
    dados TEXT NOT NULL,
    ausencias INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS passagem (
    id_de_origem TEXT PRIMARY KEY,
    aluno_id TEXT NOT NULL,
    direcao TEXT NOT NULL,
    registrado_em INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS passagem_do_aluno ON passagem (aluno_id);
  CREATE TABLE IF NOT EXISTS qr_usado (nonce TEXT PRIMARY KEY, usado_em INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS fila (
    id_de_origem TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    unidade_id TEXT,
    registrado_em INTEGER NOT NULL,
    registro TEXT NOT NULL,
    recusado TEXT
  );
  CREATE INDEX IF NOT EXISTS fila_pendente ON fila (tenant_id, registrado_em) WHERE recusado IS NULL;
`;

type Linha = Record<string, unknown>;

export class ArmazemSqlite implements Armazem {
  private readonly banco: DatabaseSync;
  private profundidade = 0;
  readonly nonces: RegistroDeNonces;

  constructor(caminho: string) {
    if (caminho !== ':memory:') {
      mkdirSync(dirname(caminho), { recursive: true });
    }
    this.banco = new DatabaseSync(caminho);
    this.banco.exec(
      'PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000;',
    );
    this.banco.exec(ESQUEMA);
    this.nonces = {
      jaUsado: (nonce) => this.uma('SELECT 1 FROM qr_usado WHERE nonce = ?', nonce) !== undefined,
      // INSERT puro: um nonce repetido (outra instância no mesmo banco) lança e a leitura é negada.
      marcar: (nonce, usadoEm) =>
        this.rodar(
          'INSERT INTO qr_usado (nonce, usado_em) VALUES (?, ?)',
          nonce,
          usadoEm.getTime(),
        ),
    };
  }

  fechar(): void {
    this.banco.close();
  }

  transacao<T>(corpo: () => T): T {
    if (this.profundidade > 0) {
      return corpo();
    }
    this.banco.exec('BEGIN IMMEDIATE');
    this.profundidade += 1;
    try {
      const resultado = corpo();
      if (resultado instanceof Promise) {
        throw new TypeError('A transação do armazém não aceita corpo assíncrono.');
      }
      this.banco.exec('COMMIT');
      return resultado;
    } catch (erro) {
      this.banco.exec('ROLLBACK');
      throw erro;
    } finally {
      this.profundidade -= 1;
    }
  }

  // ---------- Cache ----------

  academia(): ChavesDaAcademia | null {
    return this.meta<ChavesDaAcademia>('academia');
  }

  guardarChaves(academia: ChavesDaAcademia): void {
    this.transacao(() => {
      if (this.academia()?.tenantId === academia.tenantId) {
        this.guardarMeta('academia', academia);
      }
    });
  }

  regras(): ConfiguracaoDeAcesso | null {
    return this.meta<ConfiguracaoDeAcesso>('regras');
  }

  aluno(alunoId: string): AlunoEmCache | null {
    const linha = this.uma('SELECT dados FROM aluno WHERE aluno_id = ?', alunoId);
    return linha ? (JSON.parse(linha['dados'] as string) as AlunoEmCache) : null;
  }

  alunos(limite: number): AlunoEmCache[] {
    return this.todas('SELECT dados FROM aluno ORDER BY aluno_id LIMIT ?', limite).map(
      (linha) => JSON.parse(linha['dados'] as string) as AlunoEmCache,
    );
  }

  versaoDoCache(): number {
    return this.meta<number>('versao') ?? 0;
  }

  ultimaCargaCompleta(): Date | null {
    const texto = this.meta<string>('ultima_carga_completa');
    return texto === null ? null : new Date(texto);
  }

  aplicarCargaCompleta(carga: CargaCompleta): string[] {
    return this.transacao(() => {
      const anterior = this.academia();
      if (anterior && anterior.tenantId !== carga.academia.tenantId) {
        this.banco.exec('DELETE FROM aluno; DELETE FROM passagem;');
      }
      this.banco.exec('UPDATE aluno SET ausencias = ausencias + 1');
      const removidos = this.gravarAlunos(carga.alunos);
      for (const linha of this.todas(
        'DELETE FROM aluno WHERE ausencias >= ? RETURNING aluno_id',
        AUSENCIAS_PARA_ESQUECER,
      )) {
        removidos.push(linha['aluno_id'] as string);
      }
      this.guardarMeta('academia', carga.academia);
      this.guardarMeta('regras', carga.regras);
      this.guardarMeta('versao', carga.versao);
      this.guardarMeta('ultima_carga_completa', carga.feitaEm.toISOString());
      return removidos;
    });
  }

  aplicarPagina(pagina: PaginaDoCache): string[] {
    return this.transacao(() => {
      const removidos = this.gravarAlunos(pagina.alunos);
      this.guardarMeta('regras', pagina.regras);
      this.guardarMeta('versao', pagina.versao);
      return removidos;
    });
  }

  private gravarAlunos(alunos: readonly AlunoDaPagina[]): string[] {
    const removidos: string[] = [];
    for (const { removido, ...aluno } of alunos) {
      if (removido) {
        if (this.uma('DELETE FROM aluno WHERE aluno_id = ? RETURNING aluno_id', aluno.alunoId)) {
          removidos.push(aluno.alunoId);
        }
        this.rodar('DELETE FROM passagem WHERE aluno_id = ?', aluno.alunoId);
      } else {
        this.rodar(
          `INSERT INTO aluno (aluno_id, dados, ausencias) VALUES (?, ?, 0)
           ON CONFLICT (aluno_id) DO UPDATE SET dados = excluded.dados, ausencias = 0`,
          aluno.alunoId,
          JSON.stringify(aluno),
        );
      }
    }
    return removidos;
  }

  esquecerAcademia(): void {
    this.transacao(() => {
      this.banco.exec(`
        DELETE FROM aluno;
        DELETE FROM meta WHERE chave IN
          ('academia', 'regras', 'versao', 'ultima_carga_completa', 'dispositivos', 'credencial_recusada');
      `);
    });
  }

  dispositivos(): Dispositivo[] {
    return this.meta<Dispositivo[]>('dispositivos') ?? [];
  }

  guardarDispositivos(dispositivos: readonly Dispositivo[]): void {
    this.guardarMeta('dispositivos', dispositivos);
  }

  // ---------- Histórico local e nonces ----------

  passagens(alunoId: string): PassagemLiberada[] {
    return this.todas(
      'SELECT direcao, registrado_em FROM passagem WHERE aluno_id = ?',
      alunoId,
    ).map((linha) => ({
      direcao: linha['direcao'] as DirecaoDeAcesso,
      registradoEm: new Date(linha['registrado_em'] as number),
    }));
  }

  registrarPassagem(registro: RegistroDeAcesso & { alunoId: string }): void {
    this.rodar(
      'INSERT INTO passagem (id_de_origem, aluno_id, direcao, registrado_em) VALUES (?, ?, ?, ?)',
      registro.idDeOrigem,
      registro.alunoId,
      registro.direcao,
      Date.parse(registro.registradoEm),
    );
  }

  desfazerPassagem(idDeOrigem: string): void {
    this.rodar('DELETE FROM passagem WHERE id_de_origem = ?', idDeOrigem);
  }

  limparAntigos(agora: Date): void {
    this.rodar(
      'DELETE FROM passagem WHERE registrado_em < ?',
      agora.getTime() - RETENCAO_DAS_PASSAGENS_MS,
    );
    this.rodar('DELETE FROM qr_usado WHERE usado_em < ?', agora.getTime() - RETENCAO_DOS_NONCES_MS);
  }

  // ---------- Fila ----------

  enfileirar(item: ItemDaFila): void {
    this.rodar(
      `INSERT INTO fila (id_de_origem, tenant_id, unidade_id, registrado_em, registro)
       VALUES (?, ?, ?, ?, ?)`,
      item.registro.idDeOrigem,
      item.tenantId,
      item.unidadeId,
      Date.parse(item.registro.registradoEm),
      JSON.stringify(item.registro),
    );
  }

  pendentes(tenantId: string, limite: number): ItemDaFila[] {
    return this.todas(
      `SELECT tenant_id, unidade_id, registro FROM fila
       WHERE tenant_id = ? AND recusado IS NULL ORDER BY registrado_em, id_de_origem LIMIT ?`,
      tenantId,
      limite,
    ).map((linha) => ({
      tenantId: linha['tenant_id'] as string,
      unidadeId: linha['unidade_id'] as string | null,
      registro: JSON.parse(linha['registro'] as string) as RegistroDeAcesso,
    }));
  }

  confirmarEnvio(idsDeOrigem: readonly string[]): void {
    this.transacao(() => {
      for (const id of idsDeOrigem) {
        this.rodar('DELETE FROM fila WHERE id_de_origem = ?', id);
      }
    });
  }

  recusar(idDeOrigem: string, motivo: string): void {
    this.rodar('UPDATE fila SET recusado = ? WHERE id_de_origem = ?', motivo, idDeOrigem);
  }

  devolverRecusadosAFila(): number {
    return this.todas(
      'UPDATE fila SET recusado = NULL WHERE recusado IS NOT NULL RETURNING id_de_origem',
    ).length;
  }

  // ---------- Estado do agente ----------

  desvioDoRelogio(): number {
    return this.meta<number>('desvio_do_relogio') ?? 0;
  }

  guardarDesvioDoRelogio(milissegundos: number): void {
    this.guardarMeta('desvio_do_relogio', milissegundos);
  }

  credencialRecusada(): boolean {
    return this.meta<boolean>('credencial_recusada') ?? false;
  }

  marcarCredencialRecusada(recusada: boolean): void {
    if (recusada !== this.credencialRecusada()) {
      this.guardarMeta('credencial_recusada', recusada);
    }
  }

  situacao(): SituacaoDoArmazem {
    const contar = (sql: string): number => this.uma(sql)?.['total'] as number;
    return {
      versaoDoCache: this.versaoDoCache(),
      alunos: contar('SELECT count(*) AS total FROM aluno'),
      naFila: contar('SELECT count(*) AS total FROM fila WHERE recusado IS NULL'),
      recusados: contar('SELECT count(*) AS total FROM fila WHERE recusado IS NOT NULL'),
      ultimaCargaCompleta: this.ultimaCargaCompleta(),
      credencialRecusada: this.credencialRecusada(),
    };
  }

  // ---------- SQL ----------

  private meta<T>(chave: string): T | null {
    const linha = this.uma('SELECT valor FROM meta WHERE chave = ?', chave);
    return linha ? (JSON.parse(linha['valor'] as string) as T) : null;
  }

  private guardarMeta(chave: string, valor: unknown): void {
    this.rodar(
      `INSERT INTO meta (chave, valor) VALUES (?, ?)
       ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor`,
      chave,
      JSON.stringify(valor),
    );
  }

  private rodar(sql: string, ...valores: SQLInputValue[]): void {
    this.banco.prepare(sql).run(...valores);
  }

  private uma(sql: string, ...valores: SQLInputValue[]): Linha | undefined {
    return this.banco.prepare(sql).get(...valores) as Linha | undefined;
  }

  private todas(sql: string, ...valores: SQLInputValue[]): Linha[] {
    return this.banco.prepare(sql).all(...valores) as Linha[];
  }
}
