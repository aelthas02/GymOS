import { Injectable } from '@nestjs/common';
import { Resvg } from '@resvg/resvg-js';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { RenderizadorDeArte } from '../application/portas';

const ARQUIVOS = ['inter-latin-400.ttf', 'inter-latin-600.ttf', 'inter-latin-700.ttf'];

/**
 * As fontes vão com a API (`src/assets/fontes`): empacotada, ficam ao lado do bundle; no código-fonte
 * (testes), dois níveis acima do módulo. Sem elas o texto sairia em branco, então a falta é erro.
 */
export function arquivosDasFontes(): string[] {
  const pasta = [
    join(__dirname, 'assets', 'fontes'),
    join(__dirname, '..', '..', '..', 'assets', 'fontes'),
  ].find((candidata) => existsSync(join(candidata, ARQUIVOS[0] as string)));
  if (!pasta) {
    throw new Error('As fontes das artes não foram encontradas em assets/fontes.');
  }
  return ARQUIVOS.map((arquivo) => join(pasta, arquivo));
}

/** SVG para PNG com o resvg: não executa script nem acessa a rede, e só usa as fontes da API. */
@Injectable()
export class RenderizadorDeArteResvg extends RenderizadorDeArte {
  private fontes?: string[];

  paraPng(svg: string): Buffer {
    this.fontes ??= arquivosDasFontes();
    return new Resvg(svg, {
      font: { loadSystemFonts: false, fontFiles: this.fontes, defaultFontFamily: 'Inter' },
    })
      .render()
      .asPng();
  }
}
