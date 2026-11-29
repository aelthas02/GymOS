import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { TiposDeAcesso } from '../../autenticacao/application/tipos-de-acesso';
import type { Permissao } from '../../autenticacao/domain/permissoes';
import { ehSomenteLeitura, ehAdministrador } from '../../autenticacao/domain/tipos-de-acesso';
import {
  type ConfiguracaoDeAvaliacoes,
  validarConfiguracaoDeAvaliacoes,
} from '../domain/configuracao';
import { LembretesDeAvaliacao } from './lembretes';
import { RepositorioDeAvaliacoes, RepositorioDeConfiguracaoDaSaude } from './portas';

export const PERMISSAO_DE_VER_AVALIACOES: Permissao = 'saude:avaliacoes:ver';
const PERMISSAO_DE_VER_A_SAUDE: Permissao = 'saude:ver';

export interface TipoQueVeAvaliacoes {
  tipoDeAcessoId: string;
  nome: string;
  chave: string | null;
  pode: boolean;
}

/** Blocos "Avaliações físicas" e "Privacidade" da aba Configurações (T30a). */
@Injectable()
export class ConfiguracaoDasAvaliacoes {
  constructor(
    private readonly configuracoes: RepositorioDeConfiguracaoDaSaude,
    private readonly avaliacoes: RepositorioDeAvaliacoes,
    private readonly lembretes: LembretesDeAvaliacao,
    private readonly tipos: TiposDeAcesso,
    private readonly atividade: RegistroDeAtividade,
  ) {}

  obter(): Promise<ConfiguracaoDeAvaliacoes> {
    return this.configuracoes.avaliacoes();
  }

  async salvar(
    executor: Executor,
    entrada: ConfiguracaoDeAvaliacoes,
  ): Promise<ConfiguracaoDeAvaliacoes> {
    const nova = validarConfiguracaoDeAvaliacoes(entrada);
    const antes = await this.configuracoes.avaliacoes();
    await this.configuracoes.salvarAvaliacoes(nova);
    if (
      antes.periodicidadeDias !== nova.periodicidadeDias ||
      antes.avisoAntesDias !== nova.avisoAntesDias
    ) {
      // Em sequência: a transação do tenant tem uma conexão só.
      for (const ultima of await this.avaliacoes.ultimasPorAluno()) {
        await this.lembretes.reagendar(ultima, nova);
      }
    }
    await this.atividade.registrar(executor, {
      acao: 'alterou-regras-de-saude',
      detalhe: `Avaliações: refazer a cada ${nova.periodicidadeDias} dias, aviso ${nova.avisoAntesDias} dias antes`,
    });
    return nova;
  }

  /** "Quem pode ver": os tipos de acesso (menos o Administrador, que sempre vê, e "Sem acesso"). */
  async quemPodeVer(): Promise<TipoQueVeAvaliacoes[]> {
    return (await this.tipos.listar())
      .filter((tipo) => !ehSomenteLeitura(tipo) && !ehAdministrador(tipo))
      .map((tipo) => ({
        tipoDeAcessoId: tipo.id,
        nome: tipo.nome,
        chave: tipo.chave,
        pode: tipo.permissoes.includes(PERMISSAO_DE_VER_AVALIACOES),
      }));
  }

  /**
   * Grava quem vê pela mesma regra da tela Permissões (só quem tem a permissão a concede, e a mudança
   * vai para o log como sensível). Quem passa a ver ganha também o "ver" do módulo.
   */
  async definirQuemPodeVer(
    usuarioId: string,
    tipoDeAcessoIds: readonly string[],
  ): Promise<TipoQueVeAvaliacoes[]> {
    const escolhidos = new Set(tipoDeAcessoIds);
    for (const tipo of await this.tipos.listar()) {
      const pode = tipo.permissoes.includes(PERMISSAO_DE_VER_AVALIACOES);
      if (ehSomenteLeitura(tipo) || pode === escolhidos.has(tipo.id)) {
        continue;
      }
      const permissoes = pode
        ? tipo.permissoes.filter((permissao) => permissao !== PERMISSAO_DE_VER_AVALIACOES)
        : [...tipo.permissoes, PERMISSAO_DE_VER_A_SAUDE, PERMISSAO_DE_VER_AVALIACOES];
      await this.tipos.salvarPermissoes(usuarioId, tipo.id, permissoes);
    }
    return this.quemPodeVer();
  }
}
