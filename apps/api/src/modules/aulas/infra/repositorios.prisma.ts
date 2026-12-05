import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../../generated/prisma/client';
import { daColunaDeData, paraColunaDeData } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import {
  type CamposDaOcorrencia,
  type CamposDaReserva,
  type ChaveDaOcorrencia,
  type NovaAula,
  type NovaReserva,
  type Ocorrencia,
  type Penalidade,
  RepositorioDeAulas,
  RepositorioDeConfiguracaoDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDePenalidades,
  RepositorioDeReservas,
  type Reserva,
  type ReservaComOcorrencia,
} from '../application/portas';
import type { Aula, CorDeAula, DadosDaAula, ModalidadeDeAula } from '../domain/aula';
import { CONFIGURACAO_PADRAO_DAS_AULAS, type ConfiguracaoDeAulas } from '../domain/configuracao';

// Repositórios das aulas, no cliente da transação do tenant (RLS).

type LinhaDaAula = Prisma.AulaGetPayload<object>;
type LinhaDaOcorrencia = Prisma.OcorrenciaDeAulaGetPayload<object>;
type LinhaDaReserva = Prisma.ReservaDeAulaGetPayload<object>;

/** A linha sem o tenant, que não sai do repositório. */
function semTenant<T extends { tenantId: string }>(linha: T): Omit<T, 'tenantId'> {
  const copia: Omit<T, 'tenantId'> & { tenantId?: string } = { ...linha };
  delete copia.tenantId;
  return copia;
}

const paraAula = (linha: LinhaDaAula): Aula => ({
  ...semTenant(linha),
  modalidade: linha.modalidade as ModalidadeDeAula,
  cor: linha.cor as CorDeAula,
});

const paraOcorrencia = (linha: LinhaDaOcorrencia): Ocorrencia => ({
  id: linha.id,
  aulaId: linha.aulaId,
  data: daColunaDeData(linha.data),
  inicio: linha.inicio,
  professorSubstitutoId: linha.professorSubstitutoId,
  semProfessor: linha.semProfessor,
  presencaFechadaEm: linha.presencaFechadaEm,
});

const paraReserva = (linha: LinhaDaReserva): Reserva => semTenant(linha) as Reserva;

const campos = (dados: DadosDaAula) => ({
  nome: dados.nome,
  modalidade: dados.modalidade,
  professorId: dados.professorId,
  dias: dados.dias,
  horario: dados.horario,
  duracaoMinutos: dados.duracaoMinutos,
  vagas: dados.vagas,
  exigirReserva: dados.exigirReserva,
  listaDeEspera: dados.listaDeEspera,
  notificar: dados.notificar,
  notificarMinutosAntes: dados.notificarMinutosAntes,
});

@Injectable()
export class RepositorioDeAulasPrisma extends RepositorioDeAulas {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async todas(): Promise<Aula[]> {
    const linhas = await this.contexto
      .cliente()
      .aula.findMany({ orderBy: [{ horario: 'asc' }, { nome: 'asc' }, { id: 'asc' }] });
    return linhas.map(paraAula);
  }

  async porId(id: string): Promise<Aula | null> {
    const linha = await this.contexto.cliente().aula.findFirst({ where: { id } });
    return linha ? paraAula(linha) : null;
  }

  async porNome(nome: string): Promise<Aula | null> {
    const linha = await this.contexto
      .cliente()
      .aula.findFirst({ where: { nome, excluidaEm: null } });
    return linha ? paraAula(linha) : null;
  }

  async criar({ cor, criadoEm, descricao, ...dados }: NovaAula): Promise<Aula> {
    return paraAula(
      await this.contexto.cliente().aula.create({
        data: {
          ...campos(dados),
          cor,
          criadoEm,
          descricao: descricao ?? null,
          tenantId: this.contexto.tenant().id,
        },
      }),
    );
  }

  async atualizar(id: string, dados: DadosDaAula): Promise<Aula> {
    return paraAula(
      await this.contexto.cliente().aula.update({ where: { id }, data: campos(dados) }),
    );
  }

  async excluir(id: string, quando: Date): Promise<void> {
    await this.contexto.cliente().aula.updateMany({ where: { id }, data: { excluidaEm: quando } });
  }

  contarDoProfessor(professorId: string): Promise<number> {
    return this.contexto.cliente().aula.count({ where: { professorId, excluidaEm: null } });
  }
}

@Injectable()
export class RepositorioDeOcorrenciasPrisma extends RepositorioDeOcorrencias {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async travar(chave: ChaveDaOcorrencia): Promise<Ocorrencia> {
    // Quem chega junto espera aqui: o INSERT concorrente do mesmo dia aguarda o commit do outro, e o
    // FOR UPDATE enfileira os demais. Em READ COMMITTED, as leituras seguintes veem o que confirmou.
    await this.materializar([chave]);
    const data = paraColunaDeData(chave.data);
    const travadas = await this.contexto.cliente().$queryRaw<Array<{ id: string }>>`
      SELECT id FROM ocorrencia_de_aula
      WHERE aula_id = ${chave.aulaId}::uuid AND data = ${data}::date
      FOR UPDATE`;
    const id = travadas[0]?.id;
    const ocorrencia = id ? await this.porId(id) : null;
    if (!ocorrencia) {
      throw new Error(`Ocorrência da aula ${chave.aulaId} em ${chave.data} não foi criada.`);
    }
    return ocorrencia;
  }

  async porId(id: string): Promise<Ocorrencia | null> {
    const linha = await this.contexto.cliente().ocorrenciaDeAula.findFirst({ where: { id } });
    return linha ? paraOcorrencia(linha) : null;
  }

  async obter(aulaId: string, data: DataCivil): Promise<Ocorrencia | null> {
    const linha = await this.contexto
      .cliente()
      .ocorrenciaDeAula.findFirst({ where: { aulaId, data: paraColunaDeData(data) } });
    return linha ? paraOcorrencia(linha) : null;
  }

  async doPeriodo(de: DataCivil, ate: DataCivil): Promise<Ocorrencia[]> {
    const linhas = await this.contexto.cliente().ocorrenciaDeAula.findMany({
      where: { data: { gte: paraColunaDeData(de), lte: paraColunaDeData(ate) } },
      orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(paraOcorrencia);
  }

  async futurasDaAula(aulaId: string, agora: Date): Promise<Ocorrencia[]> {
    const linhas = await this.contexto.cliente().ocorrenciaDeAula.findMany({
      where: { aulaId, inicio: { gt: agora } },
      orderBy: [{ data: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(paraOcorrencia);
  }

  async materializar(chaves: readonly ChaveDaOcorrencia[]): Promise<void> {
    if (chaves.length === 0) {
      return;
    }
    const tenantId = this.contexto.tenant().id;
    await this.contexto.cliente().ocorrenciaDeAula.createMany({
      data: chaves.map(({ aulaId, data, inicio }) => ({
        tenantId,
        aulaId,
        data: paraColunaDeData(data),
        inicio,
      })),
      skipDuplicates: true,
    });
  }

  async aFechar(inicioAte: Date): Promise<Ocorrencia[]> {
    const linhas = await this.contexto.cliente().ocorrenciaDeAula.findMany({
      where: { presencaFechadaEm: null, inicio: { lte: inicioAte } },
      orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
      take: 200,
    });
    return linhas.map(paraOcorrencia);
  }

  async atualizar(id: string, dados: CamposDaOcorrencia): Promise<void> {
    await this.contexto.cliente().ocorrenciaDeAula.updateMany({ where: { id }, data: dados });
  }

  contarComoSubstituto(professorId: string, apartirDe: Date): Promise<number> {
    return this.contexto.cliente().ocorrenciaDeAula.count({
      where: { professorSubstitutoId: professorId, inicio: { gte: apartirDe } },
    });
  }
}

const ordemDeChegada: Prisma.ReservaDeAulaOrderByWithRelationInput[] = [
  { entrouEm: 'asc' },
  { id: 'asc' },
];

@Injectable()
export class RepositorioDeReservasPrisma extends RepositorioDeReservas {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async porId(id: string): Promise<Reserva | null> {
    const linha = await this.contexto.cliente().reservaDeAula.findFirst({ where: { id } });
    return linha ? paraReserva(linha) : null;
  }

  daOcorrencia(ocorrenciaId: string): Promise<Reserva[]> {
    return this.listar({ ocorrenciaId });
  }

  dasOcorrencias(ocorrenciaIds: readonly string[]): Promise<Reserva[]> {
    return ocorrenciaIds.length === 0
      ? Promise.resolve([])
      : this.listar({ ocorrenciaId: { in: [...ocorrenciaIds] } });
  }

  async doAluno(alunoId: string): Promise<ReservaComOcorrencia[]> {
    return this.comOcorrencias(await this.listar({ alunoId }));
  }

  async doAlunoEntre(alunoId: string, de: Date, ate: Date): Promise<ReservaComOcorrencia[]> {
    const ocorrencias = await this.ocorrenciasEntre({ gte: de, lte: ate });
    return this.juntar(
      await this.listar({ alunoId, ocorrenciaId: { in: [...ocorrencias.keys()] } }),
      ocorrencias,
    );
  }

  async presencasEntre(de: Date, ate: Date): Promise<ReservaComOcorrencia[]> {
    const ocorrencias = await this.ocorrenciasEntre({ gte: de, lt: ate });
    return this.juntar(
      await this.listar({ situacao: 'presente', ocorrenciaId: { in: [...ocorrencias.keys()] } }),
      ocorrencias,
    );
  }

  async comConfirmacaoVencida(agora: Date): Promise<Ocorrencia[]> {
    const vencidas = await this.listar({
      situacao: 'aguardando_confirmacao',
      confirmarAte: { lte: agora },
    });
    const linhas = await this.contexto.cliente().ocorrenciaDeAula.findMany({
      where: { id: { in: [...new Set(vencidas.map((reserva) => reserva.ocorrenciaId))] } },
      orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(paraOcorrencia);
  }

  async criar(reserva: NovaReserva): Promise<Reserva> {
    return paraReserva(
      await this.contexto
        .cliente()
        .reservaDeAula.create({ data: { ...reserva, tenantId: this.contexto.tenant().id } }),
    );
  }

  async atualizar(id: string, dados: CamposDaReserva): Promise<Reserva> {
    return paraReserva(
      await this.contexto.cliente().reservaDeAula.update({ where: { id }, data: dados }),
    );
  }

  async faltasPendentes(alunoId: string): Promise<string[]> {
    const faltas = await this.listar({ alunoId, faltaEm: { not: null }, penalidadeId: null });
    return faltas.map((falta) => falta.id);
  }

  async atribuirPenalidade(ids: readonly string[], penalidadeId: string): Promise<void> {
    await this.contexto
      .cliente()
      .reservaDeAula.updateMany({ where: { id: { in: [...ids] } }, data: { penalidadeId } });
  }

  async liberarDaPenalidade(penalidadeId: string): Promise<void> {
    await this.contexto
      .cliente()
      .reservaDeAula.updateMany({ where: { penalidadeId }, data: { penalidadeId: null } });
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .reservaDeAula.deleteMany({ where: { alunoId } });
    return count;
  }

  private async listar(where: Prisma.ReservaDeAulaWhereInput): Promise<Reserva[]> {
    const linhas = await this.contexto
      .cliente()
      .reservaDeAula.findMany({ where, orderBy: ordemDeChegada });
    return linhas.map(paraReserva);
  }

  private async ocorrenciasEntre(
    inicio: Prisma.DateTimeFilter<'OcorrenciaDeAula'>,
  ): Promise<Map<string, Ocorrencia>> {
    const linhas = await this.contexto.cliente().ocorrenciaDeAula.findMany({ where: { inicio } });
    return new Map(linhas.map((linha) => [linha.id, paraOcorrencia(linha)]));
  }

  private async comOcorrencias(reservas: Reserva[]): Promise<ReservaComOcorrencia[]> {
    const linhas = await this.contexto.cliente().ocorrenciaDeAula.findMany({
      where: { id: { in: reservas.map((reserva) => reserva.ocorrenciaId) } },
    });
    return this.juntar(reservas, new Map(linhas.map((linha) => [linha.id, paraOcorrencia(linha)])));
  }

  private juntar(
    reservas: Reserva[],
    ocorrencias: ReadonlyMap<string, Ocorrencia>,
  ): ReservaComOcorrencia[] {
    return reservas.flatMap((reserva) => {
      const ocorrencia = ocorrencias.get(reserva.ocorrenciaId);
      return ocorrencia ? [{ ...reserva, ocorrencia }] : [];
    });
  }
}

const paraPenalidade = ({ id, alunoId, inicio, ate }: Penalidade): Penalidade => ({
  id,
  alunoId,
  inicio,
  ate,
});

@Injectable()
export class RepositorioDePenalidadesPrisma extends RepositorioDePenalidades {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async criar(penalidade: Omit<Penalidade, 'id'>): Promise<Penalidade> {
    return paraPenalidade(
      await this.contexto.cliente().penalidadeDeAula.create({
        data: { ...penalidade, id: randomUUID(), tenantId: this.contexto.tenant().id },
      }),
    );
  }

  async vigenteDoAluno(alunoId: string, agora: Date): Promise<Penalidade | null> {
    const linha = await this.contexto.cliente().penalidadeDeAula.findFirst({
      where: { alunoId, ate: { gt: agora } },
      orderBy: [{ ate: 'desc' }, { id: 'asc' }],
    });
    return linha ? paraPenalidade(linha) : null;
  }

  async doAluno(alunoId: string): Promise<Penalidade[]> {
    const linhas = await this.contexto
      .cliente()
      .penalidadeDeAula.findMany({ where: { alunoId }, orderBy: { inicio: 'asc' } });
    return linhas.map(paraPenalidade);
  }

  async excluir(id: string): Promise<void> {
    await this.contexto.cliente().penalidadeDeAula.deleteMany({ where: { id } });
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .penalidadeDeAula.deleteMany({ where: { alunoId } });
    return count;
  }
}

@Injectable()
export class RepositorioDeConfiguracaoDeAulasPrisma extends RepositorioDeConfiguracaoDeAulas {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async obter(): Promise<ConfiguracaoDeAulas> {
    const linha = await this.contexto.cliente().configuracaoDeAulas.findFirst();
    return {
      ...CONFIGURACAO_PADRAO_DAS_AULAS,
      ...((linha?.regras as Partial<ConfiguracaoDeAulas> | null) ?? {}),
    };
  }

  async salvar(config: ConfiguracaoDeAulas): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    const regras = { ...config } as Prisma.InputJsonObject;
    await this.contexto.cliente().configuracaoDeAulas.upsert({
      where: { tenantId },
      create: { tenantId, regras },
      update: { regras },
    });
  }

  async marcarResumoDoDia(dia: DataCivil): Promise<boolean> {
    const tenantId = this.contexto.tenant().id;
    const cliente = this.contexto.cliente();
    await cliente.configuracaoDeAulas.createMany({ data: [{ tenantId }], skipDuplicates: true });
    const data = paraColunaDeData(dia);
    const { count } = await cliente.configuracaoDeAulas.updateMany({
      where: { tenantId, OR: [{ resumoEnviadoEm: null }, { resumoEnviadoEm: { lt: data } }] },
      data: { resumoEnviadoEm: data },
    });
    return count === 1;
  }
}
