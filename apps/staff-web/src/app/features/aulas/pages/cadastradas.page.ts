import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Permission } from '@gymos/shared-forms';
import {
  Button,
  EmptyState,
  ErrorState,
  Kpi,
  Modal,
  NoPermissionState,
  PageHeader,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  ToastService,
  TutorialOverlay,
} from '@gymos/ui';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDeAulas } from '../components/abas-de-aulas';
import { CadastradasStore } from '../data-access/aulas.store';
import type { AulaDaLista } from '../models/aulas';
import { corDaAula, nomesDosDias, primeiroNome } from '../utils/apresentacao';
import { ESTILOS_DAS_AULAS } from '../utils/estilos';
import { TUTORIAL_CADASTRADAS } from '../utils/tutorial';

const COLUNAS: readonly TableColumn[] = [
  { key: 'nome', label: 'Aula', width: 'minmax(0, 1.3fr)' },
  { key: 'tipo', label: 'Tipo', width: '100px' },
  { key: 'professor', label: 'Professor', width: 'minmax(0, 1fr)' },
  { key: 'dias', label: 'Dias', width: 'minmax(0, 1.6fr)' },
  { key: 'vagas', label: 'Vagas', width: '70px', align: 'end' },
  { key: 'ocupacao', label: 'Ocupação', width: '90px' },
  { key: 'acoes', label: '', width: '150px' },
];

interface LinhaDaTabela {
  id: string;
  aula: AulaDaLista;
  nome: string;
  cor: string;
  tipo: string;
  professor: string;
  dias: string;
  vagas: number;
  ocupacao: string;
}

const plural = (quantidade: number, um: string, varios: string): string =>
  `${quantidade} ${quantidade === 1 ? um : varios}`;

/** Aulas cadastradas (`/aulas/cadastradas`, `AulasCadastradas.html`). */
@Component({
  selector: 'app-cadastradas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CadastradasStore],
  imports: [
    Permission,
    PageHeader,
    Button,
    Kpi,
    Table,
    TableCell,
    Modal,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDeAulas,
  ],
  styles: [
    ESTILOS_DAS_AULAS,
    `
      .indicadores {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
      }
      .indicadores ui-kpi {
        flex: 1 1 200px;
        min-width: 0;
      }
      :host ::ng-deep .indicadores .ui-kpi__value {
        font-size: 28px;
      }
      :host ::ng-deep .indicadores .ui-kpi__legend {
        margin-top: 2px;
      }
      :host ::ng-deep .indicadores .bom .ui-kpi__value {
        color: var(--badge-ok-fg);
      }
      :host ::ng-deep .indicadores .ruim .ui-kpi__value {
        color: var(--badge-late-fg);
      }
      .lista {
        min-width: 0;
        overflow: hidden;
        border: 1px solid var(--border);
        border-radius: var(--radius-card);
        background: var(--surface);
      }
      .lista__topo {
        padding: 18px 20px 8px;
      }
      :host ::ng-deep .lista ui-table {
        --ui-table-gap: 10px;
        border: 0;
        border-radius: 0;
      }
      .nome {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .nome__cor {
        flex: none;
        width: 14px;
        height: 14px;
        border: 1px solid var(--border);
        border-radius: 4px;
      }
      .acoes {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      :host ::ng-deep .acoes button {
        min-height: 34px;
        padding: 0 12px;
      }
    `,
  ],
  template: `
    <ui-page-header
      data-tutorial="cabecalho"
      heading="Aulas"
      subtitle="Todas as aulas e lutas oferecidas pela academia."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button *appPermission="'aulas:criar'" actions size="lg" (click)="nova()">
        Nova aula
      </ui-button>
    </ui-page-header>

    <app-abas-de-aulas data-tutorial="abas" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          @for (linha of linhasDeEspera; track linha) {
            <ui-skeleton height="88px" />
          }
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar as aulas"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (store.painel(); as painel) {
          @if (painel.itens.length === 0) {
            <ui-empty-state
              heading="Nenhuma aula cadastrada"
              description="Cadastre a primeira aula da grade."
              [icon]="true"
            >
              <ui-button *appPermission="'aulas:criar'" actions (click)="nova()">
                Nova aula
              </ui-button>
            </ui-empty-state>
          } @else {
            <div class="indicadores" data-tutorial="indicadores">
              <ui-kpi
                label="Aulas ativas"
                [value]="'' + painel.kpis.ativas"
                [legend]="legendaDasAtivas()"
              />
              <ui-kpi
                class="bom"
                label="Ocupação média"
                [value]="ocupacaoMedia()"
                legend="Das vagas oferecidas"
              />
              <ui-kpi
                [class.ruim]="painel.kpis.semProfessor > 0"
                label="Aulas sem professor"
                [value]="'' + painel.kpis.semProfessor"
                [legend]="painel.kpis.semProfessorDetalhe"
              />
              <ui-kpi
                label="Em lista de espera"
                [value]="'' + painel.kpis.naFila"
                [legend]="painel.kpis.naFilaDetalhe || 'Ninguém na fila'"
              />
            </div>

            <section class="lista" data-tutorial="lista" aria-labelledby="titulo-da-lista">
              <div class="lista__topo">
                <h2 class="titulo" id="titulo-da-lista">Aulas cadastradas</h2>
                <p class="subtitulo">{{ resumoDaLista() }}</p>
              </div>
              <ui-table
                label="Aulas cadastradas"
                minWidth="900px"
                [columns]="colunas"
                [rows]="linhas()"
              >
                <ng-template uiTableCell="nome" let-linha>
                  <span class="nome">
                    <span class="nome__cor" [style.background-color]="linha.cor"></span>
                    <b>{{ linha.nome }}</b>
                  </span>
                </ng-template>
                <ng-template uiTableCell="acoes" let-linha>
                  <span class="acoes">
                    <ui-button
                      *appPermission="'aulas:editar'"
                      variant="outline"
                      size="sm"
                      (click)="editar(linha.aula)"
                    >
                      Editar
                    </ui-button>
                    <ui-button
                      *appPermission="'aulas:excluir'"
                      variant="danger"
                      size="sm"
                      (click)="pedirExclusao(linha.aula)"
                    >
                      Excluir
                    </ui-button>
                  </span>
                </ng-template>
              </ui-table>
            </section>
          }
        }
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />

    <ui-modal [open]="paraExcluir() !== null" heading="Excluir aula" (openChange)="fechar($event)">
      <p>
        {{ paraExcluir()?.nome }} sai da grade. As próximas reservas são canceladas e os alunos,
        avisados. O histórico de presenças fica.
      </p>
      @if (erroAoExcluir()) {
        <p class="erro" role="alert">{{ erroAoExcluir() }}</p>
      }
      <ui-button footer variant="danger" [loading]="store.excluindo()" (click)="excluir()">
        Excluir aula
      </ui-button>
      <ui-button footer variant="outline" (click)="paraExcluir.set(null)">Cancelar</ui-button>
    </ui-modal>
  `,
})
export class CadastradasPage {
  protected readonly store = inject(CadastradasStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly colunas = COLUNAS;
  protected readonly linhasDeEspera = [1, 2, 3];
  protected readonly tutorial = TUTORIAL_CADASTRADAS;
  protected readonly tutorialAberto = signal(false);
  protected readonly paraExcluir = signal<AulaDaLista | null>(null);
  protected readonly erroAoExcluir = signal<string | null>(null);

  protected readonly linhas = computed<LinhaDaTabela[]>(() =>
    (this.store.painel()?.itens ?? []).map((aula) => ({
      id: aula.id,
      aula,
      nome: aula.nome,
      cor: corDaAula(aula.cor),
      tipo: aula.modalidade === 'luta' ? 'Luta' : 'Coletiva',
      professor: aula.professorNome ? primeiroNome(aula.professorNome) : 'Sem professor',
      dias: nomesDosDias(aula.dias),
      vagas: aula.vagas,
      ocupacao: aula.ocupacao === null ? '—' : `${aula.ocupacao}%`,
    })),
  );
  protected readonly legendaDasAtivas = computed(() => {
    const kpis = this.store.painel()?.kpis;
    return kpis
      ? `${plural(kpis.coletivas, 'coletiva', 'coletivas')} e ${plural(kpis.lutas, 'luta', 'lutas')}`
      : '';
  });
  protected readonly ocupacaoMedia = computed(() => {
    const valor = this.store.painel()?.kpis.ocupacaoMedia;
    return valor === null || valor === undefined ? '—' : `${valor}%`;
  });
  protected readonly resumoDaLista = computed(
    () =>
      `${plural(this.linhas().length, 'aula', 'aulas')}. A ocupação é a média dos últimos 30 dias`,
  );

  constructor() {
    this.store.carregar();
  }

  protected nova(): void {
    void this.router.navigate(['/aulas/grade']);
  }

  protected editar(aula: AulaDaLista): void {
    void this.router.navigate(['/aulas/grade'], { queryParams: { editar: aula.id } });
  }

  protected pedirExclusao(aula: AulaDaLista): void {
    this.erroAoExcluir.set(null);
    this.paraExcluir.set(aula);
  }

  protected fechar(aberto: boolean): void {
    if (!aberto) {
      this.paraExcluir.set(null);
    }
  }

  protected excluir(): void {
    const aula = this.paraExcluir();
    if (!aula) {
      return;
    }
    this.store.excluir(aula.id).subscribe({
      next: () => {
        this.paraExcluir.set(null);
        this.toast.show({ message: 'Aula excluída.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erroAoExcluir.set(mensagemDaApi(falha, 'Não foi possível excluir a aula.')),
    });
  }
}
