import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  Button,
  EmptyState,
  ErrorState,
  NoPermissionState,
  PageHeader,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  TutorialOverlay,
  WeekGrid,
} from '@gymos/ui';
import { AbasDoMarketing } from '../components/abas-do-marketing';
import { ResultadosStore } from '../data-access/marketing.store';
import { csv, diasDaAgenda, NOME_DO_CANAL, numero, numeroCompacto } from '../utils/apresentacao';
import { ESTILOS_DO_MARKETING } from '../utils/estilos';
import { TUTORIAL_RESULTADOS } from '../utils/tutorial';

const COLUNAS: readonly TableColumn[] = [
  { key: 'publicacao', label: 'Publicação', width: 'minmax(0, 1.6fr)' },
  { key: 'canal', label: 'Canal', width: 'minmax(0, 1fr)' },
  { key: 'alcance', label: 'Alcance', width: 'minmax(0, 1fr)', align: 'end' },
  { key: 'cliques', label: 'Cliques', width: 'minmax(0, 1fr)', align: 'end' },
  { key: 'contatos', label: 'Novos contatos', width: 'minmax(0, 1fr)', align: 'end' },
];

/** Calendário e resultados (`/marketing/resultados`, `MktResultados.html`). */
@Component({
  selector: 'app-resultados-do-marketing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ResultadosStore],
  imports: [
    PageHeader,
    Button,
    Table,
    TableCell,
    WeekGrid,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDoMarketing,
  ],
  styles: [
    ESTILOS_DO_MARKETING,
    `
      .indicadores {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
      }
      .indicador {
        flex: 1 1 200px;
        padding: 16px;
      }
      .indicador__rotulo {
        color: var(--muted);
        font-size: 13px;
        font-weight: var(--font-weight-semibold);
      }
      .indicador__valor {
        margin-top: 2px;
        font-size: 28px;
        font-weight: var(--font-weight-bold);
      }
      .indicador__valor--destaque {
        color: var(--badge-ok-fg);
      }
      .indicador__legenda {
        margin-top: 2px;
        color: var(--muted);
        font-size: 12px;
      }
    `,
  ],
  template: `
    <ui-page-header
      heading="Marketing"
      subtitle="Agenda de publicações e o que deu resultado."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button actions size="lg" [disabled]="store.estado() !== 'pronto'" (click)="exportar()">
        Exportar relatório
      </ui-button>
    </ui-page-header>

    <app-abas-do-marketing />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          <ui-skeleton height="420px" />
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar os resultados"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="indicadores" data-tutorial="indicadores">
          @for (indicador of indicadores(); track indicador.rotulo) {
            <section class="cartao indicador">
              <div class="indicador__rotulo">{{ indicador.rotulo }}</div>
              <div class="indicador__valor" [class.indicador__valor--destaque]="indicador.destaque">
                {{ indicador.valor }}
              </div>
              <div class="indicador__legenda">{{ indicador.legenda }}</div>
            </section>
          }
        </div>

        <section class="cartao" data-tutorial="agenda">
          <h2 class="titulo titulo--com-subtitulo">Agenda da semana</h2>
          <p class="subtitulo">Publicações e mensagens agendadas</p>
          <ui-week-grid variant="cartoes" label="Agenda da semana" [days]="dias()" />
        </section>

        <section class="lista" data-tutorial="resultados" aria-labelledby="titulo-dos-resultados">
          <div class="lista__topo">
            <h2 class="titulo titulo--com-subtitulo" id="titulo-dos-resultados">
              Resultados do mês
            </h2>
            <p class="subtitulo">Contatos que chegaram pelo marketing</p>
          </div>
          @if (linhas().length === 0) {
            <ui-empty-state
              heading="Nada publicado neste mês"
              description="Os resultados aparecem depois da primeira publicação."
              [icon]="true"
            />
          } @else {
            <ui-table
              label="Resultados do mês"
              minWidth="620px"
              [columns]="colunas"
              [rows]="linhas()"
            >
              <ng-template uiTableCell="publicacao" let-linha>
                <b>{{ linha.publicacao }}</b>
              </ng-template>
            </ui-table>
          }
        </section>
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class ResultadosPage {
  protected readonly store = inject(ResultadosStore);
  private readonly documento = inject(DOCUMENT);

  protected readonly colunas = COLUNAS;
  protected readonly tutorial = TUTORIAL_RESULTADOS;
  protected readonly tutorialAberto = signal(false);

  protected readonly indicadores = computed(() => {
    const dados = this.store.resultados();
    if (!dados) {
      return [];
    }
    const entregues = Math.round(dados.entreguesBps / 100);
    return [
      {
        rotulo: 'Publicações no mês',
        valor: numero(dados.publicacoes),
        legenda: `Em ${dados.canaisUsados} ${dados.canaisUsados === 1 ? 'canal' : 'canais'}`,
        destaque: false,
      },
      {
        rotulo: 'Alcance total',
        valor: numeroCompacto(dados.alcanceTotal),
        legenda: 'Instagram e Facebook',
        destaque: false,
      },
      {
        rotulo: 'Mensagens enviadas',
        valor: numero(dados.mensagensEnviadas),
        legenda: `WhatsApp, ${entregues}% entregues`,
        destaque: false,
      },
      {
        rotulo: 'Novos contatos',
        valor: numero(dados.novosContatos),
        legenda: `Viraram ${dados.viraramAlunos} alunos`,
        destaque: true,
      },
    ];
  });

  protected readonly dias = computed(() => {
    const agenda = this.store.agenda();
    return agenda ? diasDaAgenda(agenda, this.store.modelos()) : [];
  });

  protected readonly linhas = computed(() =>
    (this.store.resultados()?.linhas ?? []).map((linha) => ({
      id: `${linha.publicacaoId}-${linha.canal}`,
      publicacao: linha.publicacao,
      canal: NOME_DO_CANAL[linha.canal],
      alcance: numeroCompacto(linha.alcance),
      cliques: numero(linha.cliques),
      contatos: numero(linha.novosContatos),
    })),
  );

  constructor() {
    this.store.carregar();
  }

  /** O CSV é montado aqui com os números que a API devolveu (sem arredondar). */
  protected exportar(): void {
    const dados = this.store.resultados();
    if (!dados) {
      return;
    }
    const conteudo = csv([
      ['Publicação', 'Canal', 'Alcance', 'Cliques', 'Novos contatos'],
      ...dados.linhas.map((linha) => [
        linha.publicacao,
        NOME_DO_CANAL[linha.canal],
        linha.alcance,
        linha.cliques,
        linha.novosContatos,
      ]),
    ]);
    const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/csv;charset=utf-8' }));
    const link = this.documento.createElement('a');
    link.href = url;
    link.download = `marketing-${dados.mes}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
