import { Injectable } from '@nestjs/common';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { RepositorioDeLinksDeDemonstracao } from '../application/portas';
import type { LinkDeDemonstracao } from '../domain/links';

const CAMPOS = {
  id: true,
  criadoEm: true,
  expiraEm: true,
  revogadoEm: true,
  usos: true,
  ultimoUsoEm: true,
  criadoPor: true,
} as const;

/** Links da academia demo, no cliente da transação do tenant (RLS). */
@Injectable()
export class RepositorioDeLinksDeDemonstracaoPrisma extends RepositorioDeLinksDeDemonstracao {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async criar(dados: { id: string; expiraEm: Date; criadoPor: string }): Promise<void> {
    await this.contexto.cliente().linkDeDemonstracao.create({
      data: { ...dados, tenantId: this.contexto.tenant().id },
    });
  }

  porId(id: string): Promise<LinkDeDemonstracao | null> {
    return this.contexto.cliente().linkDeDemonstracao.findFirst({ where: { id }, select: CAMPOS });
  }

  recentes(limite: number): Promise<LinkDeDemonstracao[]> {
    return this.contexto.cliente().linkDeDemonstracao.findMany({
      select: CAMPOS,
      orderBy: { criadoEm: 'desc' },
      take: limite,
    });
  }

  async registrarUso(id: string, agora: Date): Promise<LinkDeDemonstracao | null> {
    // A condição e o incremento na mesma escrita: um link revogado no meio não conta uso.
    const { count } = await this.contexto.cliente().linkDeDemonstracao.updateMany({
      where: { id, revogadoEm: null, expiraEm: { gt: agora } },
      data: { usos: { increment: 1 }, ultimoUsoEm: agora },
    });
    return count === 1 ? this.porId(id) : null;
  }

  async revogar(id: string, agora: Date): Promise<LinkDeDemonstracao | null> {
    await this.contexto.cliente().linkDeDemonstracao.updateMany({
      where: { id, revogadoEm: null },
      data: { revogadoEm: agora },
    });
    return this.porId(id);
  }
}
