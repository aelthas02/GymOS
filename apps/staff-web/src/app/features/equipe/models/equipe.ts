import type { Schemas } from '@gymos/api-contracts';

type Texto = string | null;

/**
 * O gerador do contrato escreve os textos anuláveis do funcionário como `Record<string, never> | null`
 * (falta o `type` na anotação da API); aqui eles voltam a ser texto.
 */
type SemTextosAnulaveis<T> = Omit<T, 'cargoDescricao' | 'email' | 'telefone' | 'tipoDeAcessoId'>;

export type Funcionario = SemTextosAnulaveis<Schemas['FuncionarioDto']> & {
  readonly cargoDescricao: Texto;
  readonly email: Texto;
  readonly telefone: Texto;
};

export type ChaveDoCargo = Schemas['DadosDoFuncionarioDto']['cargo'];

export type DadosDoFuncionario = SemTextosAnulaveis<Schemas['DadosDoFuncionarioDto']> & {
  readonly cargoDescricao: Texto;
  readonly email: Texto;
  readonly telefone: Texto;
  readonly tipoDeAcessoId: Texto;
};

export type ContadoresDaEquipe = Schemas['ContadoresDaEquipeDto'];

export interface PaginaDaEquipe {
  readonly itens: readonly Funcionario[];
  readonly contadores: ContadoresDaEquipe;
  readonly total: number;
  readonly pagina: number;
  readonly limite: number;
}

/** Chip da tela: `todos` ou a chave do contador. */
export type FiltroDaEquipe = keyof ContadoresDaEquipe;
