import { ChangeDetectionStrategy, Component, computed, inject, type OnInit } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { type ConfiguracaoDeTutorial, EmptyState, Sparkline, WeekDots } from '@gymos/ui';
import { AoAparecer } from '../../../core/animacoes/ao-aparecer';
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
  imports: [EmptyState, Sparkline, WeekDots, Tela, AoAparecer],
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
    .titulo {
      font-size: 16px;
      line-height: 24px;
      font-weight: var(--font-weight-bold);
    }
    .exercicio {
      font-size: 12px;
      color: var(--muted);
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

        <section class="cartao" aria-label="Evolução de carga" data-tutorial="carga">
          @if (carga(); as carga) {
            <div class="linha">
              <div>
                <div class="titulo">Evolução de carga</div>
                <div class="exercicio">{{ carga.exercicio }}</div>
              </div>
              <span class="selo">{{ carga.variacao }}</span>
            </div>
            <div class="grafico">
              <ui-sparkline
                appAoAparecer="desenhar"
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
