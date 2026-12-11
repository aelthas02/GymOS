import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  AREA_DE_SATURACAO_E_BRILHO,
  Button,
  corPuraDoMatiz,
  EXEMPLO_DE_COR_LIVRE,
  FAIXA_DE_MATIZ,
  MARCADOR_DA_COR,
  Modal,
  suggestedAccents,
  XADREZ_DA_TRANSPARENCIA,
} from '@gymos/ui';
import { nomeDaCor } from '../utils/apresentacao';

/** Matiz (0 a 360), saturação e brilho (0 a 1) e opacidade (0 a 1). */
interface Hsva {
  h: number;
  s: number;
  v: number;
  a: number;
}

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const limitar = (valor: number, minimo: number, maximo: number): number =>
  Math.min(maximo, Math.max(minimo, valor));

function hsvParaRgb({ h, s, v, a }: Hsva): Rgba {
  const canal = (n: number): number => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return { r: canal(5), g: canal(3), b: canal(1), a };
}

function rgbParaHsv({ r, g, b, a }: Rgba): Hsva {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255];
  const maximo = Math.max(rr, gg, bb);
  const delta = maximo - Math.min(rr, gg, bb);
  let h = 0;
  if (delta !== 0) {
    if (maximo === rr) {
      h = ((gg - bb) / delta) % 6;
    } else if (maximo === gg) {
      h = (bb - rr) / delta + 2;
    } else {
      h = (rr - gg) / delta + 4;
    }
  }
  return { h: (h * 60 + 360) % 360, s: maximo === 0 ? 0 : delta / maximo, v: maximo, a };
}

const doisDigitos = (n: number): string => n.toString(16).padStart(2, '0').toUpperCase();

/** `#RRGGBB`, ou `#RRGGBBAA` quando não é opaca. */
function rgbaParaHex({ r, g, b, a }: Rgba): string {
  const alfa = Math.round(a * 255);
  return `#${doisDigitos(r)}${doisDigitos(g)}${doisDigitos(b)}${alfa < 255 ? doisDigitos(alfa) : ''}`;
}

/** Aceita `#RGB`, `#RRGGBB`, `#RRGGBBAA`, `rgb(r, g, b)` e `rgba(r, g, b, a)`; `null` se não for. */
export function lerCor(texto: string): Rgba | null {
  const limpo = texto.trim().toLowerCase();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(limpo)?.[1];
  if (hex) {
    const cheio = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    const parte = (i: number): number => parseInt(cheio.slice(i, i + 2), 16);
    return { r: parte(0), g: parte(2), b: parte(4), a: cheio.length === 8 ? parte(6) / 255 : 1 };
  }
  const rgb =
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+%?)\s*)?\)$/.exec(limpo);
  if (!rgb) {
    return null;
  }
  const [r, g, b] = [rgb[1], rgb[2], rgb[3]].map(Number) as [number, number, number];
  const alfaTexto = rgb[4];
  const a =
    alfaTexto === undefined
      ? 1
      : alfaTexto.endsWith('%')
        ? Number(alfaTexto.slice(0, -1)) / 100
        : Number(alfaTexto);
  if ([r, g, b].some((canal) => canal > 255) || !Number.isFinite(a) || a < 0 || a > 1) {
    return null;
  }
  return { r, g, b, a };
}

const PASSO_DO_TECLADO = 0.05;

/**
 * Seletor de cor da categoria: as cores sugeridas, a área de saturação e brilho com a faixa de matiz
 * e de opacidade (mouse, toque ou setas) e o campo em hex ou RGBA. "Adicionar" devolve o hex.
 */
@Component({
  selector: 'app-seletor-de-cor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Modal],
  styles: `
    :host,
    ui-modal {
      display: contents;
    }
    .seletor {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .rotulo {
      display: block;
      margin-bottom: 8px;
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .sugeridas {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .amostra {
      width: 32px;
      height: 32px;
      padding: 0;
      border: 1px solid var(--border);
      border-radius: 8px;
      cursor: pointer;
    }
    .amostra:focus-visible,
    .area:focus-visible {
      outline: 3px solid var(--accent-text);
      outline-offset: 2px;
    }
    .area {
      position: relative;
      height: 170px;
      border-radius: var(--radius-control);
      cursor: crosshair;
      touch-action: none;
      background-image: ${AREA_DE_SATURACAO_E_BRILHO};
    }
    .area__ponto {
      position: absolute;
      width: 16px;
      height: 16px;
      border: 2px solid ${MARCADOR_DA_COR.anel};
      border-radius: 50%;
      box-shadow: ${MARCADOR_DA_COR.sombra};
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .faixa {
      width: 100%;
      height: 14px;
      margin: 0;
      border-radius: 999px;
      appearance: none;
      cursor: pointer;
    }
    .faixa--matiz {
      background: ${FAIXA_DE_MATIZ};
    }
    .faixa::-webkit-slider-thumb {
      width: 18px;
      height: 18px;
      border: 2px solid ${MARCADOR_DA_COR.anel};
      border-radius: 50%;
      background: transparent;
      box-shadow: ${MARCADOR_DA_COR.sombra};
      appearance: none;
    }
    .faixa::-moz-range-thumb {
      width: 14px;
      height: 14px;
      border: 2px solid ${MARCADOR_DA_COR.anel};
      border-radius: 50%;
      background: transparent;
      box-shadow: ${MARCADOR_DA_COR.sombra};
    }
    .faixa:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 3px;
    }
    /* Xadrez por baixo da opacidade. */
    .xadrez {
      background-color: ${XADREZ_DA_TRANSPARENCIA.cor};
      background-image: ${XADREZ_DA_TRANSPARENCIA.imagem};
      background-position:
        0 0,
        0 5px,
        5px -5px,
        -5px 0;
      background-size: 10px 10px;
    }
    .faixa-de-alfa {
      border-radius: 999px;
    }
    .entrada {
      display: flex;
      align-items: flex-end;
      gap: 12px;
    }
    .previa {
      flex: none;
      width: 44px;
      height: 44px;
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
    }
    .previa span {
      display: block;
      width: 100%;
      height: 100%;
    }
    .campo-da-cor {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .campo-da-cor input {
      box-sizing: border-box;
      width: 100%;
      height: 44px;
      padding: 0 12px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    .campo-da-cor input[aria-invalid='true'] {
      border-color: var(--badge-late-fg);
    }
    .campo-da-cor input:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 1px;
    }
    .erro {
      margin: 0;
      color: var(--badge-late-fg);
      font-size: 12px;
      font-weight: var(--font-weight-semibold);
    }
  `,
  template: `
    <ui-modal heading="Adicionar cor" [open]="aberta()" (openChange)="aoMudar($event)">
      <div class="seletor">
        <div>
          <span class="rotulo" id="sugeridas-titulo">Sugeridas</span>
          <div class="sugeridas" role="group" aria-labelledby="sugeridas-titulo">
            @for (cor of sugeridas(); track cor) {
              <button
                type="button"
                class="amostra"
                [style.background-color]="cor"
                [attr.aria-label]="nomeDaCor(cor)"
                (click)="usarTexto(cor)"
              ></button>
            }
          </div>
        </div>

        <div
          class="area"
          tabindex="0"
          role="slider"
          aria-label="Saturação e brilho"
          aria-valuemin="0"
          aria-valuemax="100"
          [attr.aria-valuenow]="porcento(hsva().s)"
          [attr.aria-valuetext]="textoDaArea()"
          [style.background-color]="corPura()"
          (pointerdown)="comecarArrasto($event)"
          (pointermove)="arrastar($event)"
          (pointerup)="soltar($event)"
          (pointercancel)="soltar($event)"
          (keydown)="teclaNaArea($event)"
        >
          <span
            class="area__ponto"
            [style.left.%]="hsva().s * 100"
            [style.top.%]="(1 - hsva().v) * 100"
            [style.background-color]="hexOpaco()"
          ></span>
        </div>

        <input
          class="faixa faixa--matiz"
          type="range"
          min="0"
          max="360"
          aria-label="Matiz"
          [value]="arredondar(hsva().h)"
          (input)="definirMatiz($event)"
        />
        <div class="faixa-de-alfa xadrez">
          <input
            class="faixa"
            type="range"
            min="0"
            max="100"
            aria-label="Opacidade"
            [attr.aria-valuetext]="porcento(hsva().a) + '%'"
            [style.background]="fundoDoAlfa()"
            [value]="porcento(hsva().a)"
            (input)="definirAlfa($event)"
          />
        </div>

        <div class="entrada">
          <span class="previa xadrez" aria-hidden="true">
            <span [style.background-color]="hex()"></span>
          </span>
          <label class="campo-da-cor">
            Hex ou RGBA
            <input
              type="text"
              autocomplete="off"
              spellcheck="false"
              enterkeyhint="done"
              maxlength="40"
              [placeholder]="exemplo"
              [value]="texto() ?? hex()"
              [attr.aria-invalid]="textoInvalido() ? 'true' : null"
              (input)="digitar($event)"
              (blur)="texto.set(null)"
              (keydown.enter)="adicionar()"
            />
          </label>
        </div>
        @if (textoInvalido()) {
          <p class="erro" role="alert">
            Use um hex de 6 ou 8 dígitos, ou RGB/RGBA com os números separados por vírgula.
          </p>
        }
      </div>
      <ui-button footer variant="outline" (click)="fechar.emit()">Cancelar</ui-button>
      <ui-button footer variant="accent" [loading]="salvando()" (click)="adicionar()">
        Adicionar cor
      </ui-button>
    </ui-modal>
  `,
})
export class SeletorDeCor {
  readonly aberta = input(false);
  readonly sugeridas = input<readonly string[]>([]);
  /** A cor com que o seletor abre. */
  readonly inicial = input<string>(suggestedAccents[0]);
  readonly salvando = input(false);

  readonly escolher = output<string>();
  readonly fechar = output<void>();

  protected readonly nomeDaCor = nomeDaCor;
  protected readonly exemplo = EXEMPLO_DE_COR_LIVRE;
  protected readonly hsva = signal<Hsva>({ h: 0, s: 0, v: 0, a: 1 });
  /** O que está no campo enquanto a pessoa digita; nulo mostra a cor atual. */
  protected readonly texto = signal<string | null>(null);
  protected readonly textoInvalido = computed(() => {
    const texto = this.texto();
    return texto !== null && texto.trim() !== '' && lerCor(texto) === null;
  });

  protected readonly hex = computed(() => rgbaParaHex(hsvParaRgb(this.hsva())));
  protected readonly hexOpaco = computed(() => rgbaParaHex(hsvParaRgb({ ...this.hsva(), a: 1 })));
  protected readonly corPura = computed(() => corPuraDoMatiz(this.hsva().h));
  protected readonly fundoDoAlfa = computed(
    () => `linear-gradient(to right, transparent, ${this.hexOpaco()})`,
  );
  protected readonly textoDaArea = computed(
    () => `Saturação ${this.porcento(this.hsva().s)}%, brilho ${this.porcento(this.hsva().v)}%`,
  );

  private arrastando = false;

  constructor() {
    // Cada vez que abre, começa da cor inicial.
    effect(() => {
      if (this.aberta()) {
        const inicial = this.inicial();
        untracked(() => this.usarTexto(inicial));
      }
    });
  }

  protected porcento(valor: number): number {
    return Math.round(valor * 100);
  }

  protected arredondar(valor: number): number {
    return Math.round(valor);
  }

  protected usarTexto(cor: string): void {
    const rgba = lerCor(cor);
    if (rgba) {
      this.hsva.set(rgbParaHsv(rgba));
      this.texto.set(null);
    }
  }

  protected digitar(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value;
    this.texto.set(texto);
    const rgba = lerCor(texto);
    if (rgba) {
      this.hsva.set(rgbParaHsv(rgba));
    }
  }

  protected definirMatiz(evento: Event): void {
    const h = Number((evento.target as HTMLInputElement).value);
    this.hsva.update((cor) => ({ ...cor, h }));
    this.texto.set(null);
  }

  protected definirAlfa(evento: Event): void {
    const a = Number((evento.target as HTMLInputElement).value) / 100;
    this.hsva.update((cor) => ({ ...cor, a }));
    this.texto.set(null);
  }

  protected comecarArrasto(evento: PointerEvent): void {
    const area = evento.currentTarget as HTMLElement;
    area.setPointerCapture(evento.pointerId);
    area.focus();
    this.arrastando = true;
    this.moverPara(evento);
  }

  protected arrastar(evento: PointerEvent): void {
    if (this.arrastando) {
      this.moverPara(evento);
    }
  }

  protected soltar(evento: PointerEvent): void {
    this.arrastando = false;
    const area = evento.currentTarget as HTMLElement;
    if (area.hasPointerCapture(evento.pointerId)) {
      area.releasePointerCapture(evento.pointerId);
    }
  }

  /** Setas: esquerda e direita mudam a saturação; cima e baixo, o brilho. */
  protected teclaNaArea(evento: KeyboardEvent): void {
    const passos: Record<string, [number, number]> = {
      ArrowLeft: [-PASSO_DO_TECLADO, 0],
      ArrowRight: [PASSO_DO_TECLADO, 0],
      ArrowUp: [0, PASSO_DO_TECLADO],
      ArrowDown: [0, -PASSO_DO_TECLADO],
    };
    const passo = passos[evento.key];
    if (!passo) {
      return;
    }
    evento.preventDefault();
    this.hsva.update((cor) => ({
      ...cor,
      s: limitar(cor.s + passo[0], 0, 1),
      v: limitar(cor.v + passo[1], 0, 1),
    }));
    this.texto.set(null);
  }

  protected adicionar(): void {
    if (this.textoInvalido()) {
      return;
    }
    this.escolher.emit(this.hex());
  }

  protected aoMudar(aberta: boolean): void {
    if (!aberta) {
      this.fechar.emit();
    }
  }

  private moverPara(evento: PointerEvent): void {
    const caixa = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    const s = limitar((evento.clientX - caixa.left) / caixa.width, 0, 1);
    const v = 1 - limitar((evento.clientY - caixa.top) / caixa.height, 0, 1);
    this.hsva.update((cor) => ({ ...cor, s, v }));
    this.texto.set(null);
  }
}
