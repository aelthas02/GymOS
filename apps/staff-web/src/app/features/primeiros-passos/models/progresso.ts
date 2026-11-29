import type { Schemas } from '@gymos/api-contracts';

export type Progresso = Schemas['EstadoDosPrimeirosPassosDto'];
export type ProgressoParaSalvar = Schemas['ProgressoDosPrimeirosPassosDto'];
export type Situacao = ProgressoParaSalvar['situacoes'][number]['situacao'];
export type ImportacaoDoAssistente = NonNullable<Progresso['importacao']>;
