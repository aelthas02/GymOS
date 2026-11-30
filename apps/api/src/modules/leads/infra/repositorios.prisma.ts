import { Injectable } from '@nestjs/common';
import { somenteDigitos } from '@gymos/shared-validation';
import type { Prisma } from '../../../generated/prisma/client';
import {
  CifraDeCampos,
  definirCamposProtegidos,
} from '../../platform/application/protecao-de-dados';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { LeadInvalidoError } from '../application/erros';
import {
  type CamposDoLead,
  type FiltroDeLeads,
  type NovoLead,
  type PaginaDeLeads,
  RepositorioDeLeads,
} from '../application/portas';
import type { Lead, OrigemDoLead, SituacaoDoLead } from '../domain/lead';

const CAMPOS_DO_LEAD = definirCamposProtegidos('lead', { telefone: { indice: 'telefone' } });

type LinhaDoLead = Prisma.LeadGetPayload<object>;

function lerCursor(cursor: string): { criadoEm: Date; id: string } {
  const [instante, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const criadoEm = new Date(instante ?? '');
  if (Number.isNaN(criadoEm.getTime()) || !id || !/^[0-9a-f-]{36}$/i.test(id)) {
    throw new LeadInvalidoError('Cursor inválido.');
  }
  return { criadoEm, id };
}

const escreverCursor = (lead: Lead): string =>
  Buffer.from(`${lead.criadoEm.toISOString()}|${lead.id}`).toString('base64url');

@Injectable()
export class RepositorioDeLeadsPrisma extends RepositorioDeLeads {
  constructor(
    private readonly contexto: ContextoDoTenant,
    private readonly cifra: CifraDeCampos,
  ) {
    super();
  }

  async criar(lead: NovoLead): Promise<Lead> {
    const data = await this.cifra.proteger(CAMPOS_DO_LEAD, { ...lead, situacao: 'novo' });
    const linha = await this.contexto.cliente().lead.create({
      data: {
        tenantId: this.contexto.tenant().id,
        ...data,
        telefoneHash: data.telefoneHash ?? '',
      },
    });
    return this.revelar(linha);
  }

  async porId(id: string): Promise<Lead | null> {
    const linha = await this.contexto.cliente().lead.findFirst({ where: { id } });
    return linha ? this.revelar(linha) : null;
  }

  async atualizar(id: string, campos: CamposDoLead): Promise<Lead> {
    const linha = await this.contexto.cliente().lead.update({ where: { id }, data: campos });
    return this.revelar(linha);
  }

  async listar(
    filtro: FiltroDeLeads,
    paginacao: { limite: number; cursor?: string },
  ): Promise<PaginaDeLeads> {
    const condicoes: Prisma.LeadWhereInput[] = [];
    if (filtro.situacao) {
      condicoes.push({ situacao: filtro.situacao });
    }
    const busca = filtro.busca?.trim() ?? '';
    if (busca !== '') {
      const porNome: Prisma.LeadWhereInput = { nome: { contains: busca, mode: 'insensitive' } };
      const digitos = somenteDigitos(busca);
      condicoes.push(
        digitos.length >= 10
          ? { OR: [porNome, { telefoneHash: await this.cifra.indiceCego('telefone', digitos) }] }
          : porNome,
      );
    }
    if (paginacao.cursor) {
      const { criadoEm, id } = lerCursor(paginacao.cursor);
      condicoes.push({ OR: [{ criadoEm: { lt: criadoEm } }, { criadoEm, id: { lt: id } }] });
    }
    const linhas = await this.contexto.cliente().lead.findMany({
      where: { AND: condicoes },
      orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      take: paginacao.limite + 1,
    });
    const itens = await this.revelarTodos(linhas.slice(0, paginacao.limite));
    const ultimo = itens.at(-1);
    return {
      itens,
      proximoCursor: linhas.length > paginacao.limite && ultimo ? escreverCursor(ultimo) : null,
    };
  }

  async novosAntesDe(instante: Date): Promise<Lead[]> {
    return this.revelarTodos(
      await this.contexto.cliente().lead.findMany({
        where: { situacao: 'novo', criadoEm: { lt: instante } },
        orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
      }),
    );
  }

  async porTelefone(telefone: string): Promise<Lead[]> {
    const telefoneHash = await this.cifra.indiceCego('telefone', telefone);
    return this.revelarTodos(
      await this.contexto.cliente().lead.findMany({
        where: { telefoneHash },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      }),
    );
  }

  async criadosEntre(de: Date, ate: Date): Promise<Lead[]> {
    return this.revelarTodos(
      await this.contexto.cliente().lead.findMany({
        where: { criadoEm: { gte: de, lt: ate } },
        orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
      }),
    );
  }

  async doAluno(alunoId: string): Promise<Lead[]> {
    return this.revelarTodos(await this.contexto.cliente().lead.findMany({ where: { alunoId } }));
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto.cliente().lead.deleteMany({ where: { alunoId } });
    return count;
  }

  /** Em série: todos usam a conexão da transação. */
  private async revelarTodos(linhas: readonly LinhaDoLead[]): Promise<Lead[]> {
    const leads: Lead[] = [];
    for (const linha of linhas) {
      leads.push(await this.revelar(linha));
    }
    return leads;
  }

  /** Telefone é dado pessoal, não sensível: a leitura não gera log de acesso. */
  private async revelar(linha: LinhaDoLead): Promise<Lead> {
    const aberta = await this.cifra.revelar(CAMPOS_DO_LEAD, linha, {
      titularId: linha.alunoId ?? linha.id,
      quem: 'sistema:leads',
    });
    return {
      id: aberta.id,
      nome: aberta.nome,
      telefone: aberta.telefone,
      origem: aberta.origem as OrigemDoLead,
      interesse: aberta.interesse,
      situacao: aberta.situacao as SituacaoDoLead,
      criadoEm: aberta.criadoEm,
      respondidoEm: aberta.respondidoEm,
      convertidoEm: aberta.convertidoEm,
      perdidoEm: aberta.perdidoEm,
      alunoId: aberta.alunoId,
    };
  }
}
