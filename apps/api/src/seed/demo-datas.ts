import { somarDias } from '../modules/alunos/domain/datas';
import { diaDaSemana, instanteEmSaoPaulo } from '../modules/aulas/domain/aula';
import type { DataCivil } from '../modules/platform/domain/relogio';

// Datas da demonstração, todas relativas a "hoje": a demo nunca fica velha. Funções puras.

const TREINOS_NO_MES = 14;
/** Dias treinados (0 = segunda) em cada semana passada; a quarta para trás fica vazia. */
const DIAS_DO_HISTORICO: Readonly<Record<number, readonly number[]>> = {
  7: [0, 2, 4],
  6: [0, 1, 3, 4],
  5: [1, 3],
  3: [0, 1, 3],
  2: [0, 1, 3, 4],
  1: [0, 2, 3, 4],
};
const NOMES_DOS_DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

export const nomeDoDia = (dia: DataCivil): string => NOMES_DOS_DIAS[diaDaSemana(dia) - 1] ?? '';

export const segundaDe = (dia: DataCivil): DataCivil => somarDias(dia, 1 - diaDaSemana(dia));

/** O dia `numero` do mês que fica `mesesAtras` meses antes do mês de `hoje`. */
export function noMesAnterior(hoje: DataCivil, mesesAtras: number, numero: number): DataCivil {
  const data = new Date(
    Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1 - mesesAtras, numero),
  );
  return data.toISOString().slice(0, 10) as DataCivil;
}

/** Quantas semanas antes da semana de `hoje` o dia está (0 é a semana em curso). */
export const semanasAtras = (dia: DataCivil, hoje: DataCivil): number =>
  Math.round((Date.parse(segundaDe(hoje)) - Date.parse(segundaDe(dia))) / (7 * 86_400_000));

/**
 * Dias de treino anteriores a hoje: os desta semana, um em cada uma das três anteriores, o que
 * faltar para 14 no mês (hoje incluído) e, antes do mês em curso, o histórico das 8 semanas dos
 * gráficos. A quarta semana para trás fica vazia, para a sequência ser de 4 semanas. Antes do dia
 * 14 o mês não comporta 14 dias: entram todos os que já passaram.
 */
export function diasDeTreinoAnteriores(hoje: DataCivil): DataCivil[] {
  const mes = hoje.slice(0, 7);
  const segunda = segundaDe(hoje);
  const dias = new Set<DataCivil>();
  for (let dia = segunda; dia < hoje; dia = somarDias(dia, 1)) {
    dias.add(dia);
  }
  for (const semana of [1, 2, 3]) {
    dias.add(somarDias(segunda, 1 - 7 * semana));
  }
  const doMes: DataCivil[] = [];
  for (let dia = somarDias(hoje, -1); dia.startsWith(mes); dia = somarDias(dia, -1)) {
    if (!dias.has(dia) && semanasAtras(dia, hoje) !== 4) {
      doMes.push(dia);
    }
  }
  // Domingos só quando os outros dias não bastam.
  doMes.sort((a, b) => Number(diaDaSemana(a) === 7) - Number(diaDaSemana(b) === 7));
  let noMes = 1 + [...dias].filter((dia) => dia.startsWith(mes)).length;
  for (const dia of doMes) {
    if (noMes >= TREINOS_NO_MES) {
      break;
    }
    dias.add(dia);
    noMes += 1;
  }
  for (const [semana, daSemana] of Object.entries(DIAS_DO_HISTORICO)) {
    for (const indice of daSemana) {
      const dia = somarDias(segunda, indice - 7 * Number(semana));
      if (!dia.startsWith(mes)) {
        dias.add(dia);
      }
    }
  }
  return [...dias].sort();
}

/** O primeiro dia, de hoje em diante, que serve e cujo horário ainda não passou. */
export function proximoDia(
  hoje: DataCivil,
  agora: Date,
  horario: string,
  serve: (diaDaSemana: number) => boolean,
): DataCivil {
  let dia = hoje;
  while (!serve(diaDaSemana(dia)) || instanteEmSaoPaulo(dia, horario) <= agora) {
    dia = somarDias(dia, 1);
  }
  return dia;
}

/** Um instante de hoje, `minutosAtras` antes de agora, sem cair no dia anterior. */
export function hojeHa(hoje: DataCivil, agora: Date, minutosAtras: number): Date {
  const inicioDoDia = instanteEmSaoPaulo(hoje, '00:00').getTime();
  return new Date(Math.max(inicioDoDia, agora.getTime() - minutosAtras * 60_000));
}
