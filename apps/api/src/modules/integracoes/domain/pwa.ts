// App instalável do aluno (T32): manifesto por academia e ícones desenhados a partir do logotipo.
// TypeScript puro: o desenho é um SVG; quem o transforma em PNG é a porta RasterizadorDeSvg.

import { ehSvgSemConteudoAtivo } from './armazenamento';

/** 180 é o `apple-touch-icon` do iOS; 192 e 512 são os do manifesto. */
export const TAMANHOS_DO_ICONE = [180, 192, 512] as const;
export type TamanhoDoIcone = (typeof TAMANHOS_DO_ICONE)[number];

const ARQUIVO_DO_ICONE = /^(180|192|512)\.png$/;

export function tamanhoDoIcone(arquivo: string): TamanhoDoIcone | null {
  const [, tamanho] = ARQUIVO_DO_ICONE.exec(arquivo) ?? [];
  return tamanho ? (Number(tamanho) as TamanhoDoIcone) : null;
}

export const CAMINHO_DO_ICONE = '/api/public/tenant/icone';
/** Fundo da tela de abertura: o mesmo `--page` do design system. */
export const COR_DE_FUNDO_DO_APP = '#F3F5F2';
const COR_DA_TINTA = '#0C1722';
const COR_CLARA = '#FFFFFF';

const LIMITE_DO_NOME_CURTO = 12;
const PALAVRA_GENERICA = /^(academia|studio|estúdio|estudio|centro|box|espaço|espaco)\s+/i;

/** Nome que cabe embaixo do ícone: "Academia Ritmo" vira "Ritmo". */
export function nomeCurto(nome: string): string {
  const completo = nome.trim();
  if (completo.length <= LIMITE_DO_NOME_CURTO) {
    return completo;
  }
  const semGenerica = completo.replace(PALAVRA_GENERICA, '');
  if (semGenerica.length <= LIMITE_DO_NOME_CURTO) {
    return semGenerica;
  }
  return (semGenerica.split(/\s+/)[0] ?? semGenerica).slice(0, LIMITE_DO_NOME_CURTO);
}

export interface IconeDoManifesto {
  src: string;
  sizes: string;
  type: 'image/png';
  purpose: 'any' | 'maskable';
}

export interface ManifestoDoApp {
  id: string;
  name: string;
  short_name: string;
  description: string;
  lang: string;
  start_url: string;
  scope: string;
  display: 'standalone';
  theme_color: string;
  background_color: string;
  icons: IconeDoManifesto[];
}

/** `versao` muda com a cor ou o logotipo, para o navegador buscar os ícones novos. */
export function montarManifesto(
  academia: { nome: string; corDestaque: string },
  versao: string,
  caminhoDoApp = '/',
): ManifestoDoApp {
  // O mesmo desenho serve aos dois usos: fundo até a borda e o conteúdo dentro da área segura.
  // O Chrome só instala com um ícone `any`; o `maskable` é o que o Android recorta.
  const icons = (['any', 'maskable'] as const).flatMap((purpose) =>
    ([192, 512] as const).map((lado): IconeDoManifesto => ({
      src: `${CAMINHO_DO_ICONE}/${lado}.png?v=${versao}`,
      sizes: `${lado}x${lado}`,
      type: 'image/png',
      purpose,
    })),
  );
  return {
    id: caminhoDoApp,
    name: academia.nome,
    short_name: nomeCurto(academia.nome),
    description: `App do aluno da ${academia.nome}: treino, aulas e plano.`,
    lang: 'pt-BR',
    start_url: caminhoDoApp,
    scope: caminhoDoApp,
    display: 'standalone',
    theme_color: academia.corDestaque,
    background_color: COR_DE_FUNDO_DO_APP,
    icons,
  };
}

/** Tinta sobre cores claras, branco sobre escuras (luminância percebida, só com inteiros). */
export function corSobre(fundo: string): string {
  const valor = Number.parseInt(fundo.slice(1), 16);
  const luminancia =
    ((valor >> 16) & 0xff) * 299 + ((valor >> 8) & 0xff) * 587 + (valor & 0xff) * 114;
  return luminancia >= 128_000 ? COR_DA_TINTA : COR_CLARA;
}

export interface LogotipoDoIcone {
  tipo: 'image/png' | 'image/svg+xml';
  conteudo: Buffer;
}

const MAIOR_LADO_DO_PNG = 4096;
/** Qualquer `href` que não seja um id do próprio arquivo ou um `data:` buscaria algo de fora. */
const REFERENCIA_EXTERNA = /href\s*=\s*["'](?!#|data:)/i;

/**
 * Só desenha o logotipo que não busca nada fora dele e não explode a memória ao ser decodificado
 * (um PNG pequeno em bytes pode declarar dezenas de milhares de pixels de lado).
 */
export function logotipoPodeSerDesenhado({ tipo, conteudo }: LogotipoDoIcone): boolean {
  if (tipo === 'image/svg+xml') {
    return ehSvgSemConteudoAtivo(conteudo) && !REFERENCIA_EXTERNA.test(conteudo.toString('utf8'));
  }
  if (conteudo.length < 24) {
    return false;
  }
  // IHDR: largura e altura nos bytes 16 a 23.
  const lados = [conteudo.readUInt32BE(16), conteudo.readUInt32BE(20)];
  return lados.every((lado) => lado > 0 && lado <= MAIOR_LADO_DO_PNG);
}

// Halter do conjunto de ícones do design system (grade de 24), para a academia sem logotipo.
const HALTER = 'M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12';

/**
 * Ícone numa grade de 512. O conteúdo fica num quadrado de 288 no centro, dentro do círculo de 80%
 * que o recorte "maskable" preserva. Com logotipo, o fundo é claro; sem ele, é a cor da academia.
 */
export function desenharIcone(corDestaque: string, logotipo: LogotipoDoIcone | null): string {
  const miolo = logotipo
    ? `<rect width="512" height="512" fill="${COR_CLARA}"/>` +
      `<image x="112" y="112" width="288" height="288" preserveAspectRatio="xMidYMid meet" ` +
      `href="data:${logotipo.tipo};base64,${logotipo.conteudo.toString('base64')}"/>`
    : `<rect width="512" height="512" fill="${corDestaque}"/>` +
      `<path transform="translate(112 112) scale(12)" d="${HALTER}" fill="none" ` +
      `stroke="${corSobre(corDestaque)}" stroke-width="2" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${miolo}</svg>`;
}
