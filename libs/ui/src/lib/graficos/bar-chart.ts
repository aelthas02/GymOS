import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { EmptyState } from '../states/empty-state';
import { alturas, indiceDestaque, passoDeRotulos } from './escala';
import { GraficoDeSerie, GraficoTabela, graficoStyles } from './grafico-base';

const ALTURA = 160;
/** Espaço sob a linha de base (rótulos) e sobre a barra mais alta (valor do destaque). */
const RODAPE = 22;

/** Medidas das colunas cheias, no desenho dos protótipos com barras largas (tela Acessos ao vivo). */
export interface ColunasCheias {
  /** Espaço entre duas barras, em unidades do viewBox. */
  espaco: number;
}

/**
 * Barras verticais. O maior valor ganha a cor de acento e o rótulo ("112" às 18h, no Início); as
 * demais ficam em `--chart-bar`. `destaque` troca a barra destacada (a hora atual, por exemplo).
 */
@Component({
  selector: 'ui-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, GraficoTabela],
  styles: [
    graficoStyles,
    `
      .ui-barra {
        fill: var(--chart-bar);
      }
      .ui-barra--destaque {
        fill: var(--accent);
      }
    `,
  ],
  template: `
    @if (vazio()) {
      <ui-empty-state [heading]="mensagemVazia()" />
    } @else {
      <svg
        role="img"
        [attr.aria-label]="textoAlternativo()"
        [attr.viewBox]="'0 0 ' + larguraDoDesenho() + ' ' + alturaDoDesenho()"
      >
        @if (!colunasCheias()) {
          <line
            x1="0"
            [attr.x2]="larguraDoDesenho()"
            [attr.y1]="base()"
            [attr.y2]="base()"
            stroke="var(--divider)"
          />
        }
        @for (barra of barras(); track $index) {
          <rect
            class="ui-barra"
            [class.ui-barra--destaque]="barra.destaque"
            [attr.x]="barra.x"
            [attr.y]="barra.y"
            [attr.width]="barra.largura"
            [attr.height]="barra.altura"
            [attr.rx]="colunasCheias() ? 5 : 3"
          />
          @if (barra.destaque) {
            <text
              class="ui-valor ui-barra-valor"
              text-anchor="middle"
              [attr.x]="barra.x + barra.largura / 2"
              [attr.y]="barra.y - 5"
            >
              {{ barra.valor }}
            </text>
          }
          @if (barra.rotulo !== null) {
            <text
              class="ui-eixo"
              text-anchor="middle"
              [attr.x]="barra.x + barra.largura / 2"
              [attr.y]="alturaDoDesenho() - rodapeDoRotulo()"
            >
              {{ barra.rotulo }}
            </text>
          }
        }
      </svg>
      <ui-grafico-tabela
        [legenda]="textoAlternativo()"
        [colunas]="colunas()"
        [linhas]="linhasDaTabela()"
      />
    }
  `,
})
export class BarChart extends GraficoDeSerie {
  protected override readonly nome = 'Gráfico de barras';
  /** Largura do desenho em unidades do viewBox (320 em cartão estreito; maior em cartão largo, para o texto não crescer). */
  readonly largura = input(320);
  /** Altura do desenho em unidades do viewBox. */
  readonly altura = input(ALTURA);
  /** Índice da barra destacada; sem ele, a de maior valor. */
  readonly destaque = input<number>();
  /** Barras ocupando a coluna toda, em vez das barras finas. */
  readonly colunasCheias = input<ColunasCheias | null>(null);
  /** De quantas em quantas barras vai um rótulo; sem ele, o que cabe (1 mostra todos). */
  readonly passoDosRotulos = input<number>();

  /** Colunas cheias: o rótulo encosta no fim do desenho e a barra termina 4 unidades acima dele. */
  private readonly rodape = computed(() => (this.colunasCheias() ? 17 : RODAPE));
  protected readonly larguraDoDesenho = computed(() => this.larguraDoViewBox(this.largura()));
  protected readonly alturaDoDesenho = computed(() => this.alturaFixa() ?? this.altura());
  protected readonly base = computed(() => this.alturaDoDesenho() - this.rodape());
  protected readonly rodapeDoRotulo = computed(() => (this.colunasCheias() ? 3 : 4));

  protected readonly barras = computed(() => {
    const dados = this.dados();
    const valores = dados.map((p) => p.valor);
    const base = this.base();
    const cheias = this.colunasCheias();
    const hs = alturas(valores, base - (cheias ? 5 : RODAPE));
    const pico = this.destaque() ?? indiceDestaque(valores);
    const passo = this.passoDosRotulos() ?? passoDeRotulos(dados.length);
    const faixa = this.larguraDoDesenho() / dados.length;
    // Nas colunas cheias não há folga nas pontas: a primeira e a última barra encostam na borda.
    const vao = cheias?.espaco ?? 0;
    const passoX = cheias ? (this.larguraDoDesenho() + vao) / dados.length : faixa;
    const largura = cheias ? passoX - vao : Math.min(faixa * 0.72, 32);
    const formatar = this.formato();

    return dados.map((ponto, i) => {
      const altura = hs[i] ?? 0;
      return {
        x: cheias ? i * passoX : i * faixa + (faixa - largura) / 2,
        y: base - altura,
        largura,
        altura,
        destaque: i === pico,
        valor: formatar(ponto.valor),
        rotulo: i % passo === 0 || i === pico ? ponto.rotulo : null,
      };
    });
  });
}
