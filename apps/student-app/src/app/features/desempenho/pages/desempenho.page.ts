import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  type OnInit,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { BarChart, type ConfiguracaoDeTutorial, EmptyState, Sparkline, WeekDots } from '@gymos/ui';
import { AoAparecer } from '../../../core/animacoes/ao-aparecer';
import { Tela } from '../../../core/componentes/tela';
import { mesCurto } from '../../../core/datas';
import { criarRecurso } from '../../../core/recurso';

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'mes', numero: 1, texto: 'Treinos feitos e meta' },
    { alvo: 'indice', numero: 2, texto: 'Sua nota da semana' },
    { alvo: 'volume', numero: 3, texto: 'Quanto você levantou' },
    { alvo: 'frequencia', numero: 4, texto: 'Treinos por semana' },
    { alvo: 'evolucoes', numero: 5, texto: 'Onde a carga mais subiu' },
    { alvo: 'carga', numero: 6, texto: 'Escolha o exercício' },
    { alvo: 'semana', numero: 7, texto: 'Dias com treino' },
    { alvo: 'conquista', numero: 8, texto: 'Semanas seguidas' },
  ],
};

const MAIORES_EVOLUCOES = 3;

const emNumero = (valor: number): string => valor.toLocaleString('pt-BR');
const comSinal = (valor: number): string => `${valor > 0 ? '+' : ''}${emNumero(valor)}`;
/** "19/10" */
const diaCurto = (dia: string): string => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

@Component({
  selector: 'app-desempenho-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarChart, EmptyState, RouterLink, Sparkline, WeekDots, Tela, AoAparecer],
  styles: `
    .mes {
      padding: 16px;
      border-radius: var(--radius-card);
      background: var(--accent);
      color: var(--accent-contrast);
    }
    .mes .rotulo {
      color: inherit;
    }
    .numero {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin-top: 4px;
    }
    .numero b {
      font-size: 48px;
      line-height: 56px;
    }
    .numero span {
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
    .trilho {
      height: 8px;
      margin-top: 8px;
      border-radius: 4px;
      background: color-mix(in srgb, var(--accent-contrast) 25%, transparent);
    }
    .trilho div {
      height: 8px;
      border-radius: 4px;
      background: var(--accent-contrast);
    }
    .componentes {
      display: grid;
      gap: 12px;
      margin: 12px 0 0;
      padding: 0;
      list-style: none;
      font-size: 14px;
      line-height: 20px;
    }
    .componentes .trilho {
      margin-top: 4px;
      background: var(--divider);
    }
    .componentes .trilho div {
      background: var(--accent-graphic);
    }
    .titulo {
      font-size: 16px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
    .detalhe {
      font-size: 12px;
      line-height: 16px;
      color: var(--muted);
    }
    .variacao {
      margin-top: 8px;
    }
    /* No tablet o desenho não dobra de tamanho junto com o cartão. */
    ui-bar-chart {
      max-width: 420px;
      margin: 12px auto 0;
    }
    .frequencia {
      display: grid;
      grid-template-columns: repeat(8, 1fr);
      gap: 4px;
      margin: 12px 0 0;
      padding: 0;
      list-style: none;
      text-align: center;
    }
    .pilar {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      align-items: center;
      height: 96px;
    }
    .pilar b {
      font-size: 12px;
      line-height: 16px;
    }
    .barra {
      width: 100%;
      max-width: 24px;
      border-radius: 4px 4px 0 0;
      background: var(--chart-bar);
    }
    .barra--meta {
      background: var(--accent-graphic);
    }
    /* A linha da meta atravessa também o vão entre as colunas. */
    .meta {
      position: absolute;
      right: -2px;
      left: -2px;
      border-top: 2px dashed var(--muted);
    }
    .semana {
      display: block;
      padding-top: 4px;
      border-top: 1px solid var(--divider);
      font-size: 11px;
      color: var(--muted);
    }
    .legenda {
      margin-top: 8px;
    }
    .maiores {
      margin-top: 4px;
    }
    .maiores a {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      min-height: 56px;
      color: inherit;
      text-decoration: none;
    }
    .maiores li:first-child {
      border-top: 0;
    }
    .nome {
      font-size: 14px;
      line-height: 20px;
      font-weight: var(--font-weight-semibold);
    }
    .fim {
      display: flex;
      flex: none;
      align-items: center;
      gap: 8px;
      color: var(--muted);
    }
    .chips {
      margin-top: 12px;
    }
    .grafico {
      margin-top: 12px;
      --ui-sparkline-altura: 80px;
    }
    ui-sparkline {
      display: block;
      padding-bottom: 4px;
    }
    .meses {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: var(--muted);
    }
    ui-week-dots {
      display: block;
      margin-top: 12px;
      --ui-dia-tamanho: 32px;
    }
    .conquista {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .estrela {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--accent-soft);
      color: var(--accent-text);
      font-size: 20px;
    }
    .conquista__texto {
      font-size: 16px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
  `,
  template: `
    <app-tela
      [tutorial]="tutorial"
      titulo="Desempenho"
      voltar="/mais"
      [sino]="true"
      sobretitulo="Sua evolução"
      [estado]="recurso.estado()"
      (tentar)="recurso.carregar()"
    >
      @if (recurso.dados(); as dados) {
        <section class="mes" aria-label="Treinos no mês" data-tutorial="mes">
          <div class="rotulo">Treinos no mês</div>
          <div class="numero">
            <b appAoAparecer="contar">{{ dados.mes.feitos }}</b>
            @if (dados.mes.meta) {
              <span>de {{ dados.mes.meta }} da sua meta</span>
            }
          </div>
          <div class="trilho" aria-hidden="true">
            <div appAoAparecer="crescer" [style.width.%]="dados.mes.percentual"></div>
          </div>
        </section>

        <section class="cartao" aria-label="Índice de desempenho" data-tutorial="indice">
          <div class="titulo">Índice de desempenho</div>
          <div class="numero">
            <b appAoAparecer="contar">{{ dados.indice.atual }}</b>
            <span>de 100 nesta semana</span>
          </div>
          <div class="grafico">
            <ui-sparkline
              appAoAparecer="desenhar"
              [valores]="indice().valores"
              [rotulos]="indice().rotulos"
              [bordaABorda]="true"
              [margem]="2"
              resumo="Índice de desempenho por semana"
              colunaRotulo="Semana de"
              colunaValor="Índice"
            />
          </div>
          <div class="meses">
            <span>{{ indice().rotulos[0] }}</span>
            <span>esta semana</span>
          </div>
          <ul class="componentes">
            @for (componente of indice().componentes; track componente.nome) {
              <li>
                <div class="linha">
                  <span>
                    {{ componente.nome }} <span class="detalhe">peso {{ componente.peso }}%</span>
                  </span>
                  <b>{{ componente.valor }}%</b>
                </div>
                <div class="trilho" aria-hidden="true">
                  <div appAoAparecer="crescer" [style.width.%]="componente.valor"></div>
                </div>
              </li>
            }
          </ul>
          <div class="detalhe legenda">
            Frequência: treinos contra a meta da ficha. Volume: contra a média das 4 semanas
            anteriores. Progressão: exercícios com mais carga que há 4 semanas. Constância: semanas
            seguidas com treino (4 valem 100%). Na semana em curso, contam só os dias que já
            passaram.
          </div>
        </section>

        <section class="cartao" aria-label="Volume semanal" data-tutorial="volume">
          @if (volume(); as volume) {
            <div class="titulo">Volume semanal</div>
            <div class="detalhe">{{ volume.atual }} até agora</div>
            @if (volume.variacao) {
              <span class="selo variacao">{{ volume.variacao }}</span>
            }
            <ui-bar-chart
              appAoAparecer="subir"
              [dados]="volume.pontos"
              [destaque]="volume.pontos.length - 1"
              [passoDosRotulos]="1"
              [formatar]="emNumero"
              resumo="Volume levantado por semana, em kg"
              colunaRotulo="Semana de"
              colunaValor="Volume (kg)"
            />
            <div class="detalhe legenda">Séries × repetições × carga, em kg.</div>
          } @else {
            <div class="titulo">Volume semanal</div>
            <ui-empty-state
              heading="Sem volume ainda"
              description="Ele aparece quando você conclui exercícios com carga."
            />
          }
        </section>

        <section class="cartao" aria-label="Frequência" data-tutorial="frequencia">
          <div class="linha">
            <div>
              <div class="titulo">Frequência</div>
              <div class="detalhe">Treinos concluídos por semana</div>
            </div>
            @if (dados.metaSemanal) {
              <span class="selo">Meta: {{ dados.metaSemanal }}</span>
            }
          </div>
          <ol class="frequencia">
            @for (semana of frequencia().semanas; track semana.inicio) {
              <li [attr.aria-label]="semana.descricao">
                <div class="pilar" aria-hidden="true">
                  <b>{{ semana.treinos }}</b>
                  <div
                    class="barra"
                    [class.barra--meta]="semana.naMeta"
                    [style.height.px]="semana.altura"
                  ></div>
                  @if (frequencia().alturaDaMeta; as altura) {
                    <div class="meta" [style.bottom.px]="altura"></div>
                  }
                </div>
                <span class="semana" aria-hidden="true">{{ semana.rotulo }}</span>
              </li>
            }
          </ol>
          @if (dados.metaSemanal) {
            <div class="detalhe legenda">
              A linha tracejada é a meta da sua ficha; barra colorida, meta batida.
            </div>
          }
        </section>

        <section class="cartao" aria-label="Maiores evoluções" data-tutorial="evolucoes">
          <div class="titulo">Maiores evoluções</div>
          <div class="detalhe">Ganho de carga nas últimas 8 semanas</div>
          @if (maiores().length) {
            <ul class="itens maiores">
              @for (evolucao of maiores(); track evolucao.exercicio) {
                <li>
                  <a [routerLink]="['/treino/evolucao', evolucao.exercicio]">
                    <span>
                      <span class="nome">{{ evolucao.exercicio }}</span>
                      <br />
                      <span class="detalhe">{{ evolucao.trajeto }}</span>
                    </span>
                    <span class="fim">
                      <span class="selo">{{ evolucao.ganho }}</span>
                      <span aria-hidden="true">›</span>
                    </span>
                  </a>
                </li>
              }
            </ul>
          } @else {
            <ui-empty-state
              heading="Nenhum ganho de carga ainda"
              description="Aumente a carga de um exercício para vê-lo aqui."
            />
          }
        </section>

        <section class="cartao" aria-label="Evolução de carga" data-tutorial="carga">
          @if (carga(); as carga) {
            <div class="linha">
              <div>
                <div class="titulo">Evolução por exercício</div>
                <div class="detalhe">{{ carga.exercicio }}</div>
              </div>
              <span class="selo">{{ carga.variacao }}</span>
            </div>
            <div class="chips" role="group" aria-label="Exercício">
              @for (nome of exercicios(); track nome) {
                <button
                  type="button"
                  class="chip"
                  [attr.aria-pressed]="nome === carga.exercicio"
                  (click)="escolhido.set(nome)"
                >
                  {{ nome }}
                </button>
              }
            </div>
            <div class="grafico">
              <ui-sparkline
                appAoAparecer="desenhar"
                [valores]="carga.valores"
                [bordaABorda]="true"
                [margem]="2"
                [resumo]="'Evolução de carga em ' + carga.exercicio"
              />
            </div>
            <div class="meses">
              @for (mes of carga.meses; track mes) {
                <span>{{ mes }}</span>
              }
            </div>
          } @else {
            <ui-empty-state
              heading="Sem evolução de carga ainda"
              description="Ela aparece depois de dois treinos com carga no mesmo exercício."
            />
          }
        </section>

        <section class="cartao" aria-label="Esta semana" data-tutorial="semana">
          <div class="rotulo">Esta semana</div>
          <ui-week-dots appAoAparecer="pontos" [ativos]="semana()" />
        </section>

        @if (conquista(); as texto) {
          <section class="cartao" aria-label="Conquista" data-tutorial="conquista">
            <div class="conquista">
              <span class="estrela" aria-hidden="true">★</span>
              <div>
                <div class="rotulo">Conquista</div>
                <div class="conquista__texto">{{ texto }}</div>
              </div>
            </div>
          </section>
        }
      }
    </app-tela>
  `,
})
export class DesempenhoPage implements OnInit {
  protected readonly tutorial = TUTORIAL;
  protected readonly emNumero = emNumero;
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly recurso = criarRecurso(() => this.api.get('/api/app/treino/desempenho'));
  /** O exercício tocado nos chips; sem toque, vale o de maior evolução. */
  protected readonly escolhido = signal<string | null>(null);

  private readonly evolucoes = computed(() => this.recurso.dados()?.evolucoes ?? []);

  protected readonly semana = computed(
    () => this.recurso.dados()?.semana.map((dia) => dia.treinou) ?? [],
  );

  protected readonly indice = computed(() => {
    const indice = this.recurso.dados()?.indice;
    const semanas = indice?.semanas ?? [];
    const componentes = indice?.componentes;
    return {
      valores: semanas.map((semana) => semana.valor),
      rotulos: semanas.map((semana) => diaCurto(semana.inicio)),
      componentes: [
        { nome: 'Frequência', peso: 40, valor: componentes?.frequencia ?? 0 },
        { nome: 'Volume', peso: 30, valor: componentes?.volume ?? 0 },
        { nome: 'Progressão de carga', peso: 20, valor: componentes?.progressao ?? 0 },
        { nome: 'Constância', peso: 10, valor: componentes?.constancia ?? 0 },
      ],
    };
  });

  protected readonly volume = computed(() => {
    const dados = this.recurso.dados();
    if (!dados?.semanas.some((semana) => semana.volumeKg > 0)) {
      return null;
    }
    const variacao = dados.variacaoDoVolume;
    return {
      atual: `${emNumero(dados.semanas.at(-1)?.volumeKg ?? 0)} kg`,
      variacao:
        variacao === null ? null : `${comSinal(variacao)}% vs. mesmo período da semana passada`,
      pontos: dados.semanas.map(({ inicio, volumeKg }) => ({
        rotulo: diaCurto(inicio),
        valor: volumeKg,
      })),
    };
  });

  protected readonly frequencia = computed(() => {
    const dados = this.recurso.dados();
    const semanas = dados?.semanas ?? [];
    const meta = dados?.metaSemanal ?? null;
    const teto = Math.max(meta ?? 0, ...semanas.map((semana) => semana.treinos), 1);
    // O pilar tem 96 px; os 16 de cima são do número.
    const altura = (treinos: number) => Math.round((treinos / teto) * 80);
    return {
      alturaDaMeta: meta ? altura(meta) : null,
      semanas: semanas.map(({ inicio, treinos }) => ({
        inicio,
        treinos,
        rotulo: diaCurto(inicio),
        altura: altura(treinos),
        naMeta: meta === null || treinos >= meta,
        descricao: `Semana de ${diaCurto(inicio)}: ${treinos} ${treinos === 1 ? 'treino' : 'treinos'}`,
      })),
    };
  });

  protected readonly maiores = computed(() =>
    this.evolucoes()
      .filter((evolucao) => evolucao.variacaoKg > 0)
      .slice(0, MAIORES_EVOLUCOES)
      .map(({ exercicio, pontos, variacaoKg }) => ({
        exercicio,
        ganho: `${comSinal(variacaoKg)} kg`,
        // No peso do corpo, os rótulos próprios: "de Peso do corpo para PC + 10 kg".
        trajeto: pontos.some((ponto) => ponto.pesoDoCorpo)
          ? `de ${pontos[0]?.rotulo ?? ''} para ${pontos.at(-1)?.rotulo ?? ''}`
          : `de ${emNumero(pontos[0]?.cargaKg ?? 0)} para ${emNumero(pontos.at(-1)?.cargaKg ?? 0)} kg`,
      })),
  );

  protected readonly exercicios = computed(() =>
    this.evolucoes().map((evolucao) => evolucao.exercicio),
  );

  protected readonly carga = computed(() => {
    const evolucoes = this.evolucoes();
    const carga =
      evolucoes.find((evolucao) => evolucao.exercicio === this.escolhido()) ?? evolucoes[0];
    return carga
      ? {
          exercicio: carga.exercicio,
          variacao: `${comSinal(carga.variacaoKg)} kg`,
          valores: carga.pontos.map((ponto) => ponto.cargaKg),
          meses: [...new Set(carga.pontos.map((ponto) => mesCurto(ponto.dia)))],
        }
      : null;
  });

  protected readonly conquista = computed(() => {
    const semanas = this.recurso.dados()?.sequenciaDeSemanas ?? 0;
    return semanas > 1 ? `${semanas} semanas seguidas` : null;
  });

  ngOnInit(): void {
    void this.recurso.carregar();
  }
}
