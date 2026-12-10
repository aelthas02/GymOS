import { Injectable } from '@nestjs/common';
import { daColunaDeData, paraColunaDeData } from '../../alunos/domain/datas';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { type PdfGerado, RepositorioDeMetas, RepositorioDePdfs } from '../application/portas';
import type { DadosDaMeta, MetaDoAluno, TipoDeMeta } from '../domain/meta';

// Repositórios do acompanhamento: usam o cliente da transação do tenant (RLS).

interface LinhaDaMeta {
  id: string;
  alunoId: string;
  tipo: string;
  exercicio: string | null;
  valorInicial: number;
  valorAlvo: number;
  inicio: Date;
  prazo: Date;
  definidaPorId: string;
  atualizadaEm: Date;
}

const daMeta = (linha: LinhaDaMeta): MetaDoAluno => ({
  id: linha.id,
  alunoId: linha.alunoId,
  tipo: linha.tipo as TipoDeMeta,
  exercicio: linha.exercicio,
  valorInicial: linha.valorInicial,
  valorAlvo: linha.valorAlvo,
  inicio: daColunaDeData(linha.inicio),
  prazo: daColunaDeData(linha.prazo),
  definidaPorId: linha.definidaPorId,
  atualizadaEm: linha.atualizadaEm,
});

@Injectable()
export class RepositorioDeMetasPrisma extends RepositorioDeMetas {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async doAluno(alunoId: string): Promise<MetaDoAluno | null> {
    const linha = await this.contexto.cliente().metaDoAluno.findFirst({ where: { alunoId } });
    return linha ? daMeta(linha) : null;
  }

  async salvar(
    alunoId: string,
    dados: DadosDaMeta & { definidaPorId: string; atualizadaEm: Date },
  ): Promise<MetaDoAluno> {
    const tenantId = this.contexto.tenant().id;
    const campos = {
      tipo: dados.tipo,
      exercicio: dados.exercicio,
      valorInicial: dados.valorInicial,
      valorAlvo: dados.valorAlvo,
      inicio: paraColunaDeData(dados.inicio),
      prazo: paraColunaDeData(dados.prazo),
      definidaPorId: dados.definidaPorId,
      atualizadaEm: dados.atualizadaEm,
    };
    const linha = await this.contexto.cliente().metaDoAluno.upsert({
      where: { tenantId_alunoId: { tenantId, alunoId } },
      create: { ...campos, alunoId, tenantId },
      update: campos,
    });
    return daMeta(linha);
  }

  async remover(alunoId: string): Promise<boolean> {
    const { count } = await this.contexto.cliente().metaDoAluno.deleteMany({ where: { alunoId } });
    return count > 0;
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto.cliente().metaDoAluno.deleteMany({ where: { alunoId } });
    return count;
  }
}

@Injectable()
export class RepositorioDePdfsPrisma extends RepositorioDePdfs {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async criar(dados: Omit<PdfGerado, 'id' | 'enviadoEm'>): Promise<PdfGerado> {
    return this.contexto.cliente().pdfDoAcompanhamento.create({
      data: { ...dados, tenantId: this.contexto.tenant().id },
      select: SELECAO,
    });
  }

  porId(id: string): Promise<PdfGerado | null> {
    return this.contexto
      .cliente()
      .pdfDoAcompanhamento.findFirst({ where: { id }, select: SELECAO });
  }

  doAluno(alunoId: string, limite: number): Promise<PdfGerado[]> {
    return this.contexto.cliente().pdfDoAcompanhamento.findMany({
      where: { alunoId },
      orderBy: { geradoEm: 'desc' },
      take: limite,
      select: SELECAO,
    });
  }

  marcarEnviado(id: string, quando: Date): Promise<PdfGerado> {
    return this.contexto.cliente().pdfDoAcompanhamento.update({
      where: { id },
      data: { enviadoEm: quando },
      select: SELECAO,
    });
  }

  /** LGPD: as gerações do aluno; devolve as chaves para apagar os arquivos. */
  async excluirDoAluno(alunoId: string): Promise<{ chaves: string[]; registros: number }> {
    const cliente = this.contexto.cliente().pdfDoAcompanhamento;
    const linhas = await cliente.findMany({ where: { alunoId }, select: { chave: true } });
    const { count } = await cliente.deleteMany({ where: { alunoId } });
    return { chaves: linhas.map((linha) => linha.chave), registros: count };
  }
}

const SELECAO = {
  id: true,
  alunoId: true,
  geradoPorId: true,
  geradoEm: true,
  chave: true,
  nomeDoArquivo: true,
  passos: true,
  enviadoEm: true,
} as const;
