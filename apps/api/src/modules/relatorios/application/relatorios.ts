import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { Financeiro } from '../../financeiro/application/financeiro';
import { type ChaveDePeriodo, resolverPeriodo } from '../../financeiro/domain/financeiro';
import { CacheComTenant } from '../../platform/application/eventos';
import {
  BLOCOS,
  CHAVES_DE_BLOCO,
  CHAVES_DE_TIPO,
  type ChaveDeBloco,
  type ChaveDeTabela,
  type Exigencia,
  GRUPOS_DE_PRONTOS,
  podeVer,
  type QuemPede,
  TABELAS,
  TIPOS,
  type TipoDeRelatorio,
} from '../domain/catalogo';
import {
  type Agrupamento,
  AGRUPAMENTOS,
  periodoPadrao,
  PeriodoInvalidoError,
  ROTULO_DO_AGRUPAMENTO,
  validarPeriodo,
} from '../domain/periodos';
import { BlocosDosRelatorios } from './blocos';
import {
  RelatorioInvalidoError,
  RelatorioNaoEncontradoError,
  RelatorioSemPermissaoError,
} from './erros';
import { FontesDosRelatorios } from './fontes';
import type { Bloco, FiltrosDoRelatorio, Tabela } from './resultados';
import { TabelasDosRelatorios } from './tabelas';

const TTL_DO_CACHE_SEGUNDOS = 300;
const TTL_DA_GERACAO_SEGUNDOS = 86_400;
/** Leads mudam sem evento: as tabelas deles são lidas na hora. */
const SEM_CACHE: readonly ChaveDeTabela[] = ['funil-de-leads', 'aulas-experimentais'];

export interface PedidoDePeriodo {
  /** Atalho de período do Financeiro ("Ver relatório"). */
  periodo?: ChaveDePeriodo;
  de?: string;
  ate?: string;
}

export interface OpcoesDosRelatorios {
  /** Período inicial dos filtros: o pedido, ou os últimos seis meses civis. */
  periodo: { de: string; ate: string };
  unidades: { id: string; nome: string }[];
  planos: { id: string; nome: string }[];
  formas: { chave: string; rotulo: string }[];
  agrupamentos: { chave: Agrupamento; rotulo: string }[];
  tipos: { chave: TipoDeRelatorio; rotulo: string; tabela: ChaveDeTabela }[];
  blocos: { chave: ChaveDeBloco; titulo: string }[];
  prontos: { titulo: string; itens: { chave: ChaveDeTabela; titulo: string }[] }[];
}

/**
 * Relatórios (T22): o que a pessoa vê (módulos ligados e permissões dos donos), os 9 blocos e as
 * tabelas. Blocos e tabelas vão ao `cacheComTenant`; pagamento, estorno, acesso, cadastro e contrato
 * trocam a geração do cache.
 */
@Injectable()
export class Relatorios {
  constructor(
    private readonly blocos: BlocosDosRelatorios,
    private readonly tabelas: TabelasDosRelatorios,
    private readonly financeiro: Financeiro,
    private readonly fontes: FontesDosRelatorios,
    private readonly cache: CacheComTenant,
  ) {}

  async opcoes(quem: QuemPede, pedido: PedidoDePeriodo = {}): Promise<OpcoesDosRelatorios> {
    const { unidades, planos, formas } = await this.financeiro.opcoesDosFiltros();
    const visivel = (item: Exigencia): boolean => podeVer(item, quem);
    return {
      periodo: this.periodoInicial(pedido),
      unidades,
      planos,
      formas,
      agrupamentos: AGRUPAMENTOS.map((chave) => ({
        chave,
        rotulo: ROTULO_DO_AGRUPAMENTO[chave],
      })),
      tipos: CHAVES_DE_TIPO.filter((chave) => visivel(TABELAS[TIPOS[chave].tabela])).map(
        (chave) => ({ chave, ...TIPOS[chave] }),
      ),
      blocos: this.blocosVisiveis(quem).map((chave) => ({ chave, titulo: BLOCOS[chave].titulo })),
      prontos: GRUPOS_DE_PRONTOS.map((grupo) => ({
        titulo: grupo.titulo,
        itens: grupo.itens
          .filter((chave) => visivel(TABELAS[chave]))
          .map((chave) => ({ chave, titulo: TABELAS[chave].titulo })),
      })).filter((grupo) => grupo.itens.length > 0),
    };
  }

  blocosVisiveis(quem: QuemPede): ChaveDeBloco[] {
    return CHAVES_DE_BLOCO.filter((chave) => podeVer(BLOCOS[chave], quem));
  }

  async bloco(quem: QuemPede, chave: ChaveDeBloco, filtros: FiltrosDoRelatorio): Promise<Bloco> {
    this.exigir(BLOCOS[chave], quem);
    const validos = this.validar(filtros);
    return this.emCache(['bloco', chave, validos], () => this.blocos.montar(chave, validos));
  }

  async tabela(quem: QuemPede, chave: ChaveDeTabela, filtros: FiltrosDoRelatorio): Promise<Tabela> {
    this.exigir(TABELAS[chave], quem);
    const validos = this.validar(filtros);
    const montar = (): Promise<Tabela> => this.tabelas.montar(chave, validos);
    return SEM_CACHE.includes(chave) ? montar() : this.emCache(['tabela', chave, validos], montar);
  }

  validar(filtros: FiltrosDoRelatorio): FiltrosDoRelatorio {
    const periodo = this.intervalo(filtros.de, filtros.ate);
    if (!AGRUPAMENTOS.includes(filtros.agrupar)) {
      throw new RelatorioInvalidoError('Agrupamento inválido.');
    }
    // Chaves em ordem fixa e sem vazios: a mesma consulta cai na mesma entrada do cache.
    return {
      ...periodo,
      ...(filtros.unidadeId ? { unidadeId: filtros.unidadeId } : {}),
      ...(filtros.planoId ? { planoId: filtros.planoId } : {}),
      ...(filtros.forma ? { forma: filtros.forma } : {}),
      agrupar: filtros.agrupar,
    };
  }

  private intervalo(de: string, ate: string): { de: string; ate: string } {
    try {
      return validarPeriodo(de, ate);
    } catch (erro) {
      if (erro instanceof PeriodoInvalidoError) {
        throw new RelatorioInvalidoError(erro.message);
      }
      throw erro;
    }
  }

  private periodoInicial({ periodo, de, ate }: PedidoDePeriodo): { de: string; ate: string } {
    const hoje = this.fontes.hoje();
    if (periodo) {
      try {
        const resolvido = resolverPeriodo(periodo, hoje, { de, ate });
        return { de: resolvido.de, ate: resolvido.ate };
      } catch (erro) {
        throw new RelatorioInvalidoError((erro as Error).message);
      }
    }
    return de && ate ? this.intervalo(de, ate) : periodoPadrao(hoje);
  }

  private exigir(item: Exigencia, quem: QuemPede): void {
    if (item.modulo && !quem.modulos.includes(item.modulo)) {
      throw new RelatorioNaoEncontradoError();
    }
    if (!quem.permissoes.includes(item.permissao)) {
      throw new RelatorioSemPermissaoError();
    }
  }

  private geracao(): Promise<string> {
    return this.cache.obter(['relatorios-geracao'], async () => randomUUID(), {
      ttlSegundos: TTL_DA_GERACAO_SEGUNDOS,
    });
  }

  private async emCache<T>(consulta: unknown, carregar: () => Promise<T>): Promise<T> {
    // O dia entra na chave ("hoje" muda o resultado) e a geração do Financeiro (lançamento novo).
    const doFinanceiro = await this.financeiro.geracaoDoCache();
    const impressao = createHash('sha1')
      .update(JSON.stringify([this.fontes.hoje(), doFinanceiro, consulta]))
      .digest('hex');
    return this.cache.obter(['relatorios', await this.geracao(), impressao], carregar, {
      ttlSegundos: TTL_DO_CACHE_SEGUNDOS,
    });
  }
}
