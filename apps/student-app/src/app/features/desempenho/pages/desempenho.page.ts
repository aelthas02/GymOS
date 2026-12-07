import { ChangeDetectionStrategy, Component, computed, inject, type OnInit } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { type ConfiguracaoDeTutorial, EmptyState, Sparkline, WeekDots } from '@gymos/ui';
import { Tela } from '../../../core/componentes/tela';
import { mesCurto } from '../../../core/datas';
import { criarRecurso } from '../../../core/recurso';

const TUTORIAL: ConfiguracaoDeTutorial = {
  passos: [
    { alvo: 'mes', numero: 1, texto: 'Treinos feitos e meta' },
    { alvo: 'carga', numero: 2, texto: 'Quanto a carga subiu' },
    { alvo: 'semana', numero: 3, texto: 'Dias com treino' },
    { alvo: 'conquista', numero: 4, texto: 'Semanas seguidas' },
  ],
};

@Component({
  selector: 'app-desempenho-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, Sparkline, WeekDots, Tela],
  styles: `
    .mes {
      border-radius: 20px;
      padding: 16px;
      background: var(--accent);
      color: var(--accent-contrast);
    }
    .mes .rotulo {
      color: inherit;
      font-weight: 800;
    }
    .numero {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin-top: 2px;
    }
    .numero b {
      font-size: 44px;
      line-height: 1.1;
    }
    .numero span {
      font-size: 14px;
      font-weight: var(--font-weight-semibold);
    }
    .trilho {
      height: 8px;
      margin-top: 8px;
      border-radius: 4px;
      background: color-mix(in srgb, var(--ink) 25%, transparent);
    }
    .trilho div {
      height: 8px;
      border-radius: 4px;
      background: var(--ink);
    }
    .titulo {
      font-size: 15px;
      font-weight: var(--font-weight-bold);
    }
    .exercicio {
      font-size: 12px;
      color: var(--muted);
    }
    .variacao {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 20px;
      background: var(--badge-ok-bg);
      color: var(--badge-ok-fg);
      font-size: 12px;
      font-weight: var(--font-weight-semibold);
      white-space: nowrap;
    }
    .grafico {
      margin-top: 10px;
      --ui-sparkline-altura: 80px;
    }
    ui-sparkline {
      display: block;
      padding-bottom: 4px;
    }
    .meses {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: var(--muted);
    }
    ui-week-dots {
      display: block;
      margin-top: 10px;
      --ui-dia-tamanho: 28px;
      --ui-dia-fonte: 11px;
    }
    .conquista {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .estrela {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--chart-5);
      font-size: 20px;
    }
    .conquista__texto {
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
  `,
  template: `
    <app-tela
      [tutorial]="tutorial"
      titulo="Desempenho"
      voltar="/mais"
      sobretitulo="Sua evolução"
      [estado]="recurso.estado()"
      (tentar)="recurso.carregar()"
    >
      @if (recurso.dados(); as dados) {
        <section class="mes" aria-label="Treinos no mês" data-tutorial="mes">
          <div class="rotulo">Treinos no mês</div>
          <div class="numero">
            <b>{{ dados.mes.feitos }}</b>
            @if (dados.mes.meta) {
              <span>de {{ dados.mes.meta }} da sua meta</span>
            }
          </div>
          <div class="trilho" aria-hidden="true">
            <div [style.width.%]="dados.mes.percentual"></div>
          </div>
        </section>

        <section class="cartao" aria-label="Evolução de carga" data-tutorial="carga">
          @if (carga(); as carga) {
            <div class="linha">
              <div>
                <div class="titulo">Evolução de carga</div>
                <div class="exercicio">{{ carga.exercicio }}</div>
              </div>
              <span class="variacao">{{ carga.variacao }}</span>
            </div>
            <div class="grafico">
              <ui-sparkline
                [valores]="carga.valores"
                [bordaABorda]="true"
                [margem]="2"
                resumo="Evolução de carga"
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
          <ui-week-dots [ativos]="semana()" />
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
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly recurso = criarRecurso(() => this.api.get('/api/app/treino/desempenho'));

  protected readonly semana = computed(
    () => this.recurso.dados()?.semana.map((dia) => dia.treinou) ?? [],
  );

  protected readonly carga = computed(() => {
    const carga = this.recurso.dados()?.carga;
    return carga
      ? {
          exercicio: carga.exercicio,
          variacao: `${carga.variacaoKg > 0 ? '+' : ''}${carga.variacaoKg.toLocaleString('pt-BR')} kg`,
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
