import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { Permission, PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Avatar,
  Badge,
  type BadgeVariant,
  Button,
  EmptyState,
  ErrorState,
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
import { ReservasStore } from '../data-access/aulas.store';
import type { AulaDoDia, ReservaDaLista } from '../models/aulas';
import {
  chaveDaAula,
  diaEMes,
  horarioDaTela,
  primeiroNome,
  textoDaPresenca,
} from '../utils/apresentacao';
import { ESTILOS_DAS_AULAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { TUTORIAL_RESERVAS } from '../utils/tutorial';

type AlunoDaBusca = Schemas['ItemDaListaDeAlunosDto'];

const COLUNAS: readonly TableColumn[] = [
  { key: 'aluno', label: 'Aluno', width: 'minmax(0, 1.6fr)' },
  { key: 'reserva', label: 'Reserva', width: 'minmax(0, 1.3fr)' },
  { key: 'presenca', label: 'Presença', width: 'minmax(0, 1.2fr)' },
  { key: 'acoes', label: '', width: '130px' },
];

interface LinhaDaTabela {
  id: string;
  aluno: string;
  reserva: string;
  tom: BadgeVariant;
  presenca: string;
}

function situacaoDaReserva(reserva: ReservaDaLista): { rotulo: string; tom: BadgeVariant } {
  if (reserva.situacao === 'na_fila') {
    return { rotulo: 'Lista de espera', tom: 'soon' };
  }
  if (reserva.situacao === 'aguardando_confirmacao') {
    return { rotulo: 'Vaga liberada', tom: 'soon' };
  }
  return { rotulo: 'Reservado', tom: 'ok' };
}

/** Reservas e presença (`/aulas/reservas`, `AulasReservas.html`). */
@Component({
  selector: 'app-reservas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ReservasStore],
  imports: [
    Permission,
    PageHeader,
    Button,
    Avatar,
    Badge,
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
    ESTILOS_DOS_CONTROLES,
    `
      .colunas {
        display: flex;
        flex-wrap: wrap;
        gap: 20px;
        align-items: flex-start;
      }
      .alunos {
        flex: 1.6 1 520px;
        min-width: 0;
        overflow: hidden;
        border: 1px solid var(--border);
        border-radius: var(--radius-card);
        background: var(--surface);
      }
      .alunos__topo {
        padding: 18px 20px 8px;
      }
      .alunos__vazio {
        margin: 0;
        padding: 16px 20px 20px;
        color: var(--muted);
        font-size: 14px;
      }
      :host ::ng-deep .alunos ui-table {
        --ui-table-gap: 10px;
        border: 0;
        border-radius: 0;
      }
      /* Na coluna de 130 px o texto quebra em duas linhas, como no protótipo. */
      :host ::ng-deep .alunos .ui-table__cell button {
        width: 130px;
        min-height: 34px;
        padding: 0 12px;
        line-height: normal;
        white-space: normal;
      }
      .aluno {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .hoje {
        flex: 1 1 300px;
      }
      .hoje ul {
        margin: 4px 0 0;
        padding: 0;
        list-style: none;
      }
      .hoje button {
        display: flex;
        align-items: center;
        justify-content: space-between;
        box-sizing: border-box;
        width: 100%;
        padding: 11px 0;
        border: 0;
        border-top: 1px solid var(--divider);
        background: none;
        color: var(--ink);
        font: var(--font-weight-regular) 14px var(--font);
        text-align: left;
        cursor: pointer;
      }
      .hoje button[aria-pressed='true'] .hoje__nome {
        font-weight: var(--font-weight-semibold);
      }
      .hoje button:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      .hoje__vagas {
        color: var(--muted);
      }
      .busca {
        display: flex;
        gap: 8px;
      }
      .resultados {
        display: flex;
        flex-direction: column;
        margin: 12px 0 0;
        padding: 0;
        list-style: none;
      }
      .resultados li {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 8px 0;
        border-bottom: 1px solid var(--divider);
      }
    `,
  ],
  template: `
    <ui-page-header
      data-tutorial="cabecalho"
      heading="Aulas"
      subtitle="Quem reservou, quem veio e a lista de espera."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button
        *appPermission="'aulas:criar'"
        actions
        size="lg"
        [disabled]="store.detalhe() === null"
        (click)="abrirReserva()"
      >
        Reservar para aluno
      </ui-button>
    </ui-page-header>

    <app-abas-de-aulas data-tutorial="abas" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          <ui-skeleton height="360px" />
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar as reservas"
          description="Confira a conexão e tente de novo."
          (retry)="carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (store.detalhe(); as aula) {
          <div class="colunas">
            <section class="alunos" data-tutorial="alunos" aria-labelledby="titulo-da-aula">
              <div class="alunos__topo">
                <h2 class="titulo" id="titulo-da-aula">{{ titulo() }}</h2>
                <p class="subtitulo">{{ resumo() }}</p>
              </div>
              @if (linhas().length === 0) {
                <p class="alunos__vazio">Ninguém reservou esta aula ainda.</p>
              } @else {
                <ui-table
                  label="Reservas da aula"
                  minWidth="620px"
                  [columns]="colunas"
                  [rows]="linhas()"
                >
                  <ng-template uiTableCell="aluno" let-linha>
                    <span class="aluno">
                      <ui-avatar [name]="linha.aluno" [size]="34" [decorative]="true" />
                      <b>{{ linha.aluno }}</b>
                    </span>
                  </ng-template>
                  <ng-template uiTableCell="reserva" let-linha>
                    <ui-badge [variant]="linha.tom">{{ linha.reserva }}</ui-badge>
                  </ng-template>
                  <ng-template uiTableCell="acoes" let-linha>
                    @if (podeEditar) {
                      <ui-button
                        variant="outline"
                        size="sm"
                        [disabled]="store.processando()"
                        (click)="marcarPresenca(linha)"
                      >
                        Marcar presença
                      </ui-button>
                    }
                  </ng-template>
                </ui-table>
              }
            </section>
            <section class="cartao hoje" data-tutorial="hoje" aria-labelledby="titulo-de-hoje">
              <h2 class="titulo" id="titulo-de-hoje">Aulas de hoje</h2>
              <p class="subtitulo">Clique para ver os alunos</p>
              <ul>
                @for (item of deHoje(); track item.chave) {
                  <li>
                    <button
                      type="button"
                      [attr.aria-pressed]="item.chave === aberta()"
                      (click)="store.selecionar(item.aulaId, item.data)"
                    >
                      <span>
                        <b>{{ item.horario }}</b>&ngsp;<span class="hoje__nome">{{
                          item.nome
                        }}</span>
                      </span>
                      <span class="hoje__vagas">{{ item.ocupacao }}</span>
                    </button>
                  </li>
                } @empty {
                  <li class="subtitulo">Nenhuma aula hoje.</li>
                }
              </ul>
            </section>
          </div>
        } @else {
          <ui-empty-state
            heading="Nenhuma aula hoje"
            description="Veja os outros dias na grade semanal."
            [icon]="true"
          />
        }
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />

    <ui-modal [open]="reservando()" heading="Reservar para aluno" (openChange)="fechar($event)">
      <form class="busca" (submit)="buscar($event)">
        <input
          class="campo"
          type="search"
          aria-label="Buscar aluno"
          placeholder="Nome, CPF ou telefone do aluno"
          autocomplete="off"
          enterkeyhint="search"
          [value]="termo()"
          (input)="termo.set(texto($event))"
        />
        <ui-button type="submit" [loading]="buscando()">Buscar</ui-button>
      </form>
      @if (erroDaReserva()) {
        <p class="erro" role="alert">{{ erroDaReserva() }}</p>
      }
      <ul class="resultados">
        @for (aluno of encontrados(); track aluno.id) {
          <li>
            <b>{{ aluno.nome }}</b>
            <ui-button size="sm" [loading]="store.processando()" (click)="reservar(aluno)">
              Reservar
            </ui-button>
          </li>
        }
      </ul>
      <ui-button footer variant="outline" (click)="reservando.set(false)">Fechar</ui-button>
    </ui-modal>
  `,
})
export class ReservasPage {
  protected readonly store = inject(ReservasStore);
  private readonly api = inject(CLIENTE_DA_API);
  private readonly toast = inject(ToastService);
  private readonly rota = inject(ActivatedRoute);

  protected readonly colunas = COLUNAS;
  protected readonly tutorial = TUTORIAL_RESERVAS;
  protected readonly tutorialAberto = signal(false);
  protected readonly podeEditar = inject(PERMISSION_CHECKER).pode('aulas:editar');

  protected readonly reservando = signal(false);
  protected readonly termo = signal('');
  protected readonly encontrados = signal<readonly AlunoDaBusca[]>([]);
  protected readonly buscando = signal(false);
  protected readonly erroDaReserva = signal<string | null>(null);

  protected readonly titulo = computed(() => {
    const aula = this.store.detalhe();
    if (!aula) {
      return '';
    }
    const quando = aula.hoje ? 'hoje' : `${diaEMes(aula.data)},`;
    return `${aula.nome}, ${quando} às ${horarioDaTela(aula.horario)}`;
  });
  protected readonly resumo = computed(() => {
    const aula = this.store.detalhe();
    if (!aula) {
      return '';
    }
    const professor = aula.professorNome
      ? `Professor ${primeiroNome(aula.professorNome)}`
      : 'Sem professor';
    return `${professor} · ${aula.ocupadas} de ${aula.vagas} vagas`;
  });
  protected readonly linhas = computed<LinhaDaTabela[]>(() =>
    (this.store.detalhe()?.reservas ?? []).map((reserva) => {
      const { rotulo, tom } = situacaoDaReserva(reserva);
      return {
        id: reserva.id,
        aluno: reserva.alunoNome,
        reserva: rotulo,
        tom,
        presenca: textoDaPresenca(reserva),
      };
    }),
  );
  protected readonly deHoje = computed(() =>
    (this.store.hoje()?.aulas ?? []).map((aula: AulaDoDia) => ({
      chave: chaveDaAula(aula),
      aulaId: aula.aulaId,
      data: aula.data,
      horario: horarioDaTela(aula.horario),
      nome: aula.nome,
      ocupacao: `${aula.ocupadas}/${aula.vagas}`,
    })),
  );
  protected readonly aberta = computed(() => {
    const aula = this.store.detalhe();
    return aula ? chaveDaAula(aula) : null;
  });

  constructor() {
    this.carregar();
  }

  /** Abre a aula pedida na URL (vinda da grade); sem ela, a primeira de hoje. */
  protected carregar(): void {
    const parametros = this.rota.snapshot.queryParamMap;
    const aulaId = parametros.get('aula');
    const data = parametros.get('data');
    this.store.carregar(aulaId && data ? { aulaId, data } : undefined);
  }

  protected texto(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected abrirReserva(): void {
    this.termo.set('');
    this.encontrados.set([]);
    this.erroDaReserva.set(null);
    this.reservando.set(true);
  }

  protected fechar(aberto: boolean): void {
    if (!aberto) {
      this.reservando.set(false);
    }
  }

  protected buscar(evento: Event): void {
    evento.preventDefault();
    const busca = this.termo().trim();
    if (!busca) {
      return;
    }
    this.buscando.set(true);
    this.erroDaReserva.set(null);
    this.api.get('/api/alunos', { consulta: { busca, limite: 8 } }).subscribe({
      next: (pagina) => {
        this.encontrados.set(pagina.itens);
        this.buscando.set(false);
        if (pagina.itens.length === 0) {
          this.erroDaReserva.set('Nenhum aluno encontrado.');
        }
      },
      error: (falha: unknown) => {
        this.buscando.set(false);
        this.erroDaReserva.set(mensagemDaApi(falha, 'Não foi possível buscar o aluno.'));
      },
    });
  }

  protected reservar(aluno: AlunoDaBusca): void {
    this.erroDaReserva.set(null);
    this.store.reservar(aluno.id).subscribe({
      next: (reserva) => {
        this.reservando.set(false);
        this.toast.show({
          message:
            reserva.situacao === 'na_fila'
              ? `${aluno.nome} entrou na fila, ${reserva.posicaoNaFila}º.`
              : `Reserva de ${aluno.nome} confirmada.`,
          tone: 'success',
        });
      },
      error: (falha: unknown) =>
        this.erroDaReserva.set(mensagemDaApi(falha, 'Não foi possível reservar.')),
    });
  }

  protected marcarPresenca(linha: LinhaDaTabela): void {
    this.store.marcarPresenca(linha.id).subscribe({
      next: () => this.toast.show({ message: `Presença de ${linha.aluno}.`, tone: 'success' }),
      error: (falha: unknown) =>
        this.toast.show({
          message: mensagemDaApi(falha, 'Não foi possível marcar a presença.'),
          tone: 'error',
        }),
    });
  }
}
