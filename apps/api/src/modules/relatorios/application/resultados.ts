// Formato das respostas dos Relatórios: números prontos e o texto de apoio em português. O front só
// formata e desenha. Bloco e tabela têm uma forma só, que também vira aba do Excel e página do PDF.
import type { ChaveDeBloco, ChaveDeTabela } from '../domain/catalogo';
import type { Agrupamento } from '../domain/periodos';

export const TIPOS_DE_GRAFICO = [
  'barras',
  'barras-duplas',
  'rosca',
  'linha',
  'barras-horizontais',
  'mapa-de-calor',
] as const;
export type TipoDeGrafico = (typeof TIPOS_DE_GRAFICO)[number];

/** `brl` em centavos; `pontos-base` e `porcento` (inteiro de 0 a 100) são taxas. */
export const FORMATOS_DO_VALOR = ['brl', 'inteiro', 'pontos-base', 'porcento'] as const;
export type FormatoDoValor = (typeof FORMATOS_DO_VALOR)[number];

export interface SerieDoBloco {
  nome: string;
  valores: number[];
}

export interface Bloco {
  chave: ChaveDeBloco;
  titulo: string;
  subtitulo: string;
  grafico: TipoDeGrafico;
  formato: FormatoDoValor;
  /** Rótulos do eixo (meses, dias, planos). No mapa de calor, as colunas (dias). */
  categorias: string[];
  /** No mapa de calor, uma série por linha (turno). */
  series: SerieDoBloco[];
  /** Índice da categoria em destaque (barra verde com o valor em cima). */
  destaque: number | null;
  destaqueTexto: string | null;
  vazio: boolean;
}

/** `reais` é centavos mostrados sem "R$" nem centavos (relatório financeiro); `data` é `AAAA-MM-DD`. */
export const TIPOS_DE_COLUNA_DO_RELATORIO = [
  'texto',
  'inteiro',
  'decimal',
  'brl',
  'reais',
  'pontos-base',
  'data',
] as const;
export type TipoDeColunaDoRelatorio = (typeof TIPOS_DE_COLUNA_DO_RELATORIO)[number];

export interface ColunaDoRelatorio {
  chave: string;
  rotulo: string;
  tipo: TipoDeColunaDoRelatorio;
}

export type CelulaDoRelatorio = string | number | null;

export interface LinhaDoRelatorio {
  id: string;
  celulas: Record<string, CelulaDoRelatorio>;
  /** Intervalo do "Detalhar" (lançamentos); nulo sem detalhe. */
  detalhe: { de: string; ate: string } | null;
}

export interface Tabela {
  chave: ChaveDeTabela;
  titulo: string;
  /** Texto de apoio; nas tabelas calculadas, traz a fórmula. */
  subtitulo: string;
  colunas: ColunaDoRelatorio[];
  linhas: LinhaDoRelatorio[];
  total: Record<string, CelulaDoRelatorio> | null;
  /** Por que não há dados (relatório sem fonte no sistema, ou lista cortada na tela). */
  aviso: string | null;
}

/** Os filtros da tela. `forma` vale para os valores de pagamentos; `planoId` e `unidadeId`, para alunos. */
export interface FiltrosDoRelatorio {
  de: string;
  ate: string;
  unidadeId?: string;
  planoId?: string;
  forma?: string;
  agrupar: Agrupamento;
}
