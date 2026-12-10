import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client';
import { daColunaDeData, paraColunaDeData } from '../../alunos/domain/datas';
import {
  CifraDeCampos,
  definirCamposProtegidos,
  RegistroDeAcessoSensivel,
} from '../../platform/application/protecao-de-dados';
import type { DataCivil } from '../../platform/domain/relogio';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import {
  type Avaliacao,
  type NovaAvaliacao,
  type PesoEGordura,
  RepositorioDeAvaliacoes,
  RepositorioDeConfiguracaoDaSaude,
  type ResumoDaAvaliacao,
} from '../application/portas';
import { CONFIGURACAO_PADRAO_DE_NUTRICAO, type ConfiguracaoDeNutricao } from '../domain/agenda';
import { CONFIGURACAO_PADRAO, type ConfiguracaoDeAvaliacoes } from '../domain/configuracao';
import { CONFIGURACAO_PADRAO_DE_PERSONAL, type ConfiguracaoDePersonal } from '../domain/personal';

// Repositórios da Saúde: usam o cliente da transação do tenant (RLS). Medidas e restrições são dado
// de saúde (T13c): cifradas (o número vai como texto), e abrir uma avaliação grava o log de acesso.

export const CAMPOS_DA_AVALIACAO = definirCamposProtegidos('avaliacao_fisica', {
  peso: { sensivel: true },
  altura: { sensivel: true },
  gordura: { sensivel: true },
  massaMagra: { sensivel: true },
  cintura: { sensivel: true },
  quadril: { sensivel: true },
  braco: { sensivel: true },
  restricoes: { sensivel: true },
});

const SEM_DECIFRAR = {
  id: true,
  alunoId: true,
  avaliadorId: true,
  data: true,
  mostrarNoApp: true,
  restricoes: true,
} as const;

interface LinhaResumida {
  id: string;
  alunoId: string;
  avaliadorId: string;
  data: Date;
  mostrarNoApp: boolean;
  /** Cifrado: só se olha se existe. */
  restricoes: string | null;
}

const resumida = (linha: LinhaResumida): ResumoDaAvaliacao => ({
  id: linha.id,
  alunoId: linha.alunoId,
  avaliadorId: linha.avaliadorId,
  data: daColunaDeData(linha.data),
  mostrarNoApp: linha.mostrarNoApp,
  temRestricoes: linha.restricoes !== null,
});

const MAIS_RECENTE_PRIMEIRO: Prisma.AvaliacaoFisicaOrderByWithRelationInput[] = [
  { data: 'desc' },
  { criadoEm: 'desc' },
  { id: 'asc' },
];

const comoTexto = (valor: number | null): string | null => (valor === null ? null : String(valor));
const comoNumero = (valor: string | null): number | null => (valor === null ? null : Number(valor));

@Injectable()
export class RepositorioDeAvaliacoesPrisma extends RepositorioDeAvaliacoes {
  constructor(
    private readonly contexto: ContextoDoTenant,
    private readonly cifra: CifraDeCampos,
    private readonly acessos: RegistroDeAcessoSensivel,
  ) {
    super();
  }

  async criar(avaliacao: NovaAvaliacao): Promise<ResumoDaAvaliacao> {
    const protegidos = await this.cifra.proteger(CAMPOS_DA_AVALIACAO, {
      peso: String(avaliacao.pesoDecimos),
      altura: String(avaliacao.alturaCm),
      gordura: comoTexto(avaliacao.gorduraDecimos),
      massaMagra: comoTexto(avaliacao.massaMagraDecimos),
      cintura: comoTexto(avaliacao.cinturaDecimos),
      quadril: comoTexto(avaliacao.quadrilDecimos),
      braco: comoTexto(avaliacao.bracoDecimos),
      restricoes: avaliacao.restricoes,
    });
    const linha = await this.contexto.cliente().avaliacaoFisica.create({
      data: {
        ...protegidos,
        tenantId: this.contexto.tenant().id,
        alunoId: avaliacao.alunoId,
        avaliadorId: avaliacao.avaliadorId,
        data: paraColunaDeData(avaliacao.data),
        mostrarNoApp: avaliacao.mostrarNoApp,
        registradaPorId: avaliacao.registradaPorId,
        tipo: avaliacao.tipo ?? null,
        criadoEm: avaliacao.criadaEm,
      },
      select: SEM_DECIFRAR,
    });
    return resumida(linha);
  }

  async resumo(id: string): Promise<ResumoDaAvaliacao | null> {
    const linha = await this.contexto
      .cliente()
      .avaliacaoFisica.findFirst({ where: { id }, select: SEM_DECIFRAR });
    return linha ? resumida(linha) : null;
  }

  async ultimasPorAluno(): Promise<ResumoDaAvaliacao[]> {
    const linhas = await this.contexto
      .cliente()
      .avaliacaoFisica.findMany({ orderBy: MAIS_RECENTE_PRIMEIRO, select: SEM_DECIFRAR });
    const vistos = new Set<string>();
    return linhas
      .filter((linha) => !vistos.has(linha.alunoId) && vistos.add(linha.alunoId))
      .map(resumida);
  }

  async resumosDoAluno(alunoId: string): Promise<ResumoDaAvaliacao[]> {
    const linhas = await this.contexto.cliente().avaliacaoFisica.findMany({
      where: { alunoId },
      orderBy: MAIS_RECENTE_PRIMEIRO,
      select: SEM_DECIFRAR,
    });
    return linhas.map(resumida);
  }

  contarEntre(de: DataCivil, ate: DataCivil): Promise<number> {
    return this.contexto.cliente().avaliacaoFisica.count({
      where: { data: { gte: paraColunaDeData(de), lte: paraColunaDeData(ate) } },
    });
  }

  async entre(de: DataCivil, ate: DataCivil): Promise<ResumoDaAvaliacao[]> {
    const linhas = await this.contexto.cliente().avaliacaoFisica.findMany({
      where: { data: { gte: paraColunaDeData(de), lte: paraColunaDeData(ate) } },
      orderBy: MAIS_RECENTE_PRIMEIRO,
      select: SEM_DECIFRAR,
    });
    return linhas.map(resumida);
  }

  async abrir(id: string, quem: string): Promise<Avaliacao | null> {
    const linha = await this.contexto.cliente().avaliacaoFisica.findFirst({ where: { id } });
    if (!linha) {
      return null;
    }
    const aberta = await this.cifra.revelar(CAMPOS_DA_AVALIACAO, linha, {
      titularId: linha.alunoId,
      quem,
    });
    return {
      ...resumida(linha),
      pesoDecimos: Number(aberta.peso),
      alturaCm: Number(aberta.altura),
      gorduraDecimos: comoNumero(aberta.gordura),
      massaMagraDecimos: comoNumero(aberta.massaMagra),
      cinturaDecimos: comoNumero(aberta.cintura),
      quadrilDecimos: comoNumero(aberta.quadril),
      bracoDecimos: comoNumero(aberta.braco),
      restricoes: aberta.restricoes,
      tipo: linha.tipo,
    };
  }

  async pesoEGorduraDaLista(
    ids: readonly string[],
    quem: string,
  ): Promise<Map<string, PesoEGordura>> {
    const linhas = await this.contexto.cliente().avaliacaoFisica.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, alunoId: true, peso: true, gordura: true },
    });
    const medidas = new Map<string, PesoEGordura>();
    const leituras: Array<{ titularId: string; campos: string[] }> = [];
    for (const linha of linhas) {
      const campos = ['avaliacao_fisica.peso'];
      const peso = Number(await this.cifra.decifrar('avaliacao_fisica.peso', linha.peso));
      let gordura: number | null = null;
      if (linha.gordura !== null) {
        campos.push('avaliacao_fisica.gordura');
        gordura = Number(await this.cifra.decifrar('avaliacao_fisica.gordura', linha.gordura));
      }
      medidas.set(linha.id, { pesoDecimos: peso, gorduraDecimos: gordura });
      leituras.push({ titularId: linha.alunoId, campos });
    }
    await this.acessos.registrarEmLote(quem, leituras);
    return medidas;
  }

  contarDoAvaliador(avaliadorId: string): Promise<number> {
    return this.contexto.cliente().avaliacaoFisica.count({ where: { avaliadorId } });
  }

  async excluirDoAluno(alunoId: string): Promise<number> {
    const { count } = await this.contexto
      .cliente()
      .avaliacaoFisica.deleteMany({ where: { alunoId } });
    return count;
  }
}

@Injectable()
export class RepositorioDeConfiguracaoDaSaudePrisma extends RepositorioDeConfiguracaoDaSaude {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async avaliacoes(): Promise<ConfiguracaoDeAvaliacoes> {
    const linha = await this.contexto.cliente().configuracaoDaSaude.findFirst();
    const gravada = (linha?.avaliacoes ?? {}) as Partial<ConfiguracaoDeAvaliacoes>;
    return { ...CONFIGURACAO_PADRAO, ...gravada };
  }

  async salvarAvaliacoes(config: ConfiguracaoDeAvaliacoes): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    const avaliacoes = config as unknown as Prisma.InputJsonValue;
    await this.contexto.cliente().configuracaoDaSaude.upsert({
      where: { tenantId },
      create: { tenantId, avaliacoes },
      update: { avaliacoes },
    });
  }

  async nutricao(): Promise<ConfiguracaoDeNutricao> {
    const linha = await this.contexto.cliente().configuracaoDaSaude.findFirst();
    const gravada = (linha?.nutricao ?? {}) as Partial<ConfiguracaoDeNutricao>;
    return { ...CONFIGURACAO_PADRAO_DE_NUTRICAO, ...gravada };
  }

  async salvarNutricao(config: ConfiguracaoDeNutricao): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    const nutricao = config as unknown as Prisma.InputJsonValue;
    await this.contexto.cliente().configuracaoDaSaude.upsert({
      where: { tenantId },
      create: { tenantId, nutricao },
      update: { nutricao },
    });
  }

  async personal(): Promise<ConfiguracaoDePersonal> {
    const linha = await this.contexto.cliente().configuracaoDaSaude.findFirst();
    const gravada = (linha?.personal ?? {}) as Partial<ConfiguracaoDePersonal>;
    return { ...CONFIGURACAO_PADRAO_DE_PERSONAL, ...gravada };
  }

  async salvarPersonal(config: ConfiguracaoDePersonal): Promise<void> {
    const tenantId = this.contexto.tenant().id;
    const personal = config as unknown as Prisma.InputJsonValue;
    await this.contexto.cliente().configuracaoDaSaude.upsert({
      where: { tenantId },
      create: { tenantId, personal },
      update: { personal },
    });
  }
}
