// Regras de envio, aprovação e identidade das artes (MktConfig.html, T31a). TypeScript puro: o tempo
// chega de fora (porta `Relogio`) e o calendário é o de São Paulo.
import { validarModelo } from '@gymos/shared-templates';
import { somarDias } from '../../alunos/domain/datas';
import { diaDaSemana, instanteEmSaoPaulo } from '../../aulas/domain/aula';
import { type DataCivil, dataCivilEm, FUSO_PADRAO } from '../../platform/domain/relogio';
import { DadosDoMarketingInvalidosError } from './erros';

export const FONTES_DOS_TITULOS = ['inter_bold', 'inter_semibold', 'inter_regular'] as const;
export type FonteDosTitulos = (typeof FONTES_DOS_TITULOS)[number];

export interface RegrasDoMarketing {
  /** `HH:MM` de São Paulo: o envio sai de `horarioInicio` (inclusivo) a `horarioFim` (exclusivo). */
  horarioInicio: string;
  horarioFim: string;
  /** Mensagens em massa por aluno numa semana de segunda a domingo. */
  limitePorSemana: number;
  /** Texto "Responda SAIR" ao final de cada mensagem. */
  incluirSair: boolean;
  /** O gerente aprova a publicação antes de ela sair. */
  precisaAprovacao: boolean;
  /** Acrescentadas à legenda. */
  hashtags: string;
  /** Final de cada mensagem. */
  assinatura: string;
}

export interface IdentidadeDasArtes {
  usarLogo: boolean;
  /** Cor principal da academia; desligado, vale a cor do modelo de arte. */
  usarCores: boolean;
  fonteDosTitulos: FonteDosTitulos;
  rodape: string;
}

export interface ConfiguracaoDoMarketing {
  regras: RegrasDoMarketing;
  identidade: IdentidadeDasArtes;
}

export const CONFIGURACAO_PADRAO_DO_MARKETING: ConfiguracaoDoMarketing = {
  regras: {
    horarioInicio: '08:00',
    horarioFim: '20:00',
    limitePorSemana: 2,
    incluirSair: true,
    precisaAprovacao: true,
    hashtags: '',
    assinatura: '',
  },
  identidade: { usarLogo: true, usarCores: true, fonteDosTitulos: 'inter_bold', rodape: '' },
};

export const LIMITE_MAXIMO_POR_SEMANA = 7;
const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validarConfiguracao(config: ConfiguracaoDoMarketing): ConfiguracaoDoMarketing {
  const { regras, identidade } = config;
  if (!HORARIO.test(regras.horarioInicio) || !HORARIO.test(regras.horarioFim)) {
    throw new DadosDoMarketingInvalidosError('Informe o horário no formato 08:00.');
  }
  if (regras.horarioInicio >= regras.horarioFim) {
    throw new DadosDoMarketingInvalidosError('O fim do horário precisa ser depois do início.');
  }
  if (
    !Number.isInteger(regras.limitePorSemana) ||
    regras.limitePorSemana < 1 ||
    regras.limitePorSemana > LIMITE_MAXIMO_POR_SEMANA
  ) {
    throw new DadosDoMarketingInvalidosError(
      `O limite por semana vai de 1 a ${LIMITE_MAXIMO_POR_SEMANA} mensagens.`,
    );
  }
  // A assinatura entra no modelo da mensagem: uma chave ali quebraria a resolução das variáveis.
  if (/[{}]/.test(regras.assinatura)) {
    throw new DadosDoMarketingInvalidosError('A assinatura não pode ter chaves.');
  }
  return {
    regras: { ...regras, hashtags: regras.hashtags.trim(), assinatura: regras.assinatura.trim() },
    identidade: { ...identidade, rodape: identidade.rodape.trim() },
  };
}

export type JanelaDeEnvio = Pick<RegrasDoMarketing, 'horarioInicio' | 'horarioFim'>;

/**
 * Quando a mensagem pedida para `instante` pode sair: o próprio instante dentro do horário; antes
 * dele, a abertura do dia; a partir do fim, a abertura do dia seguinte (21h com 08h–20h → 08h de
 * amanhã).
 */
export function proximaAbertura(instante: Date, janela: JanelaDeEnvio): Date {
  const dia = dataCivilEm(instante, FUSO_PADRAO);
  const abertura = instanteEmSaoPaulo(dia, janela.horarioInicio);
  if (instante < abertura) {
    return abertura;
  }
  return instante < instanteEmSaoPaulo(dia, janela.horarioFim)
    ? instante
    : instanteEmSaoPaulo(somarDias(dia, 1), janela.horarioInicio);
}

export const dentroDoHorario = (instante: Date, janela: JanelaDeEnvio): boolean =>
  proximaAbertura(instante, janela).getTime() === instante.getTime();

/** Segunda-feira da semana do dia. */
export const segundaDaSemana = (dia: DataCivil): DataCivil => somarDias(dia, 1 - diaDaSemana(dia));

/** A semana (segunda 00:00 a segunda 00:00 de São Paulo) do instante: `[de, ate)`. */
export function semanaDe(instante: Date): { de: Date; ate: Date } {
  const segunda = segundaDaSemana(dataCivilEm(instante, FUSO_PADRAO));
  return {
    de: instanteEmSaoPaulo(segunda, '00:00'),
    ate: instanteEmSaoPaulo(somarDias(segunda, 7), '00:00'),
  };
}

/** `enviadasNaSemana`: mensagens em massa que o aluno já recebeu nesta semana. */
export const cabeNoLimite = (enviadasNaSemana: number, limitePorSemana: number): boolean =>
  enviadasNaSemana < limitePorSemana;

export const CANAIS_DE_ENVIO = ['whatsapp', 'email'] as const;
export type CanalDeEnvio = (typeof CANAIS_DE_ENVIO)[number];

export const TEXTO_DE_SAIDA: Readonly<Record<CanalDeEnvio, string>> = {
  whatsapp: 'Responda SAIR para não receber mais.',
  // A resposta por e-mail não é lida pelo sistema: a saída é pela recepção.
  email: 'Para não receber mais, avise a recepção.',
};

/** O texto que sai: a mensagem, a assinatura e, por último, a opção de sair. */
export function montarMensagem(
  texto: string,
  regras: Pick<RegrasDoMarketing, 'assinatura' | 'incluirSair'>,
  canal: CanalDeEnvio,
): string {
  return [texto.trim(), regras.assinatura, regras.incluirSair ? TEXTO_DE_SAIDA[canal] : '']
    .filter(Boolean)
    .join('\n\n');
}

/** A legenda com as hashtags padrão que ela ainda não tem. */
export function montarLegenda(legenda: string, hashtags: string): string {
  const base = legenda.trim();
  const jaTem = new Set(base.toLocaleLowerCase('pt-BR').split(/\s+/));
  const novas = hashtags
    .split(/\s+/)
    .filter((tag) => tag && !jaTem.has(tag.toLocaleLowerCase('pt-BR')));
  return [base, novas.join(' ')].filter(Boolean).join('\n\n');
}

export const TAMANHO_MAXIMO_DA_MENSAGEM = 1_000;

/** Variáveis do catálogo `marketing` (T08): `{link}` e variável desconhecida são recusadas. */
export function validarTextoDaMensagem(texto: string): string {
  const limpo = texto.trim();
  if (limpo === '') {
    throw new DadosDoMarketingInvalidosError('Escreva a mensagem.');
  }
  if (limpo.length > TAMANHO_MAXIMO_DA_MENSAGEM) {
    throw new DadosDoMarketingInvalidosError(
      `A mensagem tem no máximo ${TAMANHO_MAXIMO_DA_MENSAGEM} caracteres.`,
    );
  }
  const validacao = validarModelo(limpo, 'marketing');
  if (!validacao.valido) {
    throw new DadosDoMarketingInvalidosError(
      validacao.erros.map((erro) => erro.mensagem).join(' '),
    );
  }
  return limpo;
}
