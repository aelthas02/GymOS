import type { Schemas } from '@gymos/api-contracts';

export type Aula = Schemas['AulaDto'];
export type DadosDaAula = Schemas['DadosDaAulaDto'];
export type AulaDaLista = Schemas['AulaDaListaDto'];
export type AulasCadastradas = Schemas['AulasCadastradasDto'];
export type GradeDaSemana = Schemas['GradeDaSemanaDto'];
export type AulaDoDia = Schemas['AulaDoDiaDto'];
export type AulasDeHoje = Schemas['AulasDeHojeDto'];
export type DetalheDaOcorrencia = Schemas['DetalheDaOcorrenciaDto'];
export type ReservaDaLista = Schemas['ReservaDaListaDto'];
export type RegrasDasAulas = Schemas['ConfiguracaoDeAulasDto'];
export type Professor = Schemas['ProfissionalDto'];

export type EstadoDaTela = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';
