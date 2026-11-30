import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  corDaSerie,
  fatiasDonut,
  GraficoTabela,
  intensidade,
  poligonoDaArea,
  pontosSvg,
} from '@gymos/ui';
import type { Bloco } from '../models/relatorios';
import { valorDoBloco } from '../utils/relatorios';

// Os desenhos de Relatorios.html, na geometria do protótipo (os gráficos genéricos do T06 têm outra).
// A matemática, as cores por token e a tabela acessível são as da `libs/ui`.

const ALTURA_DAS_BARRAS = 100;
const RAIO_DA_ROSCA = 40;
const CIRCUNFERENCIA = 2 * Math.PI * RAIO_DA_ROSCA;
const LARGURA_DA_LINHA = 240;
const BASE_DA_LINHA = 90;
const MARGEM_DA_LINHA = 4;
const OPACIDADE_MINIMA = 0.12;
/** Acima disto os rótulos do eixo não cabem todos: mostra um a cada dois, três... */
const MAXIMO_DE_ROTULOS = 12;

const passoDosRotulos = (quantidade: number): number =>
  Math.max(1, Math.ceil(quantidade / MAXIMO_DE_ROTULOS));

/** O que a tabela escondida (leitor de tela) mostra de qualquer bloco. */
function tabelaAcessivel(bloco: Bloco): { colunas: string[]; linhas: string[][] } {
  if (bloco.grafico === 'mapa-de-calor') {
    return {
      colunas: ['Turno', ...bloco.categorias],
      linhas: bloco.series.map((serie) => [
        serie.nome,
        ...serie.valores.map((valor) => valorDoBloco(bloco.formato, valor)),
      ]),
    };
  }
  return {
    colunas: ['Item', ...bloco.series.map((serie) => serie.nome)],
    linhas: bloco.categorias.map((categoria, i) => [
      categoria,
      ...bloco.series.map((serie) => valorDoBloco(bloco.formato, serie.valores[i] ?? 0)),
    ]),
  };
}

@Component({
  selector: 'app-grafico-do-relatorio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GraficoTabela],
  styles: `
    :host {
      display: block;
      position: relative;
      min-width: 0;
    }
    .barras {
      display: flex;
      align-items: flex-end;
      gap: 12px;
      height: 122px;
    }
    .barras--dias {
      gap: 10px;
    }
    .coluna {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      gap: 4px;
      height: 100%;
    }
    .barra {
      width: 100%;
      border-radius: 5px 5px 0 0;
      background: var(--chart-bar);
    }
    .barra--destaque {
      background: var(--accent);
    }
    .barra--negativa {
      background: var(--chart-negative);
    }
    .par {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 3px;
      width: 100%;
    }
    .par > div {
      width: 42%;
      border-radius: 4px 4px 0 0;
      background: var(--accent);
    }
    .par > div + div {
      background: var(--chart-negative);
    }
    .valor {
      font-size: 11px;
      font-weight: var(--font-weight-semibold);
    }
    .eixo {
      font-size: 11px;
      color: var(--muted);
      white-space: nowrap;
    }
    .legenda-das-barras {
      display: flex;
      gap: 14px;
      margin-top: 6px;
      font-size: 12px;
      color: var(--muted);
    }
    .rosca {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      align-items: center;
    }
    .rosca ul {
      flex: 1;
      min-width: 120px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .rosca li {
      display: flex;
      justify-content: space-between;
      margin-top: 6px;
      font-size: 13px;
    }
    .rosca li > span {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .rosca i {
      width: 10px;
      height: 10px;
      border-radius: 3px;
    }
    .rotulos-da-linha {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: var(--muted);
    }
    .deitada {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 8px;
      font-size: 13px;
    }
    .deitada > span {
      flex: none;
      width: 84px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .trilho {
      flex: 1;
      height: 10px;
      border-radius: 5px;
      background: var(--divider);
    }
    .trilho > div {
      height: 10px;
      border-radius: 5px;
      background: var(--accent);
    }
    .deitada b {
      width: 36px;
      text-align: right;
    }
    .calor {
      display: grid;
      grid-template-columns: 56px repeat(7, 1fr);
      gap: 4px;
      align-items: center;
      font-size: 11px;
      color: var(--muted);
    }
    .calor .dia {
      text-align: center;
    }
    .calor .celula {
      display: block;
      height: 30px;
      border-radius: 6px;
      background: var(--accent);
    }
    .vazio {
      margin: 0;
      padding: 24px 0;
      font-size: 13px;
      color: var(--muted);
      text-align: center;
    }
  `,
  template: `
    @if (bloco().vazio) {
      <p class="vazio">Sem dados no período</p>
    } @else {
      <div role="img" [attr.aria-label]="descricao()">
        @switch (bloco().grafico) {
          @case ('barras') {
            <div class="barras" aria-hidden="true" [class.barras--dias]="porDia()">
              @for (coluna of colunas(); track $index) {
                <div class="coluna">
                  @if (coluna.texto) {
                    <span class="valor">{{ coluna.texto }}</span>
                  }
                  <div
                    class="barra"
                    [class.barra--destaque]="coluna.destaque"
                    [class.barra--negativa]="coluna.negativa"
                    [style.height.px]="coluna.alturas[0]"
                  ></div>
                  <span class="eixo">{{ coluna.rotulo }}</span>
                </div>
              }
            </div>
          }
          @case ('barras-duplas') {
            <div class="barras" aria-hidden="true">
              @for (coluna of colunas(); track $index) {
                <div class="coluna">
                  <div class="par">
                    @for (altura of coluna.alturas; track $index) {
                      <div [style.height.px]="altura"></div>
                    }
                  </div>
                  <span class="eixo">{{ coluna.rotulo }}</span>
                </div>
              }
            </div>
            <div class="legenda-das-barras" aria-hidden="true">
              <span>Verde: adesões</span><span>Vermelho: cancelamentos</span>
            </div>
          }
          @case ('rosca') {
            <div class="rosca" aria-hidden="true">
              <svg viewBox="0 0 110 110" width="110" height="110">
                <circle
                  cx="55"
                  cy="55"
                  r="40"
                  fill="none"
                  stroke="var(--divider)"
                  stroke-width="18"
                />
                @for (fatia of fatias(); track $index) {
                  <circle
                    cx="55"
                    cy="55"
                    r="40"
                    fill="none"
                    stroke-width="18"
                    transform="rotate(-90 55 55)"
                    [attr.stroke]="fatia.cor"
                    [attr.stroke-dasharray]="fatia.traco"
                    [attr.stroke-dashoffset]="fatia.deslocamento"
                  />
                }
              </svg>
              <ul>
                @for (fatia of fatias(); track $index) {
                  <li>
                    <span><i [style.background]="fatia.cor"></i>{{ fatia.rotulo }}</span>
                    <b>{{ fatia.valor }}</b>
                  </li>
                }
              </ul>
            </div>
          }
          @case ('linha') {
            <div aria-hidden="true">
              <svg viewBox="0 0 240 90" width="100%" height="90" preserveAspectRatio="none">
                <polygon opacity="0.18" [attr.points]="linha().area" [attr.fill]="linha().cor" />
                <polyline
                  fill="none"
                  stroke-width="2.5"
                  stroke-linejoin="round"
                  stroke-linecap="round"
                  [attr.points]="linha().pontos"
                  [attr.stroke]="linha().cor"
                />
              </svg>
              <div class="rotulos-da-linha">
                @for (rotulo of linha().rotulos; track $index) {
                  <span>{{ rotulo }}</span>
                }
              </div>
            </div>
          }
          @case ('barras-horizontais') {
            <div aria-hidden="true">
              @for (item of deitadas(); track item.rotulo) {
                <div class="deitada">
                  <span>{{ item.rotulo }}</span>
                  <div class="trilho"><div [style.width.%]="item.largura"></div></div>
                  <b>{{ item.valor }}</b>
                </div>
              }
            </div>
          }
          @case ('mapa-de-calor') {
            <div class="calor" aria-hidden="true">
              <span></span>
              @for (dia of bloco().categorias; track dia) {
                <span class="dia">{{ dia }}</span>
              }
              @for (turno of calor(); track turno.nome) {
                <span>{{ turno.nome }}</span>
                @for (opacidade of turno.opacidades; track $index) {
                  <span class="celula" [style.opacity]="opacidade"></span>
                }
              }
            </div>
          }
        }
      </div>
      <ui-grafico-tabela
        [legenda]="descricao()"
        [colunas]="tabela().colunas"
        [linhas]="tabela().linhas"
      />
    }
  `,
})
export class GraficoDoRelatorio {
  readonly bloco = input.required<Bloco>();

  protected readonly descricao = computed(
    () => `${this.bloco().titulo}. ${this.bloco().subtitulo}.`,
  );
  protected readonly tabela = computed(() => tabelaAcessivel(this.bloco()));
  protected readonly porDia = computed(() => this.bloco().chave === 'frequencia-por-dia');

  /** Altura proporcional ao maior valor em módulo; valor negativo aparece em vermelho. */
  protected readonly colunas = computed(() => {
    const { categorias, series, destaque, destaqueTexto } = this.bloco();
    const maximo = Math.max(0, ...series.flatMap((s) => s.valores.map(Math.abs)));
    const passo = passoDosRotulos(categorias.length);
    return categorias.map((rotulo, i) => ({
      rotulo: i % passo === 0 ? rotulo : '',
      destaque: i === destaque,
      texto: i === destaque ? destaqueTexto : null,
      negativa: (series[0]?.valores[i] ?? 0) < 0,
      alturas: series.map((serie) =>
        maximo === 0
          ? 0
          : Math.round((Math.abs(serie.valores[i] ?? 0) / maximo) * ALTURA_DAS_BARRAS),
      ),
    }));
  });

  protected readonly fatias = computed(() => {
    const { categorias, series, formato } = this.bloco();
    const valores = series[0]?.valores ?? [];
    return fatiasDonut(valores).map((fatia, i) => {
      const comprimento = fatia.fracao * CIRCUNFERENCIA;
      return {
        rotulo: categorias[i] ?? '',
        valor: valorDoBloco(formato, valores[i] ?? 0),
        // A quinta fatia é vermelha, como na tela.
        cor: i === 4 ? 'var(--chart-negative)' : corDaSerie(i),
        traco: `${comprimento.toFixed(1)} ${(CIRCUNFERENCIA - comprimento).toFixed(1)}`,
        deslocamento: (-(fatia.inicio / 360) * CIRCUNFERENCIA).toFixed(1),
      };
    });
  });

  /** A escala vai do menor ao maior valor, para a variação aparecer. */
  protected readonly linha = computed(() => {
    const { categorias, series, chave } = this.bloco();
    const valores = series[0]?.valores ?? [];
    const maximo = Math.max(...valores);
    const minimo = Math.min(...valores);
    const util = BASE_DA_LINHA - 2 * MARGEM_DA_LINHA;
    const pontos = valores.map((valor, i) => ({
      x: valores.length > 1 ? (i * LARGURA_DA_LINHA) / (valores.length - 1) : LARGURA_DA_LINHA / 2,
      y:
        maximo === minimo
          ? BASE_DA_LINHA / 2
          : Number(
              (MARGEM_DA_LINHA + util * (1 - (valor - minimo) / (maximo - minimo))).toFixed(1),
            ),
    }));
    const passo = passoDosRotulos(categorias.length);
    return {
      pontos: pontosSvg(pontos),
      area: poligonoDaArea(pontos, BASE_DA_LINHA),
      cor: chave === 'inadimplencia' ? 'var(--chart-negative)' : 'var(--accent)',
      rotulos: categorias.filter((_, i) => i % passo === 0),
    };
  });

  protected readonly deitadas = computed(() => {
    const { categorias, series, formato } = this.bloco();
    return categorias.map((rotulo, i) => {
      const valor = series[0]?.valores[i] ?? 0;
      return {
        rotulo,
        valor: valorDoBloco(formato, valor),
        largura: Math.min(100, Math.max(0, valor)),
      };
    });
  });

  protected readonly calor = computed(() => {
    const { series } = this.bloco();
    const maximo = Math.max(0, ...series.flatMap((s) => s.valores));
    return series.map((serie) => ({
      nome: serie.nome,
      opacidades: serie.valores.map((valor) =>
        (OPACIDADE_MINIMA + (1 - OPACIDADE_MINIMA) * intensidade(valor, maximo)).toFixed(2),
      ),
    }));
  });
}
