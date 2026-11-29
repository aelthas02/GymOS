import { HttpErrorResponse } from '@angular/common/http';
import { centavos, formatarBrl } from '@gymos/shared-money';
import { type BadgeVariant, cssVar } from '@gymos/ui';
import type { CorDeCategoria, EstadoDaTela, PedidoDoPainel, Produto } from '../models/loja';

export const estadoDoErro = (falha: unknown): EstadoDaTela =>
  falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro';

export const reais = (valorEmCentavos: number): string => formatarBrl(centavos(valorEmCentavos));

/** Os indicadores mostram o valor sem centavos: "R$ 6.600". */
export const reaisInteiros = (valorEmCentavos: number): string =>
  reais(Math.round(valorEmCentavos / 100) * 100).replace(/,00$/, '');

export const CORES: ReadonlyArray<{ cor: CorDeCategoria; nome: string }> = [
  { cor: 'verde', nome: 'Verde' },
  { cor: 'azul', nome: 'Azul' },
  { cor: 'laranja', nome: 'Laranja' },
  { cor: 'roxo', nome: 'Roxo' },
  { cor: 'amarelo', nome: 'Amarelo' },
];

/** As cores das categorias são as mesmas dos cartões da grade de aulas. */
export const corDaCategoria = (cor: CorDeCategoria): string => cssVar(`aula-${cor}`);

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
