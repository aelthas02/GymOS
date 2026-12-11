import { centavos, formatarBrl } from '@gymos/shared-money';
import type { BadgeVariant } from '@gymos/ui';
import type { SituacaoDaNota } from '../models/notas';

/** Etiqueta da situação da nota, com as cores de FinNotas.html. */
export const SITUACAO_DA_NOTA: Readonly<
  Record<SituacaoDaNota, { readonly rotulo: string; readonly variante: BadgeVariant }>
> = {
  emitida: { rotulo: 'Emitida', variante: 'ok' },
  pendente: { rotulo: 'Pendente', variante: 'soon' },
  processando: { rotulo: 'Processando', variante: 'soon' },
  rejeitada: { rotulo: 'Rejeitada', variante: 'late' },
  cancelada: { rotulo: 'Cancelada', variante: 'off' },
};

export const PERIODOS = ['Hoje', '7 dias', 'Este mês', 'Trimestre', 'Ano'] as const;

/** Largura da barra do "Resumo por tipo": a maior é 100%. */
export function larguraDaBarra(valor: number, maior: number): string {
  return maior > 0 ? `${Math.round((valor * 100) / maior)}%` : '0%';
}

/** KPI de valor como em FinNotas.html: "R$ 54.900" (reais arredondados, sem centavos). */
export function reaisInteiros(valorCentavos: number): string {
  return formatarBrl(centavos(Math.round(valorCentavos / 100) * 100)).replace(/,00$/, '');
}

/** Baixa um arquivo recebido da API (ZIP da exportação). */
export function baixarArquivo(conteudo: Blob, nome: string, documento: Document): void {
  const url = URL.createObjectURL(conteudo);
  const link = documento.createElement('a');
  link.href = url;
  link.download = nome;
  link.click();
  URL.revokeObjectURL(url);
}
