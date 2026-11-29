import type { Schemas } from '@gymos/api-contracts';

export type Funcionario = Schemas['FuncionarioDto'];
export type DadosDoFuncionario = Schemas['DadosDoFuncionarioDto'];
export type ChaveDoCargo = DadosDoFuncionario['cargo'];
export type ContadoresDaEquipe = Schemas['ContadoresDaEquipeDto'];
export type PaginaDaEquipe = Schemas['PaginaDeFuncionariosDto'];

/** Chip da tela: `todos` ou a chave do contador. */
export type FiltroDaEquipe = keyof ContadoresDaEquipe;
