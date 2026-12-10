import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Avatar,
  Badge,
  type BadgeVariant,
  Button,
  type ChipOption,
  Chips,
  type Crumb,
  EmptyState,
  ErrorState,
  Icon,
  Kpi,
  NoPermissionState,
  PageHeader,
  ProgressBar,
  Select,
  type SelectOption,
  Skeleton,
  Sparkline,
  Table,
  TableCell,
  type TableColumn,
} from '@gymos/ui';
import { AbasDeAlunos } from '../components/abas-de-alunos';
import { JanelaDaMensagem } from '../components/janela-da-mensagem';
import { MeusAlunosStore, type SecaoDosMeusAlunos } from '../data-access/meus-alunos.store';
import type { AlunoDoProfessor } from '../models/aluno';
import { dataDeIso } from '../utils/datas';

const SECOES: readonly { value: SecaoDosMeusAlunos; label: string }[] = [
  { value: 'em_risco', label: 'Em risco' },
  { value: 'sem_treinar', label: 'Sem treinar' },
  { value: 'indice_caindo', label: 'Índice caindo' },
  { value: 'todos', label: 'Todos' },
];

const COLUNAS: readonly TableColumn[] = [
  { key: 'aluno', label: 'Aluno', width: 'minmax(200px, 1.5fr)' },
  { key: 'indice', label: 'Índice', width: 'minmax(170px, 1fr)' },
  { key: 'treino', label: 'Último treino', width: 'minmax(130px, 0.8fr)' },
  { key: 'frequencia', label: 'Frequência no mês', width: 'minmax(150px, 1fr)' },
  { key: 'ficha', label: 'Ficha', width: 'minmax(140px, 0.8fr)' },
  { key: 'meta', label: 'Meta', width: 'minmax(200px, 1.4fr)' },
  { key: 'acoes', label: 'Ações', width: 'minmax(230px, 1.2fr)' },
];

const TENDENCIA: Record<
  AlunoDoProfessor['sinais']['tendencia'],
  { texto: string; icone: string | null }
> = {
  subindo: { texto: 'Subindo', icone: 'arrow-up' },
  caindo: { texto: 'Caindo', icone: 'arrow-down' },
  estavel: { texto: 'Estável', icone: null },
};

const VARIANTE_DA_META: Record<string, BadgeVariant> = {
  alcancada: 'ok',
  dentro_do_prazo: 'ok',
  atencao: 'soon',
  prazo_vencido: 'late',
  inicio: 'off',
  sem_medida: 'off',
};

function ultimoTreino(dias: number | null): string {
  if (dias === null) {
    return 'Nunca treinou';
  }
  if (dias === 0) {
    return 'Hoje';
  }
  return dias === 1 ? 'Ontem' : `Há ${dias} dias`;
}

function ficha(aluno: AlunoDoProfessor): { texto: string; variante: BadgeVariant } {
  if (!aluno.ficha) {
    return { texto: 'Sem ficha ativa', variante: 'off' };
  }
  const dias = aluno.ficha.venceEmDias;
  if (dias !== null) {
    return {
      texto: dias === 0 ? 'Vence hoje' : `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`,
      variante: 'soon',
    };
  }
  return {
    texto: aluno.ficha.validaAte ? `Até ${dataDeIso(aluno.ficha.validaAte)}` : 'Ativa',
    variante: 'ok',
  };
}

/** Meus alunos (`/alunos/meus`): os alunos do professor com índice, sinais de risco, ficha e meta. */
@Component({
  selector: 'app-meus-alunos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MeusAlunosStore],
  imports: [
    PageHeader,
    AbasDeAlunos,
    Avatar,
    Badge,
    Button,
    Chips,
    EmptyState,
    ErrorState,
    Icon,
    Kpi,
    NoPermissionState,
    ProgressBar,
    Select,
    Skeleton,
    Sparkline,
    Table,
    TableCell,
    RouterLink,
    JanelaDaMensagem,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    .meus__busca {
      display: flex;
      align-items: center;
      min-width: 240px;
      height: 44px;
      padding: 0 14px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      box-sizing: border-box;
    }
    .meus__busca:focus-within {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .meus__busca input {
      width: 100%;
      min-width: 0;
      padding: 0;
      border: 0;
      outline: none;
      background: none;
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    .meus__busca input::placeholder {
      color: var(--muted);
      opacity: 1;
    }
    .meus__professor {
      min-width: 220px;
    }
    .meus__kpis {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
    }
    .meus__kpis ui-kpi {
      flex: 1 1 180px;
      min-width: 0;
    }
    .meus__cartao {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 16px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .aluno {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .aluno__nome {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .aluno__nome b {
      font-weight: var(--font-weight-semibold);
    }
    .detalhe {
      color: var(--muted);
      font-size: 12px;
    }
    .indice {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .indice__valor {
      min-width: 28px;
      font-size: 18px;
      font-weight: var(--font-weight-bold);
      font-variant-numeric: tabular-nums;
    }
    .indice ui-sparkline {
      width: 64px;
      --ui-sparkline-altura: 28px;
    }
    .tendencia {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      font-size: 12px;
      color: var(--muted);
    }
    .tendencia--caindo {
      color: var(--badge-late-fg);
    }
    .tendencia--subindo {
      color: var(--badge-ok-fg);
    }
    .alerta {
      color: var(--badge-late-fg);
      font-weight: var(--font-weight-semibold);
    }
    .frequencia {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 100%;
      font-size: 13px;
    }
    .meta {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
      min-width: 0;
      font-size: 13px;
      line-height: 1.35;
    }
    .meta__frase {
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
    .acoes {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    :host ::ng-deep .acoes ui-button button {
      padding: 0 14px;
    }
    .icone {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      padding: 0;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--ink);
      cursor: pointer;
    }
    .icone--falar {
      border: 0;
      background: var(--accent);
      color: var(--accent-contrast);
    }
    .icone:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .espera {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
  `,
  template: `
    <ui-page-header
      heading="Meus alunos"
      subtitle="Quem precisa de atenção: índice de desempenho, treinos, ficha e meta."
      [breadcrumb]="migalhas"
      [help]="false"
    >
      <label actions class="meus__busca">
        <input
          type="search"
          placeholder="Buscar aluno pelo nome"
          aria-label="Buscar aluno pelo nome"
          autocomplete="off"
          enterkeyhint="search"
          [value]="store.busca()"
          (input)="buscar($event)"
        />
      </label>
      @if (store.painel()?.podeEscolherProfessor) {
        <div actions class="meus__professor">
          <ui-select
            ariaLabel="Professor"
            [options]="professores()"
            [value]="professorEscolhido()"
            (valueChange)="store.escolherProfessor($event)"
          />
        </div>
      }
    </ui-page-header>

    <app-abas-de-alunos ativa="meus" />

    @switch (store.estado()) {
      @case ('carregando') {
        <div class="espera" aria-busy="true">
          <ui-skeleton height="90px" />
          @for (linha of linhasDeEspera; track linha) {
            <ui-skeleton height="56px" />
          }
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar os seus alunos"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (semVinculo()) {
          <div class="meus__cartao">
            <ui-empty-state
              heading="Seu usuário não é de um professor"
              description="Meus alunos mostra os alunos vinculados ao professor no cadastro ou na ficha de treino."
              [icon]="true"
            />
          </div>
        } @else {
          <div class="meus__kpis">
            <ui-kpi
              label="Alunos"
              [value]="'' + store.contadores().todos"
              legend="Com contrato vigente"
            />
            <ui-kpi
              label="Em risco"
              [value]="'' + store.contadores().em_risco"
              legend="Sem treinar 7+ dias ou índice caindo"
            />
            <ui-kpi
              label="Sem treinar"
              [value]="'' + store.contadores().sem_treinar"
              legend="Há 7 dias ou mais"
            />
            <ui-kpi
              label="Índice médio"
              [value]="indiceMedio()"
              legend="Semana em curso, 0 a 100"
            />
          </div>

          <ui-chips
            label="Seção"
            [multiple]="false"
            [options]="secoes()"
            [values]="[store.secao()]"
            (valuesChange)="escolherSecao($event)"
          />

          @if (store.visiveis().length === 0) {
            <div class="meus__cartao">
              <ui-empty-state
                [heading]="vazio().titulo"
                [description]="vazio().descricao"
                [icon]="true"
              />
            </div>
          } @else {
            <ui-table
              label="Meus alunos"
              minWidth="1220px"
              unit="alunos"
              [columns]="colunas"
              [rows]="linhas()"
              [total]="linhas().length"
              [pageSize]="linhas().length"
            >
              <ng-template uiTableCell="aluno" let-linha>
                <div class="aluno">
                  <ui-avatar [name]="linha.nome" [decorative]="true" />
                  <span class="aluno__nome">
                    <b>{{ linha.nome }}</b>
                    @if (linha.detalhe) {
                      <span class="detalhe">{{ linha.detalhe }}</span>
                    }
                  </span>
                </div>
              </ng-template>
              <ng-template uiTableCell="indice" let-linha>
                <div class="indice">
                  <span class="indice__valor">{{ linha.indice }}</span>
                  <ui-sparkline
                    [valores]="linha.semanas"
                    [resumo]="'Índice nas últimas 8 semanas de ' + linha.nome"
                  />
                  <span [class]="'tendencia tendencia--' + linha.tendencia">
                    @if (linha.tendenciaIcone) {
                      <ui-icon [name]="linha.tendenciaIcone" [size]="14" />
                    }
                    {{ linha.tendenciaTexto }}
                  </span>
                </div>
              </ng-template>
              <ng-template uiTableCell="treino" let-linha>
                <span [class.alerta]="linha.semTreinar">{{ linha.ultimoTreino }}</span>
              </ng-template>
              <ng-template uiTableCell="frequencia" let-linha>
                <div class="frequencia">
                  <span>{{ linha.frequenciaTexto }}</span>
                  @if (linha.frequenciaMeta !== null) {
                    <ui-progress-bar
                      [valor]="linha.frequenciaPercentual"
                      [rotulo]="'Frequência de ' + linha.nome + ' contra a meta do mês'"
                    />
                  }
                </div>
              </ng-template>
              <ng-template uiTableCell="ficha" let-linha>
                <ui-badge [variant]="linha.ficha.variante">{{ linha.ficha.texto }}</ui-badge>
              </ng-template>
              <ng-template uiTableCell="meta" let-linha>
                <div class="meta">
                  @if (linha.meta; as meta) {
                    <span class="meta__frase" [title]="meta.frase">{{ meta.frase }}</span>
                    <ui-badge [variant]="meta.variante">{{ meta.situacao }}</ui-badge>
                  } @else {
                    <span class="detalhe">
                      {{ linha.metaRestrita ? 'Meta de saúde (acesso restrito)' : 'Sem meta' }}
                    </span>
                  }
                </div>
              </ng-template>
              <ng-template uiTableCell="acoes" let-linha>
                <div class="acoes">
                  <ui-button size="sm" [routerLink]="['/alunos', linha.id, 'acompanhamento']">
                    Acompanhamento
                  </ui-button>
                  @if (podeVerFicha) {
                    <a
                      class="icone"
                      title="Ficha de treino"
                      aria-label="Ficha de treino"
                      [routerLink]="['/alunos', linha.id, 'ficha']"
                    >
                      <ui-icon name="list" [size]="18" />
                    </a>
                  }
                  @if (podeFalar) {
                    <button
                      type="button"
                      class="icone icone--falar"
                      title="Falar com o aluno"
                      [attr.aria-label]="'Falar com ' + linha.nome"
                      (click)="conversa.set({ id: linha.id, nome: linha.nome })"
                    >
                      <ui-icon name="chat" [size]="18" />
                    </button>
                  }
                </div>
              </ng-template>
            </ui-table>
          }
        }
      }
    }

    <app-janela-da-mensagem [aluno]="conversa()" (fechar)="conversa.set(null)" />
  `,
})
export class MeusAlunosPage {
  protected readonly store = inject(MeusAlunosStore);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  protected readonly migalhas: readonly Crumb[] = [
    { label: 'Alunos', link: '/alunos' },
    { label: 'Meus alunos' },
  ];
  protected readonly colunas = COLUNAS;
  protected readonly linhasDeEspera = [1, 2, 3, 4, 5];
  protected readonly podeVerFicha = this.permissoes.pode('treinos:ver');
  protected readonly podeFalar =
    this.permissoes.pode('alunos:editar') || this.permissoes.pode('treinos:editar');
  protected readonly conversa = signal<{ id: string; nome: string } | null>(null);

  protected readonly semVinculo = computed(() => {
    const painel = this.store.painel();
    return painel !== null && !painel.souProfessor && !painel.podeEscolherProfessor;
  });

  protected readonly professores = computed<readonly SelectOption[]>(() => [
    { value: 'todos', label: 'Professor: todos' },
    ...(this.store.painel()?.professores ?? []).map((professor) => ({
      value: professor.id,
      label: professor.nome,
    })),
  ]);
  /** O que a API aplicou: o professor da lista ou "todos". */
  protected readonly professorEscolhido = computed(
    () => this.store.painel()?.professorId ?? 'todos',
  );

  protected readonly secoes = computed<readonly ChipOption[]>(() => {
    const contadores = this.store.contadores();
    return SECOES.map((secao) => ({ ...secao, count: contadores[secao.value] }));
  });

  protected readonly indiceMedio = computed(() => {
    const alunos = this.store.alunos();
    if (alunos.length === 0) {
      return '—';
    }
    return String(Math.round(alunos.reduce((soma, a) => soma + a.indice.atual, 0) / alunos.length));
  });

  protected readonly vazio = computed(() => {
    if (this.store.alunos().length === 0) {
      return {
        titulo: 'Nenhum aluno vinculado',
        descricao:
          'Os alunos aparecem aqui quando o professor está no cadastro deles ou na ficha de treino.',
      };
    }
    if (this.store.busca().trim()) {
      return { titulo: 'Nenhum aluno encontrado', descricao: 'Confira a grafia do nome.' };
    }
    return {
      titulo: 'Ninguém nesta seção',
      descricao: 'Bom sinal: nenhum aluno se encaixa aqui agora.',
    };
  });

  protected readonly linhas = computed(() => {
    const professores = new Map(
      (this.store.painel()?.professores ?? []).map((professor) => [professor.id, professor.nome]),
    );
    const mostrarProfessor = this.store.painel()?.professorId === null;
    return this.store.visiveis().map((aluno) => {
      const tendencia = TENDENCIA[aluno.sinais.tendencia];
      const professor = aluno.professorId ? professores.get(aluno.professorId) : null;
      const { meta, frequencia } = aluno;
      return {
        id: aluno.id,
        nome: aluno.nome,
        detalhe: [aluno.planoNome, mostrarProfessor ? (professor ?? 'Sem professor') : null]
          .filter(Boolean)
          .join(' · '),
        indice: aluno.indice.atual,
        semanas: aluno.indice.semanas,
        tendencia: aluno.sinais.tendencia,
        tendenciaTexto: aluno.sinais.indiceCaindo ? 'Caindo há 2 sem.' : tendencia.texto,
        tendenciaIcone: tendencia.icone,
        ultimoTreino: ultimoTreino(aluno.sinais.diasSemTreinar),
        semTreinar: aluno.sinais.semTreinar,
        frequenciaTexto: frequencia.meta
          ? `${frequencia.feitos} de ${frequencia.meta} treinos`
          : `${frequencia.feitos} ${frequencia.feitos === 1 ? 'treino' : 'treinos'} · sem meta`,
        frequenciaMeta: frequencia.meta,
        frequenciaPercentual: frequencia.percentual,
        ficha: ficha(aluno),
        meta: meta
          ? {
              frase: meta.frase,
              situacao: meta.progresso.situacaoTexto,
              variante: VARIANTE_DA_META[meta.progresso.situacao] ?? 'off',
            }
          : null,
        metaRestrita: aluno.metaRestrita,
      };
    });
  });

  constructor() {
    this.store.carregar();
  }

  protected buscar(evento: Event): void {
    this.store.busca.set((evento.target as HTMLInputElement).value);
  }

  protected escolherSecao(valores: readonly string[]): void {
    const escolhida = SECOES.find((secao) => secao.value === valores[0]);
    this.store.secao.set(escolhida?.value ?? 'todos');
  }
}
