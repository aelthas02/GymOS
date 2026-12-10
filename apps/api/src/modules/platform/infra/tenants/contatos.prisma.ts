import { Injectable } from '@nestjs/common';
import { RepositorioDeContatos } from '../../application/contatos';
import type { ContatosDaAcademia } from '../../domain/contatos';
import { ContextoDoTenant } from '../contexto/contexto-do-tenant';

interface LinhaDeContatos extends ContatosDaAcademia {
  id: string;
}

function contatos(linha: LinhaDeContatos): ContatosDaAcademia {
  return {
    telefone: linha.telefone,
    whatsapp: linha.whatsapp,
    email: linha.email,
    endereco: linha.endereco,
    horario: linha.horario,
    site: linha.site,
    instagram: linha.instagram,
  };
}

@Injectable()
export class RepositorioDeContatosPrisma extends RepositorioDeContatos {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async obter(): Promise<ContatosDaAcademia | null> {
    const linha = await this.contexto.cliente().contatosDaAcademia.findFirst();
    return linha ? contatos(linha) : null;
  }

  async salvar(dados: ContatosDaAcademia, agora: Date): Promise<ContatosDaAcademia> {
    const tenantId = this.contexto.tenant().id;
    const linha = await this.contexto.cliente().contatosDaAcademia.upsert({
      where: { tenantId },
      create: { ...dados, tenantId, atualizadoEm: agora },
      update: { ...dados, atualizadoEm: agora },
    });
    return contatos(linha);
  }
}
