import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { KeyboardSafe, PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  NoPermissionState,
  PageHeader,
  Select,
  type SelectOption,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  ToastService,
  Toggle,
  TutorialOverlay,
} from '@gymos/ui';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDoMarketing } from '../components/abas-do-marketing';
import { JanelaDeAgendamento } from '../components/janela-de-agendamento';
import { GruposStore } from '../data-access/marketing.store';
import type { DadosDoGrupo, Grupo } from '../models/marketing';
import { quandoFoi, SITUACAO_DO_GRUPO, TIPO_DO_GRUPO } from '../utils/apresentacao';
import { ESTILOS_DO_MARKETING } from '../utils/estilos';
import { TUTORIAL_GRUPOS } from '../utils/tutorial';

const COLUNAS: readonly TableColumn[] = [
  { key: 'nome', label: 'Grupo', width: 'minmax(0, 1.8fr)' },
  { key: 'tipo', label: 'Tipo', width: 'minmax(0, 1fr)' },
  { key: 'membros', label: 'Membros', width: '90px', align: 'end' },
  { key: 'ultima', label: 'Última mensagem', width: 'minmax(0, 1.1fr)' },
  { key: 'situacao', label: 'Situação', width: 'minmax(0, 1fr)' },
  { key: 'acoes', label: '', width: '200px' },
];

type Forma = 'turma' | 'manual' | 'equipe';

const FORMAS: readonly SelectOption[] = [
  { value: 'turma', label: 'Plano ou aula' },
  { value: 'manual', label: 'Escolha manual' },
  { value: 'equipe', label: 'Equipe interna' },
];

/** Grupos de WhatsApp (`/marketing/grupos`, `MktGrupos.html`). */
@Component({
  selector: 'app-grupos-do-marketing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [GruposStore],
  imports: [
    KeyboardSafe,
    Permission,
    PageHeader,
    Button,
    Badge,
    Select,
    Toggle,
    Table,
    TableCell,
    Modal,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDoMarketing,
    JanelaDeAgendamento,
  ],
  styles: [
    ESTILOS_DO_MARKETING,
    `
      .principal {
        flex: 2 1 600px;
        min-width: 0;
      }
      .lateral {
        flex: 1 1 320px;
      }
      .acoes {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .boas-praticas {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.6;
      }
      :host ::ng-deep .criar button {
        width: 100%;
        min-height: 44px;
      }
      .membros {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .membro {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        padding: 8px 0;
        border-top: 1px solid var(--divider);
        font-size: 14px;
      }
      .membro span:first-child {
        flex: 1;
        min-width: 140px;
      }
    `,
  ],
  template: `
    <ui-page-header
      heading="Marketing"
      subtitle="Grupos por turma, aula ou aviso geral."
      (helpClick)="tutorialAberto.set(true)"
    >
      <ui-button *appPermission="'marketing:criar'" actions size="lg" (click)="limpar()">
        Novo grupo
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
          heading="Não foi possível carregar os grupos"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="colunas">
          <div class="principal">
            <section class="lista" data-tutorial="lista" aria-labelledby="titulo-dos-grupos">
              <div class="lista__topo">
                <h2 class="titulo titulo--com-subtitulo" id="titulo-dos-grupos">
                  Grupos de WhatsApp
                </h2>
                <p class="subtitulo">Grupos vinculados à academia</p>
              </div>
              @if (linhas().length === 0) {
                <ui-empty-state
                  heading="Nenhum grupo"
                  description="Crie o primeiro grupo da academia."
                  [icon]="true"
                >
                  <ui-button *appPermission="'marketing:criar'" actions (click)="limpar()">
                    Novo grupo
                  </ui-button>
                </ui-empty-state>
              } @else {
                <ui-table
                  label="Grupos de WhatsApp"
                  minWidth="900px"
                  [columns]="colunas"
                  [rows]="linhas()"
                >
                  <ng-template uiTableCell="nome" let-linha>
                    <b>{{ linha.nome }}</b>
                  </ng-template>
                  <ng-template uiTableCell="situacao" let-linha>
                    <ui-badge [variant]="linha.etiqueta.tom">{{ linha.etiqueta.texto }}</ui-badge>
                  </ng-template>
                  <ng-template uiTableCell="acoes" let-linha>
                    <span class="acoes">
                      <ui-button
                        *appPermission="'marketing:criar'"
                        variant="accent"
                        size="sm"
                        (click)="abrirAviso(linha.grupo)"
                      >
                        Enviar aviso
                      </ui-button>
                      <ui-button variant="outline" size="sm" (click)="abrirMembros(linha.grupo)">
                        Membros
                      </ui-button>
                    </span>
                  </ng-template>
                </ui-table>
              }
            </section>
          </div>

          <div class="coluna lateral">
            @if (podeCriar) {
              <section class="cartao" data-tutorial="novo" appKeyboardSafe>
                <h2 class="titulo">Novo grupo</h2>
                <div class="campos">
                  <div class="rotulado">
                    <label for="grupo-nome">Nome do grupo</label>
                    <input
                      id="grupo-nome"
                      class="campo"
                      autocomplete="off"
                      enterkeyhint="done"
                      maxlength="60"
                      [value]="nome()"
                      (input)="nome.set(valor($event))"
                    />
                  </div>
                  <div class="rotulado">
                    <span class="rotulo">Adicionar alunos por</span>
                    <ui-select
                      ariaLabel="Adicionar alunos por"
                      [options]="formas"
                      [value]="forma()"
                      (valueChange)="escolherForma($event)"
                    />
                  </div>
                  @if (forma() === 'turma') {
                    <div class="rotulado">
                      <span class="rotulo">Aula ou turma</span>
                      <ui-select
                        ariaLabel="Aula ou turma"
                        placeholder="Escolha a aula ou o plano"
                        [options]="turmas()"
                        [(value)]="turma"
                      />
                    </div>
                    <div class="chave">
                      <span>Convidar novos alunos automaticamente</span>
                      <ui-toggle
                        label="Convidar novos alunos automaticamente"
                        [hideLabel]="true"
                        [(checked)]="convidarNovos"
                      />
                    </div>
                  }
                  <div class="chave">
                    <span>Só administradores enviam mensagens</span>
                    <ui-toggle
                      label="Só administradores enviam mensagens"
                      [hideLabel]="true"
                      [(checked)]="soAdministradores"
                    />
                  </div>
                  @if (erro()) {
                    <p class="erro" role="alert">{{ erro() }}</p>
                  }
                  <ui-button
                    class="criar"
                    variant="accent"
                    [loading]="store.processando()"
                    (click)="criar()"
                  >
                    Criar grupo
                  </ui-button>
                </div>
              </section>
            }
            <section class="cartao">
              <h2 class="titulo">Boas práticas</h2>
              <p class="boas-praticas">
                O aluno recebe um convite e entra por escolha própria. Evite mensagens fora do
                horário e em excesso para não perder contatos. Mensagens em massa a alunos que não
                aceitaram receber podem bloquear o número da academia.
              </p>
            </section>
          </div>
        </div>
      }
    }

    <ui-modal
      [open]="grupoDoAviso() !== null && !agendando()"
      heading="Enviar aviso"
      (openChange)="fecharAviso($event)"
    >
      <div class="rotulado" appKeyboardSafe>
        <label for="aviso-texto">Aviso para {{ grupoDoAviso()?.nome }}</label>
        <textarea
          id="aviso-texto"
          class="campo"
          maxlength="1000"
          [value]="aviso()"
          (input)="aviso.set(valor($event))"
        ></textarea>
      </div>
      @if (erroDoAviso()) {
        <p class="erro" role="alert">{{ erroDoAviso() }}</p>
      }
      <ui-button footer variant="accent" [loading]="store.processando()" (click)="avisar()">
        Enviar agora
      </ui-button>
      <ui-button footer variant="outline" (click)="pedirAgendamento()">Agendar</ui-button>
    </ui-modal>

    <ui-modal
      [open]="grupoDosMembros() !== null"
      heading="Membros"
      (openChange)="fecharMembros($event)"
    >
      <p class="subtitulo">{{ grupoDosMembros()?.nome }}</p>
      @if (podeEditar && grupoDosMembros()?.tipo !== 'equipe') {
        <div class="rotulado" appKeyboardSafe>
          <label for="membro-busca">Convidar aluno</label>
          <input
            id="membro-busca"
            class="campo"
            type="search"
            inputmode="search"
            autocomplete="off"
            enterkeyhint="search"
            placeholder="Nome do aluno"
            [value]="busca()"
            (input)="buscar($event)"
          />
        </div>
        @for (aluno of store.encontrados(); track aluno.id) {
          <div class="membro">
            <span>{{ aluno.nome }}</span>
            <ui-button variant="outline" size="sm" (click)="convidar(aluno.id)">Convidar</ui-button>
          </div>
        }
      }
      @if (store.erroDosMembros()) {
        <p class="erro" role="alert">Não foi possível carregar os membros.</p>
      } @else if (store.membros(); as membros) {
        <ul class="membros">
          @for (membro of membros; track membro.id) {
            <li class="membro">
              <span>{{ membro.nome }}</span>
              <ui-badge [variant]="membro.situacao === 'membro' ? 'ok' : 'off'">
                {{ SITUACOES_DO_MEMBRO[membro.situacao] }}
              </ui-badge>
              @if (podeEditar && grupoDosMembros()?.tipo !== 'equipe') {
                @if (membro.situacao === 'convidado') {
                  <ui-button variant="outline" size="sm" (click)="confirmar(membro.id)">
                    Confirmar entrada
                  </ui-button>
                }
                @if (membro.situacao !== 'removido') {
                  <ui-button variant="danger" size="sm" (click)="remover(membro.id)">
                    Remover
                  </ui-button>
                }
              }
            </li>
          } @empty {
            <li class="membro">Ninguém no grupo ainda.</li>
          }
        </ul>
      } @else {
        <ui-skeleton height="120px" />
      }
      <ui-button footer variant="outline" (click)="grupoDosMembros.set(null)">Fechar</ui-button>
    </ui-modal>

    <app-janela-de-agendamento
      [aberta]="agendando()"
      (confirmou)="avisar($event)"
      (cancelou)="agendando.set(false)"
    />
    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class GruposPage {
  protected readonly store = inject(GruposStore);
  private readonly toast = inject(ToastService);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  protected readonly colunas = COLUNAS;
  protected readonly formas = FORMAS;
  protected readonly SITUACOES_DO_MEMBRO = {
    convidado: 'Convidado',
    membro: 'Membro',
    removido: 'Removido',
  } as const;
  protected readonly tutorial = TUTORIAL_GRUPOS;
  protected readonly tutorialAberto = signal(false);
  protected readonly podeCriar = this.permissoes.pode('marketing:criar');
  protected readonly podeEditar = this.permissoes.pode('marketing:editar');

  protected readonly nome = signal('');
  protected readonly forma = signal<Forma>('turma');
  /** `aula:<id>` ou `plano:<id>`. */
  protected readonly turma = signal('');
  protected readonly convidarNovos = signal(true);
  protected readonly soAdministradores = signal(true);
  protected readonly erro = signal<string | null>(null);

  protected readonly grupoDoAviso = signal<Grupo | null>(null);
  protected readonly aviso = signal('');
  protected readonly erroDoAviso = signal<string | null>(null);
  protected readonly agendando = signal(false);
  protected readonly grupoDosMembros = signal<Grupo | null>(null);
  protected readonly busca = signal('');

  protected readonly turmas = computed<SelectOption[]>(() => {
    const { aulas, planos } = this.store.opcoes();
    return [
      ...aulas.map(({ id, nome }) => ({ value: `aula:${id}`, label: nome })),
      ...planos.map(({ id, nome }) => ({ value: `plano:${id}`, label: `Plano ${nome}` })),
    ];
  });
  protected readonly linhas = computed(() =>
    this.store.grupos().map((grupo) => ({
      id: grupo.id,
      grupo,
      nome: grupo.nome,
      tipo: TIPO_DO_GRUPO[grupo.tipo],
      membros: grupo.membros,
      ultima: quandoFoi(grupo.ultimaMensagemEm),
      etiqueta: SITUACAO_DO_GRUPO[grupo.situacao],
    })),
  );

  constructor() {
    this.store.carregar();
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected limpar(): void {
    this.nome.set('');
    this.forma.set('turma');
    this.turma.set('');
    this.convidarNovos.set(true);
    this.soAdministradores.set(true);
    this.erro.set(null);
    document.getElementById('grupo-nome')?.focus();
  }

  protected escolherForma(forma: string): void {
    this.forma.set(forma as Forma);
  }

  protected criar(): void {
    const dados = this.dadosDoGrupo();
    if (!dados) {
      return;
    }
    this.store.criar(dados).subscribe({
      next: ({ inclusao }) => {
        this.limpar();
        this.toast.show({
          message: `Grupo criado. Convidados: ${inclusao.convidados}; sem aceite: ${inclusao.semConsentimento}.`,
          tone: 'success',
        });
      },
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível criar o grupo.')),
    });
  }

  protected abrirAviso(grupo: Grupo): void {
    this.aviso.set('');
    this.erroDoAviso.set(null);
    this.grupoDoAviso.set(grupo);
  }

  protected fecharAviso(aberto: boolean): void {
    if (!aberto && !this.agendando()) {
      this.grupoDoAviso.set(null);
    }
  }

  protected pedirAgendamento(): void {
    if (!this.aviso().trim()) {
      this.erroDoAviso.set('Escreva o aviso.');
      return;
    }
    this.agendando.set(true);
  }

  protected avisar(agendarPara?: string): void {
    this.agendando.set(false);
    const grupo = this.grupoDoAviso();
    if (!grupo) {
      return;
    }
    if (!this.aviso().trim()) {
      this.erroDoAviso.set('Escreva o aviso.');
      return;
    }
    this.store.avisar(grupo.id, this.aviso().trim(), agendarPara).subscribe({
      next: () => {
        this.grupoDoAviso.set(null);
        this.toast.show({
          message: agendarPara ? 'Aviso agendado.' : 'Aviso na fila de envio.',
          tone: 'success',
        });
      },
      error: (falha: unknown) =>
        this.erroDoAviso.set(mensagemDaApi(falha, 'Não foi possível enviar o aviso.')),
    });
  }

  protected abrirMembros(grupo: Grupo): void {
    this.grupoDosMembros.set(grupo);
    this.busca.set('');
    this.store.encontrados.set([]);
    this.store.carregarMembros(grupo.id);
  }

  protected buscar(evento: Event): void {
    this.busca.set(this.valor(evento));
    this.store.buscarAlunos(this.busca());
  }

  protected convidar(alunoId: string): void {
    const grupo = this.grupoDosMembros();
    if (!grupo) {
      return;
    }
    this.store.adicionarMembro(grupo.id, alunoId).subscribe({
      next: ({ convidados }) => {
        this.busca.set('');
        this.store.encontrados.set([]);
        this.toast.show(
          convidados > 0
            ? { message: 'Convite enviado.', tone: 'success' }
            : { message: 'Sem aceite de marketing ou sem vaga no grupo.', tone: 'info' },
        );
      },
      error: (falha: unknown) => this.avisarFalha(falha),
    });
  }

  protected fecharMembros(aberto: boolean): void {
    if (!aberto) {
      this.grupoDosMembros.set(null);
    }
  }

  protected confirmar(alunoId: string): void {
    const grupo = this.grupoDosMembros();
    if (grupo) {
      this.store.confirmarMembro(grupo.id, alunoId).subscribe({
        error: (falha: unknown) => this.avisarFalha(falha),
      });
    }
  }

  protected remover(alunoId: string): void {
    const grupo = this.grupoDosMembros();
    if (grupo) {
      this.store.removerMembro(grupo.id, alunoId).subscribe({
        error: (falha: unknown) => this.avisarFalha(falha),
      });
    }
  }

  private avisarFalha(falha: unknown): void {
    this.toast.show({ message: mensagemDaApi(falha), tone: 'error' });
  }

  /** O tipo sai da forma escolhida: aula, aviso geral (plano ou manual) ou equipe. */
  private dadosDoGrupo(): DadosDoGrupo | null {
    const nome = this.nome().trim();
    const forma = this.forma();
    const [origem, origemId] = this.turma().split(':');
    let erro: string | null = null;
    if (!nome) {
      erro = 'Informe o nome do grupo.';
    } else if (forma === 'turma' && !origemId) {
      erro = 'Escolha a aula ou o plano.';
    }
    this.erro.set(erro);
    if (erro) {
      return null;
    }
    const comum = { nome, soAdministradores: this.soAdministradores() };
    if (forma !== 'turma') {
      return {
        ...comum,
        tipo: forma === 'equipe' ? 'equipe' : 'aviso_geral',
        origem: 'manual',
        origemId: null,
        convidarNovos: false,
      };
    }
    return {
      ...comum,
      tipo: origem === 'aula' ? 'aula' : 'aviso_geral',
      origem: origem === 'aula' ? 'aula' : 'plano',
      origemId: origemId ?? null,
      convidarNovos: this.convidarNovos(),
    };
  }
}
