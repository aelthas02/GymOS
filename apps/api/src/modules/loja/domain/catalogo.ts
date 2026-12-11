// Catálogo da Loja (T29): categorias, produtos e o estoque disponível. TypeScript puro; dinheiro em
// centavos inteiros.

/**
 * As cinco cores de antes (nomes) em hex: as mesmas dos cartões da grade de aulas. Os nomes ainda
 * chegam de clientes antigos e viram o hex; são também as sugestões do seletor.
 */
export const CORES_SUGERIDAS_DE_CATEGORIA = {
  verde: '#D7F5E8',
  azul: '#E6F1FB',
  laranja: '#FFE3CC',
  roxo: '#EEEDFE',
  amarelo: '#FFF3D6',
} as const;
export type NomeDeCorDeCategoria = keyof typeof CORES_SUGERIDAS_DE_CATEGORIA;
export const NOMES_DE_COR_DE_CATEGORIA = Object.keys(
  CORES_SUGERIDAS_DE_CATEGORIA,
) as NomeDeCorDeCategoria[];
export const COR_PADRAO_DA_CATEGORIA = CORES_SUGERIDAS_DE_CATEGORIA.verde;
/** `#RRGGBB`, ou `#RRGGBBAA` quando a cor tem transparência. */
export type CorDeCategoria = string;
export const FORMATO_DA_COR = /^#[0-9A-F]{6}([0-9A-F]{2})?$/;
/** Quantas cores personalizadas a academia guarda como opção. */
export const LIMITE_DE_CORES_PERSONALIZADAS = 24;

/** Nome antigo ou hex (maiúsculo, sem alfa opaco); `null` se não for cor. */
export function normalizarCorDeCategoria(entrada: string): CorDeCategoria | null {
  const texto = entrada.trim();
  if (texto in CORES_SUGERIDAS_DE_CATEGORIA) {
    return CORES_SUGERIDAS_DE_CATEGORIA[texto as NomeDeCorDeCategoria];
  }
  const hex = texto.toUpperCase();
  if (!FORMATO_DA_COR.test(hex)) {
    return null;
  }
  return hex.endsWith('FF') && hex.length === 9 ? hex.slice(0, 7) : hex;
}

/** Sem repetidas nem inválidas, na ordem em que vieram. */
export function validarCoresPersonalizadas(cores: readonly string[]): CorDeCategoria[] {
  const normalizadas = cores.map(normalizarCorDeCategoria);
  if (normalizadas.some((cor) => cor === null)) {
    throw new DadosDaLojaInvalidosError('Use cores em hex (#RRGGBB ou #RRGGBBAA).');
  }
  const unicas = [...new Set(normalizadas as CorDeCategoria[])];
  if (unicas.length > LIMITE_DE_CORES_PERSONALIZADAS) {
    throw new DadosDaLojaInvalidosError(
      `Guarde até ${LIMITE_DE_CORES_PERSONALIZADAS} cores personalizadas.`,
    );
  }
  return unicas;
}

export const LIMITE_DO_NOME_DA_CATEGORIA = 60;
export const LIMITE_DO_NOME_DO_PRODUTO = 120;
export const LIMITE_DO_SKU = 40;
export const LIMITE_DA_DESCRICAO = 500;
export const ESTOQUE_MAXIMO = 1_000_000;
export const PRECO_MAXIMO_CENTAVOS = 100_000_000;

export interface Categoria {
  id: string;
  nome: string;
  cor: CorDeCategoria;
  /** 1 é a primeira da vitrine. */
  posicao: number;
  ativa: boolean;
}

export interface DadosDaCategoria {
  nome: string;
  cor: CorDeCategoria;
  posicao: number;
  ativa: boolean;
}

export interface DadosDoProduto {
  nome: string;
  categoriaId: string;
  sku: string;
  precoCentavos: number;
  custoCentavos: number;
  estoqueMinimo: number;
  descricao: string;
  /** Chave no armazenamento da academia (pasta `loja`). */
  fotoChave: string | null;
  apareceNoApp: boolean;
  avisarEstoqueBaixo: boolean;
  ativo: boolean;
}

export interface Produto extends DadosDoProduto {
  id: string;
  /** Unidades na prateleira. */
  estoque: number;
  /** Unidades seguradas por pedidos que ainda não deram baixa. */
  reservado: number;
  criadoEm: Date;
}

export class DadosDaLojaInvalidosError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'DadosDaLojaInvalidosError';
  }
}

const inteiroEntre = (valor: number, minimo: number, maximo: number): boolean =>
  Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo;

export function validarCategoria(dados: DadosDaCategoria): DadosDaCategoria {
  const nome = dados.nome.trim();
  if (nome === '' || nome.length > LIMITE_DO_NOME_DA_CATEGORIA) {
    throw new DadosDaLojaInvalidosError('Informe o nome da categoria.');
  }
  const cor = normalizarCorDeCategoria(dados.cor);
  if (!cor) {
    throw new DadosDaLojaInvalidosError('Cor desconhecida.');
  }
  if (!inteiroEntre(dados.posicao, 1, 1000)) {
    throw new DadosDaLojaInvalidosError('A posição começa em 1.');
  }
  return { ...dados, nome, cor };
}

export function validarProduto(dados: DadosDoProduto): DadosDoProduto {
  const nome = dados.nome.trim();
  const sku = dados.sku.trim().toUpperCase();
  const descricao = dados.descricao.trim();
  if (nome === '' || nome.length > LIMITE_DO_NOME_DO_PRODUTO) {
    throw new DadosDaLojaInvalidosError('Informe o nome do produto.');
  }
  if (sku === '' || sku.length > LIMITE_DO_SKU) {
    throw new DadosDaLojaInvalidosError('Informe o código (SKU).');
  }
  if (!inteiroEntre(dados.precoCentavos, 1, PRECO_MAXIMO_CENTAVOS)) {
    throw new DadosDaLojaInvalidosError('O preço precisa ser maior que zero.');
  }
  if (!inteiroEntre(dados.custoCentavos, 0, PRECO_MAXIMO_CENTAVOS)) {
    throw new DadosDaLojaInvalidosError('O custo não pode ser negativo.');
  }
  if (!inteiroEntre(dados.estoqueMinimo, 0, ESTOQUE_MAXIMO)) {
    throw new DadosDaLojaInvalidosError('O estoque mínimo não pode ser negativo.');
  }
  if (descricao.length > LIMITE_DA_DESCRICAO) {
    throw new DadosDaLojaInvalidosError('A descrição passou do limite.');
  }
  return { ...dados, nome, sku, descricao };
}

export function validarEstoque(estoque: number): void {
  if (!inteiroEntre(estoque, 0, ESTOQUE_MAXIMO)) {
    throw new DadosDaLojaInvalidosError('O estoque precisa ser um número de 0 em diante.');
  }
}

/** O que ainda pode ser vendido: o que está na prateleira menos o que já está reservado. */
export const disponivelDe = (produto: Pick<Produto, 'estoque' | 'reservado'>): number =>
  produto.estoque - produto.reservado;

export const SITUACOES_DO_PRODUTO = ['ativo', 'estoque_baixo', 'sem_estoque', 'inativo'] as const;
export type SituacaoDoProduto = (typeof SITUACOES_DO_PRODUTO)[number];

export function situacaoDoProduto(
  produto: Pick<Produto, 'estoque' | 'reservado' | 'estoqueMinimo' | 'ativo'>,
): SituacaoDoProduto {
  if (!produto.ativo) {
    return 'inativo';
  }
  const disponivel = disponivelDe(produto);
  if (disponivel <= 0) {
    return 'sem_estoque';
  }
  return disponivel < produto.estoqueMinimo ? 'estoque_baixo' : 'ativo';
}

/** O aviso sai quando a baixa cruza o mínimo, e não a cada venda abaixo dele. */
export function cruzouOMinimo(antes: number, depois: number, minimo: number): boolean {
  return antes >= minimo && depois < minimo;
}

/** A categoria vai para a `posicao` pedida e as outras são renumeradas de 1 em diante. */
export function reposicionar(
  ids: readonly string[],
  id: string,
  posicao: number,
): Array<{ id: string; posicao: number }> {
  const outras = ids.filter((outra) => outra !== id);
  outras.splice(Math.min(Math.max(posicao, 1), outras.length + 1) - 1, 0, id);
  return outras.map((cada, indice) => ({ id: cada, posicao: indice + 1 }));
}

/** A barra de "Estoque dos produtos": cheia com seis vezes o mínimo padrão da loja. */
export function percentualDaBarra(estoque: number, minimoPadrao: number): number {
  const cheia = Math.max(1, minimoPadrao * 6);
  return Math.min(100, Math.max(0, Math.round((estoque * 100) / cheia)));
}
