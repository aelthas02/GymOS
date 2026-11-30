import { centavos, pontosBase } from '@gymos/shared-money';
import { formatarBrl, formatarDataBr, formatarPercentual } from '@gymos/shared-pipes/formatadores';
import type { DataCivil } from '../../platform/domain/relogio';
import type { CelulaDoRelatorio, TipoDeColunaDoRelatorio } from '../application/resultados';

/** O valor como aparece escrito (PDF e colunas de texto do Excel). */
export function textoDaCelula(valor: CelulaDoRelatorio, tipo: TipoDeColunaDoRelatorio): string {
  if (valor === null) {
    return '-';
  }
  if (typeof valor === 'string') {
    return tipo === 'data' ? formatarDataBr(valor as DataCivil) : valor;
  }
  switch (tipo) {
    case 'brl':
    case 'reais':
      return formatarBrl(centavos(valor));
    case 'pontos-base':
      return formatarPercentual(pontosBase(valor));
    case 'decimal':
      return valor.toFixed(1).replace('.', ',');
    default:
      return String(valor);
  }
}
