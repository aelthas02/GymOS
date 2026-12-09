import { Injectable } from '@nestjs/common';
import { createHmac, randomBytes } from 'node:crypto';
import { ProvedorDeChaves } from '../../application/protecao-de-dados';
import { normalizarParaIndice } from '../../domain/indice-cego';
import { ContextoDoTenant } from '../contexto/contexto-do-tenant';
import { PrismaService } from '../prisma/prisma.service';

/** Quem entra: a equipe no painel ou o aluno no app (o mesmo `Publico` da autenticação). */
export type PublicoDoIndice = 'staff' | 'aluno';

/** E-mail e CPF de quem tem acesso, em texto (o índice guarda só o HMAC). */
export interface IdentificadoresDeAcesso {
  email?: string | null;
  cpf?: string | null;
}

export interface EntradaDoIndice {
  tenantId: string;
  sujeitoId: string;
}

/** Nome da chave global do índice de login em `chave_global`. */
const CHAVE_DO_INDICE = 'indice-de-login';
/** A academia demo nunca entra no índice (a função SQL também confere). */
const SLUG_DA_DEMO = 'demo';

/**
 * Índice global de acesso (login único sem subdomínio): HMAC-SHA256 do e-mail e do CPF com uma
 * chave GLOBAL própria (não a do tenant, que não liga academias) → academia, público e sujeito.
 * Fica fora do RLS, mas o gymos_app só o alcança por funções SECURITY DEFINER: busca por hash,
 * escrita só no tenant do contexto (na transação do caso de uso) e nada de listar.
 */
@Injectable()
export class IndiceDeAcesso {
  private chave?: Promise<Buffer>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly contexto: ContextoDoTenant,
    private readonly provedor: ProvedorDeChaves,
  ) {}

  /** Hashes do e-mail e do CPF (os vazios ficam de fora). */
  async hashes(identificadores: IdentificadoresDeAcesso): Promise<string[]> {
    const chave = await this.chaveGlobal();
    const hashes: string[] = [];
    for (const tipo of ['email', 'cpf'] as const) {
      const valor = identificadores[tipo];
      const normalizado = valor ? normalizarParaIndice(tipo, valor) : '';
      if (normalizado !== '') {
        hashes.push(createHmac('sha256', chave).update(`${tipo}:${normalizado}`).digest('hex'));
      }
    }
    return hashes;
  }

  /** Grava (ou refaz) as linhas do sujeito no tenant do contexto. */
  async definir(
    publico: PublicoDoIndice,
    sujeitoId: string,
    identificadores: IdentificadoresDeAcesso,
    ativo = true,
  ): Promise<void> {
    if (this.contexto.tenant().slug === SLUG_DA_DEMO) {
      return;
    }
    const hashes = await this.hashes(identificadores);
    await this.contexto.cliente().$executeRaw`
      SELECT gymos_indice_de_acesso_definir(${publico}, ${sujeitoId}::uuid, ${hashes}::text[], ${ativo})`;
  }

  async definirAtivo(publico: PublicoDoIndice, sujeitoId: string, ativo: boolean): Promise<void> {
    await this.contexto.cliente().$executeRaw`
      SELECT gymos_indice_de_acesso_ativo(${publico}, ${sujeitoId}::uuid, ${ativo})`;
  }

  /** Backfill: apaga as linhas do tenant do contexto cujo sujeito não está mais na lista. */
  async podar(publico: PublicoDoIndice, sujeitosAtuais: readonly string[]): Promise<void> {
    await this.contexto.cliente().$executeRaw`
      SELECT gymos_indice_de_acesso_podar(${publico}, ${[...sujeitosAtuais]}::uuid[])`;
  }

  /** Exclusão e LGPD: sem hashes, as linhas do sujeito somem. */
  remover(publico: PublicoDoIndice, sujeitoId: string): Promise<void> {
    return this.definir(publico, sujeitoId, {}, false);
  }

  /** Academias (ativas, fora a demo) em que o e-mail ou CPF tem acesso. */
  async candidatos(
    publico: PublicoDoIndice,
    identificadores: IdentificadoresDeAcesso,
  ): Promise<EntradaDoIndice[]> {
    const hashes = await this.hashes(identificadores);
    if (hashes.length === 0) {
      return [];
    }
    const linhas = await this.prisma.$queryRaw<Array<{ tenant_id: string; sujeito_id: string }>>`
      SELECT tenant_id, sujeito_id FROM gymos_indice_de_acesso_buscar(${hashes}::text[], ${publico})`;
    return linhas.map((linha) => ({ tenantId: linha.tenant_id, sujeitoId: linha.sujeito_id }));
  }

  /** As academias da mesma pessoa (inclui a informada), pelos hashes que ela já tem no índice. */
  async daMesmaPessoa(
    publico: PublicoDoIndice,
    tenantId: string,
    sujeitoId: string,
  ): Promise<EntradaDoIndice[]> {
    const linhas = await this.prisma.$queryRaw<Array<{ tenant_id: string; sujeito_id: string }>>`
      SELECT tenant_id, sujeito_id
      FROM gymos_indice_de_acesso_da_pessoa(${tenantId}::uuid, ${publico}, ${sujeitoId}::uuid)`;
    return linhas.map((linha) => ({ tenantId: linha.tenant_id, sujeitoId: linha.sujeito_id }));
  }

  /** A chave fica em memória depois da primeira leitura; criada na primeira vez. */
  private chaveGlobal(): Promise<Buffer> {
    this.chave ??= this.carregarChave();
    this.chave.catch(() => (this.chave = undefined));
    return this.chave;
  }

  private async carregarChave(): Promise<Buffer> {
    const ler = () =>
      this.prisma.$queryRaw<Array<{ envelope: string; id_da_chave_mestra: string }>>`
        SELECT envelope, id_da_chave_mestra FROM gymos_chave_global(${CHAVE_DO_INDICE})`;
    let [linha] = await ler();
    if (!linha) {
      const { envelope, idDaChaveMestra } = await this.provedor.envelopar(randomBytes(32));
      // Dois processos criando ao mesmo tempo: fica a primeira, e os dois a leem de volta.
      await this.prisma.$executeRaw`
        SELECT gymos_criar_chave_global(${CHAVE_DO_INDICE}, ${envelope}, ${idDaChaveMestra})`;
      [linha] = await ler();
    }
    if (!linha) {
      throw new Error('A chave global do índice de login não foi criada.');
    }
    return this.provedor.desenvelopar(linha.envelope, linha.id_da_chave_mestra);
  }
}
