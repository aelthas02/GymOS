// Desenho das artes (T31a): um SVG por formato, a partir do modelo, do texto e da identidade da
// academia. TypeScript puro; quem transforma em PNG é a porta `RenderizadorDeArte`. Todo texto é
// escapado e as imagens entram como `data:`: o SVG não busca nada fora dele.
import { corSobre } from '../../integracoes/domain/pwa';
import type { FonteDosTitulos } from './regras';
import type { ModeloDeArte } from './publicacao';

export const FORMATOS_DA_ARTE = {
  feed: { largura: 1080, altura: 1080 },
  stories: { largura: 1080, altura: 1920 },
} as const;
export type FormatoDaArte = keyof typeof FORMATOS_DA_ARTE;

/** Nome e cor de cada modelo, como aparecem em MktPublicar.html. */
export const CATALOGO_DE_ARTES: Readonly<Record<ModeloDeArte, { nome: string; cor: string }>> = {
  promocao_do_mes: { nome: 'Promoção do mês', cor: '#22C98A' },
  aula_nova: { nome: 'Aula nova', cor: '#3AA6F0' },
  aluno_destaque: { nome: 'Aluno destaque', cor: '#FF8A3D' },
  aviso_de_horario: { nome: 'Aviso de horário', cor: '#A78BFA' },
};

export const PESO_DA_FONTE: Readonly<Record<FonteDosTitulos, number>> = {
  inter_bold: 700,
  inter_semibold: 600,
  inter_regular: 400,
};

export interface ImagemDaArte {
  tipo: 'image/png' | 'image/jpeg' | 'image/svg+xml';
  conteudo: Buffer;
}

export interface PedidoDeDesenho {
  formato: FormatoDaArte;
  titulo: string;
  texto: string;
  cor: string;
  rotulo: string;
  pesoDoTitulo: number;
  rodape: string;
  /** Nome da academia, no alto da arte. */
  academia: string;
  logotipo: ImagemDaArte | null;
  fundo: ImagemDaArte | null;
}

/** Tabulação e quebra de linha são os únicos controles que o XML aceita. */
const aceitoNoXml = (caractere: string): boolean =>
  caractere >= ' ' || ['\t', '\n', '\r'].includes(caractere);

export function escaparXml(texto: string): string {
  // Caracteres de controle não são XML válido e derrubariam o desenho.
  return [...texto]
    .filter(aceitoNoXml)
    .join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Quebra por palavras num limite de caracteres; palavra maior que a linha é cortada. */
export function quebrarEmLinhas(texto: string, porLinha: number, maximo: number): string[] {
  const linhas: string[] = [];
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const pedacos = palavra.match(new RegExp(`.{1,${porLinha}}`, 'gu')) ?? [];
    for (const pedaco of pedacos) {
      const atual = linhas.at(-1);
      if (atual !== undefined && `${atual} ${pedaco}`.length <= porLinha) {
        linhas[linhas.length - 1] = `${atual} ${pedaco}`;
      } else {
        linhas.push(pedaco);
      }
    }
  }
  if (linhas.length <= maximo) {
    return linhas;
  }
  const visiveis = linhas.slice(0, maximo);
  visiveis[maximo - 1] = `${(visiveis[maximo - 1] ?? '').slice(0, porLinha - 1)}…`;
  return visiveis;
}

const dataUri = ({ tipo, conteudo }: ImagemDaArte): string =>
  `data:${tipo};base64,${conteudo.toString('base64')}`;

function linhasDeTexto(
  linhas: readonly string[],
  opcoes: { x: number; y: number; tamanho: number; peso: number; cor: string },
): string {
  return linhas
    .map(
      (linha, indice) =>
        `<text x="${opcoes.x}" y="${opcoes.y + indice * Math.round(opcoes.tamanho * 1.2)}" ` +
        `text-anchor="middle" font-family="Inter" font-size="${opcoes.tamanho}" ` +
        `font-weight="${opcoes.peso}" fill="${opcoes.cor}">${escaparXml(linha)}</text>`,
    )
    .join('');
}

/** Largura média de um caractere em relação ao tamanho da fonte (Inter). */
const LARGURA_DO_CARACTERE = 0.58;
const MARGEM = 90;

export function desenharArte(pedido: PedidoDeDesenho): string {
  const { largura, altura } = FORMATOS_DA_ARTE[pedido.formato];
  const meio = largura / 2;
  // Sobre uma foto, o texto é sempre claro, com a cor da academia escurecendo o fundo.
  const tinta = pedido.fundo ? '#FFFFFF' : corSobre(pedido.cor);
  const util = largura - MARGEM * 2;
  const titulo = quebrarEmLinhas(pedido.titulo, Math.floor(util / (88 * LARGURA_DO_CARACTERE)), 4);
  const texto = quebrarEmLinhas(pedido.texto, Math.floor(util / (46 * LARGURA_DO_CARACTERE)), 3);
  const alturaDoBloco = titulo.length * 106 + (texto.length > 0 ? 40 + texto.length * 56 : 0);
  const topo = Math.round((altura - alturaDoBloco) / 2) + 88;

  const fundo = pedido.fundo
    ? `<image x="0" y="0" width="${largura}" height="${altura}" ` +
      `preserveAspectRatio="xMidYMid slice" href="${dataUri(pedido.fundo)}"/>` +
      `<rect width="${largura}" height="${altura}" fill="#0C1722" opacity="0.45"/>` +
      `<rect width="${largura}" height="18" fill="${pedido.cor}"/>`
    : `<rect width="${largura}" height="${altura}" fill="${pedido.cor}"/>` +
      `<rect width="${largura}" height="${altura}" fill="url(#sombra)"/>`;

  const logotipo = pedido.logotipo
    ? `<rect x="${largura - MARGEM - 140}" y="${altura - MARGEM - 100}" width="140" height="140" ` +
      `rx="24" fill="#FFFFFF"/>` +
      `<image x="${largura - MARGEM - 128}" y="${altura - MARGEM - 88}" width="116" ` +
      `height="116" preserveAspectRatio="xMidYMid meet" href="${dataUri(pedido.logotipo)}"/>`
    : '';

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" ` +
    `viewBox="0 0 ${largura} ${altura}">` +
    '<defs><linearGradient id="sombra" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#000000" stop-opacity="0"/>' +
    '<stop offset="1" stop-color="#000000" stop-opacity="0.28"/></linearGradient></defs>' +
    fundo +
    linhasDeTexto([`${pedido.academia} · ${pedido.rotulo}`], {
      x: meio,
      y: MARGEM + 36,
      tamanho: 34,
      peso: 600,
      cor: tinta,
    }) +
    linhasDeTexto(titulo, {
      x: meio,
      y: topo,
      tamanho: 88,
      peso: pedido.pesoDoTitulo,
      cor: tinta,
    }) +
    linhasDeTexto(texto, {
      x: meio,
      y: topo + titulo.length * 106 + 24,
      tamanho: 46,
      peso: 400,
      cor: tinta,
    }) +
    (pedido.rodape
      ? `<text x="${MARGEM}" y="${altura - MARGEM}" font-family="Inter" font-size="38" ` +
        `font-weight="600" fill="${tinta}">${escaparXml(pedido.rodape)}</text>`
      : '') +
    logotipo +
    '</svg>'
  );
}

const MAIOR_LADO_DA_FOTO = 8192;
const MAIOR_AREA_DA_FOTO = 40_000_000;

/** Largura e altura declaradas num PNG ou JPEG; `null` se não der para ler. */
export function dimensoesDaImagem({
  tipo,
  conteudo,
}: ImagemDaArte): { largura: number; altura: number } | null {
  if (tipo === 'image/png') {
    return conteudo.length >= 24
      ? { largura: conteudo.readUInt32BE(16), altura: conteudo.readUInt32BE(20) }
      : null;
  }
  // JPEG: percorre os segmentos até o quadro (SOF0 a SOF15, menos DHT, JPG e DAC).
  let posicao = 2;
  while (posicao + 9 < conteudo.length) {
    if (conteudo[posicao] !== 0xff) {
      return null;
    }
    const marcador = conteudo[posicao + 1] as number;
    if (marcador >= 0xc0 && marcador <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcador)) {
      return {
        altura: conteudo.readUInt16BE(posicao + 5),
        largura: conteudo.readUInt16BE(posicao + 7),
      };
    }
    posicao += 2 + conteudo.readUInt16BE(posicao + 2);
  }
  return null;
}

/** Um arquivo pequeno pode declarar dezenas de milhares de pixels e esgotar a memória. */
export function fotoPodeSerDesenhada(imagem: ImagemDaArte): boolean {
  const dimensoes = dimensoesDaImagem(imagem);
  return (
    dimensoes !== null &&
    dimensoes.largura > 0 &&
    dimensoes.altura > 0 &&
    dimensoes.largura <= MAIOR_LADO_DA_FOTO &&
    dimensoes.altura <= MAIOR_LADO_DA_FOTO &&
    dimensoes.largura * dimensoes.altura <= MAIOR_AREA_DA_FOTO
  );
}
