import { Injectable } from '@nestjs/common';
import escreverPlanilha, { type CellObject, type SheetData } from 'write-excel-file/node';
import {
  type Documento,
  type FormatoDeExportacao,
  GeradorDeArquivo,
  type SecaoDoDocumento,
} from '../application/portas';
import type { CelulaDoRelatorio, TipoDeColunaDoRelatorio } from '../application/resultados';
import { gerarPdf } from './pdf';
import { textoDaCelula } from './texto-da-celula';

const LIMITE_DO_NOME_DA_ABA = 31;

/** Nome de aba do Excel: sem caracteres proibidos, até 31 e sem repetir. */
export function nomesDasAbas(titulos: readonly string[]): string[] {
  const usados = new Set<string>();
  return titulos.map((titulo) => {
    const base = titulo.replace(/[[\]:*?/\\]/g, ' ').slice(0, LIMITE_DO_NOME_DA_ABA);
    let nome = base;
    for (let n = 2; usados.has(nome.toLowerCase()); n += 1) {
      nome = `${base.slice(0, LIMITE_DO_NOME_DA_ABA - 3)} ${n}`;
    }
    usados.add(nome.toLowerCase());
    return nome;
  });
}

/** Número continua número no Excel (dinheiro em reais, taxa em porcentagem). */
function celulaDoExcel(
  valor: CelulaDoRelatorio,
  tipo: TipoDeColunaDoRelatorio,
  negrito = false,
): CellObject {
  const estilo = negrito ? { fontWeight: 'bold' as const } : {};
  if (valor === null) {
    return { ...estilo, value: undefined };
  }
  if (typeof valor === 'number') {
    if (tipo === 'brl' || tipo === 'reais') {
      return { ...estilo, type: Number, value: valor / 100, format: '#,##0.00' };
    }
    if (tipo === 'pontos-base') {
      return { ...estilo, type: Number, value: valor / 10_000, format: '0.0%' };
    }
    return { ...estilo, type: Number, value: valor };
  }
  return { ...estilo, type: String, value: textoDaCelula(valor, tipo) };
}

function dadosDaAba(secao: SecaoDoDocumento): SheetData {
  const linha = (celulas: readonly CelulaDoRelatorio[], negrito = false): CellObject[] =>
    secao.colunas.map((coluna, i) => celulaDoExcel(celulas[i] ?? null, coluna.tipo, negrito));
  const texto = (value: string, negrito = false): CellObject[] => [
    { type: String, value, ...(negrito ? { fontWeight: 'bold' as const } : {}) },
  ];
  return [
    texto(secao.titulo, true),
    texto(secao.subtitulo),
    ...(secao.aviso ? [texto(secao.aviso)] : []),
    [],
    secao.colunas.map((coluna) => ({
      type: String,
      value: coluna.rotulo,
      fontWeight: 'bold' as const,
    })),
    ...secao.linhas.map((celulas) => linha(celulas)),
    ...(secao.total ? [linha(secao.total, true)] : []),
  ];
}

/** Excel pelo `write-excel-file` (o mesmo do front) e PDF de texto, sem dependência nova. */
@Injectable()
export class GeradorDeArquivoLocal extends GeradorDeArquivo {
  async gerar(formato: FormatoDeExportacao, documento: Documento): Promise<Buffer> {
    if (formato === 'pdf') {
      return gerarPdf(documento);
    }
    const nomes = nomesDasAbas(documento.secoes.map((secao) => secao.titulo));
    return escreverPlanilha(
      documento.secoes.map((secao, i) => ({
        sheet: nomes[i] as string,
        data: dadosDaAba(secao),
        columns: secao.colunas.map((_, coluna) => ({ width: coluna === 0 ? 28 : 18 })),
      })),
    ).toBuffer();
  }
}
