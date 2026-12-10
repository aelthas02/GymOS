/* eslint-disable gymos/no-hardcoded-color -- as cores sugeridas são dados da academia (a escolha vai para a API), não cores da interface. */
import type { Schemas } from '@gymos/api-contracts';
import { formatarDataBr, formatarTempoRelativo } from '@gymos/shared-pipes/formatadores';
import type { BadgeVariant, ButtonVariant, SelectOption } from '@gymos/ui';

export type Conexao = Schemas['ConexaoMetaDto'];
export type Canal = Conexao['canal'];
export type Dispositivo = Schemas['DispositivoDto'];
export type Agente = Schemas['AgenteDto'];
export type SincronizacaoDoAgente = Schemas['SincronizacaoDoAgenteDto'];
export type Metodo = Dispositivo['metodos'][number];
export type Certificado = Schemas['DadosFiscaisDto']['certificado'];

/** Cores sugeridas de `Configuracoes.html`. */
export const CORES_SUGERIDAS = ['#22C98A', '#3AA6F0', '#FF8A3D', '#A78BFA', '#E0553A'] as const;

export const NOMES_DOS_CANAIS: Readonly<Record<Canal, string>> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
};

interface SituacaoDaConexao {
  readonly rotulo: string;
  readonly tom: BadgeVariant;
  readonly acao: 'conectar' | 'concluir' | 'desconectar';
  readonly rotuloDaAcao: string;
  readonly variante: ButtonVariant;
}

export const SITUACOES_DA_CONEXAO: Readonly<Record<Conexao['estado'], SituacaoDaConexao>> = {
  conectado: {
    rotulo: 'Conectado',
    tom: 'ok',
    acao: 'desconectar',
    rotuloDaAcao: 'Desconectar',
    variante: 'outline',
  },
  verificacao_pendente: {
    rotulo: 'Verificação pendente',
    tom: 'soon',
    acao: 'concluir',
    rotuloDaAcao: 'Concluir conexão',
    variante: 'accent',
  },
  desconectado: {
    rotulo: 'Desconectado',
    tom: 'off',
    acao: 'conectar',
    rotuloDaAcao: 'Conectar',
    variante: 'accent',
  },
  expirado: {
    rotulo: 'Conexão expirada',
    tom: 'late',
    acao: 'conectar',
    rotuloDaAcao: 'Conectar de novo',
    variante: 'accent',
  },
};

export const SITUACOES_DO_CERTIFICADO: Readonly<
  Record<Certificado['situacao'], { readonly rotulo: string; readonly tom: BadgeVariant }>
> = {
  valido: { rotulo: 'Válido', tom: 'ok' },
  vence_em_breve: { rotulo: 'Vence em breve', tom: 'soon' },
  vencido: { rotulo: 'Vencido', tom: 'late' },
  ausente: { rotulo: 'Ausente', tom: 'off' },
};

export function textoDoCertificado({ validade, situacao }: Certificado): string {
  if (!validade) {
    return 'Nenhum certificado enviado';
  }
  return `${situacao === 'vencido' ? 'Venceu' : 'Vence'} em ${formatarDataBr(validade)}`;
}

/** Catálogo dos métodos, na ordem em que a tela os escreve. */
const METODOS: readonly Metodo[] = ['facial', 'biometria', 'qr_code'];

const NOMES_DOS_METODOS: Readonly<Record<Metodo, string>> = {
  facial: 'facial',
  biometria: 'biometria',
  qr_code: 'QR Code',
};

const COMBINACOES: readonly (readonly Metodo[])[] = [
  ['facial', 'biometria'],
  ['facial'],
  ['biometria'],
  ['qr_code'],
  ['facial', 'qr_code'],
  ['biometria', 'qr_code'],
  ['facial', 'biometria', 'qr_code'],
];

/** Valor do seletor "Reconhecimento": os métodos na ordem do catálogo, separados por vírgula. */
export function chaveDosMetodos(metodos: readonly Metodo[]): string {
  return METODOS.filter((metodo) => metodos.includes(metodo)).join(',');
}

export function metodosDaChave(chave: string): Metodo[] {
  const escolhidos = chave.split(',');
  return METODOS.filter((metodo) => escolhidos.includes(metodo));
}

function rotuloDosMetodos(metodos: readonly Metodo[]): string {
  const nomes = metodos.map((metodo) => NOMES_DOS_METODOS[metodo]);
  const ultimo = nomes.at(-1) ?? '';
  const texto = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${ultimo}` : ultimo;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export const OPCOES_DE_RECONHECIMENTO: readonly SelectOption[] = COMBINACOES.map((metodos) => ({
  value: chaveDosMetodos(metodos),
  label: rotuloDosMetodos(metodos),
}));

/** Linha de situação da catraca; `online` vem calculado pela API (último batimento). */
export function textoDaCatraca(
  dispositivo: Dispositivo,
  agente: Agente | undefined,
  agora: Date,
): string {
  if (!dispositivo.agenteId) {
    return 'Aguardando o agente local: ainda sem pareamento';
  }
  const situacao = dispositivo.online ? 'Conectada' : 'Sem conexão';
  const sincronizacao = agente?.ultimaSincronizacaoEm;
  return sincronizacao
    ? `${situacao}, última sincronização ${formatarTempoRelativo(sincronizacao, 'curta', agora)}`
    : `${situacao}, ainda sem sincronização`;
}

const alunosEm = (total: number | null): string =>
  total === null ? '' : ` com ${total} ${total === 1 ? 'aluno' : 'alunos'}`;

/** Situação do "Sincronizar alunos" de um agente: o último pedido e a última carga concluída. */
export function textoDaSincronizacao(s: SincronizacaoDoAgente, agora: Date): string {
  const { ultima, ultimaConcluidaEm, alunosNaUltimaConcluida } = s;
  const anterior = ultimaConcluidaEm
    ? ` Última concluída ${formatarTempoRelativo(ultimaConcluidaEm, 'curta', agora)}${alunosEm(alunosNaUltimaConcluida)}.`
    : '';
  switch (ultima?.estado) {
    case undefined:
      return 'Alunos ainda não sincronizados por aqui.';
    case 'aguardando':
      return `Sincronização pendente: o agente baixa os alunos no próximo contato (até 30 segundos).${anterior}`;
    case 'concluida':
      return `Sincronização concluída${alunosEm(ultima.alunos)} ${formatarTempoRelativo(ultima.respondidaEm ?? ultima.solicitadaEm, 'curta', agora)}.`;
    case 'falhou':
      return `A sincronização falhou${ultima.motivo ? `: ${ultima.motivo}` : '.'}${anterior}`;
    default:
      return `O agente não respondeu à sincronização. Confira se o computador dele está ligado.${anterior}`;
  }
}

/** "Verificar a cada": um horário por dia; mantém o horário salvo mesmo fora da hora cheia. */
export function opcoesDeVerificacao(salvo: string): SelectOption[] {
  const horas = Array.from({ length: 24 }, (_, hora) => `${String(hora).padStart(2, '0')}:00`);
  if (salvo && !horas.includes(salvo)) {
    horas.push(salvo);
    horas.sort();
  }
  return horas.map((hora) => ({ value: hora, label: `Dia, às ${hora}` }));
}
