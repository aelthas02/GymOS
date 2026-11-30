import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import {
  type AlvoDoEnvio,
  type CamposDaPublicacao,
  type CamposDoDestinatario,
  type CamposDoEnvio,
  type ContagemDeDestinatarios,
  type ContatoDoMarketing,
  type DadosDoModelo,
  type Destinatario,
  type Envio,
  type Membro,
  type ModeloSalvo,
  type NovaPublicacao,
  type NovoEnvio,
  type OrigemDoEnvio,
  type Pagina,
  type Paginacao,
  RepositorioDeConfiguracaoDoMarketing,
  RepositorioDeContatosDoMarketing,
  RepositorioDeEnvios,
  RepositorioDeGrupos,
  RepositorioDeModelos,
  RepositorioDePublicacoes,
  type SituacaoDoDestinatario,
  type SituacaoDoEnvio,
  type TipoDeModelo,
} from '../application/portas';
import { CONTAGEM_VAZIA } from '../application/envios';
import { DadosDoMarketingInvalidosError } from '../domain/erros';
import type { DadosDoGrupo, Grupo, SituacaoDoMembro } from '../domain/grupo';
import type {
  CanalDePublicacao,
  EntregaDaPublicacao,
  ModeloDeArte,
  Publicacao,
  SituacaoDaPublicacao,
} from '../domain/publicacao';
import type { Publico } from '../domain/publico';
import {
  type CanalDeEnvio,
  CONFIGURACAO_PADRAO_DO_MARKETING,
  type ConfiguracaoDoMarketing,
} from '../domain/regras';

// Repositórios do Marketing, no cliente da transação do tenant (RLS).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (valor: unknown): Prisma.InputJsonValue => valor as Prisma.InputJsonValue;

/** Cursor da posição `(criadoEm, id)` numa lista do mais novo ao mais antigo. */
function antesDoCursor(cursor: string | undefined) {
  if (!cursor) {
    return {};
  }
  const [instante = '', id = ''] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const criadoEm = new Date(instante);
  if (Number.isNaN(criadoEm.getTime()) || !UUID.test(id)) {
    throw new DadosDoMarketingInvalidosError('Cursor inválido.');
  }
  return { OR: [{ criadoEm: { lt: criadoEm } }, { criadoEm, id: { lt: id } }] };
}

function paginar<L extends { id: string; criadoEm: Date }, T>(
  linhas: L[],
  limite: number,
  mapear: (linha: L) => T,
): Pagina<T> {
  const itens = linhas.slice(0, limite);
  const ultima = itens.at(-1);
  return {
    itens: itens.map(mapear),
    proximoCursor:
      linhas.length > limite && ultima
        ? Buffer.from(`${ultima.criadoEm.toISOString()}|${ultima.id}`).toString('base64url')
        : null,
  };
}

const publicacao = (linha: Prisma.PublicacaoDoMarketingGetPayload<object>): Publicacao => ({
  id: linha.id,
  modeloDeArte: linha.modeloDeArte as ModeloDeArte,
  titulo: linha.titulo,
  texto: linha.texto,
  legenda: linha.legenda,
  legendas: linha.legendas as Publicacao['legendas'],
  canais: linha.canais as CanalDePublicacao[],
  imagemChave: linha.imagemChave,
  usarIdentidade: linha.usarIdentidade,
  arteFeedChave: linha.arteFeedChave,
  arteStoriesChave: linha.arteStoriesChave,
  situacao: linha.situacao as SituacaoDaPublicacao,
  agendadaPara: linha.agendadaPara,
  publicadaEm: linha.publicadaEm,
  enviadaParaAprovacaoEm: linha.enviadaParaAprovacaoEm,
  aprovadaPor: linha.aprovadaPor,
  aprovadaEm: linha.aprovadaEm,
  entregas: linha.entregas as unknown as EntregaDaPublicacao[],
  criadaPor: linha.criadaPor,
  criadoEm: linha.criadoEm,
});

@Injectable()
export class RepositorioDePublicacoesPrisma extends RepositorioDePublicacoes {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async criar({ legendas, entregas, ...dados }: NovaPublicacao): Promise<Publicacao> {
    return publicacao(
      await this.contexto.cliente().publicacaoDoMarketing.create({
        data: {
          ...dados,
          legendas: json(legendas),
          entregas: json(entregas),
          tenantId: this.contexto.tenant().id,
        },
      }),
    );
  }

  async porId(id: string): Promise<Publicacao | null> {
    const linha = await this.contexto.cliente().publicacaoDoMarketing.findFirst({ where: { id } });
    return linha && publicacao(linha);
  }

  async travar(id: string): Promise<Publicacao | null> {
    await this.contexto.cliente()
      .$queryRaw`SELECT 1 FROM publicacao_do_marketing WHERE id = ${id}::uuid FOR UPDATE`;
    return this.porId(id);
  }

  async atualizar(
    id: string,
    { legendas, entregas, ...campos }: CamposDaPublicacao,
  ): Promise<Publicacao> {
    return publicacao(
      await this.contexto.cliente().publicacaoDoMarketing.update({
        where: { id },
        data: {
          ...campos,
          ...(legendas ? { legendas: json(legendas) } : {}),
          ...(entregas ? { entregas: json(entregas) } : {}),
        },
      }),
    );
  }

  async excluir(id: string): Promise<void> {
    await this.contexto.cliente().publicacaoDoMarketing.delete({ where: { id } });
  }

  async listar(
    filtro: { situacao?: SituacaoDaPublicacao },
    paginacao: Paginacao,
  ): Promise<Pagina<Publicacao>> {
    const linhas = await this.contexto.cliente().publicacaoDoMarketing.findMany({
      where: {
        ...(filtro.situacao ? { situacao: filtro.situacao } : {}),
        ...antesDoCursor(paginacao.cursor),
      },
      orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      take: paginacao.limite + 1,
    });
    return paginar(linhas, paginacao.limite, publicacao);
  }

  async aSair(ate: Date): Promise<string[]> {
    const linhas = await this.contexto.cliente().publicacaoDoMarketing.findMany({
      where: { situacao: 'agendada', agendadaPara: { lte: ate } },
      orderBy: [{ agendadaPara: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    return linhas.map((linha) => linha.id);
  }

  async publicadasEntre(de: Date, ate: Date): Promise<Publicacao[]> {
    const linhas = await this.contexto.cliente().publicacaoDoMarketing.findMany({
      where: { situacao: 'publicada', publicadaEm: { gte: de, lt: ate } },
      orderBy: [{ publicadaEm: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(publicacao);
  }

  async daAgenda(de: Date, ate: Date): Promise<Publicacao[]> {
    const noIntervalo = { gte: de, lt: ate };
    const linhas = await this.contexto.cliente().publicacaoDoMarketing.findMany({
      where: {
        OR: [
          { situacao: 'publicada', publicadaEm: noIntervalo },
          { situacao: { in: ['agendada', 'aguardando_aprovacao'] }, agendadaPara: noIntervalo },
        ],
      },
    });
    return linhas.map(publicacao);
  }
}

const modelo = (linha: Prisma.ModeloDeMensagemGetPayload<object>): ModeloSalvo => ({
  id: linha.id,
  nome: linha.nome,
  tipo: linha.tipo as TipoDeModelo,
  texto: linha.texto,
  publico: linha.publico as unknown as Publico,
  usos: linha.usos,
});

@Injectable()
export class RepositorioDeModelosPrisma extends RepositorioDeModelos {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async listar(): Promise<ModeloSalvo[]> {
    const linhas = await this.contexto
      .cliente()
      .modeloDeMensagem.findMany({ orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }] });
    return linhas.map(modelo);
  }

  async porId(id: string): Promise<ModeloSalvo | null> {
    const linha = await this.contexto.cliente().modeloDeMensagem.findFirst({ where: { id } });
    return linha && modelo(linha);
  }

  async porNome(nome: string): Promise<ModeloSalvo | null> {
    const linha = await this.contexto
      .cliente()
      .modeloDeMensagem.findFirst({ where: { nome: { equals: nome, mode: 'insensitive' } } });
    return linha && modelo(linha);
  }

  async criar({ publico, ...dados }: DadosDoModelo, quando: Date, usos = 0): Promise<ModeloSalvo> {
    return modelo(
      await this.contexto.cliente().modeloDeMensagem.create({
        data: {
          ...dados,
          publico: json(publico),
          usos,
          criadoEm: quando,
          tenantId: this.contexto.tenant().id,
        },
      }),
    );
  }

  async atualizar(id: string, { publico, ...dados }: DadosDoModelo): Promise<ModeloSalvo> {
    return modelo(
      await this.contexto
        .cliente()
        .modeloDeMensagem.update({ where: { id }, data: { ...dados, publico: json(publico) } }),
    );
  }

  async excluir(id: string): Promise<void> {
    await this.contexto.cliente().modeloDeMensagem.delete({ where: { id } });
  }

  async contarUso(id: string): Promise<void> {
    await this.contexto
      .cliente()
      .modeloDeMensagem.update({ where: { id }, data: { usos: { increment: 1 } } });
  }
}

const envio = (linha: Prisma.EnvioDeMarketingGetPayload<object>): Envio => ({
  id: linha.id,
  nome: linha.nome,
  origem: linha.origem as OrigemDoEnvio,
  modeloId: linha.modeloId,
  grupoId: linha.grupoId,
  alvo: linha.alvo as unknown as AlvoDoEnvio,
  texto: linha.texto,
  canal: linha.canal as CanalDeEnvio,
  situacao: linha.situacao as SituacaoDoEnvio,
  agendadoPara: linha.agendadoPara,
  preparadoEm: linha.preparadoEm,
  concluidoEm: linha.concluidoEm,
  semConsentimento: linha.semConsentimento,
  criadoPor: linha.criadoPor,
  criadoEm: linha.criadoEm,
});

const destinatario = (linha: Prisma.DestinatarioDeEnvioGetPayload<object>): Destinatario => ({
  id: linha.id,
  envioId: linha.envioId,
  alunoId: linha.alunoId,
  situacao: linha.situacao as SituacaoDoDestinatario,
  motivo: linha.motivo,
  mensagemId: linha.mensagemId,
  enviadaEm: linha.enviadaEm,
});

@Injectable()
export class RepositorioDeEnviosPrisma extends RepositorioDeEnvios {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async criar({ alvo, ...dados }: NovoEnvio): Promise<Envio> {
    return envio(
      await this.contexto.cliente().envioDeMarketing.create({
        data: { ...dados, alvo: json(alvo), tenantId: this.contexto.tenant().id },
      }),
    );
  }

  async porId(id: string): Promise<Envio | null> {
    const linha = await this.contexto.cliente().envioDeMarketing.findFirst({ where: { id } });
    return linha && envio(linha);
  }

  async travar(id: string): Promise<Envio | null> {
    await this.contexto.cliente()
      .$queryRaw`SELECT 1 FROM envio_de_marketing WHERE id = ${id}::uuid FOR UPDATE`;
    return this.porId(id);
  }

  async atualizar(id: string, campos: CamposDoEnvio): Promise<Envio> {
    return envio(
      await this.contexto.cliente().envioDeMarketing.update({ where: { id }, data: campos }),
    );
  }

  async listar(paginacao: Paginacao): Promise<Pagina<Envio>> {
    const linhas = await this.contexto.cliente().envioDeMarketing.findMany({
      where: antesDoCursor(paginacao.cursor),
      orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      take: paginacao.limite + 1,
    });
    return paginar(linhas, paginacao.limite, envio);
  }

  async prontos(ate: Date): Promise<string[]> {
    const linhas = await this.contexto.cliente().envioDeMarketing.findMany({
      where: { situacao: { in: ['agendado', 'enviando'] }, agendadoPara: { lte: ate } },
      orderBy: [{ agendadoPara: 'asc' }, { criadoEm: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    return linhas.map((linha) => linha.id);
  }

  async daAgenda(de: Date, ate: Date): Promise<Envio[]> {
    const linhas = await this.contexto.cliente().envioDeMarketing.findMany({
      where: { situacao: { not: 'cancelado' }, agendadoPara: { gte: de, lt: ate } },
    });
    return linhas.map(envio);
  }

  async adicionarDestinatarios(envioId: string, alunoIds: readonly string[]): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    await this.contexto.cliente().destinatarioDeEnvio.createMany({
      data: alunoIds.map((alunoId) => ({ tenantId, envioId, alunoId, situacao: 'pendente' })),
      skipDuplicates: true,
    });
  }

  async pendentes(envioId: string): Promise<string[]> {
    const linhas = await this.contexto.cliente().destinatarioDeEnvio.findMany({
      where: { envioId, situacao: 'pendente' },
      orderBy: [{ alunoId: 'asc' }],
      select: { id: true },
    });
    return linhas.map((linha) => linha.id);
  }

  async travarDestinatario(id: string): Promise<Destinatario | null> {
    await this.contexto.cliente()
      .$queryRaw`SELECT 1 FROM destinatario_de_envio WHERE id = ${id}::uuid FOR UPDATE`;
    const linha = await this.contexto.cliente().destinatarioDeEnvio.findFirst({ where: { id } });
    return linha && destinatario(linha);
  }

  async atualizarDestinatario(id: string, campos: CamposDoDestinatario): Promise<void> {
    await this.contexto.cliente().destinatarioDeEnvio.update({ where: { id }, data: campos });
  }

  async cancelarPendentes(envioId: string): Promise<void> {
    await this.contexto.cliente().destinatarioDeEnvio.updateMany({
      where: { envioId, situacao: 'pendente' },
      data: { situacao: 'cancelada' },
    });
  }

  async contagens(envioIds: readonly string[]): Promise<Map<string, ContagemDeDestinatarios>> {
    const grupos = await this.contexto.cliente().destinatarioDeEnvio.groupBy({
      by: ['envioId', 'situacao'],
      where: { envioId: { in: [...envioIds] } },
      _count: { _all: true },
    });
    const contagens = new Map<string, ContagemDeDestinatarios>();
    for (const grupo of grupos) {
      const contagem = contagens.get(grupo.envioId) ?? { ...CONTAGEM_VAZIA };
      contagem[grupo.situacao as SituacaoDoDestinatario] = grupo._count._all;
      contagens.set(grupo.envioId, contagem);
    }
    return contagens;
  }

  async travarAluno(alunoId: string): Promise<void> {
    const chave = `marketing:${this.contexto.tenant().id}:${alunoId}`;
    await this.contexto.cliente()
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
  }

  async enviadasPorAluno(
    alunoIds: readonly string[],
    de: Date,
    ate: Date,
  ): Promise<Map<string, number>> {
    const grupos = await this.contexto.cliente().destinatarioDeEnvio.groupBy({
      by: ['alunoId'],
      where: {
        alunoId: { in: [...alunoIds] },
        situacao: 'enviada',
        enviadaEm: { gte: de, lt: ate },
      },
      _count: { _all: true },
    });
    return new Map(grupos.map((grupo) => [grupo.alunoId, grupo._count._all]));
  }

  async enviadasEntre(canal: CanalDeEnvio, de: Date, ate: Date): Promise<(string | null)[]> {
    const linhas = await this.contexto.cliente().$queryRaw<{ mensagem_id: string | null }[]>`
      SELECT d.mensagem_id
        FROM destinatario_de_envio d
        JOIN envio_de_marketing e ON e.id = d.envio_id
       WHERE e.canal = ${canal} AND d.situacao = 'enviada'
         AND d.enviada_em >= ${de} AND d.enviada_em < ${ate}`;
    return linhas.map((linha) => linha.mensagem_id);
  }

  async doAluno(alunoId: string): Promise<Destinatario[]> {
    const linhas = await this.contexto.cliente().destinatarioDeEnvio.findMany({
      where: { alunoId },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(destinatario);
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .destinatarioDeEnvio.deleteMany({ where: { alunoId } });
    return count;
  }
}

const grupo = (linha: Prisma.GrupoDeMarketingGetPayload<object>): Grupo => ({
  id: linha.id,
  nome: linha.nome,
  tipo: linha.tipo as Grupo['tipo'],
  origem: linha.origem as Grupo['origem'],
  origemId: linha.origemId,
  convidarNovos: linha.convidarNovos,
  soAdministradores: linha.soAdministradores,
  ultimaMensagemEm: linha.ultimaMensagemEm,
  sincronizadoEm: linha.sincronizadoEm,
  criadoEm: linha.criadoEm,
});

@Injectable()
export class RepositorioDeGruposPrisma extends RepositorioDeGrupos {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async listar(): Promise<Grupo[]> {
    const linhas = await this.contexto.cliente().grupoDeMarketing.findMany({
      where: { excluidoEm: null },
      orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
    });
    return linhas.map(grupo);
  }

  async porId(id: string): Promise<Grupo | null> {
    const linha = await this.contexto
      .cliente()
      .grupoDeMarketing.findFirst({ where: { id, excluidoEm: null } });
    return linha && grupo(linha);
  }

  async porNome(nome: string): Promise<Grupo | null> {
    const linha = await this.contexto.cliente().grupoDeMarketing.findFirst({
      where: { nome: { equals: nome, mode: 'insensitive' }, excluidoEm: null },
    });
    return linha && grupo(linha);
  }

  async travar(id: string): Promise<Grupo | null> {
    await this.contexto.cliente()
      .$queryRaw`SELECT 1 FROM grupo_de_marketing WHERE id = ${id}::uuid FOR UPDATE`;
    return this.porId(id);
  }

  async criar(dados: DadosDoGrupo, quando: Date): Promise<Grupo> {
    return grupo(
      await this.contexto.cliente().grupoDeMarketing.create({
        data: { ...dados, criadoEm: quando, tenantId: this.contexto.tenant().id },
      }),
    );
  }

  async atualizar(
    id: string,
    campos: Partial<DadosDoGrupo> & { ultimaMensagemEm?: Date; sincronizadoEm?: Date },
  ): Promise<Grupo> {
    return grupo(
      await this.contexto.cliente().grupoDeMarketing.update({ where: { id }, data: campos }),
    );
  }

  async excluir(id: string, quando: Date): Promise<void> {
    await this.contexto
      .cliente()
      .grupoDeMarketing.update({ where: { id }, data: { excluidoEm: quando } });
  }

  async membros(grupoId: string): Promise<Membro[]> {
    const linhas = await this.contexto.cliente().membroDeGrupo.findMany({
      where: { grupoId },
      orderBy: [{ adicionadoEm: 'asc' }, { alunoId: 'asc' }],
    });
    return linhas.map((linha) => ({
      alunoId: linha.alunoId,
      situacao: linha.situacao as SituacaoDoMembro,
      adicionadoEm: linha.adicionadoEm,
    }));
  }

  async contarMembros(): Promise<Map<string, number>> {
    const grupos = await this.contexto.cliente().membroDeGrupo.groupBy({
      by: ['grupoId'],
      where: { situacao: { not: 'removido' } },
      _count: { _all: true },
    });
    return new Map(grupos.map((linha) => [linha.grupoId, linha._count._all]));
  }

  async definirMembros(
    grupoId: string,
    alunoIds: readonly string[],
    situacao: SituacaoDoMembro,
    quando: Date,
  ): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    const cliente = this.contexto.cliente();
    await cliente.membroDeGrupo.createMany({
      data: alunoIds.map((alunoId) => ({
        tenantId,
        grupoId,
        alunoId,
        situacao,
        adicionadoEm: quando,
      })),
      skipDuplicates: true,
    });
    await cliente.membroDeGrupo.updateMany({
      where: { grupoId, alunoId: { in: [...alunoIds] } },
      data: { situacao, adicionadoEm: quando },
    });
  }

  async doAluno(alunoId: string): Promise<(Membro & { grupo: string })[]> {
    const linhas = await this.contexto.cliente().membroDeGrupo.findMany({ where: { alunoId } });
    const nomes = new Map(
      (
        await this.contexto.cliente().grupoDeMarketing.findMany({
          where: { id: { in: linhas.map((linha) => linha.grupoId) } },
          select: { id: true, nome: true },
        })
      ).map((linha) => [linha.id, linha.nome]),
    );
    return linhas.map((linha) => ({
      alunoId,
      grupo: nomes.get(linha.grupoId) ?? '',
      situacao: linha.situacao as SituacaoDoMembro,
      adicionadoEm: linha.adicionadoEm,
    }));
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .membroDeGrupo.deleteMany({ where: { alunoId } });
    return count;
  }
}

@Injectable()
export class RepositorioDeContatosDoMarketingPrisma extends RepositorioDeContatosDoMarketing {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async registrar(contato: ContatoDoMarketing): Promise<void> {
    await this.contexto
      .cliente()
      .contatoDoMarketing.create({ data: { ...contato, tenantId: this.contexto.tenant().id } });
  }

  async dasPublicacoes(publicacaoIds: readonly string[]): Promise<ContatoDoMarketing[]> {
    const linhas = await this.contexto
      .cliente()
      .contatoDoMarketing.findMany({ where: { publicacaoId: { in: [...publicacaoIds] } } });
    return linhas.map((linha) => ({
      leadId: linha.leadId,
      publicacaoId: linha.publicacaoId,
      canal: linha.canal as CanalDePublicacao | null,
      registradoEm: linha.registradoEm,
    }));
  }
}

@Injectable()
export class RepositorioDeConfiguracaoDoMarketingPrisma extends RepositorioDeConfiguracaoDoMarketing {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async obter(): Promise<ConfiguracaoDoMarketing> {
    const linha = await this.contexto.cliente().configuracaoDoMarketing.findFirst();
    const padrao = CONFIGURACAO_PADRAO_DO_MARKETING;
    return {
      regras: {
        ...padrao.regras,
        ...(linha?.regras as unknown as Partial<ConfiguracaoDoMarketing['regras']> | undefined),
      },
      identidade: {
        ...padrao.identidade,
        ...(linha?.identidade as unknown as
          Partial<ConfiguracaoDoMarketing['identidade']> | undefined),
      },
    };
  }

  async salvar(config: ConfiguracaoDoMarketing): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    const dados = { regras: json(config.regras), identidade: json(config.identidade) };
    await this.contexto.cliente().configuracaoDoMarketing.upsert({
      where: { tenantId },
      create: { tenantId, ...dados },
      update: dados,
    });
  }
}
