import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  NoPermissionState,
  PageHeader,
  Select,
  type SelectOption,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  ToastService,
  TutorialOverlay,
} from '@gymos/ui';
import { baixarArquivo } from '../../financeiro/utils/notas';
import { AbasDePermissoes } from '../components/abas-de-permissoes';
import { LogStore } from '../data-access/log.store';
import type { Atividade, PeriodoDoLog, TipoDeAtividade } from '../models/log';
import { MODULOS_DO_LOG } from '../utils/matriz';
import { TUTORIAL_LOG } from '../utils/tutorial';

/** Colunas de `Log.html` (as larguras são as da grade do protótipo). */
const COLUNAS: readonly TableColumn[] = [
  { key: 'quando', label: 'Quando', width: '110px' },
  { key: 'quem', label: 'Quem', width: 'minmax(190px, 1.3fr)' },
  { key: 'acao', label: 'Ação', width: 'minmax(190px, 1.2fr)' },
  { key: 'modulo', label: 'Módulo', width: 'minmax(110px, 0.8fr)' },
  { key: 'detalhe', label: 'Detalhe', width: 'minmax(240px, 1.6fr)' },
];

const PERIODOS: readonly (SelectOption & { value: PeriodoDoLog })[] = [
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '365', label: 'Últimos 12 meses' },
];

const TIPOS: readonly (SelectOption & { value: TipoDeAtividade })[] = [
  { value: 'destaque', label: 'Todos, com sensíveis em destaque' },
  { value: 'todos', label: 'Todos, em ordem cronológica' },
  { value: 'sensiveis', label: 'Só sensíveis' },
];

/** "19/11 09:41" (São Paulo), como o log mostra. */
function quando(instante: string): string {
  return `${formatarDataBr(instante).slice(0, 5)} ${formatarDataBr(instante, 'hora')}`;
}

/** "Carla Menezes (Gerente)"; quando o papel é o próprio nome ("Administrador"), só ele. */
function quem(atividade: Atividade): string {
  return atividade.papel && atividade.papel !== atividade.quem
    ? `${atividade.quem} (${atividade.papel})`
    : atividade.quem;
}

/** Log de atividades (`/permissoes/log`, `Log.html`): só o administrador (consulta `permissoes:ver`). */
@Component({
  selector: 'app-log-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LogStore],
  imports: [
    PageHeader,
    Button,
    Badge,
    Field,
    Select,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    Table,
    TableCell,
    TutorialOverlay,
    AbasDePermissoes,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
    ui-tutorial-overlay {
      display: contents;
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: flex-end;
    }
    .filtros ui-field {
      flex: 1 1 180px;
    }
    .filtros ui-select {
      min-width: 0;
    }
    /* As caixas do protótipo têm 44 px de conteúdo mais a borda. */
    :host ::ng-deep .filtros ui-select select {
      height: 46px;
    }
    .filtros__botoes {
      display: flex;
      gap: 8px;
    }
    .tabela {
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    ui-table {
      --ui-table-gap: 10px;
      border: 0;
      border-radius: 0;
    }
    .quando {
      color: var(--muted);
    }
    .quem {
      font-weight: var(--font-weight-semibold);
    }
    .acao {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .detalhe {
      color: var(--muted);
    }
    .rodape {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 14px 16px;
      border-top: 1px solid var(--divider);
      color: var(--muted);
      font-size: 13px;
    }
    .cartao {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 16px;
    }
  `,
  template: `
    <ui-page-header
      heading="Permissões"
      subtitle="Defina o que cada tipo de acesso pode ver e fazer, e acompanhe o que foi alterado."
      (helpClick)="tutorialAberto.set(true)"
    />

    <app-abas-de-permissoes ativa="log" />

    <div class="filtros" data-tutorial="filtros">
      <ui-field label="Usuário">
        <ui-select
          placeholder="Todos"
          [options]="usuarios()"
          [value]="store.filtros().usuarioId"
          (valueChange)="store.editar({ usuarioId: $event })"
        />
      </ui-field>
      <ui-field label="Módulo">
        <ui-select
          placeholder="Todos"
          [options]="modulos"
          [value]="store.filtros().modulo"
          (valueChange)="store.editar({ modulo: $event })"
        />
      </ui-field>
      <ui-field label="Período">
        <ui-select
          [options]="periodos"
          [value]="store.filtros().periodo"
          (valueChange)="mudarPeriodo($event)"
        />
      </ui-field>
      <ui-field label="Tipo">
        <ui-select
          [options]="tipos"
          [value]="store.filtros().tipo"
          (valueChange)="mudarTipo($event)"
        />
      </ui-field>
      <div class="filtros__botoes">
        <ui-button size="lg" variant="accent" (click)="store.aplicar()">Aplicar</ui-button>
        <ui-button size="lg" variant="outline" [loading]="exportando()" (click)="exportar()">
          Exportar
        </ui-button>
      </div>
    </div>

    @switch (store.estado()) {
      @case ('carregando') {
        <section class="tabela cartao" aria-busy="true">
          @for (linha of linhasDeEspera; track linha) {
            <ui-skeleton height="40px" />
          }
        </section>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar o log"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <section class="tabela" data-tutorial="tabela">
          @if (store.vazio()) {
            <div class="cartao">
              <ui-empty-state
                heading="Nenhuma atividade encontrada"
                description="Nada foi registrado com estes filtros. Tente um período maior."
              />
            </div>
          } @else {
            <ui-table
              label="Log de atividades"
              minWidth="900px"
              [rowHeight]="53"
              [columns]="colunas"
              [rows]="linhas()"
              maxHeight="none"
            >
              <ng-template uiTableCell="quando" let-linha
                ><span class="quando">{{ linha.quando }}</span></ng-template
              >
              <ng-template uiTableCell="quem" let-linha
                ><span class="quem">{{ linha.quem }}</span></ng-template
              >
              <ng-template uiTableCell="acao" let-linha>
                <span class="acao">
                  {{ linha.acao }}
                  @if (linha.sensivel) {
                    <ui-badge variant="soon">{{ linha.etiqueta }}</ui-badge>
                  }
                </span>
              </ng-template>
              <ng-template uiTableCell="detalhe" let-linha
                ><span class="detalhe">{{ linha.detalhe }}</span></ng-template
              >
            </ui-table>
          }
          <div class="rodape">
            <span>Registros ficam guardados por 12 meses. Só o administrador vê esta lista.</span>
            @if (store.proximoCursor()) {
              <ui-button
                variant="outline"
                [loading]="store.carregandoMais()"
                (click)="store.carregarMais()"
              >
                Carregar mais
              </ui-button>
            }
          </div>
        </section>
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class LogPage {
  protected readonly store = inject(LogStore);
  private readonly toast = inject(ToastService);
  private readonly documento = inject(DOCUMENT);

  protected readonly tutorial = TUTORIAL_LOG;
  protected readonly tutorialAberto = signal(false);
  protected readonly linhasDeEspera = [1, 2, 3, 4, 5, 6];
  protected readonly exportando = signal(false);

  protected readonly colunas = COLUNAS;
  protected readonly periodos = PERIODOS;
  protected readonly tipos = TIPOS;
  protected readonly modulos: readonly SelectOption[] = MODULOS_DO_LOG;
  protected readonly usuarios = computed<readonly SelectOption[]>(() =>
    this.store.usuarios().map((usuario) => ({ value: usuario.id, label: usuario.nome })),
  );
  protected readonly linhas = computed(() =>
    this.store.atividades().map((atividade) => ({
      quando: quando(atividade.quando),
      quem: quem(atividade),
      acao: atividade.acaoTexto,
      sensivel: atividade.sensivel,
      etiqueta: atividade.etiqueta ?? 'Sensível',
      modulo: atividade.moduloTexto,
      detalhe: atividade.detalhe,
    })),
  );

  constructor() {
    this.store.carregarUsuarios();
    this.store.carregar();
  }

  protected mudarPeriodo(valor: string): void {
    const periodo = PERIODOS.find((item) => item.value === valor);
    if (periodo) {
      this.store.editar({ periodo: periodo.value });
    }
  }

  protected mudarTipo(valor: string): void {
    const tipo = TIPOS.find((item) => item.value === valor);
    if (tipo) {
      this.store.editar({ tipo: tipo.value });
    }
  }

  protected exportar(): void {
    this.exportando.set(true);
    this.store.exportar().subscribe({
      next: (csv) => {
        baixarArquivo(csv, 'log-de-atividades.csv', this.documento);
        this.exportando.set(false);
      },
      error: () => {
        this.exportando.set(false);
        this.toast.show({ message: 'Não foi possível exportar o log.', tone: 'error' });
      },
    });
  }
}
