import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { CifraDeCampos } from '../../platform/application/protecao-de-dados';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../../platform/infra/contexto/executor-de-tenant';
import { IndiceDeAcesso } from '../../platform/infra/protecao-de-dados/indice-de-acesso';
import {
  AssinaturaDaEscolha,
  type ConteudoDaEscolha,
  type DescricaoDoAcesso,
  DescricaoDosAcessos,
  type OpcaoDeAcademia,
} from '../application/portas';
import { DURACAO_DA_ESCOLHA_MS, MAXIMO_DE_ACADEMIAS, type Publico } from '../domain/credenciais';
import { CONFIGURACAO_DA_AUTENTICACAO, type ConfiguracaoDaAutenticacao } from './configuracao';

const EMISSOR = 'gymos';
/** Audiência própria: o token de escolha nunca vale como token de acesso (aud staff ou aluno). */
const AUDIENCIA = 'gymos-escolha';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** JWT HS256 de 5 minutos com as opções (academia e sujeito) em que a senha conferiu. */
@Injectable()
export class AssinaturaDaEscolhaJwt extends AssinaturaDaEscolha {
  constructor(
    @Inject(CONFIGURACAO_DA_AUTENTICACAO) private readonly config: ConfiguracaoDaAutenticacao,
  ) {
    super();
  }

  emitir(conteudo: ConteudoDaEscolha, agora: Date): { token: string; expiraEm: Date } {
    const iat = Math.floor(agora.getTime() / 1000);
    const exp = iat + DURACAO_DA_ESCOLHA_MS / 1000;
    const token = jwt.sign(
      {
        pub: conteudo.publico,
        opc: conteudo.opcoes.map((opcao) => [opcao.tenantId, opcao.sujeitoId]),
        jti: randomUUID(),
        iat,
        exp,
      },
      this.config.segredoDoJwt,
      { algorithm: 'HS256', issuer: EMISSOR, audience: AUDIENCIA },
    );
    return { token, expiraEm: new Date(exp * 1000) };
  }

  verificar(token: string, agora: Date): (ConteudoDaEscolha & { id: string }) | null {
    try {
      const conteudo = jwt.verify(token, this.config.segredoDoJwt, {
        algorithms: ['HS256'],
        issuer: EMISSOR,
        audience: AUDIENCIA,
        clockTimestamp: Math.floor(agora.getTime() / 1000),
      });
      if (typeof conteudo === 'string') {
        return null;
      }
      const { pub, opc, jti } = conteudo as { pub?: unknown; opc?: unknown; jti?: unknown };
      const publico = pub === 'staff' || pub === 'aluno' ? (pub as Publico) : null;
      if (!publico || typeof jti !== 'string' || !Array.isArray(opc)) {
        return null;
      }
      const opcoes: OpcaoDeAcademia[] = opc
        .slice(0, MAXIMO_DE_ACADEMIAS)
        .filter(
          (par): par is [string, string] =>
            Array.isArray(par) &&
            typeof par[0] === 'string' &&
            typeof par[1] === 'string' &&
            UUID.test(par[0]) &&
            UUID.test(par[1]),
        )
        .map(([tenantId, sujeitoId]) => ({ tenantId, sujeitoId }));
      return { id: jti, publico, opcoes };
    } catch {
      return null;
    }
  }
}

/** Nome, papel e unidade de quem entra, lidos no tenant do contexto (cartão da escolha). */
@Injectable()
export class DescricaoDosAcessosPrisma extends DescricaoDosAcessos {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async descrever(publico: Publico, sujeitoId: string): Promise<DescricaoDoAcesso | null> {
    const cliente = this.contexto.cliente();
    if (publico === 'staff') {
      const usuario = await cliente.usuario.findFirst({
        where: { id: sujeitoId },
        select: { nome: true, tipoDeAcesso: { select: { nome: true } } },
      });
      return usuario && { nome: usuario.nome, papel: usuario.tipoDeAcesso.nome, unidade: null };
    }
    const aluno = await cliente.aluno.findFirst({
      where: { id: sujeitoId },
      select: { nome: true, unidadeId: true },
    });
    if (!aluno) {
      return null;
    }
    const unidade = await cliente.unidade.findFirst({
      where: { id: aluno.unidadeId },
      select: { nome: true },
    });
    return { nome: aluno.nome, papel: 'Aluno', unidade: unidade?.nome ?? null };
  }
}

/** Quantos acessos o backfill gravou (por academia, fora a demo). */
export interface ResultadoDaReindexacao {
  academias: number;
  equipe: number;
  alunos: number;
}

/**
 * Backfill do índice global de acesso (`pnpm gymos indexar-acessos`): refaz as linhas de toda a
 * equipe e de todos os alunos de cada academia, fora a demo. Idempotente; o dia a dia é mantido
 * pelos repositórios (cadastro, edição, inativação e exclusão).
 */
@Injectable()
export class ReindexacaoDeAcessos {
  constructor(
    private readonly executor: ExecutorDeTenant,
    private readonly contexto: ContextoDoTenant,
    private readonly indice: IndiceDeAcesso,
    private readonly cifra: CifraDeCampos,
  ) {}

  async executar(): Promise<ResultadoDaReindexacao> {
    const total: ResultadoDaReindexacao = { academias: 0, equipe: 0, alunos: 0 };
    await this.executor.paraCadaTenant(async (tenant) => {
      if (tenant.slug === 'demo') {
        return;
      }
      const cliente = this.contexto.cliente();
      const usuarios = await cliente.usuario.findMany({
        select: { id: true, email: true, ativo: true },
      });
      for (const usuario of usuarios) {
        await this.indice.definir('staff', usuario.id, { email: usuario.email }, usuario.ativo);
      }
      const alunos = await cliente.aluno.findMany({ select: { id: true, cpf: true, email: true } });
      for (const aluno of alunos) {
        await this.indice.definir('aluno', aluno.id, {
          cpf: aluno.cpf ? await this.cifra.decifrar('aluno.cpf', aluno.cpf) : null,
          email: aluno.email ? await this.cifra.decifrar('aluno.email', aluno.email) : null,
        });
      }
      await this.indice.podar(
        'staff',
        usuarios.map((usuario) => usuario.id),
      );
      await this.indice.podar(
        'aluno',
        alunos.map((aluno) => aluno.id),
      );
      total.academias += 1;
      total.equipe += usuarios.length;
      total.alunos += alunos.length;
    });
    return total;
  }
}
