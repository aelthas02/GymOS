import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { Permission, PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Button,
  EmptyState,
  ErrorState,
  NoPermissionState,
  PageHeader,
  Select,
  Skeleton,
  ToastService,
  TutorialOverlay,
  WeekGrid,
  type WeekItem,
} from '@gymos/ui';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDeAulas } from '../components/abas-de-aulas';
import { PainelDaAula } from '../components/painel-da-aula';
import { GradeStore } from '../data-access/aulas.store';
import type { Aula, DadosDaAula } from '../models/aulas';
import { chaveDaAula, diaEMes, horarioDaTela, semanaDaGrade } from '../utils/apresentacao';
import { ESTILOS_DAS_AULAS, ESTILOS_DOS_CONTROLES } from '../utils/estilos';
import { TUTORIAL_GRADE } from '../utils/tutorial';

const PADRAO = 'padrao';
const SEM_PROFESSOR = 'sem_professor';

/** Grade semanal (`/aulas/grade`, `AulasGrade.html`) com o painel "Nova aula". */
@Component({
  selector: 'app-grade-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [GradeStore],
  imports: [
    RouterLink,
    Permission,
    PageHeader,
    Button,
    Select,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    WeekGrid,
    AbasDeAulas,
    PainelDaAula,
  ],
  styles: [
    ESTILOS_DAS_AULAS,
    ESTILOS_DOS_CONTROLES,
    `
      :host {
        /* Com o teclado aberto, o último campo do painel ainda consegue rolar até o centro (T10). */
        padding-bottom: var(--teclado-altura, 0px);
      }
      .colunas {
        display: flex;
        flex-wrap: wrap;
        gap: 20px;
        align-items: flex-start;
      }
      .grade {
        flex: 2 1 560px;
      }
      app-painel-da-aula {
        flex: 1 1 320px;
        min-width: 0;
      }
      .grade__topo {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 12px;
      }
      .grade__semanas {
        display: flex;
        gap: 6px;
      }
      :host ::ng-deep .grade__semanas button {
        min-height: 34px;
        padding: 0 12px;
      }
      /* O dia clicado, no topo do painel de edição. */
      .ocorrencia {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-bottom: 16px;
        padding: 14px;
        border: 1px solid var(--border);
        border-radius: var(--radius-control);
        background: var(--page);
        font-size: 14px;
      }
      .ocorrencia__titulo {
        margin: 0;
        font-size: 14px;
        font-weight: var(--font-weight-bold);
      }
      .ocorrencia__resumo {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
      }
      .ocorrencia__rotulo {
        font-size: 13px;
        font-weight: var(--font-weight-semibold);
      }
      .ocorrencia__acoes {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .ocorrencia a {
        color: var(--accent-text);
        font-weight: var(--font-weight-semibold);
      }
    `,
  ],
  template: `
    <ui-page-header
      data-tutorial="cabecalho"
      heading="Aulas"
      subtitle="Monte a grade de aulas coletivas e lutas."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button *appPermission="'aulas:criar'" actions size="lg" (click)="novaAula()">
        Nova aula
      </ui-button>
    </ui-page-header>

    <app-abas-de-aulas data-tutorial="abas" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          <ui-skeleton height="520px" />
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar a grade"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar(store.grade()?.inicio)"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="colunas">
          <section class="cartao grade" data-tutorial="grade" aria-labelledby="titulo-da-grade">
            <div class="grade__topo">
              <div>
                <h2 class="titulo" id="titulo-da-grade">Grade da semana</h2>
                <p class="subtitulo">{{ legenda() }}</p>
              </div>
              <div class="grade__semanas">
                <ui-button variant="outline" size="sm" (click)="irPara(store.grade()?.anterior)">
                  Anterior
                </ui-button>
                <ui-button variant="outline" size="sm" (click)="irPara(store.grade()?.proxima)">
                  Próxima
                </ui-button>
              </div>
            </div>
            @if (vazia()) {
              <ui-empty-state
                heading="Nenhuma aula nesta semana"
                description="Cadastre uma aula para montar a grade."
                [icon]="true"
              >
                <ui-button *appPermission="'aulas:criar'" actions (click)="novaAula()">
                  Nova aula
                </ui-button>
              </ui-empty-state>
            } @else {
              <ui-week-grid
                label="Grade da semana"
                [days]="semana()"
                [interactive]="true"
                (itemSelected)="abrirAula($event)"
              />
            }
          </section>
          @if (mostrarPainel()) {
            <app-painel-da-aula
              data-tutorial="painel"
              [aula]="emEdicao()"
              [professores]="store.professores()"
              [padraoDoLembrete]="store.padraoDoLembrete()"
              [salvando]="store.salvando()"
              [erro]="erroAoSalvar()"
              (salvar)="salvar($event)"
              (cancelar)="cancelarEdicao()"
            >
              @if (ocorrencia(); as dia) {
                <section ocorrencia class="ocorrencia" aria-labelledby="titulo-da-ocorrencia">
                  <h3 class="ocorrencia__titulo" id="titulo-da-ocorrencia">{{ tituloDoDia() }}</h3>
                  <p class="ocorrencia__resumo">
                    {{ dia.professorNome ?? 'Sem professor' }} · {{ dia.ocupadas }} de
                    {{ dia.vagas }} vagas
                  </p>
                  <span class="ocorrencia__rotulo">Professor neste dia</span>
                  <ui-select
                    ariaLabel="Professor neste dia"
                    [options]="opcoesDoDia()"
                    [(value)]="professorDoDia"
                  />
                  @if (erroDoDia()) {
                    <p class="erro" role="alert">{{ erroDoDia() }}</p>
                  }
                  <div class="ocorrencia__acoes">
                    <a
                      routerLink="/aulas/reservas"
                      [queryParams]="{ aula: dia.aulaId, data: dia.data }"
                    >
                      Ver reservas
                    </a>
                    <ui-button
                      variant="outline"
                      size="sm"
                      [loading]="salvandoDia()"
                      (click)="salvarDia()"
                    >
                      Salvar professor do dia
                    </ui-button>
                  </div>
                </section>
              }
            </app-painel-da-aula>
          }
        </div>
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class GradePage {
  protected readonly store = inject(GradeStore);
  private readonly api = inject(CLIENTE_DA_API);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  protected readonly tutorial = TUTORIAL_GRADE;
  protected readonly tutorialAberto = signal(false);
  protected readonly podeEditar = this.permissoes.pode('aulas:editar');

  protected readonly emEdicao = signal<Aula | null>(null);
  protected readonly erroAoSalvar = signal<string | null>(null);
  private readonly painel = viewChild(PainelDaAula);

  /** A ocorrência clicada na grade (aula e dia); some ao cancelar ou salvar a aula. */
  private readonly chaveDaOcorrencia = signal<string | null>(null);
  protected readonly ocorrencia = computed(() => {
    const chave = this.chaveDaOcorrencia();
    const aula = chave
      ? this.store
          .grade()
          ?.dias.flatMap((dia) => dia.aulas)
          .find((a) => chaveDaAula(a) === chave)
      : undefined;
    return aula && this.emEdicao()?.id === aula.aulaId ? aula : null;
  });
  protected readonly professorDoDia = signal(PADRAO);
  protected readonly salvandoDia = signal(false);
  protected readonly erroDoDia = signal<string | null>(null);
  protected readonly tituloDoDia = computed(() => {
    const dia = this.ocorrencia();
    return dia ? `${dia.nome}, ${diaEMes(dia.data)} às ${horarioDaTela(dia.horario)}` : '';
  });
  protected readonly opcoesDoDia = computed(() => [
    { value: PADRAO, label: 'Professor da aula' },
    { value: SEM_PROFESSOR, label: 'Sem professor' },
    ...this.store.professores().map((p) => ({ value: p.id, label: p.nome })),
  ]);

  protected readonly semana = computed(() => {
    const grade = this.store.grade();
    return grade ? semanaDaGrade(grade) : [];
  });
  protected readonly vazia = computed(() => this.semana().every((dia) => dia.items.length === 0));
  protected readonly legenda = computed(() => {
    const grade = this.store.grade();
    const base = 'Vagas ocupadas por aula. Aulas em vermelho precisam de professor.';
    const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    // Fora da semana atual, o período aparece junto.
    return !grade || (hoje >= grade.inicio && hoje <= grade.fim)
      ? base
      : `Semana de ${diaEMes(grade.inicio)} a ${diaEMes(grade.fim)}. ${base}`;
  });
  protected readonly mostrarPainel = computed(
    () => this.permissoes.pode('aulas:criar') || (this.podeEditar && this.emEdicao() !== null),
  );
  constructor() {
    const parametros = this.rota.snapshot.queryParamMap;
    this.store.carregar(parametros.get('semana') ?? undefined);
    this.store.carregarDoPainel();
    const editar = parametros.get('editar');
    if (editar) {
      this.carregarParaEditar(editar);
    }
  }

  protected irPara(semana: string | undefined): void {
    this.store.carregar(semana, false);
  }

  protected novaAula(): void {
    this.chaveDaOcorrencia.set(null);
    this.emEdicao.set(null);
    this.erroAoSalvar.set(null);
    this.painel()?.limpar();
    this.painel()?.focar();
  }

  protected cancelarEdicao(): void {
    this.chaveDaOcorrencia.set(null);
    this.emEdicao.set(null);
    this.erroAoSalvar.set(null);
    void this.router.navigate([], { relativeTo: this.rota, queryParams: {} });
  }

  protected salvar(dados: DadosDaAula): void {
    this.erroAoSalvar.set(null);
    const id = this.emEdicao()?.id ?? null;
    this.store.salvar(dados, id).subscribe({
      next: () => {
        this.toast.show({ message: id ? 'Aula atualizada.' : 'Aula salva.', tone: 'success' });
        this.painel()?.limpar();
      },
      error: (falha: unknown) =>
        this.erroAoSalvar.set(mensagemDaApi(falha, 'Não foi possível salvar a aula.')),
    });
  }

  /**
   * Clique na grade: quem edita vê a aula no painel ao lado; os demais vão para as reservas daquele
   * dia.
   */
  protected abrirAula(item: WeekItem): void {
    const aula = this.store
      .grade()
      ?.dias.flatMap((dia) => dia.aulas)
      .find((a) => chaveDaAula(a) === item.id);
    if (!aula) {
      return;
    }
    if (this.podeEditar) {
      this.erroAoSalvar.set(null);
      this.erroDoDia.set(null);
      this.professorDoDia.set(PADRAO);
      this.chaveDaOcorrencia.set(item.id);
      this.carregarParaEditar(aula.aulaId);
      return;
    }
    void this.router.navigate(['/aulas/reservas'], {
      queryParams: { aula: aula.aulaId, data: aula.data },
    });
  }

  /** Troca o professor só desta ocorrência (substituto, sem professor ou o da aula). */
  protected salvarDia(): void {
    const dia = this.ocorrencia();
    if (!dia) {
      return;
    }
    const escolha = this.professorDoDia();
    this.salvandoDia.set(true);
    this.erroDoDia.set(null);
    this.api
      .put(
        '/api/aulas/{id}/ocorrencias/{data}/professor',
        escolha === PADRAO || escolha === SEM_PROFESSOR
          ? { tipo: escolha }
          : { tipo: 'substituto', professorId: escolha },
        { caminho: { id: dia.aulaId, data: dia.data } },
      )
      .subscribe({
        next: () => {
          this.salvandoDia.set(false);
          this.professorDoDia.set(PADRAO);
          this.store.carregar(this.store.grade()?.inicio, false);
          this.toast.show({ message: 'Professor do dia salvo.', tone: 'success' });
        },
        error: (falha: unknown) => {
          this.salvandoDia.set(false);
          this.erroDoDia.set(mensagemDaApi(falha, 'Não foi possível salvar o professor.'));
        },
      });
  }

  private carregarParaEditar(id: string): void {
    this.api.get('/api/aulas').subscribe({
      next: (painel) => this.emEdicao.set(painel.itens.find((aula) => aula.id === id) ?? null),
      error: (falha: unknown) =>
        this.erroAoSalvar.set(mensagemDaApi(falha, 'Não foi possível abrir a aula.')),
    });
  }
}
