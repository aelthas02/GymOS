import { HttpErrorResponse } from '@angular/common/http';
import { centavos, formatarBrl } from '@gymos/shared-money';
import { type BadgeVariant, cssVar, tokens } from '@gymos/ui';
import type { CorDeCategoria, EstadoDaTela, PedidoDoPainel, Produto } from '../models/loja';

export const estadoDoErro = (falha: unknown): EstadoDaTela =>
  falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro';

export const reais = (valorEmCentavos: number): string => formatarBrl(centavos(valorEmCentavos));

/** Os indicadores mostram o valor sem centavos: "R$ 6.600". */
export const reaisInteiros = (valorEmCentavos: number): string =>
  reais(Math.round(valorEmCentavos / 100) * 100).replace(/,00$/, '');

/** As cinco cores de antes, em hex (as mesmas dos cartões da grade de aulas), e o nome delas. */
const CORES_DE_ANTES: ReadonlyArray<{ nome: string; rotulo: string; hex: string }> = [
  { nome: 'verde', rotulo: 'Verde', hex: tokens['aula-verde'] },
  { nome: 'azul', rotulo: 'Azul', hex: tokens['aula-azul'] },
  { nome: 'laranja', rotulo: 'Laranja', hex: tokens['aula-laranja'] },
  { nome: 'roxo', rotulo: 'Roxo', hex: tokens['aula-roxo'] },
  { nome: 'amarelo', rotulo: 'Amarelo', hex: tokens['aula-amarelo'] },
];

/** Sugestões até a API responder (a API devolve as mesmas). */
export const CORES_SUGERIDAS: readonly string[] = CORES_DE_ANTES.map((cor) => cor.hex);
export const COR_PADRAO_DA_CATEGORIA = tokens['aula-verde'];

/** Nome antigo ou hex em `#RRGGBB`/`#RRGGBBAA` maiúsculo, para comparar cores. */
export const normalizarCor = (cor: CorDeCategoria): string =>
  CORES_DE_ANTES.find((antiga) => antiga.nome === cor)?.hex ?? cor.toUpperCase();

/** "Verde" para as cinco de antes; as demais, pelo hex. */
export const nomeDaCor = (cor: CorDeCategoria): string => {
  const hex = normalizarCor(cor);
  return CORES_DE_ANTES.find((antiga) => antiga.hex === hex)?.rotulo ?? `Cor ${hex}`;
};

/** O fundo da categoria; um nome antigo (antes da migração) segue o tema, como na grade de aulas. */
export const corDaCategoria = (cor: CorDeCategoria): string =>
  CORES_DE_ANTES.some((antiga) => antiga.nome === cor)
    ? cssVar(`aula-${cor as 'verde' | 'azul' | 'laranja' | 'roxo' | 'amarelo'}`)
    : cor;

export const COR_DO_INATIVO = cssVar('badge-off-bg');

interface Etiqueta {
  texto: string;
  tom: BadgeVariant;
}

export const SITUACAO_DO_PRODUTO: Readonly<Record<Produto['situacao'], Etiqueta>> = {
  ativo: { texto: 'Ativo', tom: 'ok' },
  estoque_baixo: { texto: 'Estoque baixo', tom: 'soon' },
  sem_estoque: { texto: 'Sem estoque', tom: 'late' },
  inativo: { texto: 'Inativo', tom: 'off' },
};

export const SITUACAO_DO_PEDIDO: Readonly<Record<PedidoDoPainel['situacao'], Etiqueta>> = {
  pagamento_pendente: { texto: 'Pagamento pendente', tom: 'late' },
  aguardando_retirada: { texto: 'Aguardando retirada', tom: 'soon' },
  entregue: { texto: 'Entregue', tom: 'ok' },
  cancelado: { texto: 'Cancelado', tom: 'off' },
};

export const NOTA_DO_PEDIDO: Readonly<Record<PedidoDoPainel['nota'], Etiqueta>> = {
  aguardando_pagamento: { texto: 'Aguardando pagamento', tom: 'off' },
  pendente: { texto: 'NFC-e pendente', tom: 'soon' },
  processando: { texto: 'NFC-e processando', tom: 'soon' },
  emitida: { texto: 'NFC-e emitida', tom: 'ok' },
  rejeitada: { texto: 'NFC-e rejeitada', tom: 'late' },
  cancelada: { texto: 'NFC-e cancelada', tom: 'off' },
  sem_nota: { texto: 'Sem nota', tom: 'off' },
};

export const NOME_DA_ENTREGA: Readonly<Record<PedidoDoPainel['entrega'], string>> = {
  retirada: 'Retirar no balcão',
  entrega: 'Entrega na academia',
};

/** "a, b e c". */
export const listaEmTexto = (itens: readonly string[]): string =>
  itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : (itens[0] ?? '');

/** "10" ou "12,5" viram pontos-base; texto que não é percentual vira nulo. */
export function lerPercentual(texto: string): number | null {
  const achado = /^(\d{1,3})(?:,(\d{1,2}))?$/.exec(texto.trim());
  return achado ? Number(achado[1]) * 100 + Number((achado[2] ?? '').padEnd(2, '0')) : null;
}

export const percentualEmTexto = (pontosBase: number): string =>
  String(pontosBase / 100).replace('.', ',');
