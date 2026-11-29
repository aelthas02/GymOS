import type { Schemas } from '@gymos/api-contracts';

export type ResumoDasAvaliacoes = Schemas['ResumoDasAvaliacoesDto'];
export type AvaliacaoNaLista = Schemas['AvaliacaoNaListaDto'];
export type AvaliacaoAberta = Schemas['AvaliacaoAbertaDto'];
export type OpcoesDaAvaliacao = Schemas['OpcoesDaAvaliacaoDto'];
export type NovaAvaliacao = Schemas['NovaAvaliacaoDto'];
export type SituacaoDaAvaliacao = AvaliacaoNaLista['situacao'];
export type ConfiguracaoDeAvaliacoes = Schemas['ConfiguracaoDeAvaliacoesDto'];
export type CampoDeMedida = ConfiguracaoDeAvaliacoes['camposObrigatorios'][number];
export type TipoQueVe = Schemas['TipoQueVeAvaliacoesDto'];
export type Profissional = Schemas['ProfissionalDto'];

export interface AlunoEncontrado {
  id: string;
  nome: string;
}

export type EstadoDaTela = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';
