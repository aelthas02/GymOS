import { ChangeDetectionStrategy, Component, computed, inject, type OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { EmptyState, LineChart } from '@gymos/ui';
import { AoAparecer } from '../../../core/animacoes/ao-aparecer';
import { Tela } from '../../../core/componentes/tela';
import { diaCompleto } from '../../../core/datas';
import { criarRecurso } from '../../../core/recurso';

const emKg = (valor: number): string => `${valor.toLocaleString('pt-BR')} kg`;

/** Histórico de carga de um exercício: o gráfico e a lista por data, uma carga por dia. */
@Component({
  selector: 'app-evolucao-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyState, LineChart, Tela, AoAparecer],
  styles: `
    ui-line-chart {
      margin-top: 12px;
      padding: 0 8px;
    }
    .lista {
      padding: 0 16px;
    }
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 52px;
      font-size: 16px;
      font-variant-numeric: tabular-nums;
    }
    li:first-child {
      border-top: 0;
    }
  `,
  template: `
    <app-tela
      [titulo]="exercicio"
      sobretitulo="Evolução de carga"
      voltar="/treino"
      [estado]="recurso.estado()"
      (tentar)="recurso.carregar()"
    >
      @if (pontos().length) {
        <section class="cartao" aria-label="Gráfico da carga">
          <div class="linha">
            <div class="rotulo">{{ tituloDoGrafico() }}</div>
            @if (variacao(); as texto) {
              <span class="selo">{{ texto }}</span>
            }
          </div>
          <ui-line-chart
            appAoAparecer="desenhar"
            [dados]="pontos()"
            [baseZero]="false"
            [formatar]="emKg"
            [resumo]="'Evolução de carga em ' + exercicio"
            colunaRotulo="Data"
            colunaValor="Carga"
          />
        </section>
        <section class="cartao lista" aria-label="Cargas por data">
          <ul class="itens">
            @for (registro of porData(); track registro.dia) {
              <li>
                <span>{{ registro.data }}</span>
                <b>{{ registro.carga }}</b>
              </li>
            }
          </ul>
        </section>
      } @else {
        <ui-empty-state
          heading="Sem registros ainda"
          description="Marque o exercício como feito ou mude a carga para começar o histórico."
        />
      }
    </app-tela>
  `,
})
export class EvolucaoPage implements OnInit {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly exercicio =
    inject(ActivatedRoute).snapshot.paramMap.get('exercicio') ?? 'Exercício';
  protected readonly emKg = emKg;

  protected readonly recurso = criarRecurso(() =>
    this.api.get('/api/app/treino/cargas', { consulta: { exercicio: this.exercicio } }),
  );

  private readonly registros = computed(() => this.recurso.dados()?.registros ?? []);

  protected readonly pontos = computed(() =>
    this.registros().map(({ dia, cargaKg }) => ({
      rotulo: diaCompleto(dia).slice(0, 5),
      valor: cargaKg,
    })),
  );

  /** No peso do corpo o gráfico mostra o adicional; a lista diz "Peso do corpo" ou "PC + 10 kg". */
  protected readonly porData = computed(() =>
    [...this.registros()].reverse().map(({ dia, rotulo }) => ({
      dia,
      data: diaCompleto(dia),
      carga: rotulo,
    })),
  );

  protected readonly tituloDoGrafico = computed(() => {
    const registros = this.registros();
    if (registros.length && registros.every((registro) => registro.pesoDoCorpo)) {
      return 'Peso extra sobre o corpo (kg)';
    }
    return registros.some((registro) => registro.pesoDoCorpo)
      ? 'Carga (kg; no peso do corpo, o extra)'
      : 'Carga (kg)';
  });

  /** "+8 kg desde 10/10/2026", com pelo menos dois dias registrados. */
  protected readonly variacao = computed(() => {
    const primeiro = this.registros()[0];
    const ultimo = this.registros().at(-1);
    if (!primeiro || !ultimo || primeiro === ultimo) {
      return null;
    }
    const kg = Math.round((ultimo.cargaKg - primeiro.cargaKg) * 100) / 100;
    return `${kg > 0 ? '+' : ''}${emKg(kg)} desde ${diaCompleto(primeiro.dia)}`;
  });

  ngOnInit(): void {
    void this.recurso.carregar();
  }
}
