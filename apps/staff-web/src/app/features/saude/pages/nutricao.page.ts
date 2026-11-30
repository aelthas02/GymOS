import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import {
  AgendaGrid,
  type AgendaSelecao,
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Kpi,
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
import { JanelaDaConsulta } from '../components/janela-da-consulta';
import { JanelaDoPlano } from '../components/janela-do-plano';
import {
  JanelaNovaConsulta,
  type PreenchimentoDaConsulta,
} from '../components/janela-nova-consulta';
import { JanelaNovoPlano } from '../components/janela-novo-plano';
import { NutricaoStore } from '../data-access/nutricao.store';
import type {
  ConsultaAberta,
  HorarioDaConsulta,
  NovaConsulta,
  NovoPlano,
  PagamentoDeConsulta,
  PlanoAberto,
} from '../models/nutricao';
import { ESTILOS_DA_SAUDE } from '../utils/estilos';
import {
  type CelulaDaAgenda,
  NOME_DO_TIPO,
  nomeDoMes,
  paraAgenda,
  quandoDaConsulta,
  reais,
  rotuloDaSemana,
  SITUACAO_DA_CONSULTA,
  somarDias,
  textoDoAtendimento,
} from '../utils/nutricao';
import { TUTORIAL_NUTRICAO } from '../utils/tutorial';

// Como em SaudeNutricao.html.
const COLUNAS: readonly TableColumn[] = [
  { key: 'quando', label: 'Quando', width: '100px' },
  { key: 'aluno', label: 'Aluno', width: '1.4fr' },
  { key: 'tipo', label: 'Tipo', width: '1fr' },
  { key: 'situacao', label: 'Situação', width: '115px' },
  { key: 'acoes', label: '', width: '70px' },
];

const LEGENDA: readonly { classe: string; texto: string }[] = [
  { classe: 'realizada', texto: 'Realizada' },
  { classe: 'confirmada', texto: 'Confirmada' },
  { classe: 'aguardando', texto: 'Aguardando' },
  { classe: 'cancelada', texto: 'Cancelada' },
  { classe: 'falta', texto: 'Não compareceu' },
  { classe: 'livre', texto: 'Livre' },
];

const primeiroNome = (nome: string): string => nome.split(' ')[0] ?? nome;

/** Nutrição (`/saude/nutricao`, `SaudeNutricao.html`). */
@Component({
  selector: 'app-nutricao-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [NutricaoStore],
  imports: [
    Permission,
    PageHeader,
    Button,
    Badge,
    Avatar,
    Kpi,
    Table,
    TableCell,
    AgendaGrid,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDaSaude,
    JanelaNovaConsulta,
    JanelaDaConsulta,
    JanelaNovoPlano,
    JanelaDoPlano,
  ],
  styles: [
    ESTILOS_DA_SAUDE,
    `
      app-janela-nova-consulta,
      app-janela-da-consulta,
      app-janela-novo-plano,
      app-janela-do-plano {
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
      .planos {
        flex: 0 1 310px;
      }
      .planos__topo {
        margin-bottom: 12px;
      }
      .planos__lista {
        margin: -8px 0 0;
        padding: 0;
        list-style: none;
      }
      .plano {
        display: flex;
        width: 100%;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 11px 0;
        border: 0;
        border-top: 1px solid var(--divider);
        background: none;
        color: var(--ink);
        font: var(--font-weight-regular) 14px var(--font);
        text-align: left;
        cursor: pointer;
      }
      .plano:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: 2px;
      }
      .plano__detalhe {
        display: block;
        color: var(--muted);
        font-size: 12px;
      }
      .planos__acoes {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 12px;
      }
      :host ::ng-deep .planos__acoes ui-button button {
        min-height: 44px;
      }
      .agenda__topo {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        margin-bottom: 16px;
      }
      .agenda__acoes {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
      }
      .semana {
        display: flex;
        align-items: center;
        box-sizing: border-box;
        height: 42px;
        overflow: hidden;
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
      }
      .semana button {
        width: 41px;
        height: 100%;
        border: 0;
        background: none;
        color: var(--ink);
        font: var(--font-weight-regular) 18px var(--font);
        cursor: pointer;
      }
      .semana button:first-child {
        border-right: 1px solid var(--border);
      }
      .semana button:last-child {
        border-left: 1px solid var(--border);
      }
      .semana button:focus-visible {
        outline: 2px solid var(--accent-text);
        outline-offset: -2px;
      }
      .semana span {
        padding: 0 16px;
        font-size: 13px;
        font-weight: var(--font-weight-semibold);
        white-space: nowrap;
      }
      /* O ui-button tem 1 px de borda transparente onde o protótipo não tem borda. */
      :host ::ng-deep .agenda__acoes ui-button button {
        min-height: 40px;
        padding: 0 15px;
      }
      /* O espaçamento da tabela não existe nas bordas da grade do protótipo. */
      :host ::ng-deep .agenda ui-agenda-grid table {
        width: calc(100% + 16px);
        margin: -6px -8px 0;
      }
      .totais {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin: 14px 0 0;
        padding: 14px 0 0;
        border-top: 1px solid var(--divider);
        list-style: none;
      }
      .totais li {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px 12px;
        border-left: 5px solid var(--barra);
        border-radius: 20px;
        background: var(--fundo);
        color: var(--tinta);
        font-size: 13px;
        font-weight: var(--font-weight-bold);
      }
      .totais b {
        font-size: 15px;
      }
      .legenda {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        margin: 12px 0 0;
        padding: 0;
        list-style: none;
      }
      .legenda li {
        display: flex;
        align-items: center;
        gap: 6px;
        color: var(--muted);
        font-size: 12px;
      }
      .marca {
        box-sizing: border-box;
        width: 12px;
        height: 12px;
        border-left: 4px solid var(--barra);
        border-radius: 4px;
        background: var(--fundo);
      }
      .marca.livre {
        border: 1px dashed var(--border);
      }
      .realizada {
        --fundo: var(--agenda-done-bg);
        --tinta: var(--agenda-done-fg);
        --barra: var(--agenda-done-bar);
      }
      .confirmada {
        --fundo: var(--agenda-confirmed-bg);
        --tinta: var(--agenda-confirmed-fg);
        --barra: var(--agenda-confirmed-bar);
      }
      .aguardando {
        --fundo: var(--agenda-waiting-bg);
        --tinta: var(--agenda-waiting-fg);
        --barra: var(--agenda-waiting-bar);
      }
      .cancelada {
        --fundo: var(--agenda-cancelled-bg);
        --tinta: var(--agenda-cancelled-fg);
        --barra: var(--agenda-cancelled-bar);
      }
      .falta {
        --fundo: var(--agenda-noshow-bg);
        --tinta: var(--agenda-noshow-fg);
        --barra: var(--agenda-noshow-bar);
      }
    `,
  ],
  template: `
    <ui-page-header
      data-tutorial="nova"
      heading="Saúde"
      subtitle="Consultas e planos alimentares dos alunos."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button *appPermission="'saude:criar'" actions size="lg" (click)="novaConsulta()">
        Nova consulta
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
          heading="Não foi possível carregar a nutrição"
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
            <ui-kpi label="Consultas na semana" [value]="kpis.naSemana" [legend]="kpis.perdidas" />
            <ui-kpi label="Planos ativos" [value]="kpis.planos" legend="Com acompanhamento" />
            <ui-kpi
              class="bom"
              label="Receita de nutrição"
              [value]="kpis.receita"
              [legend]="kpis.mes"
            />
            <ui-kpi
              class="ruim"
              label="Retornos pendentes"
              [value]="kpis.retornos"
              [legend]="kpis.prazo"
            />
          </div>
        }

        <div class="colunas">
          <section class="lista" data-tutorial="consultas" aria-labelledby="titulo-das-consultas">
            <div class="lista__topo">
              <h2 class="titulo" id="titulo-das-consultas">Consultas agendadas</h2>
              <p class="subtitulo">{{ nutricionista() }}</p>
            </div>
            @if (linhas().length === 0) {
              <ui-empty-state
                heading="Nenhuma consulta agendada"
                description="Agende a próxima consulta de um aluno."
                [icon]="true"
              >
                <ui-button *appPermission="'saude:criar'" actions (click)="novaConsulta()">
                  Nova consulta
                </ui-button>
              </ui-empty-state>
            } @else {
              <ui-table
                label="Consultas agendadas"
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
                  <ui-button variant="outline" size="sm" (click)="abrirConsulta(linha.id)">
                    Abrir
                  </ui-button>
                </ng-template>
              </ui-table>
            }
          </section>

          <section class="cartao planos" data-tutorial="planos" aria-labelledby="titulo-dos-planos">
            <div class="planos__topo">
              <h2 class="titulo" id="titulo-dos-planos">Planos alimentares</h2>
              <p class="subtitulo">Enviados ao aluno pelo app</p>
            </div>
            @if (planos(); as lista) {
              @if (lista.length === 0) {
                <ui-empty-state
                  heading="Nenhum plano alimentar ainda"
                  description="Crie o primeiro plano de um aluno."
                />
              } @else {
                <ul class="planos__lista">
                  @for (plano of lista; track plano.id) {
                    <li>
                      <button type="button" class="plano" (click)="abrirPlano(plano.id)">
                        <span>
                          <b>{{ plano.aluno }}</b>
                          <span class="plano__detalhe">{{ plano.detalhe }}</span>
                        </span>
                        <ui-badge [variant]="plano.tom">{{ plano.situacao }}</ui-badge>
                      </button>
                    </li>
                  }
                </ul>
              }
              <div class="planos__acoes">
                <ui-button *appPermission="'saude:criar'" variant="outline" (click)="novoPlano()">
                  Novo plano alimentar
                </ui-button>
                @if (store.proximoCursor()) {
                  <ui-button variant="outline" (click)="store.maisPlanos()">Ver mais</ui-button>
                }
              </div>
            } @else {
              <p class="subtitulo">
                Dado de saúde: só quem está em "Quem pode ver" acessa os planos.
              </p>
            }
          </section>
        </div>

        @if (agenda(); as semana) {
          <section class="cartao agenda" data-tutorial="agenda" aria-labelledby="titulo-da-agenda">
            <div class="agenda__topo">
              <div>
                <h2 class="titulo" id="titulo-da-agenda">{{ semana.titulo }}</h2>
                <p class="subtitulo">{{ semana.atendimento }}</p>
              </div>
              <div class="agenda__acoes">
                <div class="semana">
                  <button type="button" aria-label="Semana anterior" (click)="mudarSemana(-7)">
                    ‹
                  </button>
                  <span aria-live="polite">{{ semana.rotulo }}</span>
                  <button type="button" aria-label="Semana seguinte" (click)="mudarSemana(7)">
                    ›
                  </button>
                </div>
                <ui-button *appPermission="'saude:criar'" variant="accent" (click)="novaConsulta()">
                  Agendar consulta
                </ui-button>
              </div>
            </div>
            @if (semana.profissional) {
              <ui-agenda-grid
                [label]="semana.titulo"
                [days]="semana.dias"
                [rows]="semana.linhas"
                [interactive]="true"
                (cellSelected)="aoEscolherCelula($event)"
              />
              <ul class="totais" aria-label="Totais da semana">
                @for (total of semana.totais; track total.classe) {
                  <li [class]="total.classe">
                    {{ total.texto }} <b>{{ total.valor }}</b>
                  </li>
                }
              </ul>
              <ul class="legenda" aria-label="Legenda">
                @for (item of legenda; track item.classe) {
                  <li><span [class]="'marca ' + item.classe"></span>{{ item.texto }}</li>
                }
              </ul>
            } @else {
              <ui-empty-state
                heading="Nenhuma nutricionista na equipe"
                description="Cadastre uma nutricionista em Equipe para abrir a agenda."
              />
            }
          </section>
        }
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />

    <app-janela-nova-consulta
      [aberta]="agendando()"
      [preenchimento]="preenchimento()"
      [hoje]="hoje()"
      [encontrados]="store.encontrados()"
      [horarios]="store.horarios()"
      [salvando]="store.ocupado()"
      [erro]="erro()"
      (buscarAlunos)="store.buscarAlunos($event)"
      (buscarHorarios)="store.buscarHorarios($event)"
      (agendar)="agendar($event)"
      (fechar)="agendando.set(false)"
    />
    <app-janela-da-consulta
      [aberta]="consultaId() !== null"
      [consulta]="consulta()"
      [hoje]="hoje()"
      [horarios]="store.horarios()"
      [podeEditar]="podeEditar"
      [podeReceber]="podeReceber"
      [ocupado]="store.ocupado()"
      [erro]="erro()"
      (buscarHorarios)="store.buscarHorarios($event)"
      (confirmar)="confirmar()"
      (presenca)="registrarPresenca()"
      (cancelar)="cancelar()"
      (remarcar)="remarcar($event)"
      (receber)="receber($event)"
      (fechar)="fecharConsulta()"
    />
    <app-janela-novo-plano
      [aberta]="criandoPlano()"
      [encontrados]="store.encontrados()"
      [salvando]="store.ocupado()"
      [erro]="erro()"
      [autorizacaoRegistrada]="autorizacao()"
      (buscarAlunos)="store.buscarAlunos($event)"
      (alunoEscolhido)="conferirAutorizacao($event)"
      (criar)="criarPlano($event)"
      (fechar)="criandoPlano.set(false)"
    />
    <app-janela-do-plano
      [aberta]="planoId() !== null"
      [plano]="plano()"
      [podeEditar]="podeEditar"
      [ocupado]="store.ocupado()"
      [erro]="erro()"
      (definirSituacao)="definirSituacao($event)"
      (enviar)="enviarPlano()"
      (fechar)="fecharPlano()"
    />
  `,
})
export class NutricaoPage {
  protected readonly store = inject(NutricaoStore);
  private readonly toast = inject(ToastService);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  protected readonly colunas = COLUNAS;
  protected readonly legenda = LEGENDA;
  protected readonly linhasDeEspera = [1, 2, 3];
  protected readonly tutorial = TUTORIAL_NUTRICAO;
  protected readonly tutorialAberto = signal(false);
  private readonly podeVer = this.permissoes.pode('saude:ver');
  private readonly podeVerPlanos = this.permissoes.pode('saude:avaliacoes:ver');
  private readonly podeCriar = this.permissoes.pode('saude:criar');
  protected readonly podeEditar = this.permissoes.pode('saude:editar');
  protected readonly podeReceber = this.permissoes.pode('financeiro:criar');

  protected readonly agendando = signal(false);
  protected readonly preenchimento = signal<PreenchimentoDaConsulta | null>(null);
  protected readonly consultaId = signal<string | null>(null);
  protected readonly consulta = signal<ConsultaAberta | null>(null);
  protected readonly criandoPlano = signal(false);
  protected readonly autorizacao = signal<{ alunoId: string; autorizado: boolean } | null>(null);
  protected readonly planoId = signal<string | null>(null);
  protected readonly plano = signal<PlanoAberto | null>(null);
  /** O erro da janela aberta. */
  protected readonly erro = signal<string | null>(null);

  /** Sem a permissão, a tela nem consulta (o 403 iria para o log como tentativa negada). */
  protected readonly estado = computed(() =>
    this.podeVer ? this.store.estado() : ('sem-permissao' as const),
  );
  protected readonly hoje = computed(() => this.store.agenda()?.hoje ?? '');
  protected readonly indicadores = computed(() => {
    const resumo = this.store.resumo();
    return resumo
      ? {
          naSemana: String(resumo.consultasNaSemana),
          perdidas: `${resumo.canceladasOuFaltas} ${resumo.canceladasOuFaltas === 1 ? 'cancelada ou falta' : 'canceladas ou faltas'}`,
          planos: String(resumo.planosAtivos),
          receita: reais(resumo.receitaNoMesCentavos),
          mes: `${nomeDoMes(resumo.mes)}, no Financeiro`,
          retornos: String(resumo.retornosPendentes),
          prazo: `Passaram de ${resumo.diasParaORetorno} dias`,
        }
      : null;
  });
  protected readonly nutricionista = computed(() => {
    const nome = this.store.agenda()?.profissional?.nome;
    return nome ? `Nutricionista ${primeiroNome(nome)}` : 'Sem nutricionista na equipe';
  });
  protected readonly linhas = computed(() =>
    this.store.consultas().map((consulta) => ({
      id: consulta.id,
      quando: quandoDaConsulta(consulta),
      aluno: consulta.alunoNome,
      tipo: NOME_DO_TIPO[consulta.tipo],
      situacao: SITUACAO_DA_CONSULTA[consulta.situacao].texto,
      tom: SITUACAO_DA_CONSULTA[consulta.situacao].tom,
    })),
  );
  protected readonly planos = computed(
    () =>
      this.store.planos()?.map((plano) => ({
        id: plano.id,
        aluno: plano.alunoNome,
        detalhe:
          plano.objetivo === null
            ? 'Sem autorização do aluno'
            : `${plano.objetivo} · ${(plano.kcal ?? 0).toLocaleString('pt-BR')} kcal`,
        situacao: plano.situacao === 'revisar' ? 'Revisar' : 'Ativo',
        tom: plano.situacao === 'revisar' ? ('soon' as const) : ('ok' as const),
      })) ?? null,
  );
  protected readonly agenda = computed(() => {
    const grade = this.store.agenda();
    if (!grade) {
      return null;
    }
    const nome = grade.profissional?.nome;
    return {
      ...paraAgenda(grade),
      profissional: grade.profissional !== null,
      titulo: nome ? `Agenda da nutricionista ${primeiroNome(nome)}` : 'Agenda da nutricionista',
      atendimento: textoDoAtendimento(grade.diasDeAtendimento, grade.inicio, grade.fim),
      rotulo: rotuloDaSemana(grade.dias),
      totais: [
        { classe: 'realizada', texto: 'Realizadas', valor: grade.totais.realizadas },
        { classe: 'confirmada', texto: 'A realizar', valor: grade.totais.aRealizar },
        { classe: 'cancelada', texto: 'Canceladas', valor: grade.totais.canceladas },
        { classe: 'falta', texto: 'Não compareceu', valor: grade.totais.naoCompareceu },
      ],
    };
  });

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    if (this.podeVer) {
      this.store.carregar(this.podeVerPlanos);
    }
  }

  protected mudarSemana(dias: number): void {
    const semana = this.store.agenda()?.semana;
    if (semana) {
      this.store.mostrarSemana(somarDias(semana, dias));
    }
  }

  protected novaConsulta(preenchimento: PreenchimentoDaConsulta | null = null): void {
    this.erro.set(null);
    this.preenchimento.set(preenchimento);
    this.agendando.set(true);
  }

  /** Na grade: o horário livre abre o agendamento; a consulta, o "Abrir". */
  protected aoEscolherCelula({ celula }: AgendaSelecao): void {
    const { consultaId, data, horario } = celula as CelulaDaAgenda;
    if (consultaId) {
      this.abrirConsulta(consultaId);
    } else if (this.podeCriar && data >= this.hoje()) {
      this.novaConsulta({ data, horario });
    }
  }

  protected agendar(consulta: NovaConsulta): void {
    this.executar(this.store.agendar(consulta), 'Consulta agendada.', () =>
      this.agendando.set(false),
    );
  }

  protected abrirConsulta(id: string): void {
    this.erro.set(null);
    this.consulta.set(null);
    this.consultaId.set(id);
    this.store.abrirConsulta(id).subscribe({
      next: (consulta) => {
        if (this.consultaId() === id) {
          this.consulta.set(consulta);
        }
      },
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível abrir a consulta.')),
    });
  }

  protected fecharConsulta(): void {
    this.consultaId.set(null);
    this.consulta.set(null);
    this.erro.set(null);
  }

  protected confirmar(): void {
    this.naConsulta((id) => this.store.confirmar(id), 'Consulta confirmada.');
  }

  protected registrarPresenca(): void {
    this.naConsulta((id) => this.store.registrarPresenca(id), 'Presença registrada.');
  }

  protected cancelar(): void {
    this.naConsulta((id) => this.store.cancelar(id), 'Consulta cancelada.');
  }

  protected remarcar(horario: HorarioDaConsulta): void {
    this.naConsulta((id) => this.store.remarcar(id, horario), 'Consulta remarcada.');
  }

  protected receber(pagamento: PagamentoDeConsulta): void {
    this.naConsulta((id) => this.store.receber(id, pagamento), 'Pagamento registrado.');
  }

  protected novoPlano(): void {
    this.erro.set(null);
    this.autorizacao.set(null);
    this.criandoPlano.set(true);
  }

  protected conferirAutorizacao(alunoId: string): void {
    this.store
      .autorizacaoDoAluno(alunoId)
      .subscribe((autorizado) => this.autorizacao.set({ alunoId, autorizado }));
  }

  protected criarPlano(plano: NovoPlano): void {
    this.executar(this.store.criarPlano(plano), 'Plano alimentar salvo.', () =>
      this.criandoPlano.set(false),
    );
  }

  protected abrirPlano(id: string): void {
    this.erro.set(null);
    this.plano.set(null);
    this.planoId.set(id);
    this.store.abrirPlano(id).subscribe({
      next: (plano) => {
        if (this.planoId() === id) {
          this.plano.set(plano);
        }
      },
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível abrir o plano alimentar.')),
    });
  }

  /** Ao fechar, o dado de saúde sai da memória da tela. */
  protected fecharPlano(): void {
    this.planoId.set(null);
    this.plano.set(null);
    this.erro.set(null);
  }

  protected definirSituacao(situacao: 'ativo' | 'revisar'): void {
    const id = this.planoId();
    if (id) {
      this.executar(this.store.definirSituacaoDoPlano(id, situacao), 'Plano atualizado.', () =>
        this.fecharPlano(),
      );
    }
  }

  protected enviarPlano(): void {
    const id = this.planoId();
    if (id) {
      this.executar(this.store.enviarPlano(id), 'Plano enviado ao app.', () => this.fecharPlano());
    }
  }

  private naConsulta(acao: (id: string) => Observable<unknown>, mensagem: string): void {
    const id = this.consultaId();
    if (id) {
      this.executar(acao(id), mensagem, () => this.fecharConsulta());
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
