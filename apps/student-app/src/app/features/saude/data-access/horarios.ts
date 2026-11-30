import { diaEmSaoPaulo, diaEMes, horaCurta } from '../../../core/datas';

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const UM_DIA_MS = 86_400_000;

/** "hoje 15h", "quinta 15h" nos próximos seis dias, ou "14/dez 15h". */
export function quandoEOHorario(data: string, horario: string, agora: Date): string {
  const dias = Math.round((Date.parse(data) - Date.parse(diaEmSaoPaulo(agora))) / UM_DIA_MS);
  const dia =
    dias === 0
      ? 'hoje'
      : dias === 1
        ? 'amanhã'
        : dias > 1 && dias < 7
          ? (DIAS[new Date(data).getUTCDay()] ?? '')
          : diaEMes(data);
  return `${dia} ${horaCurta(horario)}`;
}
