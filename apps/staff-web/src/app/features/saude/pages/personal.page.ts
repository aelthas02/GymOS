import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import {
  Avatar,
  Badge,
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
import type { Observable } from 'rxjs';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDaSaude } from '../components/abas-da-saude';
import { JanelaDaSessao } from '../components/janela-da-sessao';
import { JanelaNovaSessao } from '../components/janela-nova-sessao';
import { JanelaReceberPacote, type PacoteAReceber } from '../components/janela-receber-pacote';
import { JanelaVenderPacote } from '../components/janela-vender-pacote';
import { PersonalStore } from '../data-access/personal.store';
import type {
  HorarioDaSessao,
  NovaSessao,
  PacoteVendido,
  RecebimentoDoPacote,
  SessaoAberta,
  VendaDePacote,
} from '../models/personal';
import { ESTILOS_DA_SAUDE } from '../utils/estilos';
import { nomeDoMes, reais } from '../utils/nutricao';
import { quandoDaSessao, SITUACAO_DA_SESSAO, sessoesRestantes } from '../utils/personal';
import { TUTORIAL_PERSONAL } from '../utils/tutorial';

// Como em SaudePersonal.html.
const COLUNAS: readonly TableColumn[] = [
  { key: 'quando', label: 'Quando', width: '100px' },
  { key: 'aluno', label: 'Aluno', width: '1.4fr' },
  { key: 'professor', label: 'Professor', width: '80px' },
  { key: 'situacao', label: 'Situação', width: '115px' },
  { key: 'acoes', label: '', width: '70px' },
];

const primeiroNome = (nome: string): string => nome.split(' ')[0] ?? nome;

/** Personal trainer (`/saude/personal`, `SaudePersonal.html`). */
@Component({
  selector: 'app-personal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PersonalStore],
  imports: [
    Permission,
    PageHeader,
    Button,
    Badge,
    Avatar,
    Kpi,
    Modal,
    Table,
    TableCell,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDaSaude,
    JanelaNovaSessao,
    JanelaDaSessao,
    JanelaVenderPacote,
    JanelaReceberPacote,
  ],
  styles: [
    ESTILOS_DA_SAUDE,
    `
      app-janela-nova-sessao,
      app-janela-da-sessao,
      app-janela-vender-pacote,
      app-janela-receber-pacote {
        display: contents;
      }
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
      .colunas {
        display: flex;
        flex-wrap: wrap;
        gap: 20px;
        align-items: flex-start;
      }
      .lista {
        flex: 1 1 560px;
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
      :host ::ng-deep .lista ui-button button {
        min-height: 34px;
        padding: 0 12px;
      }
      .aluno {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .pacotes {
        flex: 0 1 310px;
      }
      .pacotes .titulo {
        margin-bottom: 12px;
      }
      .pacotes__lista {
        margin: -8px 0 0;
        padding: 0;
        list-style: none;
      }
      .pacote {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 11px 0;
        border-top: 1px solid var(--divider);
        font-size: 14px;
      }
      .pacote__detalhe {
        display: block;
        color: var(--muted);
        font-size: 12px;
      }
      .pacote__pendente {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 6px;
      }
      .desistir {
        min-height: 32px;
        padding: 0;
        border: 0;
        background: none;
        color: var(--muted);
        font: var(--font-weight-regular) 12px var(--font);
        text-decoration: underline;
        cursor: pointer;
      }
      .desistir:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      .pacotes__acoes {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 12px;
      }
      :host ::ng-deep .pacotes__acoes ui-button button {
        min-height: 44px;
      }
    `,
  ],
  template: `
    <ui-page-header
      data-tutorial="nova"
      heading="Saúde"
      subtitle="Sessões individuais e pacotes dos alunos."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button *appPermission="'saude:criar'" actions size="lg" (click)="novaSessao()">
        Agendar sessão
      </ui-button>
    </ui-page-header>

    <app-abas-da-saude data-tutorial="abas" />

    @switch (estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          @for (linha of linhasDeEspera; track linha) {
            <ui-skeleton height="88px" />
          }
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar o personal"
          description="Confira a conexão e tente de novo."
          (retry)="carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (indicadores(); as kpis) {
          <div class="indicadores" data-tutorial="indicadores">
            <ui-kpi label="Sessões na semana" [value]="kpis.naSemana" [legend]="kpis.hoje" />
            <ui-kpi label="Pacotes ativos" [value]="kpis.ativos" legend="Com sessões restantes" />
            <ui-kpi
              class="bom"
              label="Receita de personal"
              [value]="kpis.receita"
              [legend]="kpis.mes"
            />
            <ui-kpi
              class="ruim"
              label="Pacotes acabando"
              [value]="kpis.acabando"
              [legend]="kpis.limite"
            />
          </div>
        }

        <div class="colunas">
          <section class="lista" data-tutorial="sessoes" aria-labelledby="titulo-das-sessoes">
            <div class="lista__topo">
              <h2 class="titulo" id="titulo-das-sessoes">Sessões agendadas</h2>
              <p class="subtitulo">Personal trainer</p>
            </div>
            @if (linhas().length === 0) {
              <ui-empty-state
                heading="Nenhuma sessão agendada"
                description="Agende a próxima sessão de um aluno."
                [icon]="true"
              >
                <ui-button *appPermission="'saude:criar'" actions (click)="novaSessao()">
                  Agendar sessão
                </ui-button>
              </ui-empty-state>
            } @else {
              <ui-table
                label="Sessões agendadas"
                minWidth="560px"
                [columns]="colunas"
                [rows]="linhas()"
              >
                <ng-template uiTableCell="quando" let-linha>
                  <b>{{ linha.quando }}</b>
                </ng-template>
                <ng-template uiTableCell="aluno" let-linha>
                  <span class="aluno">
                    <ui-avatar [name]="linha.aluno" [size]="34" [decorative]="true" />
                    <b>{{ linha.aluno }}</b>
                  </span>
                </ng-template>
                <ng-template uiTableCell="situacao" let-linha>
                  <ui-badge [variant]="linha.tom">{{ linha.situacao }}</ui-badge>
                </ng-template>
                <ng-template uiTableCell="acoes" let-linha>
                  <ui-button variant="outline" size="sm" (click)="abrir(linha.id)">
                    Abrir
                  </ui-button>
                </ng-template>
              </ui-table>
            }
          </section>

          <section class="cartao pacotes" data-tutorial="pacotes" aria-labelledby="titulo-pacotes">
            <h2 class="titulo" id="titulo-pacotes">Pacotes de sessões</h2>
            @if (pacotes().length === 0) {
              <ui-empty-state
                heading="Nenhum pacote em uso"
                description="Venda um pacote para liberar as sessões do aluno."
              />
            } @else {
              <ul class="pacotes__lista">
                @for (pacote of pacotes(); track pacote.id) {
                  <li class="pacote">
                    <span>
                      <b>{{ pacote.aluno }}</b>
                      <span class="pacote__detalhe">{{ pacote.detalhe }}</span>
                    </span>
                    @if (pacote.pendente) {
                      <span class="pacote__pendente">
                        <ui-badge variant="soon">Aguardando pagamento</ui-badge>
                        @if (podeVender) {
                          <ui-button size="sm" variant="outline" (click)="abrirRecebimento(pacote)">
                            Receber no balcão
                          </ui-button>
                          <button type="button" class="desistir" (click)="desistindo.set(pacote)">
                            Cancelar venda
                          </button>
                        }
                      </span>
                    } @else {
                      <b>{{ pacote.restantes }}</b>
                    }
                  </li>
                }
              </ul>
            }
            <div class="pacotes__acoes">
              <ui-button
                *appPermission="'financeiro:criar'"
                variant="outline"
                (click)="venderPacote()"
              >
                Vender pacote
              </ui-button>
              @if (store.proximoCursor()) {
                <ui-button variant="outline" (click)="store.maisPacotes()">Ver mais</ui-button>
              }
            </div>
          </section>
        </div>
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />

    <app-janela-nova-sessao
      [aberta]="agendando()"
      [hoje]="hoje()"
      [professores]="store.professores()"
      [encontrados]="store.encontrados()"
      [salvando]="store.ocupado()"
      [erro]="erro()"
      (buscarAlunos)="store.buscarAlunos($event)"
      (agendar)="agendar($event)"
      (fechar)="agendando.set(false)"
    />
    <app-janela-da-sessao
      [aberta]="sessaoId() !== null"
      [sessao]="sessao()"
      [hoje]="hoje()"
      [professores]="store.professores()"
      [podeEditar]="podeEditar"
      [ocupado]="store.ocupado()"
      [erro]="erro()"
      (confirmar)="confirmar()"
      (presenca)="registrarPresenca()"
      (cancelar)="cancelar()"
      (remarcar)="remarcar($event)"
      (fechar)="fecharSessao()"
    />
    <app-janela-receber-pacote
      [pacote]="recebendo()"
      [salvando]="store.ocupado()"
      [erro]="erro()"
      (receber)="receber($event)"
      (fechar)="recebendo.set(null)"
    />
    <app-janela-vender-pacote
      [aberta]="vendendo()"
      [professores]="store.professores()"
      [encontrados]="store.encontrados()"
      [vendido]="vendido()"
      [salvando]="store.ocupado()"
      [erro]="erro()"
      (buscarAlunos)="store.buscarAlunos($event)"
      (vender)="vender($event)"
      (fechar)="vendendo.set(false)"
    />
    <ui-modal
      heading="Cancelar a venda"
      [open]="desistindo() !== null"
      (openChange)="desistindo.set(null)"
    >
      <p class="subtitulo">
        A cobrança do pacote de {{ desistindo()?.aluno }} será cancelada. As sessões não são
        liberadas.
      </p>
      @if (erro()) {
        <p class="erro" role="alert">{{ erro() }}</p>
      }
      <ui-button footer variant="outline" (click)="desistindo.set(null)">Voltar</ui-button>
      <ui-button footer variant="danger" [loading]="store.ocupado()" (click)="cancelarVenda()">
        Confirmar cancelamento
      </ui-button>
    </ui-modal>
  `,
})
export class PersonalPage {
  protected readonly store = inject(PersonalStore);
  private readonly toast = inject(ToastService);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  protected readonly colunas = COLUNAS;
  protected readonly linhasDeEspera = [1, 2, 3];
  protected readonly tutorial = TUTORIAL_PERSONAL;
  protected readonly tutorialAberto = signal(false);
  private readonly podeVer = this.permissoes.pode('saude:ver');
  protected readonly podeEditar = this.permissoes.pode('saude:editar');
  protected readonly podeVender = this.permissoes.pode('financeiro:criar');

  protected readonly agendando = signal(false);
  protected readonly sessaoId = signal<string | null>(null);
  protected readonly sessao = signal<SessaoAberta | null>(null);
  protected readonly vendendo = signal(false);
  protected readonly vendido = signal<PacoteVendido | null>(null);
  protected readonly desistindo = signal<{ id: string; aluno: string } | null>(null);
  protected readonly recebendo = signal<PacoteAReceber | null>(null);
  /** O erro da janela aberta. */
  protected readonly erro = signal<string | null>(null);

  /** Sem a permissão, a tela nem consulta (o 403 iria para o log como tentativa negada). */
  protected readonly estado = computed(() =>
    this.podeVer ? this.store.estado() : ('sem-permissao' as const),
  );
  /** O dia de hoje no fuso da academia, pelo relógio do navegador. */
  protected readonly hoje = signal(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()),
  );
  protected readonly indicadores = computed(() => {
    const resumo = this.store.resumo();
    return resumo
      ? {
          naSemana: String(resumo.sessoesNaSemana),
          hoje: `${resumo.sessoesHoje} hoje`,
          ativos: String(resumo.pacotesAtivos),
          receita: reais(resumo.receitaNoMesCentavos),
          mes: `${nomeDoMes(resumo.mes)}, no Financeiro`,
          acabando: String(resumo.pacotesAcabando),
          limite: `${resumo.sessoesDoPacoteAcabando} sessão ou menos`,
        }
      : null;
  });
  protected readonly linhas = computed(() =>
    this.store.sessoes().map((sessao) => ({
      id: sessao.id,
      quando: quandoDaSessao(sessao, this.hoje()),
      aluno: sessao.alunoNome,
      professor: primeiroNome(sessao.professorNome),
      situacao: SITUACAO_DA_SESSAO[sessao.situacao].texto,
      tom: SITUACAO_DA_SESSAO[sessao.situacao].tom,
    })),
  );
  protected readonly pacotes = computed(() =>
    this.store.pacotes().map((pacote) => ({
      id: pacote.id,
      aluno: pacote.alunoNome,
      detalhe: `Pacote ${pacote.sessoes} ${pacote.sessoes === 1 ? 'sessão' : 'sessões'}`,
      restantes: sessoesRestantes(pacote.restantes),
      pendente: pacote.aguardandoPagamento,
      sessoes: pacote.sessoes,
      valorCentavos: pacote.valorCentavos,
    })),
  );

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    if (this.podeVer) {
      this.store.carregar();
    }
  }

  protected novaSessao(): void {
    this.erro.set(null);
    this.store.carregarProfessores();
    this.agendando.set(true);
  }

  protected agendar(sessao: NovaSessao): void {
    this.executar(this.store.agendar(sessao), 'Sessão agendada.', () => this.agendando.set(false));
  }

  protected abrir(id: string): void {
    this.erro.set(null);
    this.store.carregarProfessores();
    this.sessao.set(null);
    this.sessaoId.set(id);
    this.store.abrirSessao(id).subscribe({
      next: (sessao) => {
        if (this.sessaoId() === id) {
          this.sessao.set(sessao);
        }
      },
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível abrir a sessão.')),
    });
  }

  protected fecharSessao(): void {
    this.sessaoId.set(null);
    this.sessao.set(null);
    this.erro.set(null);
  }

  protected confirmar(): void {
    this.naSessao((id) => this.store.confirmar(id), 'Sessão confirmada.');
  }

  protected registrarPresenca(): void {
    this.naSessao((id) => this.store.registrarPresenca(id), 'Presença registrada.');
  }

  protected cancelar(): void {
    this.naSessao((id) => this.store.cancelar(id), 'Sessão cancelada.');
  }

  protected remarcar(horario: HorarioDaSessao): void {
    this.naSessao(
      (id) => this.store.remarcar(id, horario),
      'Sessão remarcada. O aluno e o professor foram avisados.',
    );
  }

  protected abrirRecebimento(pacote: PacoteAReceber): void {
    this.erro.set(null);
    this.recebendo.set(pacote);
  }

  protected receber(recebimento: RecebimentoDoPacote): void {
    const pacote = this.recebendo();
    if (pacote) {
      this.executar(
        this.store.receber(pacote.id, recebimento),
        'Pagamento registrado. O pacote já libera as sessões.',
        () => this.recebendo.set(null),
      );
    }
  }

  protected venderPacote(): void {
    this.erro.set(null);
    this.vendido.set(null);
    this.store.carregarProfessores();
    this.vendendo.set(true);
  }

  protected vender(venda: VendaDePacote): void {
    this.erro.set(null);
    this.store.vender(venda).subscribe({
      next: (vendido) => this.vendido.set(vendido),
      error: (falha: unknown) => this.erro.set(mensagemDaApi(falha)),
    });
  }

  protected cancelarVenda(): void {
    const pacote = this.desistindo();
    if (pacote) {
      this.executar(this.store.cancelarVenda(pacote.id), 'Venda cancelada.', () =>
        this.desistindo.set(null),
      );
    }
  }

  private naSessao(acao: (id: string) => Observable<unknown>, mensagem: string): void {
    const id = this.sessaoId();
    if (id) {
      this.executar(acao(id), mensagem, () => this.fecharSessao());
    }
  }

  private executar(pedido: Observable<unknown>, mensagem: string, aoTerminar: () => void): void {
    this.erro.set(null);
    pedido.subscribe({
      next: () => {
        aoTerminar();
        this.toast.show({ message: mensagem, tone: 'success' });
      },
      error: (falha: unknown) => this.erro.set(mensagemDaApi(falha)),
    });
  }
}
