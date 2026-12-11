import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { daColunaDeData, paraColunaDeData } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import type { OrigemDoAgendamento, QuemCancelou } from '../application/portas-da-nutricao';
import {
  type IntervaloNaAgenda,
  type MudancaDaSessao,
  type NovaSessao,
  type NovoPacote,
  type Pacote,
  ReceitaDePersonal,
  RepositorioDePacotes,
  RepositorioDeSessoes,
  type Sessao,
} from '../application/portas-do-personal';
import {
  SESSOES_EM_ABERTO,
  type SituacaoDaSessao,
  type SituacaoDoPacote,
} from '../domain/personal';

// Repositórios do personal: usam o cliente da transação do tenant (RLS).

type LinhaDoPacote = Prisma.PacoteDePersonalGetPayload<object>;

const pacoteDaLinha = (linha: LinhaDoPacote): Pacote => ({
  id: linha.id,
  alunoId: linha.alunoId,
  professorId: linha.professorId,
  sessoes: linha.sessoes,
  restantes: linha.restantes,
  valorCentavos: linha.valorCentavos,
  compradoEm: daColunaDeData(linha.compradoEm),
  venceEm: daColunaDeData(linha.venceEm),
  situacao: linha.situacao as SituacaoDoPacote,
  cobrancaId: linha.cobrancaId,
  pagamentoId: linha.pagamentoId,
});

const VENCE_PRIMEIRO: Prisma.PacoteDePersonalOrderByWithRelationInput[] = [
  { venceEm: 'asc' },
  { criadoEm: 'asc' },
  { id: 'asc' },
];

@Injectable()
export class RepositorioDePacotesPrisma extends RepositorioDePacotes {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async criar(pacote: NovoPacote): Promise<Pacote> {
    const { criadoEm, compradoEm, venceEm, ...dados } = pacote;
    const linha = await this.contexto.cliente().pacoteDePersonal.create({
      data: {
        ...dados,
        criadoEm,
        compradoEm: paraColunaDeData(compradoEm),
        venceEm: paraColunaDeData(venceEm),
        tenantId: this.contexto.tenant().id,
      },
    });
    return pacoteDaLinha(linha);
  }

  async travar(id: string): Promise<Pacote | null> {
    await this.contexto.cliente()
      .$queryRaw`SELECT id FROM pacote_de_personal WHERE id = ${id}::uuid FOR UPDATE`;
    return this.um({ id });
  }

  porCobranca(cobrancaId: string): Promise<Pacote | null> {
    return this.um({ cobrancaId });
  }

  porPagamento(pagamentoId: string): Promise<Pacote | null> {
    return this.um({ pagamentoId });
  }

  async atualizar(
    id: string,
    mudanca: { situacao?: SituacaoDoPacote; pagamentoId?: string; cobrancaId?: string },
  ): Promise<Pacote> {
    const linha = await this.contexto
      .cliente()
      .pacoteDePersonal.update({ where: { id }, data: mudanca });
    return pacoteDaLinha(linha);
  }

  async consumir(id: string): Promise<boolean> {
    const { count } = await this.contexto.cliente().pacoteDePersonal.updateMany({
      where: { id, situacao: 'ativo', restantes: { gt: 0 } },
      data: { restantes: { decrement: 1 } },
    });
    return count === 1;
  }

  async devolver(id: string): Promise<void> {
    await this.contexto
      .cliente()
      .pacoteDePersonal.update({ where: { id }, data: { restantes: { increment: 1 } } });
  }

  vigentes(hoje: DataCivil): Promise<Pacote[]> {
    return this.varios({
      situacao: { not: 'cancelado' },
      venceEm: { gte: paraColunaDeData(hoje) },
    });
  }

  doAluno(alunoId: string): Promise<Pacote[]> {
    return this.varios({ alunoId });
  }

  contarDoProfessor(professorId: string): Promise<number> {
    return this.contexto.cliente().pacoteDePersonal.count({ where: { professorId } });
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .pacoteDePersonal.deleteMany({ where: { alunoId } });
    return count;
  }

  private async um(where: Prisma.PacoteDePersonalWhereInput): Promise<Pacote | null> {
    const linha = await this.contexto.cliente().pacoteDePersonal.findFirst({ where });
    return linha && pacoteDaLinha(linha);
  }

  private async varios(where: Prisma.PacoteDePersonalWhereInput): Promise<Pacote[]> {
    const linhas = await this.contexto
      .cliente()
      .pacoteDePersonal.findMany({ where, orderBy: VENCE_PRIMEIRO });
    return linhas.map(pacoteDaLinha);
  }
}

type LinhaDaSessao = Prisma.SessaoDePersonalGetPayload<object>;

const sessaoDaLinha = (linha: LinhaDaSessao): Sessao => ({
  id: linha.id,
  alunoId: linha.alunoId,
  professorId: linha.professorId,
  pacoteId: linha.pacoteId,
  inicio: linha.inicio,
  fim: linha.fim,
  situacao: linha.situacao as SituacaoDaSessao,
  origem: linha.origem as OrigemDoAgendamento,
  checkInEm: linha.checkInEm,
  canceladaEm: linha.canceladaEm,
  canceladaPor: linha.canceladaPor as QuemCancelou | null,
  consumidaNoCancelamento: linha.consumidaNoCancelamento,
});

const NA_ORDEM: Prisma.SessaoDePersonalOrderByWithRelationInput[] = [
  { inicio: 'asc' },
  { id: 'asc' },
];

@Injectable()
export class RepositorioDeSessoesPrisma extends RepositorioDeSessoes {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async travarAgenda(professorId: string): Promise<void> {
    const chave = `saude:personal:${this.contexto.tenant().id}:${professorId}`;
    await this.contexto.cliente()
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
  }

  async travar(id: string): Promise<Sessao | null> {
    await this.contexto.cliente()
      .$queryRaw`SELECT id FROM sessao_de_personal WHERE id = ${id}::uuid FOR UPDATE`;
    return this.porId(id);
  }

  async porId(id: string): Promise<Sessao | null> {
    const linha = await this.contexto.cliente().sessaoDePersonal.findFirst({ where: { id } });
    return linha && sessaoDaLinha(linha);
  }

  async criar(sessao: NovaSessao): Promise<Sessao> {
    const { criadaEm, ...dados } = sessao;
    const linha = await this.contexto.cliente().sessaoDePersonal.create({
      data: { ...dados, criadoEm: criadaEm, tenantId: this.contexto.tenant().id },
    });
    return sessaoDaLinha(linha);
  }

  async atualizar(id: string, mudanca: MudancaDaSessao): Promise<Sessao> {
    const linha = await this.contexto
      .cliente()
      .sessaoDePersonal.update({ where: { id }, data: mudanca });
    return sessaoDaLinha(linha);
  }

  ocupado(professorId: string, intervalo: IntervaloNaAgenda): Promise<boolean> {
    return this.sobrepoe({ professorId }, intervalo);
  }

  alunoOcupado(alunoId: string, intervalo: IntervaloNaAgenda): Promise<boolean> {
    return this.sobrepoe({ alunoId }, intervalo);
  }

  private async sobrepoe(
    de: Prisma.SessaoDePersonalWhereInput,
    intervalo: IntervaloNaAgenda,
  ): Promise<boolean> {
    const total = await this.contexto.cliente().sessaoDePersonal.count({
      where: {
        ...de,
        situacao: { not: 'cancelada' },
        inicio: { lt: intervalo.fim },
        fim: { gt: intervalo.inicio },
        ...(intervalo.excetoId ? { id: { not: intervalo.excetoId } } : {}),
      },
    });
    return total > 0;
  }

  async proximas(agora: Date, limite?: number, alunoId?: string): Promise<Sessao[]> {
    const linhas = await this.contexto.cliente().sessaoDePersonal.findMany({
      where: {
        situacao: { in: [...SESSOES_EM_ABERTO] },
        fim: { gte: agora },
        ...(alunoId ? { alunoId } : {}),
      },
      orderBy: NA_ORDEM,
      ...(limite ? { take: limite } : {}),
    });
    return linhas.map(sessaoDaLinha);
  }

  contarEntre(de: Date, ate: Date): Promise<number> {
    return this.contexto.cliente().sessaoDePersonal.count({
      where: { situacao: { not: 'cancelada' }, inicio: { gte: de, lt: ate } },
    });
  }

  async doAluno(alunoId: string): Promise<Sessao[]> {
    const linhas = await this.contexto
      .cliente()
      .sessaoDePersonal.findMany({ where: { alunoId }, orderBy: NA_ORDEM });
    return linhas.map(sessaoDaLinha);
  }

  contarDoProfessor(professorId: string): Promise<number> {
    return this.contexto.cliente().sessaoDePersonal.count({ where: { professorId } });
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .sessaoDePersonal.deleteMany({ where: { alunoId } });
    return count;
  }
}

@Injectable()
export class ReceitaDePersonalPrisma extends ReceitaDePersonal {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async entre(de: Date, ate: Date): Promise<number> {
    const { _sum } = await this.contexto.cliente().pagamento.aggregate({
      where: { origem: 'personal', confirmadoEm: { gte: de, lt: ate } },
      _sum: { valorCentavos: true, estornadoCentavos: true },
    });
    return (_sum.valorCentavos ?? 0) - (_sum.estornadoCentavos ?? 0);
  }
}
