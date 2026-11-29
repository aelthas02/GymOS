import { HttpErrorResponse } from '@angular/common/http';
import { formatarDataBr, formatarTempoRelativo } from '@gymos/shared-pipes/formatadores';
import type { BadgeVariant } from '@gymos/ui';
import type { AcessoAoVivo, Dispositivo, EstadoDaTela, FrequenciaDoAluno } from '../models/acesso';

export const estadoDoErro = (falha: unknown): EstadoDaTela =>
  falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro';

export function mensagemDaApi(erro: unknown, padrao: string): string {
  if (!(erro instanceof HttpErrorResponse)) {
    return padrao;
  }
  const mensagem: unknown = (erro.error as { message?: unknown } | null)?.message;
  if (typeof mensagem === 'string' && mensagem !== '') {
    return mensagem;
  }
  return Array.isArray(mensagem) && mensagem.length > 0 ? mensagem.join(' ') : padrao;
}

const NOMES_DOS_METODOS: Record<string, string> = {
  facial: 'Facial',
  biometria: 'Biometria',
  qr_code: 'QR Code',
  manual: 'Manual',
};

export const nomeDoMetodo = (metodo: string): string => NOMES_DOS_METODOS[metodo] ?? metodo;

/** Só a primeira letra vira minúscula; sigla no começo ("QR já usado") fica como está. */
export const emMinuscula = (texto: string): string =>
  /^\p{Lu}{2}/u.test(texto) ? texto : texto.charAt(0).toLocaleLowerCase('pt-BR') + texto.slice(1);

export function resultadoDoAcesso(acesso: AcessoAoVivo): { texto: string; tom: BadgeVariant } {
  const saida = acesso.direcao === 'saida' ? 'Saída' : null;
  if (acesso.resultado === 'negado') {
    const motivo = acesso.motivoTexto ? `: ${emMinuscula(acesso.motivoTexto)}` : '';
    return { texto: `Negado${motivo}`, tom: 'late' };
  }
  if (acesso.resultado === 'tolerancia') {
    return { texto: saida ?? 'Liberado (tolerância)', tom: 'soon' };
  }
  return { texto: saida ?? 'Liberado', tom: 'ok' };
}

export const horaDe = (iso: string | Date): string => formatarDataBr(iso, 'hora');

/** Dia do calendário de São Paulo (`yyyy-MM-dd`) de um instante. */
export function diaEmSaoPaulo(instante: string | Date): string {
  const [dia, mes, ano] = formatarDataBr(instante).split('/');
  return `${ano}-${mes}-${dia}`;
}

/** `05:00` → "5h"; `05:30` → "5h30". */
export function horaCheia(horario: string): string {
  const [hora = '0', minuto = '00'] = horario.split(':');
  return `${Number(hora)}h${minuto === '00' ? '' : minuto}`;
}

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** `2026-11` → "Novembro 2026". */
export function rotuloDoMes(mes: string): string {
  const [ano = '', numero = '1'] = mes.split('-');
  return `${MESES[Number(numero) - 1]} ${ano}`;
}

/** O mês de `agora` (São Paulo) e os anteriores, do mais novo ao mais antigo. */
export function ultimosMeses(agora: Date, quantidade: number): string[] {
  const [ano = 0, mes = 1] = diaEmSaoPaulo(agora).split('-').map(Number);
  return Array.from({ length: quantidade }, (_, i) =>
    new Date(Date.UTC(ano, mes - 1 - i, 1)).toISOString().slice(0, 7),
  );
}

const umaCasa = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const comUmaCasa = (valor: number): string => umaCasa.format(valor);

/**
 * Situação do aluno no mês. O nível do alerta vem da API; o tipo (sem treinar ou queda) vem de
 * `/alunos-em-risco`, quando o perfil pode ler essa lista.
 */
export function situacaoDoAluno(
  aluno: FrequenciaDoAluno,
  tipoDoAlerta: string | undefined,
): { texto: string; tom: BadgeVariant } {
  if (aluno.alerta === null) {
    return { texto: 'Regular', tom: 'ok' };
  }
  const tom: BadgeVariant = aluno.alerta === 'urgente' ? 'late' : 'soon';
  if (tipoDoAlerta === 'queda') {
    return { texto: 'Caiu na semana', tom };
  }
  const dias = aluno.diasSemTreinar;
  const semVir = tipoDoAlerta === 'sem_treinar' || aluno.alerta === 'urgente';
  return semVir && dias !== null
    ? { texto: `${dias} ${dias === 1 ? 'dia' : 'dias'} sem vir`, tom }
    : { texto: 'Atenção', tom };
}

/** "Facial + biometria", "QR Code". */
export function metodosDoDispositivo(metodos: readonly string[]): string {
  return ['facial', 'biometria', 'qr_code']
    .filter((metodo) => metodos.includes(metodo))
    .map((metodo, i) => (i > 0 ? emMinuscula(nomeDoMetodo(metodo)) : nomeDoMetodo(metodo)))
    .join(' + ');
}

export function statusDoDispositivo(
  dispositivo: Dispositivo,
  agora: Date,
): { texto: string; tom: BadgeVariant } {
  if (dispositivo.online) {
    return { texto: 'Online', tom: 'ok' };
  }
  const desde = dispositivo.ultimoBatimentoEm;
  return {
    texto: desde ? `Offline ${formatarTempoRelativo(desde, 'curta', agora)}` : 'Offline',
    tom: 'late',
  };
}
