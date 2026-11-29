import { Injectable } from '@nestjs/common';
import { Resvg } from '@resvg/resvg-js';
import { RasterizadorDeSvg } from '../application/portas';

/** SVG para PNG com o resvg: não executa script nem acessa a rede. */
@Injectable()
export class RasterizadorResvg extends RasterizadorDeSvg {
  paraPng(svg: string, largura: number): Buffer {
    return new Resvg(svg, {
      fitTo: { mode: 'width', value: largura },
      font: { loadSystemFonts: false },
    })
      .render()
      .asPng();
  }
}
