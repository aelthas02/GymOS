import type { Schemas } from '@gymos/api-contracts';

export type Atividade = Schemas['AtividadeDto'];
export type UsuarioDoPainel = Schemas['UsuarioDoPainelDto'];

/** Valores do filtro "Tipo" aceitos pela API. */
export type TipoDeAtividade = 'todos' | 'destaque' | 'sensiveis';

export type PeriodoDoLog = '7' | '30' | '90' | '365';

/** Filtros da tela; `usuarioId` e `modulo` vazios são "Todos". */
export interface FiltrosDoLog {
  readonly usuarioId: string;
  readonly modulo: string;
  readonly periodo: PeriodoDoLog;
  readonly tipo: TipoDeAtividade;
}
