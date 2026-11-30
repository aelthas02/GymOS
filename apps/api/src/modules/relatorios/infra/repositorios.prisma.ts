import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import {
  type Exportacao,
  type FiltrosSalvos,
  type FormatoDeExportacao,
  type PedidoDeExportacao,
  type RelatorioSalvo,
  RepositorioDeExportacoes,
  RepositorioDeRelatoriosSalvos,
  type SituacaoDaExportacao,
} from '../application/portas';

// Repositórios dos Relatórios: todos usam o cliente da transação do tenant (RLS).

const salvoDaLinha = (linha: Prisma.RelatorioSalvoGetPayload<object>): RelatorioSalvo => ({
  id: linha.id,
  nome: linha.nome,
  filtros: linha.filtros as unknown as FiltrosSalvos,
  criadoEm: linha.criadoEm,
});

@Injectable()
export class RepositorioDeRelatoriosSalvosPrisma extends RepositorioDeRelatoriosSalvos {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async doUsuario(usuarioId: string): Promise<RelatorioSalvo[]> {
    const linhas = await this.contexto
      .cliente()
      .relatorioSalvo.findMany({ where: { usuarioId }, orderBy: [{ nome: 'asc' }, { id: 'asc' }] });
    return linhas.map(salvoDaLinha);
  }

  async salvar(
    usuarioId: string,
    nome: string,
    filtros: FiltrosSalvos,
    quando: Date,
  ): Promise<RelatorioSalvo> {
    const tenantId = this.contexto.tenant().id;
    const json = { ...filtros } as Prisma.InputJsonObject;
    const linha = await this.contexto.cliente().relatorioSalvo.upsert({
      where: { tenantId_usuarioId_nome: { tenantId, usuarioId, nome } },
      create: { tenantId, usuarioId, nome, filtros: json, criadoEm: quando },
      update: { filtros: json, criadoEm: quando },
    });
    return salvoDaLinha(linha);
  }

  async excluir(usuarioId: string, id: string): Promise<RelatorioSalvo | null> {
    const cliente = this.contexto.cliente();
    const linha = await cliente.relatorioSalvo.findFirst({ where: { id, usuarioId } });
    if (!linha) {
      return null;
    }
    await cliente.relatorioSalvo.delete({ where: { id } });
    return salvoDaLinha(linha);
  }
}

const exportacaoDaLinha = (linha: Prisma.ExportacaoDeRelatorioGetPayload<object>): Exportacao => ({
  id: linha.id,
  usuarioId: linha.usuarioId,
  formato: linha.formato as FormatoDeExportacao,
  pedido: linha.pedido as unknown as PedidoDeExportacao,
  situacao: linha.situacao as SituacaoDaExportacao,
  nomeDoArquivo: linha.nomeDoArquivo,
  chave: linha.chave,
  criadoEm: linha.criadoEm,
});

@Injectable()
export class RepositorioDeExportacoesPrisma extends RepositorioDeExportacoes {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async criar(
    dados: Pick<Exportacao, 'usuarioId' | 'formato' | 'pedido' | 'nomeDoArquivo' | 'criadoEm'>,
  ): Promise<Exportacao> {
    const linha = await this.contexto.cliente().exportacaoDeRelatorio.create({
      data: {
        tenantId: this.contexto.tenant().id,
        ...dados,
        pedido: dados.pedido as unknown as Prisma.InputJsonObject,
        situacao: 'na_fila',
      },
    });
    return exportacaoDaLinha(linha);
  }

  async porId(id: string): Promise<Exportacao | null> {
    const linha = await this.contexto.cliente().exportacaoDeRelatorio.findFirst({ where: { id } });
    return linha ? exportacaoDaLinha(linha) : null;
  }

  async concluir(
    id: string,
    resultado: { situacao: 'pronta' | 'falhou'; chave: string | null; concluidaEm: Date },
  ): Promise<void> {
    await this.contexto.cliente().exportacaoDeRelatorio.update({ where: { id }, data: resultado });
  }
}
