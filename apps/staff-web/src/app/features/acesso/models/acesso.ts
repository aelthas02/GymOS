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

/**
 * Mensagens do SSE `GET /acesso/ao-vivo/stream`. O contrato OpenAPI descreve o fluxo só como
 * `text/event-stream`, sem schema: estes tipos espelham `MensagemAoVivo` da API (T23b).
 */
export interface AcessoAoVivo {
  tipo: 'acesso';
  acessoId: string;
  alunoId: string | null;
  nome: string | null;
  unidadeId: string;
  dispositivoId: string | null;
  metodo: string;
  direcao: string;
  resultado: string;
  motivo: string | null;
  motivoTexto: string | null;
  registradoEm: string;
}

export interface DispositivoAoVivo {
  tipo: 'dispositivo';
  dispositivoId: string;
  nome: string;
  online: boolean;
  desde: string;
  voltouEm: string | null;
  duracaoEmSegundos: number | null;
  texto: string;
}

export type MensagemAoVivo = AcessoAoVivo | DispositivoAoVivo;
