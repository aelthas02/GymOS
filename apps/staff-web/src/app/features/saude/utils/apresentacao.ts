import { HttpErrorResponse } from '@angular/common/http';
import type { BadgeVariant } from '@gymos/ui';
import type { CampoDeMedida, EstadoDaTela, SituacaoDaAvaliacao, TipoQueVe } from '../models/saude';

export const estadoDoErro = (falha: unknown): EstadoDaTela =>
  falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro';

/** 824 → "82,4". Peso, gordura, massa magra e IMC sempre com uma casa. */
export const comUmaCasa = (decimos: number): string =>
  `${Math.trunc(decimos / 10)},${Math.abs(decimos % 10)}`;

/** Circunferências: 860 → "86"; 865 → "86,5". */
export const medidaCurta = (decimos: number): string => comUmaCasa(decimos).replace(/,0$/, '');

export const comUnidade = (
  decimos: number | null,
  unidade: string,
  formatar: (valor: number) => string = comUmaCasa,
): string => (decimos === null ? '—' : `${formatar(decimos)}${unidade}`);

/**
 * O que a pessoa digitou, em décimos: "82,4" → 824. Vazio é `null` (não medido); texto que não é
 * número com até uma casa é `undefined`.
 */
export function lerDecimos(texto: string): number | null | undefined {
  const limpo = texto.trim().replace('.', ',');
  if (limpo === '') {
    return null;
  }
  const partes = /^(\d{1,3})(?:,(\d))?$/.exec(limpo);
  return partes ? Number(partes[1]) * 10 + Number(partes[2] ?? 0) : undefined;
}

/** Altura em centímetros inteiros. */
export function lerInteiro(texto: string): number | null | undefined {
  const limpo = texto.trim();
  if (limpo === '') {
    return null;
  }
  return /^\d{1,3}$/.test(limpo) ? Number(limpo) : undefined;
}

const TOM: Readonly<Record<SituacaoDaAvaliacao, BadgeVariant>> = {
  em_dia: 'ok',
  vence_em: 'soon',
  refazer: 'late',
};

export const tomDaSituacao = (situacao: SituacaoDaAvaliacao): BadgeVariant => TOM[situacao];

export function textoDaSituacao(situacao: SituacaoDaAvaliacao, venceEmDias: number | null): string {
  if (situacao === 'refazer') {
    return 'Refazer';
  }
  if (situacao === 'em_dia') {
    return 'Em dia';
  }
  if (venceEmDias === 0) {
    return 'Vence hoje';
  }
  return `Vence em ${venceEmDias} ${venceEmDias === 1 ? 'dia' : 'dias'}`;
}

export const NOME_DO_CAMPO: Readonly<Record<CampoDeMedida, string>> = {
  peso: 'peso',
  altura: 'altura',
  gordura: 'gordura',
  massaMagra: 'massa magra',
  cintura: 'cintura',
  quadril: 'quadril',
  braco: 'braço',
};

const maiuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);

const emLista = (itens: readonly string[]): string =>
  itens.length < 2 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;

/** "Peso, altura e gordura". */
export const textoDosCampos = (campos: readonly CampoDeMedida[]): string =>
  maiuscula(emLista(campos.map((campo) => NOME_DO_CAMPO[campo])));

/** Como a tela Saúde chama os tipos padrão, na ordem em que os cita. */
const APELIDOS: ReadonlyMap<string, string> = new Map([
  ['nutricionista', 'nutri'],
  ['professor', 'professor'],
  ['gerente', 'gerência'],
  ['recepcao', 'recepção'],
]);

/** "Nutri, professor, gerência"; sem ninguém marcado, só o Administrador vê. */
export function textoDeQuemVe(
  tipos: readonly TipoQueVe[],
  escolhidos: ReadonlySet<string>,
): string {
  const ordem = [...APELIDOS.keys()];
  const posicao = (tipo: TipoQueVe): number => {
    const indice = ordem.indexOf(tipo.chave ?? '');
    return indice === -1 ? ordem.length : indice;
  };
  const nomes = tipos
    .filter((tipo) => escolhidos.has(tipo.tipoDeAcessoId))
    .sort((a, b) => posicao(a) - posicao(b))
    .map((tipo) => APELIDOS.get(tipo.chave ?? '') ?? tipo.nome);
  return nomes.length === 0 ? 'Só o administrador' : maiuscula(nomes.join(', '));
}
