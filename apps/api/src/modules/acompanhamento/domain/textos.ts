import type { DataCivil } from '../../platform/domain/relogio';
import { type DadosDaMeta, REGRAS_DA_META } from './meta';

// Textos do acompanhamento em português do Brasil: números com vírgula, datas e a frase da meta.

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "82,4", "18" (sem casa quando inteiro). */
export function numero(valor: number, casas = 1): string {
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 });
}

/** "+0,8", "−1,2", "0". */
export function comSinal(valor: number, casas = 1): string {
  const arredondado = Number(valor.toFixed(casas));
  if (arredondado === 0) {
    return '0';
  }
  return `${arredondado > 0 ? '+' : '−'}${numero(Math.abs(arredondado), casas)}`;
}

/** "30/04/2027". */
export function dataBr(dia: DataCivil): string {
  const [ano, mes, d] = dia.split('-');
  return `${d}/${mes}/${ano}`;
}

/** "12/nov". */
export function diaEMes(dia: DataCivil): string {
  return `${dia.slice(8, 10)}/${MESES[Number(dia.slice(5, 7)) - 1] ?? ''}`;
}

/** "mar/2025". */
export function mesEAno(dia: DataCivil): string {
  return `${MESES[Number(dia.slice(5, 7)) - 1] ?? ''}/${dia.slice(0, 4)}`;
}

/** "21,3%", "82,4 kg", "4 por semana". */
export function valorDaMeta(tipo: DadosDaMeta['tipo'], valor: number): string {
  return `${numero(valor)}${REGRAS_DA_META[tipo].sufixo}`;
}

/** "Reduzir gordura para 18% até 30/04/2027". */
export function fraseDaMeta(meta: DadosDaMeta): string {
  const sobe = meta.valorAlvo > meta.valorInicial;
  const alvo = valorDaMeta(meta.tipo, meta.valorAlvo);
  const ate = `até ${dataBr(meta.prazo)}`;
  switch (meta.tipo) {
    case 'gordura':
      return `${sobe ? 'Aumentar' : 'Reduzir'} gordura para ${alvo} ${ate}`;
    case 'peso':
      return `${sobe ? 'Ganhar peso até' : 'Reduzir o peso para'} ${alvo} ${ate}`;
    case 'massa_magra':
      return `${sobe ? 'Aumentar' : 'Reduzir'} massa magra para ${alvo} ${ate}`;
    case 'carga':
      return `${meta.exercicio ?? 'Exercício'} com ${alvo} ${ate}`;
    case 'frequencia':
      return `Treinar ${numero(meta.valorAlvo)} ${meta.valorAlvo === 1 ? 'vez' : 'vezes'} por semana ${ate}`;
  }
}

/** "−0,8 p.p. por mês". */
export function ritmoPorMes(tipo: DadosDaMeta['tipo'], ritmo: number): string {
  return `${comSinal(ritmo)} ${REGRAS_DA_META[tipo].ritmo} por mês`;
}
