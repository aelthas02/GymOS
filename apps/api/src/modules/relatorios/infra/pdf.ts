// PDF de texto e tabelas (A4 deitado) com as fontes padrão do formato, sem dependência. A codificação
// WinAnsi cobre o português; o que está fora dela é trocado antes.
import type { Documento, SecaoDoDocumento } from '../application/portas';
import { textoDaCelula } from './texto-da-celula';

const LARGURA = 842;
const ALTURA = 595;
const MARGEM = 40;
const UTIL = LARGURA - 2 * MARGEM;
/** Largura média de um caractere da Helvetica, em fração do tamanho da fonte. */
const LARGURA_DO_CARACTERE = 0.52;

const TROCAS: Readonly<Record<string, string>> = {
  '−': '-',
  '–': '-',
  '—': '-',
  '…': '...',
  '’': "'",
  '“': '"',
  '”': '"',
  ' ': ' ',
  ' ': ' ',
};

const literal = (texto: string): string =>
  [...texto]
    .map((c) => TROCAS[c] ?? c)
    .join('')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, '?')
    .replace(/[\\()]/g, (c) => `\\${c}`);

const cortar = (texto: string, largura: number, tamanho: number): string => {
  const cabem = Math.max(1, Math.floor(largura / (tamanho * LARGURA_DO_CARACTERE)));
  return texto.length <= cabem ? texto : `${texto.slice(0, Math.max(1, cabem - 3))}...`;
};

class Paginas {
  private readonly paginas: string[][] = [];
  private y = 0;

  constructor() {
    this.nova();
  }

  nova(): void {
    this.paginas.push([]);
    this.y = ALTURA - MARGEM;
  }

  /** Abre página quando não cabe a altura pedida. */
  reservar(altura: number): boolean {
    if (this.y - altura >= MARGEM) {
      return false;
    }
    this.nova();
    return true;
  }

  avancar(altura: number): void {
    this.y -= altura;
  }

  texto(valor: string, x: number, tamanho: number, negrito = false): void {
    this.paginas
      .at(-1)
      ?.push(
        `BT /${negrito ? 'F2' : 'F1'} ${tamanho} Tf ${x.toFixed(1)} ${this.y.toFixed(1)} Td (${literal(valor)}) Tj ET`,
      );
  }

  traco(): void {
    this.paginas
      .at(-1)
      ?.push(
        `0.8 G ${MARGEM} ${(this.y - 4).toFixed(1)} m ${LARGURA - MARGEM} ${(this.y - 4).toFixed(1)} l S 0 G`,
      );
  }

  conteudos(): string[] {
    return this.paginas.map((comandos) => comandos.join('\n'));
  }
}

function escreverSecao(paginas: Paginas, secao: SecaoDoDocumento): void {
  paginas.reservar(70);
  paginas.avancar(22);
  paginas.texto(secao.titulo, MARGEM, 13, true);
  paginas.avancar(15);
  paginas.texto(cortar(secao.subtitulo, UTIL, 9), MARGEM, 9);
  if (secao.aviso) {
    paginas.avancar(14);
    paginas.texto(cortar(secao.aviso, UTIL, 9), MARGEM, 9);
  }
  if (secao.colunas.length === 0 || secao.linhas.length === 0) {
    paginas.avancar(8);
    return;
  }
  // A primeira coluna é o rótulo da linha: ganha o dobro do espaço.
  const parte = UTIL / (secao.colunas.length + 1);
  const x = (i: number): number => MARGEM + (i === 0 ? 0 : parte * (i + 1));
  const largura = (i: number): number => (i === 0 ? parte * 2 : parte) - 6;
  const linha = (textos: readonly string[], negrito = false): void => {
    textos.forEach((texto, i) => paginas.texto(cortar(texto, largura(i), 9), x(i), 9, negrito));
    paginas.traco();
  };
  const cabecalho = (): void =>
    linha(
      secao.colunas.map((coluna) => coluna.rotulo),
      true,
    );
  paginas.avancar(18);
  cabecalho();
  const todas = [...secao.linhas, ...(secao.total ? [secao.total] : [])];
  todas.forEach((celulas, indice) => {
    paginas.avancar(15);
    if (paginas.reservar(0)) {
      paginas.avancar(10);
      cabecalho();
      paginas.avancar(15);
    }
    linha(
      secao.colunas.map((coluna, i) => textoDaCelula(celulas[i] ?? null, coluna.tipo)),
      secao.total !== null && indice === todas.length - 1,
    );
  });
  paginas.avancar(8);
}

export function gerarPdf(documento: Documento): Buffer {
  const paginas = new Paginas();
  paginas.avancar(10);
  paginas.texto(documento.titulo, MARGEM, 18, true);
  paginas.avancar(18);
  paginas.texto(documento.subtitulo, MARGEM, 10);
  documento.secoes.forEach((secao) => escreverSecao(paginas, secao));
  return montar(paginas.conteudos());
}

/** Objetos: catálogo, árvore de páginas, duas fontes e, por página, a página e o conteúdo. */
function montar(conteudos: readonly string[]): Buffer {
  const fonte = (nome: string): string =>
    `<< /Type /Font /Subtype /Type1 /BaseFont /${nome} /Encoding /WinAnsiEncoding >>`;
  const idDaPagina = (i: number): number => 5 + i * 2;
  const objetos: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${conteudos.map((_, i) => `${idDaPagina(i)} 0 R`).join(' ')}] /Count ${conteudos.length} >>`,
    fonte('Helvetica'),
    fonte('Helvetica-Bold'),
    ...conteudos.flatMap((conteudo, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARGURA} ${ALTURA}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${idDaPagina(i) + 1} 0 R >>`,
      `<< /Length ${Buffer.byteLength(conteudo, 'latin1')} >>\nstream\n${conteudo}\nendstream`,
    ]),
  ];
  let pdf = '%PDF-1.4\n';
  const posicoes = objetos.map((objeto, i) => {
    const posicao = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`;
    return posicao;
  });
  const inicioDaTabela = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  pdf += posicoes.map((posicao) => `${String(posicao).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioDaTabela}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
