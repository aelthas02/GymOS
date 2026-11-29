import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client';
import { RepositorioDosPrimeirosPassos } from '../../application/primeiros-passos';
import {
  type DadosDoAssistente,
  PROGRESSO_INICIAL,
  type ProgressoDosPrimeirosPassos,
} from '../../domain/primeiros-passos';
import { ContextoDoTenant } from '../contexto/contexto-do-tenant';

@Injectable()
export class RepositorioDosPrimeirosPassosPrisma extends RepositorioDosPrimeirosPassos {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async obter(): Promise<ProgressoDosPrimeirosPassos | null> {
    const linha = await this.contexto
      .cliente()
      .primeirosPassos.findUnique({ where: { tenantId: this.contexto.tenant().id } });
    if (!linha) {
      return null;
    }
    const dados = linha.dados as unknown as Partial<DadosDoAssistente>;
    return {
      ...PROGRESSO_INICIAL,
      ...dados,
      passoAtual: linha.passoAtual,
      concluidoEm: linha.concluidoEm,
    };
  }

  async salvar({ passoAtual, concluidoEm, ...dados }: ProgressoDosPrimeirosPassos): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    const campos = {
      passoAtual,
      concluidoEm,
      dados: dados as unknown as Prisma.InputJsonObject,
    };
    await this.contexto.cliente().primeirosPassos.upsert({
      where: { tenantId },
      create: { tenantId, ...campos },
      update: campos,
    });
  }
}
