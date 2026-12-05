import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import {
  CifraDeCampos,
  definirCamposProtegidos,
  RegistroDeAcessoSensivel,
} from '../../platform/application/protecao-de-dados';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import {
  type Consulta,
  type MudancaDaConsulta,
  type NovaConsulta,
  type NovoPlano,
  type ObjetivoECalorias,
  type OrigemDoAgendamento,
  type PlanoAlimentar,
  type QuemCancelou,
  ReceitaDeNutricao,
  RepositorioDeConsultas,
  RepositorioDePlanosAlimentares,
  type ResumoDoPlano,
} from '../application/portas-da-nutricao';
import {
  SITUACOES_EM_ABERTO,
  type SituacaoDaConsulta,
  type TipoDeConsulta,
} from '../domain/consulta';
import type { SituacaoDoPlano } from '../domain/plano-alimentar';

// Repositórios da nutrição: usam o cliente da transação do tenant (RLS). Objetivo, calorias e
// orientações do plano são dado de saúde (T13c): cifrados, e cada leitura grava o log de acesso.

type LinhaDaConsulta = Prisma.ConsultaDeNutricaoGetPayload<object>;

const consultaDaLinha = (linha: LinhaDaConsulta): Consulta => ({
  id: linha.id,
  alunoId: linha.alunoId,
  profissionalId: linha.profissionalId,
  tipo: linha.tipo as TipoDeConsulta,
  situacao: linha.situacao as SituacaoDaConsulta,
  inicio: linha.inicio,
  fim: linha.fim,
  origem: linha.origem as OrigemDoAgendamento,
  checkInEm: linha.checkInEm,
  canceladaEm: linha.canceladaEm,
  canceladaPor: linha.canceladaPor as QuemCancelou | null,
  faltaNoCancelamento: linha.faltaNoCancelamento,
  pagamentoId: linha.pagamentoId,
  sala: linha.sala,
});

const EM_ABERTO: Prisma.StringFilter = { in: [...SITUACOES_EM_ABERTO] };
const NA_ORDEM: Prisma.ConsultaDeNutricaoOrderByWithRelationInput[] = [
  { inicio: 'asc' },
  { id: 'asc' },
];

@Injectable()
export class RepositorioDeConsultasPrisma extends RepositorioDeConsultas {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async travarAgenda(profissionalId: string): Promise<void> {
    const chave = `saude:agenda:${this.contexto.tenant().id}:${profissionalId}`;
    await this.contexto.cliente()
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
  }

  async travar(id: string): Promise<Consulta | null> {
    // Em READ COMMITTED, a leitura depois da trava vê o que a outra transação confirmou.
    await this.contexto.cliente()
      .$queryRaw`SELECT id FROM consulta_de_nutricao WHERE id = ${id}::uuid FOR UPDATE`;
    return this.porId(id);
  }

  async porId(id: string): Promise<Consulta | null> {
    const linha = await this.contexto.cliente().consultaDeNutricao.findFirst({ where: { id } });
    return linha && consultaDaLinha(linha);
  }

  async criar(consulta: NovaConsulta): Promise<Consulta> {
    const { criadaEm, ...dados } = consulta;
    const linha = await this.contexto.cliente().consultaDeNutricao.create({
      data: { ...dados, criadoEm: criadaEm, tenantId: this.contexto.tenant().id },
    });
    return consultaDaLinha(linha);
  }

  async atualizar(id: string, mudanca: MudancaDaConsulta): Promise<Consulta> {
    const linha = await this.contexto
      .cliente()
      .consultaDeNutricao.update({ where: { id }, data: mudanca });
    return consultaDaLinha(linha);
  }

  async ocupado(
    profissionalId: string,
    intervalo: { inicio: Date; fim: Date },
    excetoId?: string,
  ): Promise<boolean> {
    const total = await this.contexto.cliente().consultaDeNutricao.count({
      where: {
        profissionalId,
        situacao: { not: 'cancelada' },
        inicio: { lt: intervalo.fim },
        fim: { gt: intervalo.inicio },
        ...(excetoId ? { id: { not: excetoId } } : {}),
      },
    });
    return total > 0;
  }

  async entre(de: Date, ate: Date, profissionalId?: string): Promise<Consulta[]> {
    const linhas = await this.contexto.cliente().consultaDeNutricao.findMany({
      where: { inicio: { gte: de, lt: ate }, ...(profissionalId ? { profissionalId } : {}) },
      orderBy: NA_ORDEM,
    });
    return linhas.map(consultaDaLinha);
  }

  async proximas(agora: Date, limite: number, alunoId?: string): Promise<Consulta[]> {
    const linhas = await this.contexto.cliente().consultaDeNutricao.findMany({
      where: { situacao: EM_ABERTO, fim: { gte: agora }, ...(alunoId ? { alunoId } : {}) },
      orderBy: NA_ORDEM,
      take: limite,
    });
    return linhas.map(consultaDaLinha);
  }

  async temRealizada(alunoId: string): Promise<boolean> {
    const total = await this.contexto
      .cliente()
      .consultaDeNutricao.count({ where: { alunoId, situacao: 'realizada' } });
    return total > 0;
  }

  async ultimasRealizadas(): Promise<Map<string, Date>> {
    const grupos = await this.contexto.cliente().consultaDeNutricao.groupBy({
      by: ['alunoId'],
      where: { situacao: 'realizada' },
      _max: { inicio: true },
    });
    return new Map(
      grupos.flatMap((grupo) =>
        grupo._max.inicio ? [[grupo.alunoId, grupo._max.inicio] as const] : [],
      ),
    );
  }

  async alunosComConsultaMarcada(agora: Date): Promise<Set<string>> {
    const linhas = await this.contexto.cliente().consultaDeNutricao.findMany({
      where: { situacao: EM_ABERTO, fim: { gte: agora } },
      select: { alunoId: true },
      distinct: ['alunoId'],
    });
    return new Set(linhas.map((linha) => linha.alunoId));
  }

  async marcarFaltas(agora: Date): Promise<number> {
    const { count } = await this.contexto.cliente().consultaDeNutricao.updateMany({
      where: { situacao: EM_ABERTO, checkInEm: null, fim: { lt: agora } },
      data: { situacao: 'nao_compareceu' },
    });
    return count;
  }

  async doAluno(alunoId: string): Promise<Consulta[]> {
    const linhas = await this.contexto
      .cliente()
      .consultaDeNutricao.findMany({ where: { alunoId }, orderBy: NA_ORDEM });
    return linhas.map(consultaDaLinha);
  }

  contarDoProfissional(profissionalId: string): Promise<number> {
    return this.contexto.cliente().consultaDeNutricao.count({ where: { profissionalId } });
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .consultaDeNutricao.deleteMany({ where: { alunoId } });
    return count;
  }
}

export const CAMPOS_DO_PLANO = definirCamposProtegidos('plano_alimentar', {
  objetivo: { sensivel: true },
  kcal: { sensivel: true },
  orientacoes: { sensivel: true },
});

const SEM_DECIFRAR = {
  id: true,
  alunoId: true,
  profissionalId: true,
  situacao: true,
  criadoEm: true,
  enviadoEm: true,
} as const;

const resumido = (
  linha: Omit<ResumoDoPlano, 'situacao'> & { situacao: string },
): ResumoDoPlano => ({
  id: linha.id,
  alunoId: linha.alunoId,
  profissionalId: linha.profissionalId,
  situacao: linha.situacao as SituacaoDoPlano,
  criadoEm: linha.criadoEm,
  enviadoEm: linha.enviadoEm,
});

const MAIS_NOVO_PRIMEIRO: Prisma.PlanoAlimentarOrderByWithRelationInput[] = [
  { criadoEm: 'desc' },
  { id: 'asc' },
];

@Injectable()
export class RepositorioDePlanosAlimentaresPrisma extends RepositorioDePlanosAlimentares {
  constructor(
    private readonly contexto: ContextoDoTenant,
    private readonly cifra: CifraDeCampos,
    private readonly acessos: RegistroDeAcessoSensivel,
  ) {
    super();
  }

  async travarDoAluno(alunoId: string): Promise<void> {
    const chave = `saude:plano:${this.contexto.tenant().id}:${alunoId}`;
    await this.contexto.cliente()
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
  }

  async criar(plano: NovoPlano): Promise<ResumoDoPlano> {
    const protegidos = await this.cifra.proteger(CAMPOS_DO_PLANO, {
      objetivo: plano.objetivo,
      kcal: String(plano.kcal),
      orientacoes: plano.orientacoes,
    });
    const linha = await this.contexto.cliente().planoAlimentar.create({
      data: {
        ...protegidos,
        tenantId: this.contexto.tenant().id,
        alunoId: plano.alunoId,
        profissionalId: plano.profissionalId,
        situacao: plano.situacao,
        criadoEm: plano.criadoEm,
        enviadoEm: plano.enviadoEm,
        registradoPorId: plano.registradoPorId,
      },
      select: SEM_DECIFRAR,
    });
    return resumido(linha);
  }

  async resumo(id: string): Promise<ResumoDoPlano | null> {
    const linha = await this.contexto
      .cliente()
      .planoAlimentar.findFirst({ where: { id }, select: SEM_DECIFRAR });
    return linha && resumido(linha);
  }

  async atuais(): Promise<ResumoDoPlano[]> {
    const linhas = await this.contexto.cliente().planoAlimentar.findMany({
      where: { situacao: { not: 'arquivado' } },
      orderBy: MAIS_NOVO_PRIMEIRO,
      select: SEM_DECIFRAR,
    });
    return linhas.map(resumido);
  }

  async resumosDoAluno(alunoId: string): Promise<ResumoDoPlano[]> {
    const linhas = await this.contexto.cliente().planoAlimentar.findMany({
      where: { alunoId },
      orderBy: MAIS_NOVO_PRIMEIRO,
      select: SEM_DECIFRAR,
    });
    return linhas.map(resumido);
  }

  contarAtivos(): Promise<number> {
    return this.contexto.cliente().planoAlimentar.count({ where: { situacao: 'ativo' } });
  }

  async arquivarDoAluno(alunoId: string): Promise<void> {
    await this.contexto.cliente().planoAlimentar.updateMany({
      where: { alunoId, situacao: { not: 'arquivado' } },
      data: { situacao: 'arquivado' },
    });
  }

  async atualizar(
    id: string,
    mudanca: { situacao?: SituacaoDoPlano; enviadoEm?: Date },
  ): Promise<ResumoDoPlano> {
    const linha = await this.contexto
      .cliente()
      .planoAlimentar.update({ where: { id }, data: mudanca, select: SEM_DECIFRAR });
    return resumido(linha);
  }

  async abrir(id: string, quem: string): Promise<PlanoAlimentar | null> {
    const linha = await this.contexto.cliente().planoAlimentar.findFirst({ where: { id } });
    if (!linha) {
      return null;
    }
    const aberto = await this.cifra.revelar(CAMPOS_DO_PLANO, linha, {
      titularId: linha.alunoId,
      quem,
    });
    return {
      ...resumido(linha),
      objetivo: String(aberto.objetivo),
      kcal: Number(aberto.kcal),
      orientacoes: aberto.orientacoes,
    };
  }

  async objetivoECaloriasDaLista(
    ids: readonly string[],
    quem: string,
  ): Promise<Map<string, ObjetivoECalorias>> {
    const linhas = await this.contexto.cliente().planoAlimentar.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, alunoId: true, objetivo: true, kcal: true },
    });
    const conteudo = new Map<string, ObjetivoECalorias>();
    const leituras: Array<{ titularId: string; campos: string[] }> = [];
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const linha of linhas) {
      const objetivo = await this.cifra.decifrar('plano_alimentar.objetivo', linha.objetivo);
      const kcal = await this.cifra.decifrar('plano_alimentar.kcal', linha.kcal);
      conteudo.set(linha.id, { objetivo, kcal: Number(kcal) });
      leituras.push({
        titularId: linha.alunoId,
        campos: ['plano_alimentar.objetivo', 'plano_alimentar.kcal'],
      });
    }
    await this.acessos.registrarEmLote(quem, leituras);
    return conteudo;
  }

  contarDoProfissional(profissionalId: string): Promise<number> {
    return this.contexto.cliente().planoAlimentar.count({ where: { profissionalId } });
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .planoAlimentar.deleteMany({ where: { alunoId } });
    return count;
  }
}

@Injectable()
export class ReceitaDeNutricaoPrisma extends ReceitaDeNutricao {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async entre(de: Date, ate: Date): Promise<number> {
    const { _sum } = await this.contexto.cliente().pagamento.aggregate({
      where: { origem: 'nutricao', confirmadoEm: { gte: de, lt: ate } },
      _sum: { valorCentavos: true, estornadoCentavos: true },
    });
    return (_sum.valorCentavos ?? 0) - (_sum.estornadoCentavos ?? 0);
  }
}
