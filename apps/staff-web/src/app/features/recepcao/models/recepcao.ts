import type { Schemas } from '@gymos/api-contracts';

export type AcessoDaRecepcao = Schemas['MensagemDeAcessoAoVivoDto'];
export type CobrancaDeHoje = Schemas['CobrancaDeHojeDto'];
export type Conversa = Schemas['ConversaDto'];
export type ContadoresDeConversa = Schemas['ContadoresDeConversaDto'];
export type DetalheDaConversa = Schemas['DetalheDaConversaDto'];
export type MensagemAoVivoDaRecepcao = Schemas['MensagemDaRecepcaoAoVivoDto'];
export type PagamentoNoBalcao = Schemas['PagamentoNoBalcaoDto'];
export type FiltroDeConversa = 'todos' | 'em_atraso' | 'a_vencer' | 'sem_treinar';
export type EstadoDaTela = 'carregando' | 'erro' | 'sem-permissao' | 'pronto';
