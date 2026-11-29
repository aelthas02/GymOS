import { Injectable } from '@nestjs/common';
import { Auditoria } from '../../platform/application/auditoria';
import type { ChaveDaAcao } from '../../platform/domain/atividade';
import {
  BASE_DA_EQUIPE,
  descreverMudanca,
  ehSomenteLeitura,
  permissoesEfetivas,
  type TipoDeAcesso,
  TIPOS_PADRAO,
  validarPermissoesDoTipo,
} from '../domain/tipos-de-acesso';
import { ConcessaoDeAcesso } from './concessao-de-acesso';
import {
  ContagemDeFuncionariosPorTipo,
  type FuncionariosPorTipo,
  RepositorioDeTiposDeAcesso,
} from './portas';

export interface TipoComContagem extends TipoDeAcesso {
  funcionarios: number;
}

export type ResultadoDaCriacaoDoTipo =
  { tipo: 'ok'; criado: TipoComContagem } | { tipo: 'nome-em-uso' };

export type ResultadoDaGravacaoDoTipo =
  { tipo: 'ok'; salvo: TipoComContagem } | { tipo: 'inexistente' } | { tipo: 'somente-leitura' };

const ORDEM_DOS_PADRAO = new Map<string, number>(
  TIPOS_PADRAO.map((tipo, indice) => [tipo.chave, indice]),
);

/** Ordem da tela: os padrão na ordem do catálogo, os da academia por nome e "Sem acesso" por último. */
const posicao = (tipo: TipoDeAcesso): number => {
  if (tipo.chave === 'sem-acesso') {
    return TIPOS_PADRAO.length + 1;
  }
  return ORDEM_DOS_PADRAO.get(tipo.chave ?? '') ?? TIPOS_PADRAO.length;
};

function comContagem(tipo: TipoDeAcesso, contagem: FuncionariosPorTipo): TipoComContagem {
  const funcionarios =
    (contagem.porTipo.get(tipo.id) ?? 0) + (tipo.chave === 'sem-acesso' ? contagem.semTipo : 0);
  return { ...tipo, permissoes: permissoesEfetivas(tipo), funcionarios };
}

/**
 * Tipos de acesso da tela Permissões. A mudança vale na próxima requisição de quem tem o tipo, porque
 * o guard confere a permissão no banco. Toda gravação é auditada como sensível, na mesma transação.
 */
@Injectable()
export class TiposDeAcesso {
  constructor(
    private readonly tipos: RepositorioDeTiposDeAcesso,
    private readonly contagem: ContagemDeFuncionariosPorTipo,
    private readonly auditoria: Auditoria,
    private readonly concessao: ConcessaoDeAcesso,
  ) {}

  async listar(): Promise<TipoComContagem[]> {
    const tipos = await this.tipos.listar();
    const contagem = await this.contagem.contar();
    return [...tipos]
      .sort((a, b) => posicao(a) - posicao(b))
      .map((tipo) => comContagem(tipo, contagem));
  }

  async criar(usuarioId: string, nome: string): Promise<ResultadoDaCriacaoDoTipo> {
    const limpo = nome.trim();
    const mesmoNome = (tipo: TipoDeAcesso): boolean =>
      tipo.nome.toLocaleLowerCase('pt-BR') === limpo.toLocaleLowerCase('pt-BR');
    if ((await this.tipos.listar()).some(mesmoNome)) {
      return { tipo: 'nome-em-uso' };
    }
    await this.concessao.exigirPermissoes(usuarioId, BASE_DA_EQUIPE);
    const criado = await this.tipos.criar({ nome: limpo, permissoes: BASE_DA_EQUIPE });
    if (!criado) {
      return { tipo: 'nome-em-uso' };
    }
    await this.auditar(usuarioId, 'criou-tipo-de-acesso', criado.nome);
    return { tipo: 'ok', criado: { ...criado, funcionarios: 0 } };
  }

  /** @throws PermissoesInvalidasError | ConcessaoNegadaError */
  async salvarPermissoes(
    usuarioId: string,
    id: string,
    permissoes: readonly string[],
  ): Promise<ResultadoDaGravacaoDoTipo> {
    const atual = await this.tipos.porId(id);
    if (!atual) {
      return { tipo: 'inexistente' };
    }
    if (ehSomenteLeitura(atual)) {
      return { tipo: 'somente-leitura' };
    }
    const novas = validarPermissoesDoTipo(permissoes);
    // Só o que está sendo marcado agora: dá para tirar permissão que o autor não tem.
    await this.concessao.exigirPermissoes(
      usuarioId,
      novas.filter((permissao) => !atual.permissoes.includes(permissao)),
    );
    const mudanca = descreverMudanca(atual.permissoes, novas);
    if (mudanca !== '') {
      await this.tipos.definirPermissoes(id, novas);
      await this.auditar(usuarioId, 'alterou-permissao', `${atual.nome}: ${mudanca}`);
    }
    const salvo = comContagem({ ...atual, permissoes: novas }, await this.contagem.contar());
    return { tipo: 'ok', salvo };
  }

  private async auditar(usuarioId: string, acao: ChaveDaAcao, detalhe: string): Promise<void> {
    const autor = await this.auditoria.autorDoUsuario(usuarioId);
    await this.auditoria.registrarAtividade({
      quem: { id: usuarioId, nome: autor?.nome ?? 'Usuário removido' },
      papel: autor?.papel ?? '',
      acao,
      detalhe,
    });
  }
}
