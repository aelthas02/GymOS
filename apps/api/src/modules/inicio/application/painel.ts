import { Injectable } from '@nestjs/common';
import { ModulosDoTenant } from '../../autenticacao/application/perfil';
import type { ModuloExtra, Permissao } from '../../autenticacao/domain/permissoes';
import { CacheComTenant } from '../../platform/application/eventos';
import { type PendenciaDoInicio, RegistroDoInicio } from '../../platform/application/inicio';
import { type DataCivil, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import type { Tenant } from '../../platform/domain/tenant';
import { juntarResumos, ordenarPendencias } from './juncao';
import { AcademiaDoInicio } from './portas';

export const TTL_DO_INICIO_SEGUNDOS = 60;

/** O que fica no cache do tenant: o conteúdo de cada provedor, com o nome de quem trouxe. */
interface Guardado<T> {
  provedor: string;
  conteudo: T;
}

interface Provedor {
  readonly nome: string;
  readonly modulo?: ModuloExtra;
  readonly permissoes: readonly Permissao[];
}

export type PainelDeHoje = ReturnType<typeof juntarResumos> & {
  dia: DataCivil;
  unidadeNome: string | null;
};

/**
 * Junta os provedores ativos do tenant (T18). O cache de 60 s é do tenant (`cacheComTenant`) e
 * guarda tudo; o que cada pessoa pode ver é filtrado depois, a cada requisição.
 */
@Injectable()
export class PainelDoInicio {
  constructor(
    private readonly registro: RegistroDoInicio,
    private readonly modulos: ModulosDoTenant,
    private readonly cache: CacheComTenant,
    private readonly academia: AcademiaDoInicio,
    private readonly relogio: Relogio,
  ) {}

  async pendencias(tenant: Tenant, permissoes: readonly Permissao[]): Promise<PendenciaDoInicio[]> {
    const { visiveis, guardado } = await this.juntar(
      'pendencias',
      tenant,
      permissoes,
      this.registro.provedoresDePendencias(),
      (provedor) => provedor.pendencias(),
    );
    return ordenarPendencias(
      guardado.filter((item) => visiveis.has(item.provedor)).flatMap((item) => item.conteudo),
    );
  }

  async hoje(tenant: Tenant, permissoes: readonly Permissao[]): Promise<PainelDeHoje> {
    const { visiveis, guardado } = await this.juntar(
      'hoje',
      tenant,
      permissoes,
      this.registro.provedoresDeResumo(),
      (provedor) => provedor.resumo(),
    );
    return {
      dia: this.relogio.hojeEm(FUSO_PADRAO),
      unidadeNome: await this.academia.nomeDaUnidade(),
      ...juntarResumos(
        guardado.filter((item) => visiveis.has(item.provedor)).map((item) => item.conteudo),
      ),
    };
  }

  private async juntar<T, P extends Provedor>(
    assunto: string,
    tenant: Tenant,
    permissoes: readonly Permissao[],
    provedores: readonly P[],
    ler: (provedor: P) => Promise<T>,
  ): Promise<{ visiveis: Set<string>; guardado: Guardado<T>[] }> {
    const ligados = new Set<ModuloExtra>(await this.modulos.ativos(tenant));
    // Provedor de módulo desligado nem roda.
    const ativos = provedores.filter(
      (provedor) => !provedor.modulo || ligados.has(provedor.modulo),
    );
    // Ligar ou desligar um módulo muda a chave: a lista não espera o cache vencer.
    const modulosDaChave = [...ligados].sort().join('.') || 'sem-extras';
    const guardado = await this.cache.obter(
      ['inicio', assunto, this.relogio.hojeEm(FUSO_PADRAO), modulosDaChave],
      async () => {
        const itens: Guardado<T>[] = [];
        // Em série: todos usam a conexão da transação da requisição.
        for (const provedor of ativos) {
          itens.push({ provedor: provedor.nome, conteudo: await ler(provedor) });
        }
        return itens;
      },
      { ttlSegundos: TTL_DO_INICIO_SEGUNDOS },
    );
    return {
      visiveis: new Set(
        ativos
          .filter((provedor) =>
            provedor.permissoes.some((permissao) => permissoes.includes(permissao)),
          )
          .map((provedor) => provedor.nome),
      ),
      guardado,
    };
  }
}
