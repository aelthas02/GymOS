import type { Schemas } from '@gymos/api-contracts';

export type ContagemDeHoje = Schemas['ChecksInDeHojeDto'];
export type FrequenciaPorHorario = Schemas['FrequenciaPorHorarioDto'];
export type AlertaDeDispositivo = Schemas['AlertaDeDispositivoDto'];
export type FrequenciaDoAluno = Schemas['FrequenciaDoAlunoDto'];
export type PaginaDeAlunosEmRisco = Schemas['PaginaDeAlunosEmRiscoDto'];
export type Dispositivo = Schemas['DispositivoDto'];
export type AgenteDaCatraca = Schemas['AgenteDto'];
export type RegrasDeAcesso = Schemas['ConfiguracaoDeAcessoDto'];
export type ResultadoDoTeste = Schemas['ResultadoDoTesteDto'];
export type AlunoDaBusca = Schemas['ItemDaListaDeAlunosDto'];
export type TipoDeBiometria = Schemas['CadastroBiometricoEntradaDto']['tipo'];

export type EstadoDaTela = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';

export type OcupacaoAgora = Schemas['OcupacaoAgoraDto'];
export type AlertasDoDia = Schemas['AlertasDoDiaDto'];
export type FrequenciaPorDiaDaSemana = Schemas['FrequenciaPorDiaDaSemanaDto'];
export type ContatoDeFrequencia = Schemas['ContatoDeFrequenciaDto'];

/** Mensagens do SSE `GET /acesso/ao-vivo/stream`; a lista de recentes devolve os mesmos acessos. */
export type AcessoAoVivo = Schemas['MensagemDeAcessoAoVivoDto'];
export type DispositivoAoVivo = Schemas['MensagemDeDispositivoAoVivoDto'];
export type MensagemAoVivo = AcessoAoVivo | DispositivoAoVivo;

export interface FiltrosDoHistorico {
  planoId: string;
  professorId: string;
  /** Vazio é "Todas". */
  situacao: '' | 'regular' | 'comum' | 'urgente';
}
