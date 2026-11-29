import { formatarDataBr, FUSO_DE_SAO_PAULO } from '@gymos/shared-pipes/formatadores';

function parteDe(instante: Date, opcoes: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('pt-BR', { ...opcoes, timeZone: FUSO_DE_SAO_PAULO }).format(
    instante,
  );
}

/** "Bom dia" até 11:59, "Boa tarde" das 12:00 às 17:59 e "Boa noite" depois, em São Paulo. */
export function saudacao(agora: Date): string {
  const hora = Number(formatarDataBr(agora, 'hora').slice(0, 2));
  if (hora < 12) {
    return 'Bom dia';
  }
  return hora < 18 ? 'Boa tarde' : 'Boa noite';
}

/** "Quinta, 19 de novembro". */
export function dataPorExtenso(agora: Date): string {
  const semana = parteDe(agora, { weekday: 'long' }).replace('-feira', '');
  const dia = parteDe(agora, { day: 'numeric', month: 'long' });
  return `${semana.charAt(0).toLocaleUpperCase('pt-BR')}${semana.slice(1)}, ${dia}`;
}
