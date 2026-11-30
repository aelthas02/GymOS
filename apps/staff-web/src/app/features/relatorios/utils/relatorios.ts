import { centavos, formatarBrl, formatarPercentual, pontosBase } from '@gymos/shared-money';
import type { ConfiguracaoDeTutorial } from '@gymos/ui';
import type {
  Bloco,
  ColunaDaTabela,
  FiltrosDaTela,
  LinhaDaTabela,
  TipoDeRelatorio,
} from '../models/relatorios';

const numeroBR = new Intl.NumberFormat('pt-BR');

export const dataBr = (dia: string): string => {
  const [ano, mes, d] = dia.split('-');
  return `${d}/${mes}/${ano}`;
};

export const periodoEmTexto = (de: string, ate: string): string => `${dataBr(de)} a ${dataBr(ate)}`;

const PERIODO = /^\s*(\d{2})\/(\d{2})\/(\d{4})\s*(?:a|até|-)\s*(\d{2})\/(\d{2})\/(\d{4})\s*$/i;

function dia(d: string, mes: string, ano: string): string | null {
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(d)));
  const iso = `${ano}-${mes}-${d}`;
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(iso) ? iso : null;
}

/** "01/06/2026 a 30/11/2026"; nulo quando não são duas datas válidas em ordem. */
export function lerPeriodo(texto: string): { de: string; ate: string } | null {
  const partes = PERIODO.exec(texto);
  if (!partes) {
    return null;
  }
  const [, d1, m1, a1, d2, m2, a2] = partes as unknown as string[];
  const de = dia(d1 as string, m1 as string, a1 as string);
  const ate = dia(d2 as string, m2 as string, a2 as string);
  return de && ate && de <= ate ? { de, ate } : null;
}

/** Consulta dos blocos e tabelas: os filtros sem o tipo e sem os vazios. */
export function consultaDosFiltros(filtros: FiltrosDaTela): Omit<FiltrosDaTela, 'tipo'> {
  return {
    de: filtros.de,
    ate: filtros.ate,
    agrupar: filtros.agrupar,
    ...(filtros.unidadeId ? { unidadeId: filtros.unidadeId } : {}),
    ...(filtros.planoId ? { planoId: filtros.planoId } : {}),
    ...(filtros.forma ? { forma: filtros.forma } : {}),
  };
}

/** Texto de um valor de gráfico no formato do bloco. */
export function valorDoBloco(formato: Bloco['formato'], valor: number): string {
  switch (formato) {
    case 'brl':
      return formatarBrl(centavos(valor));
    case 'pontos-base':
      return formatarPercentual(pontosBase(valor), 1);
    case 'porcento':
      return `${valor}%`;
    default:
      return numeroBR.format(valor);
  }
}

export function textoDaCelula(coluna: ColunaDaTabela, celulas: LinhaDaTabela['celulas']): string {
  const valor = celulas[coluna.chave];
  if (valor === null || valor === undefined) {
    return '—';
  }
  if (typeof valor === 'string') {
    return coluna.tipo === 'data' ? dataBr(valor) : valor;
  }
  switch (coluna.tipo) {
    case 'brl':
      return formatarBrl(centavos(valor));
    case 'reais':
      return numeroBR.format(Math.round(valor / 100));
    case 'pontos-base':
      return formatarPercentual(pontosBase(valor), 1);
    case 'decimal':
      return numeroBR.format(valor);
    default:
      return String(valor);
  }
}

/** Parâmetros de "Ver relatório financeiro" (`/relatorios?origem=financeiro&…`, T21). */
export interface Origem {
  periodo?: string;
  de?: string;
  ate?: string;
  unidadeId?: string;
  planoId?: string;
  forma?: string;
}

export function lerOrigem(parametro: (nome: string) => string | null): Origem | null {
  if (parametro('origem') !== 'financeiro') {
    return null;
  }
  const origem: Origem = {};
  for (const nome of ['periodo', 'de', 'ate', 'unidadeId', 'planoId', 'forma'] as const) {
    const valor = parametro(nome);
    if (valor) {
      origem[nome] = valor;
    }
  }
  return origem;
}

export const TIPO_PADRAO: TipoDeRelatorio = 'financeiro';

/** TutRelatorios.html. */
export const TUTORIAL_RELATORIOS: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'filtros', numero: 1, texto: 'Escolha o tipo de relatório e os filtros' },
    { alvo: 'principal', numero: 2, texto: 'Gráfico principal do período' },
    { alvo: 'prontos', numero: 3, texto: 'Relatórios prontos para abrir já filtrados' },
    { alvo: 'tabela', numero: 4, texto: 'Valores detalhados que formam os gráficos' },
    { alvo: 'cabecalho', numero: 5, texto: 'Imprima ou exporte o relatório' },
  ],
};
