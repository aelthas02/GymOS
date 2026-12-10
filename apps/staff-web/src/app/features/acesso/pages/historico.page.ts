import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Permission } from '@gymos/shared-forms';
import { pontosBase } from '@gymos/shared-money';
import { formatarPercentual } from '@gymos/shared-pipes/formatadores';
import {
  Avatar,
  Badge,
  BarChart,
  Button,
  EmptyState,
  ErrorState,
  Field,
  NoPermissionState,
  Select,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  ToastService,
  TutorialOverlay,
} from '@gymos/ui';
import { AbasDeAcesso } from '../components/abas-de-acesso';
import { CabecalhoDeAcesso } from '../components/cabecalho-de-acesso';
import { ESTILOS_DA_PAGINA, ESTILOS_DO_CARTAO } from '../components/estilos';
import { type Indicador, Indicadores } from '../components/indicadores';
import { AcoesDeAcesso } from '../data-access/acoes-de-acesso';
import { HistoricoStore, SEM_FILTROS } from '../data-access/historico.store';
import type { FiltrosDoHistorico } from '../models/acesso';
import {
  barrasDaSemana,
  comUmaCasa,
  mensagemDaApi,
  rotuloDoMes,
  situacaoDoAluno,
  ultimosMeses,
} from '../utils/apresentacao';
import { TUTORIAL_HISTORICO } from '../utils/tutorial';

/** Colunas de `AcessoHistorico.html`. */
const COLUNAS: readonly TableColumn[] = [
  { key: 'aluno', label: 'Aluno', width: '1.4fr' },
  { key: 'plano', label: 'Plano', width: '1fr' },
  { key: 'treinos', label: 'Treinos no mês', width: '110px', align: 'end' },
  { key: 'situacao', label: 'Situação', width: '1.3fr' },
  { key: 'acoes', label: '', width: '100px' },
];

const MESES_NO_FILTRO = 12;

const SITUACOES = [
  { value: 'regular', label: 'Regular' },
  { value: 'comum', label: 'Em atenção' },
  { value: 'urgente', label: 'Em risco urgente' },
];

/** Aba "Histórico de frequência" (`/acesso/historico`, `AcessoHistorico.html`). */
@Component({
  selector: 'app-historico-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HistoricoStore],
  imports: [
    AbasDeAcesso,
    CabecalhoDeAcesso,
    Indicadores,
    Avatar,
    Badge,
    BarChart,
    Button,
    Field,
    Select,
    Table,
    TableCell,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    Permission,
    RouterLink,
  ],
  styles: [
    ESTILOS_DA_PAGINA,
    ESTILOS_DO_CARTAO,
    `
      .filtros {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: flex-end;
        padding: 16px;
      }
      .filtros ui-field {
        flex: 1 1 170px;
      }
      ui-select {
        min-width: 0;
      }
      .semana {
        flex: 1 1 340px;
        align-self: flex-start;
      }
      .semana__grafico {
        margin-top: 12px;
      }
      .alunos {
        flex: 1.7 1 520px;
      }
      .mais {
        display: flex;
        justify-content: center;
        padding: 12px 16px;
        border-top: 1px solid var(--divider);
      }
      /* As caixas do protótipo medem 46 px (44 mais a borda). */
      :host ::ng-deep .filtros select {
        height: 46px;
      }
      :host ::ng-deep .filtros ui-button button {
        min-height: 44px;
        padding: 0 16px;
      }
      /* "Treinos no mês" quebra em duas linhas: os títulos ficam no topo, como na tela. */
      :host ::ng-deep .ui-table__row--head {
        align-items: start;
      }
      :host ::ng-deep .whatsapp button {
        min-height: 34px;
        padding: 0 11px;
      }
    `,
  ],
  template: `
    <app-cabecalho-de-acesso
      subtitulo="Frequência dos alunos e quem está sumindo."
      (ajuda)="tutorialAberto.set(true)"
    />
    <app-abas-de-acesso ativa="historico" />

    <section class="cartao filtros" aria-label="Filtros" data-tutorial="filtros">
      <ui-field label="Período">
        <ui-select ariaLabel="Período" [options]="meses" [(value)]="periodo" />
      </ui-field>
      <ui-field label="Plano">
        <ui-select
          ariaLabel="Plano"
          placeholder="Todos"
          [options]="store.planos()"
          [(value)]="plano"
        />
      </ui-field>
      <ui-field label="Professor">
        <ui-select
          ariaLabel="Professor"
          placeholder="Todos"
          [options]="store.professores()"
          [(value)]="professor"
        />
      </ui-field>
      <ui-field label="Situação">
        <ui-select
          ariaLabel="Situação"
          placeholder="Todas"
          [options]="situacoes"
          [(value)]="situacao"
        />
      </ui-field>
      <ui-button variant="accent" size="lg" (click)="aplicar()">Aplicar</ui-button>
    </section>

    @switch (store.estado()) {
      @case ('carregando') {
        <div class="espera" aria-busy="true">
          @for (linha of linhasDeEspera; track linha) {
            <ui-skeleton height="56px" />
          }
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar a frequência"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <app-indicadores data-tutorial="indicadores" [itens]="indicadores()" />

        <div class="linha">
          <section class="cartao semana">
            <h2>Check-ins por dia da semana</h2>
            <p class="cartao__subtitulo">Média de {{ nomeDoMes() }}</p>
            <ui-bar-chart
              class="semana__grafico"
              resumo="Média de check-ins por dia da semana"
              colunaRotulo="Dia"
              colunaValor="Check-ins"
              mensagemVazia="Ainda não há dias encerrados neste mês"
              [dados]="barras()"
              [largura]="330"
              [altura]="132"
              [colunasCheias]="colunasCheias"
            />
          </section>

          <section class="cartao cartao--tabela alunos" data-tutorial="lista">
            <div class="cartao__topo">
              <h2>Frequência por aluno</h2>
              <p class="cartao__subtitulo">Quem está em risco de cancelar aparece no fim</p>
            </div>
            @if (linhas().length === 0 && comFiltro()) {
              <ui-empty-state
                heading="Nenhum aluno com esses filtros"
                description="Mude os filtros ou volte a ver todos."
              >
                <ui-button actions variant="outline" (click)="limparFiltros()">
                  Limpar filtros
                </ui-button>
              </ui-empty-state>
            } @else if (linhas().length === 0) {
              <ui-empty-state
                heading="Nenhum aluno cadastrado ainda"
                description="A frequência aparece aqui depois do primeiro cadastro."
                [icon]="true"
              >
                <ui-button *appPermission="'alunos:criar'" actions routerLink="/alunos/novo">
                  Cadastrar aluno
                </ui-button>
              </ui-empty-state>
            } @else {
              <ui-table
                label="Frequência por aluno"
                minWidth="680px"
                [rowHeight]="59"
                [columns]="colunas"
                [rows]="linhas()"
              >
                <ng-template uiTableCell="aluno" let-linha>
                  <div class="aluno">
                    <ui-avatar [name]="linha.aluno" [size]="34" [decorative]="true" />
                    <b>{{ linha.aluno }}</b>
                  </div>
                </ng-template>
                <ng-template uiTableCell="treinos" let-linha>
                  <b>{{ linha.treinos }}</b>
                </ng-template>
                <ng-template uiTableCell="situacao" let-linha>
                  <ui-badge [variant]="linha.tom">{{ linha.situacao }}</ui-badge>
                </ng-template>
                <ng-template uiTableCell="acoes" let-linha>
                  <ui-button
                    *appPermission="'acesso:criar'"
                    class="whatsapp"
                    size="sm"
                    variant="accent"
                    [loading]="chamando().has(linha.id)"
                    (click)="chamarNoWhatsApp(linha.id, linha.aluno)"
                  >
                    WhatsApp <span class="ui-sr-only">para {{ linha.aluno }}</span>
                  </ui-button>
                </ng-template>
              </ui-table>
              @if (store.proximoCursor()) {
                <div class="mais">
                  <ui-button
                    variant="outline"
                    [loading]="store.carregandoMais()"
                    (click)="carregarMais()"
                  >
                    Carregar mais alunos
                  </ui-button>
                </div>
              }
            }
          </section>
        </div>
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class HistoricoPage {
  protected readonly store = inject(HistoricoStore);
  private readonly toast = inject(ToastService);
  private readonly acoes = inject(AcoesDeAcesso);

  protected readonly tutorial = TUTORIAL_HISTORICO;
  protected readonly tutorialAberto = signal(false);
  protected readonly colunas = COLUNAS;
  protected readonly situacoes = SITUACOES;
  protected readonly colunasCheias = { espaco: 14 };
  protected readonly plano = signal('');
  protected readonly professor = signal('');
  protected readonly situacao = signal('');
  protected readonly chamando = signal<ReadonlySet<string>>(new Set());
  protected readonly barras = computed(() => barrasDaSemana(this.store.semana()));
  protected readonly comFiltro = computed(() => Object.values(this.store.filtros()).some(Boolean));
  protected readonly linhasDeEspera = [1, 2, 3, 4, 5];

  private readonly mesesDisponiveis = ultimosMeses(new Date(), MESES_NO_FILTRO);
  protected readonly meses = this.mesesDisponiveis.map((mes) => ({
    value: mes,
    label: rotuloDoMes(mes),
  }));
  protected readonly periodo = signal(this.mesesDisponiveis[0] ?? '');

  /** Nome do mês aplicado, em minúsculas ("Média de novembro"). */
  protected readonly nomeDoMes = computed(() =>
    rotuloDoMes(this.store.mes()).split(' ')[0]?.toLocaleLowerCase('pt-BR'),
  );

  protected readonly linhas = computed(() => {
    const tipos = new Map(
      (this.store.emRisco()?.itens ?? []).map((item) => [item.alunoId, item.tipo]),
    );
    return this.store.alunos().map((aluno) => {
      const { texto, tom } = situacaoDoAluno(aluno, tipos.get(aluno.alunoId));
      return {
        id: aluno.alunoId,
        aluno: aluno.nome,
        plano: aluno.planoNome ?? 'Sem plano',
        treinos: aluno.treinos,
        situacao: texto,
        tom,
      };
    });
  });

  protected readonly indicadores = computed<Indicador[]>(() => {
    const resumo = this.store.resumo();
    const emRisco = this.store.emRisco();
    const dias = this.store.urgenteAposDias();
    const ativos = resumo?.alunosAtivos ?? 0;
    const alunos = resumo?.alunos ?? 0;
    const pico = resumo?.horarioMaisCheio ?? null;
    return [
      {
        rotulo: 'Frequência média',
        valor: resumo && ativos > 0 ? comUmaCasa(resumo.presencas / ativos) : '—',
        legenda: 'Treinos por aluno no mês',
      },
      {
        rotulo: 'Alunos ativos no mês',
        valor: String(ativos),
        legenda:
          alunos > 0
            ? `${formatarPercentual(pontosBase(Math.round((ativos * 10_000) / alunos)))} do total`
            : 'Nenhum aluno cadastrado',
        tom: 'ok',
      },
      {
        rotulo: dias === null ? 'Em risco urgente' : `Sem vir há ${dias} dias`,
        valor: emRisco ? String(emRisco.urgentes) : '—',
        legenda: emRisco ? 'Chamar no WhatsApp' : 'Lista indisponível para o seu perfil',
        tom: 'alerta',
      },
      {
        rotulo: 'Horário mais cheio',
        valor: pico === null ? '—' : `${pico}h`,
        legenda: 'Média dos últimos 30 dias',
      },
    ];
  });

  constructor() {
    this.store.carregarOpcoes();
    this.store.carregar(this.periodo());
  }

  protected aplicar(): void {
    this.store.carregar(this.periodo(), {
      planoId: this.plano(),
      professorId: this.professor(),
      situacao: this.situacao() as FiltrosDoHistorico['situacao'],
    });
  }

  protected limparFiltros(): void {
    this.plano.set('');
    this.professor.set('');
    this.situacao.set('');
    this.store.carregar(this.periodo(), SEM_FILTROS);
  }

  protected carregarMais(): void {
    this.store.carregarMais(() =>
      this.toast.show({ message: 'Não foi possível carregar mais alunos.', tone: 'error' }),
    );
  }

  /**
   * Chamar quem sumiu é marketing: a API só envia a quem aceitou. Na recusa, a tela explica o motivo
   * e diz que nada foi enviado.
   */
  protected chamarNoWhatsApp(alunoId: string, nome: string): void {
    if (this.chamando().has(alunoId)) {
      return;
    }
    this.marcarEnvio(alunoId, true);
    this.acoes
      .chamarNoWhatsapp(alunoId)
      .pipe(finalize(() => this.marcarEnvio(alunoId, false)))
      .subscribe({
        next: (resultado) =>
          this.toast.show(
            resultado.enviada
              ? { message: `Mensagem enviada a ${nome} pelo WhatsApp.`, tone: 'success' }
              : { message: `Nada foi enviado a ${nome}. ${resultado.motivoTexto}`, tone: 'error' },
          ),
        error: (falha: unknown) =>
          this.toast.show({
            message: mensagemDaApi(falha, `Não foi possível enviar a mensagem a ${nome}.`),
            tone: 'error',
          }),
      });
  }

  private marcarEnvio(alunoId: string, enviando: boolean): void {
    this.chamando.update((atuais) => {
      const novos = new Set(atuais);
      if (enviando) {
        novos.add(alunoId);
      } else {
        novos.delete(alunoId);
      }
      return novos;
    });
  }
}
