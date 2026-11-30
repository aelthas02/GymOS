import { centavos, formatarBrl } from '@gymos/shared-money';
import type { AgendaCelula, AgendaDia, AgendaEstado, AgendaLinha, BadgeVariant } from '@gymos/ui';
import type {
  ConsultaDeNutricao,
  GradeDeNutricao,
  SituacaoDaConsulta,
  TipoDeConsulta,
} from '../models/nutricao';

// Só apresentação: as situações, os totais e o que se pode fazer vêm prontos da API.

const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const DIAS_POR_EXTENSO = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const emUtc = (data: string): Date => new Date(`${data}T00:00:00Z`);

/** 1 (segunda) a 7 (domingo). */
const diaDaSemana = (data: string): number => emUtc(data).getUTCDay() || 7;
const diaDoMes = (data: string): number => emUtc(data).getUTCDate();
const mesDe = (data: string): string => MESES[emUtc(data).getUTCMonth()] ?? '';

export function somarDias(data: string, dias: number): string {
  const nova = emUtc(data);
  nova.setUTCDate(nova.getUTCDate() + dias);
  return nova.toISOString().slice(0, 10);
}

/** "14h00". */
export const horaDaConsulta = (horario: string): string => horario.replace(':', 'h');

/** "08h"; com minutos, "08h30". */
export const horaCurta = (horario: string): string => horaDaConsulta(horario).replace(/h00$/, 'h');

/** "Hoje 14h00", "Amanhã 09h00", "Seg 23, 10h00". */
export function quandoDaConsulta(
  consulta: Pick<ConsultaDeNutricao, 'dia' | 'data' | 'horario'>,
): string {
  const hora = horaDaConsulta(consulta.horario);
  if (consulta.dia === 'hoje') {
    return `Hoje ${hora}`;
  }
  if (consulta.dia === 'amanha') {
    return `Amanhã ${hora}`;
  }
  return `${DIAS_CURTOS[diaDaSemana(consulta.data) - 1]} ${diaDoMes(consulta.data)}, ${hora}`;
}

export const NOME_DO_TIPO: Readonly<Record<TipoDeConsulta, string>> = {
  primeira: 'Primeira consulta',
  retorno: 'Retorno',
};

export const SITUACAO_DA_CONSULTA: Readonly<
  Record<SituacaoDaConsulta, { texto: string; tom: BadgeVariant; agenda: AgendaEstado }>
> = {
  confirmada: { texto: 'Confirmada', tom: 'ok', agenda: 'confirmada' },
  aguardando: { texto: 'Aguardando', tom: 'soon', agenda: 'aguardando' },
  realizada: { texto: 'Realizada', tom: 'off', agenda: 'realizada' },
  cancelada: { texto: 'Cancelada', tom: 'late', agenda: 'cancelada' },
  nao_compareceu: { texto: 'Não compareceu', tom: 'late', agenda: 'nao-compareceu' },
};

/** "R$ 2.100" (sem centavos quando redondo). */
export const reais = (valorCentavos: number): string =>
  formatarBrl(centavos(valorCentavos)).replace(/,00$/, '');

export const nomeDoMes = (data: string): string => {
  const mes = mesDe(data);
  return mes.charAt(0).toUpperCase() + mes.slice(1);
};

/** "16 a 20 de novembro"; virando o mês, "30 de novembro a 4 de dezembro". */
export function rotuloDaSemana(dias: readonly string[]): string {
  const primeiro = dias[0];
  const ultimo = dias.at(-1);
  if (!primeiro || !ultimo) {
    return '';
  }
  const fim = `${diaDoMes(ultimo)} de ${mesDe(ultimo)}`;
  return mesDe(primeiro) === mesDe(ultimo)
    ? `${diaDoMes(primeiro)} a ${fim}`
    : `${diaDoMes(primeiro)} de ${mesDe(primeiro)} a ${fim}`;
}

const emSequencia = (dias: readonly number[]): boolean =>
  dias.length > 2 && dias.every((dia, i) => i === 0 || dia === (dias[i - 1] ?? 0) + 1);

const emLista = (itens: readonly string[]): string =>
  itens.length < 2 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;

/** "Atendimento de segunda a sexta, das 08h às 17h". */
export function textoDoAtendimento(dias: readonly number[], inicio: string, fim: string): string {
  const nomes = dias.map((dia) => DIAS_POR_EXTENSO[dia - 1] ?? '');
  const quais = emSequencia(dias) ? `de ${nomes[0]} a ${nomes.at(-1)}` : `: ${emLista(nomes)}`;
  const separador = quais.startsWith(':') ? '' : ' ';
  return `Atendimento${separador}${quais}, das ${horaCurta(inicio)} às ${horaCurta(fim)}`;
}

/** "Seg a Sex, 08h às 17h". */
export function resumoDoAtendimento(dias: readonly number[], inicio: string, fim: string): string {
  const nomes = dias.map((dia) => DIAS_CURTOS[dia - 1] ?? '');
  const quais = emSequencia(dias) ? `${nomes[0]} a ${nomes.at(-1)}` : emLista(nomes);
  return `${quais}, ${horaCurta(inicio)} às ${horaCurta(fim)}`;
}

export const OPCOES_DE_DIAS: readonly { dia: number; nome: string }[] = DIAS_CURTOS.map(
  (nome, indice) => ({ dia: indice + 1, nome }),
);

export interface CelulaDaAgenda extends AgendaCelula {
  readonly consultaId: string | null;
  readonly data: string;
  readonly horario: string;
}

/** A grade da API no formato do `ui-agenda-grid`. */
export function paraAgenda(grade: GradeDeNutricao): { dias: AgendaDia[]; linhas: AgendaLinha[] } {
  return {
    dias: grade.dias.map((data) => ({
      label: `${DIAS_CURTOS[diaDaSemana(data) - 1]} ${diaDoMes(data)}`,
      hoje: data === grade.hoje,
    })),
    linhas: grade.linhas.map((linha) => {
      const hora = String(linha.hora).padStart(2, '0');
      return {
        hora: `${hora}h`,
        celulas: linha.celulas.map((celula, indice): CelulaDaAgenda => {
          const nome = celula.nome
            ? `${celula.nome}${celula.outras > 0 ? ` +${celula.outras}` : ''}`
            : undefined;
          return {
            estado:
              celula.estado === 'livre' || celula.estado === 'almoco'
                ? celula.estado
                : SITUACAO_DA_CONSULTA[celula.estado].agenda,
            ...(nome ? { nome } : {}),
            consultaId: celula.consultaId,
            data: grade.dias[indice] ?? '',
            horario: `${hora}:00`,
          };
        }),
      };
    }),
  };
}

/** "150" → 15000; "150,50" → 15050; texto que não é um valor, nulo. */
export function lerCentavos(texto: string): number | null {
  const partes = /^(\d{1,5})(?:[,.](\d{1,2}))?$/.exec(texto.trim().replace(/^R\$\s*/, ''));
  return partes ? Number(partes[1]) * 100 + Number((partes[2] ?? '').padEnd(2, '0')) : null;
}
