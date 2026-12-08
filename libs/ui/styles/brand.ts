import { contrastRatio, type HexColor, hexToRgb, normalizeHex, rgbToHex } from './contrast';

const WHITE: HexColor = '#FFFFFF';
const BLACK: HexColor = '#000000';
/* Neutros de base, antes de levarem um pouco da cor da academia. */
const NEUTRAL_INK: HexColor = '#0C1117';
const NEUTRAL_MUTED: HexColor = '#505862';
const NEUTRAL_PAGE: HexColor = '#F5F6F7';
const NEUTRAL_BORDER: HexColor = '#D9DCE0';
const NEUTRAL_DASHED: HexColor = '#B9BFC6';
const NEUTRAL_DIVIDER: HexColor = '#E8EAEC';
const NEUTRAL_DEEP: HexColor = '#0B0F14';

const TEXT = 4.5;
const GRAPHIC = 3;

/** `part` da primeira cor sobre a segunda (0 a 1). */
function mix(first: HexColor, second: HexColor, part: number): HexColor {
  const a = hexToRgb(first);
  const b = hexToRgb(second);
  const channel = (x: number, y: number): number => Math.round(x * part + y * (1 - part));
  return rgbToHex({ r: channel(a.r, b.r), g: channel(a.g, b.g), b: channel(a.b, b.b) });
}

/** Aproxima `from` de `to` até ter o contraste mínimo contra todos os fundos. */
function reach(
  from: HexColor,
  to: HexColor,
  backgrounds: readonly HexColor[],
  minimum: number,
): HexColor {
  for (let step = 100; step >= 0; step -= 1) {
    const tone = mix(from, to, step / 100);
    if (backgrounds.every((background) => contrastRatio(tone, background) >= minimum)) {
      return tone;
    }
  }
  return to;
}

/**
 * Paleta inteira do app do aluno a partir da cor da academia: variações da marca e neutros com um
 * toque dela, com 4,5:1 para texto e 3:1 para gráficos. As chaves são as variáveis CSS; as que já
 * existem em `tokens.css` são sobrescritas. O painel da equipe não usa (ver `ThemeService`).
 */
export function brandPalette(accent: string): Readonly<Record<`--${string}`, HexColor>> {
  const brand = normalizeHex(accent);
  const page = mix(brand, NEUTRAL_PAGE, 0.05);
  const soft = mix(brand, WHITE, 0.14);
  const ink = mix(brand, NEUTRAL_INK, 0.12);
  const divider = mix(brand, NEUTRAL_DIVIDER, 0.07);
  const strong = reach(mix(brand, NEUTRAL_DEEP, 0.28), NEUTRAL_DEEP, [WHITE], 9);
  const lightBackgrounds = [WHITE, page, soft];

  // Tinta ou branco sobre a marca; se nenhum chega a 4,5:1, preto sempre chega.
  const onInk = contrastRatio(brand, ink);
  const onWhite = contrastRatio(brand, WHITE);
  const onBrand = Math.max(onInk, onWhite) < TEXT ? BLACK : onInk >= onWhite ? ink : WHITE;
  const accentText = reach(brand, BLACK, lightBackgrounds, TEXT);

  return {
    '--accent': brand,
    '--accent-contrast': onBrand,
    '--accent-text': accentText,
    '--accent-graphic': reach(brand, BLACK, [WHITE, page, divider], GRAPHIC),
    '--accent-soft': soft,
    '--accent-softer': mix(brand, WHITE, 0.07),
    '--accent-soft-border': mix(brand, WHITE, 0.45),
    '--accent-strong': strong,
    '--on-accent-strong': WHITE,
    '--on-accent-strong-muted': reach(mix(brand, WHITE, 0.25), WHITE, [strong], TEXT),
    '--accent-strong-track': mix(WHITE, strong, 0.16),
    '--accent-on-strong': reach(brand, WHITE, [strong], GRAPHIC),
    '--ink': ink,
    '--muted': reach(mix(brand, NEUTRAL_MUTED, 0.12), ink, lightBackgrounds, TEXT),
    '--page': page,
    '--border': mix(brand, NEUTRAL_BORDER, 0.1),
    '--border-dashed': mix(brand, NEUTRAL_DASHED, 0.1),
    '--divider': divider,
    // O "?" do tutorial desenha na cor da academia.
    '--tutorial': accentText,
  };
}
