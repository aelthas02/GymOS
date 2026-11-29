import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BarChart } from '@gymos/ui';
import type { HojeNaAcademia } from '../data-access/inicio.store';

type Frequencia = NonNullable<HojeNaAcademia['frequenciaPorHorario']>;

/** "Frequência por horário": as 24 horas, com a de maior média destacada (gráfico do T06). */
@Component({
  selector: 'app-frequencia-por-horario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarChart],
  styles: `
    :host {
      display: block;
      padding: 20px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 12px;
    }
    h2 {
      margin: 0;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    p {
      margin: 3px 0 0;
      color: var(--muted);
      font-size: 13px;
    }
    span {
      color: var(--muted);
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
      white-space: nowrap;
    }
  `,
  template: `
    <header>
      <div>
        <h2>Frequência por horário</h2>
        <p>{{ descricao() }}</p>
      </div>
      <span>24 horas</span>
    </header>
    <ui-bar-chart
      resumo="Média de check-ins por horário"
      colunaRotulo="Horário"
      colunaValor="Check-ins"
      mensagemVazia="Sem check-ins nos últimos 30 dias"
      [dados]="barras()"
      [formatar]="inteiro"
      [largura]="924"
      [altura]="172"
      [colunasCheias]="colunasCheias"
      [passoDosRotulos]="1"
    />
  `,
})
export class FrequenciaPorHorario {
  readonly frequencia = input.required<Frequencia>();

  protected readonly colunasCheias = { espaco: 5 };
  protected readonly inteiro = (valor: number): string => String(Math.round(valor));

  protected readonly descricao = computed(() => {
    const { dias, horarioMaisCheio } = this.frequencia();
    const base = `Check-ins em cada hora do dia, média dos últimos ${dias} dias.`;
    return horarioMaisCheio === null ? base : `${base} Pico às ${horarioMaisCheio}h.`;
  });

  /** Sem nenhuma entrada na janela, o gráfico mostra o estado vazio. */
  protected readonly barras = computed(() => {
    const { faixas, horarioMaisCheio } = this.frequencia();
    return horarioMaisCheio === null
      ? []
      : faixas.map(({ hora, mediaPorDia }) => ({ rotulo: `${hora}h`, valor: mediaPorDia }));
  });
}
