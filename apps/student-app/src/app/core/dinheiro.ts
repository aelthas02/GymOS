import { centavos, formatarBrl } from '@gymos/shared-money';

export const reais = (valor: number): string => formatarBrl(centavos(valor));
