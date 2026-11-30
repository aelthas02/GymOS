// Publicação nas redes (MktPublicar.html, T31a): situações e a regra de aprovação. TypeScript puro.
import { CANAIS_META, type CanalMeta } from '../../integracoes/domain/meta';
import { DadosDoMarketingInvalidosError, OperacaoDoMarketingNaoPermitidaError } from './erros';

export const MODELOS_DE_ARTE = [
  'promocao_do_mes',
  'aula_nova',
  'aluno_destaque',
  'aviso_de_horario',
] as const;
export type ModeloDeArte = (typeof MODELOS_DE_ARTE)[number];

export const CANAIS_DE_PUBLICACAO = CANAIS_META;
export type CanalDePublicacao = CanalMeta;

export const FORMATOS_DE_PUBLICACAO = ['feed', 'stories', 'status'] as const;
export type FormatoDePublicacao = (typeof FORMATOS_DE_PUBLICACAO)[number];

/** O Instagram recebe feed e stories; o Facebook, o feed; o WhatsApp, o status. */
export const FORMATOS_DO_CANAL: Readonly<
  Record<CanalDePublicacao, readonly FormatoDePublicacao[]>
> = {
  instagram: ['feed', 'stories'],
  facebook: ['feed'],
  whatsapp: ['status'],
};

export const SITUACOES_DA_PUBLICACAO = [
  'rascunho',
  'aguardando_aprovacao',
  'agendada',
  'publicada',
  'falhou',
] as const;
export type SituacaoDaPublicacao = (typeof SITUACOES_DA_PUBLICACAO)[number];

export interface EntregaDaPublicacao {
  canal: CanalDePublicacao;
  formato: FormatoDePublicacao;
  /** Id na rede; `null` quando a publicação falhou. */
  idExterno: string | null;
  erro: string | null;
  alcance: number;
  cliques: number;
  /** ISO; `null` antes da primeira leitura das métricas. */
  metricasEm: string | null;
}

export interface Publicacao {
  id: string;
  modeloDeArte: ModeloDeArte;
  titulo: string;
  texto: string;
  legenda: string;
  /** Legenda própria de um canal; sem ela vale a `legenda`. */
  legendas: Partial<Record<CanalDePublicacao, string>>;
  canais: CanalDePublicacao[];
  /** Imagem de fundo enviada pela academia ("Trocar imagem"). */
  imagemChave: string | null;
  /** "Usar logo e cores da academia". */
  usarIdentidade: boolean;
  arteFeedChave: string;
  arteStoriesChave: string;
  situacao: SituacaoDaPublicacao;
  /** Quando deve sair; `null` é "agora". */
  agendadaPara: Date | null;
  publicadaEm: Date | null;
  enviadaParaAprovacaoEm: Date | null;
  aprovadaPor: string | null;
  aprovadaEm: Date | null;
  entregas: EntregaDaPublicacao[];
  criadaPor: string | null;
  criadoEm: Date;
}

export interface DadosDaArte {
  modeloDeArte: ModeloDeArte;
  titulo: string;
  texto: string;
  imagemChave: string | null;
  usarIdentidade: boolean;
}

export interface DadosDaPublicacao extends DadosDaArte {
  legenda: string;
  legendas: Partial<Record<CanalDePublicacao, string>>;
  canais: CanalDePublicacao[];
}

export const LIMITES_DA_PUBLICACAO = { titulo: 80, texto: 120, legenda: 2_000 } as const;

export function validarPublicacao(dados: DadosDaPublicacao): DadosDaPublicacao {
  const titulo = dados.titulo.trim();
  const texto = dados.texto.trim();
  const canais = CANAIS_DE_PUBLICACAO.filter((canal) => dados.canais.includes(canal));
  if (!MODELOS_DE_ARTE.includes(dados.modeloDeArte)) {
    throw new DadosDoMarketingInvalidosError('Escolha um modelo de arte.');
  }
  if (titulo === '' || titulo.length > LIMITES_DA_PUBLICACAO.titulo) {
    throw new DadosDoMarketingInvalidosError(
      `O título da arte tem de 1 a ${LIMITES_DA_PUBLICACAO.titulo} caracteres.`,
    );
  }
  if (texto.length > LIMITES_DA_PUBLICACAO.texto) {
    throw new DadosDoMarketingInvalidosError(
      `O texto da arte tem no máximo ${LIMITES_DA_PUBLICACAO.texto} caracteres.`,
    );
  }
  const legendas = Object.fromEntries(
    canais
      .map((canal) => [canal, dados.legendas[canal]?.trim() ?? ''] as const)
      .filter(([, legenda]) => legenda !== ''),
  );
  if (
    [dados.legenda, ...Object.values(legendas)].some(
      (legenda) => legenda.length > LIMITES_DA_PUBLICACAO.legenda,
    )
  ) {
    throw new DadosDoMarketingInvalidosError(
      `A legenda tem no máximo ${LIMITES_DA_PUBLICACAO.legenda} caracteres.`,
    );
  }
  return { ...dados, titulo, texto, legenda: dados.legenda.trim(), legendas, canais };
}

export type DestinoDaPublicacao = 'publicar' | 'agendar' | 'aprovar';

/**
 * Para onde a publicação vai quando se pede para sair. Com "precisa de aprovação", quem não foi
 * aprovada espera o gerente; é a mesma conta na hora de executar um agendamento.
 */
export function destinoDaPublicacao(
  publicacao: Pick<Publicacao, 'aprovadaEm' | 'agendadaPara'>,
  precisaAprovacao: boolean,
  agora: Date,
): DestinoDaPublicacao {
  if (precisaAprovacao && !publicacao.aprovadaEm) {
    return 'aprovar';
  }
  return publicacao.agendadaPara && publicacao.agendadaPara > agora ? 'agendar' : 'publicar';
}

/** Publicada não muda mais; as outras, editadas, voltam a rascunho e perdem a aprovação. */
export function exigirEditavel(publicacao: Pick<Publicacao, 'situacao'>): void {
  if (publicacao.situacao === 'publicada') {
    throw new OperacaoDoMarketingNaoPermitidaError('A publicação já saiu e não pode ser mudada.');
  }
}

export function exigirSituacao(
  publicacao: Pick<Publicacao, 'situacao'>,
  aceitas: readonly SituacaoDaPublicacao[],
  mensagem: string,
): void {
  if (!aceitas.includes(publicacao.situacao)) {
    throw new OperacaoDoMarketingNaoPermitidaError(mensagem);
  }
}
