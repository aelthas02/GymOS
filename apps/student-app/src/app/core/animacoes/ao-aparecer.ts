import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { semMovimento, SUAVE } from './movimento';

export type Efeito = 'desenhar' | 'crescer' | 'subir' | 'pontos' | 'contar';

const DURACAO = 350;

/**
 * Anima um gráfico ou número na primeira vez que ele aparece na tela: `desenhar` (linha e área),
 * `crescer` (barra de progresso), `subir` (gráfico de barras), `pontos` (dias da semana) e `contar`
 * (número inteiro). Sem movimento no aparelho, o elemento fica como está.
 */
@Directive({ selector: '[appAoAparecer]' })
export class AoAparecer {
  readonly efeito = input.required<Efeito>({ alias: 'appAoAparecer' });

  constructor() {
    const elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);

    afterNextRender(() => {
      if (semMovimento() || typeof IntersectionObserver !== 'function') {
        return;
      }
      // Escondido até aparecer, para não piscar pronto antes de animar.
      elemento.style.opacity = '0';
      const observador = new IntersectionObserver((entradas) => {
        if (entradas.some((entrada) => entrada.isIntersecting)) {
          observador.disconnect();
          elemento.style.opacity = '';
          this.animar(elemento);
        }
      });
      observador.observe(elemento);
      destruir.onDestroy(() => observador.disconnect());
    });
  }

  private animar(elemento: HTMLElement): void {
    switch (this.efeito()) {
      case 'desenhar':
        desenhar(elemento);
        break;
      case 'crescer':
        elemento.animate(
          [
            { transform: 'scaleX(0)', transformOrigin: 'left' },
            { transform: 'scaleX(1)', transformOrigin: 'left' },
          ],
          { duration: DURACAO, easing: SUAVE },
        );
        break;
      case 'subir':
        elemento.querySelectorAll<SVGRectElement>('.ui-barra').forEach((barra) => {
          barra.style.transformBox = 'fill-box';
          barra.style.transformOrigin = 'bottom';
          barra.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], {
            duration: DURACAO,
            easing: SUAVE,
          });
        });
        break;
      case 'pontos':
        elemento.querySelectorAll('li').forEach((ponto, i) =>
          ponto.animate(
            [
              { opacity: 0, transform: 'scale(0.6)' },
              { opacity: 1, transform: 'scale(1)' },
            ],
            { duration: 200, delay: i * 25, easing: SUAVE, fill: 'backwards' },
          ),
        );
        break;
      case 'contar':
        contar(elemento);
        break;
    }
  }
}

function desenhar(grafico: HTMLElement): void {
  const linha = grafico.querySelector<SVGPolylineElement>('.ui-linha');
  if (!linha) {
    return;
  }
  const comprimento = comprimentoNaTela(linha);
  linha.animate(
    [
      { strokeDasharray: `${comprimento}`, strokeDashoffset: `${comprimento}` },
      { strokeDasharray: `${comprimento}`, strokeDashoffset: '0' },
    ],
    { duration: DURACAO, easing: 'ease-in-out' },
  );
  grafico.querySelectorAll('.ui-area, .ui-ponto').forEach((parte) =>
    parte.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 200,
      delay: 150,
      fill: 'backwards',
    }),
  );
}

/**
 * A sparkline estica o desenho com `non-scaling-stroke`, e aí o tracejado conta em pixels da tela:
 * `getTotalLength` (unidades do desenho) não serve para ela.
 */
function comprimentoNaTela(linha: SVGPolylineElement): number {
  if (getComputedStyle(linha).vectorEffect !== 'non-scaling-stroke') {
    return linha.getTotalLength();
  }
  const matriz = linha.getScreenCTM();
  const pontos = Array.from(linha.points, (ponto) => ({
    x: ponto.x * (matriz?.a ?? 1),
    y: ponto.y * (matriz?.d ?? 1),
  }));
  return pontos.reduce((soma, ponto, i) => {
    const anterior = pontos[i - 1] ?? ponto;
    return soma + Math.hypot(ponto.x - anterior.x, ponto.y - anterior.y);
  }, 0);
}

/** Escreve no próprio nó de texto do Angular; se o valor mudar no meio, a contagem para. */
function contar(elemento: HTMLElement): void {
  const texto = elemento.firstChild;
  const final = texto?.textContent ?? '';
  const valor = Number(final.trim() || NaN);
  if (!texto || !Number.isInteger(valor) || valor < 2) {
    return;
  }
  let escrito = (texto.textContent = '0');
  let inicio: number | undefined;
  const passo = (agora: number) => {
    inicio ??= agora;
    if (texto.textContent !== escrito) {
      return;
    }
    const parte = Math.min(1, (agora - inicio) / DURACAO);
    escrito = parte === 1 ? final : String(Math.round(valor * parte));
    texto.textContent = escrito;
    if (parte < 1) {
      requestAnimationFrame(passo);
    }
  };
  requestAnimationFrame(passo);
}
