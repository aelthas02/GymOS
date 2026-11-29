import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Permission, PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Button,
  Chips,
  EmptyState,
  ErrorState,
  Modal,
  NoPermissionState,
  PageHeader,
  Skeleton,
  ToastService,
  TutorialOverlay,
} from '@gymos/ui';
import { ListaDaEquipe } from '../components/lista-da-equipe';
import { PainelDoFuncionario } from '../components/painel-do-funcionario';
import { EquipeStore } from '../data-access/equipe.store';
import type { DadosDoFuncionario, FiltroDaEquipe, Funcionario } from '../models/equipe';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { opcoesDosChips } from '../utils/apresentacao';
import { TUTORIAL_EQUIPE } from '../utils/tutorial';

interface Exclusao {
  readonly funcionario: Funcionario;
  /** `excluir` apaga; `inativar` é o caminho de quem tem vínculos (alunos, aulas). */
  readonly modo: 'excluir' | 'inativar';
}

/** Equipe da academia (`/equipe`, `Equipe.html`). */
@Component({
  selector: 'app-equipe-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EquipeStore],
  imports: [
    PageHeader,
    Button,
    Chips,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    Modal,
    TutorialOverlay,
    Permission,
    ListaDaEquipe,
    PainelDoFuncionario,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
    ui-modal,
    ui-tutorial-overlay {
      display: contents;
    }
    .equipe__busca {
      display: flex;
      align-items: center;
      min-width: 220px;
      height: 44px;
      padding: 0 14px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      /* Como no protótipo: a largura mínima e a altura valem só para o conteúdo. */
      box-sizing: content-box;
    }
    .equipe__busca:focus-within {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .equipe__busca input {
      width: 100%;
      min-width: 0;
      padding: 0;
      border: 0;
      outline: none;
      background: none;
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    .equipe__busca input::placeholder {
      color: var(--muted);
      opacity: 1;
    }
    .equipe__corpo {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      align-items: flex-start;
    }
    .equipe__lista {
      flex: 1.7 1 560px;
      min-width: 0;
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    .equipe__chips {
      padding: 14px 16px;
    }
    app-painel-do-funcionario {
      flex: 1 1 320px;
      min-width: 0;
    }
    .equipe__cartao {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 16px;
    }
    .equipe__texto {
      margin: 0;
      font-size: 14px;
      line-height: 1.5;
    }
    /* Chips menores que o padrão (o protótipo usa 7 px de altura interna). */
    :host ::ng-deep .equipe__chips .ui-chip {
      min-height: 0;
      padding: 7px 14px;
    }
    :host ::ng-deep .equipe__chips .ui-chip--on {
      border-width: 0;
    }
  `,
  template: `
    <ui-page-header
      data-tutorial="cabecalho"
      heading="Equipe"
      subtitle="Cadastre professores, recepção, nutricionistas, limpeza, manutenção e outros."
      (helpClick)="tutorialAberto.set(true)"
    >
      <label actions class="equipe__busca">
        <input
          type="search"
          placeholder="Pesquisar funcionário"
          aria-label="Pesquisar funcionário"
          autocomplete="off"
          enterkeyhint="search"
          [value]="store.busca()"
          (input)="buscar($event)"
        />
      </label>
      <ui-button *appPermission="'equipe:criar'" actions size="lg" (click)="novo()">
        Cadastrar funcionário
      </ui-button>
    </ui-page-header>

    @switch (store.estado()) {
      @case ('carregando') {
        <div class="equipe__corpo" aria-busy="true">
          <div class="equipe__lista equipe__cartao">
            @for (linha of linhasDeEspera; track linha) {
              <ui-skeleton height="44px" />
            }
          </div>
        </div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar a equipe"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="equipe__corpo">
          <div class="equipe__lista" data-tutorial="lista">
            <div class="equipe__chips">
              <ui-chips
                label="Filtrar por cargo"
                [multiple]="false"
                [options]="chips()"
                [values]="[store.filtro()]"
                (valuesChange)="filtrar($event)"
              />
            </div>
            @if (store.semFuncionarios()) {
              <div class="equipe__cartao">
                <ui-empty-state
                  heading="Nenhum funcionário cadastrado ainda"
                  description="Cadastre o primeiro pelo painel ao lado."
                  [icon]="true"
                >
                  <ui-button *appPermission="'equipe:criar'" actions (click)="novo()">
                    Cadastrar funcionário
                  </ui-button>
                </ui-empty-state>
              </div>
            } @else if (store.semResultado()) {
              <div class="equipe__cartao">
                <ui-empty-state
                  heading="Nenhum funcionário encontrado"
                  description="Confira a grafia ou limpe os filtros."
                >
                  <ui-button actions variant="outline" (click)="limparFiltros()">
                    Limpar filtros
                  </ui-button>
                </ui-empty-state>
              </div>
            } @else {
              <app-lista-da-equipe
                [funcionarios]="store.funcionarios()"
                [total]="store.pagina()?.total ?? 0"
                [pagina]="store.numeroDaPagina()"
                [porPagina]="store.pagina()?.limite ?? 20"
                (editar)="editar($event)"
                (excluir)="pedirExclusao($event)"
                (paginaMudou)="store.irParaPagina($event)"
              />
            }
          </div>
          @if (podeGravar()) {
            <app-painel-do-funcionario
              [funcionario]="emEdicao()"
              [reinicio]="reinicio()"
              [tipos]="store.tipos()"
              [erroAoSalvar]="store.erroAoSalvar()"
              [salvando]="store.salvando()"
              (salvar)="salvar($event)"
              (cancelar)="novo()"
            />
          }
        </div>
      }
    }

    <ui-modal
      [open]="exclusao() !== null"
      [heading]="tituloDaExclusao()"
      (openChange)="aoMudarModal($event)"
    >
      <p class="equipe__texto">{{ textoDaExclusao() }}</p>
      @if (podeInativar()) {
        <ui-button footer [loading]="store.processando()" (click)="inativar()">
          Inativar funcionário
        </ui-button>
      }
      @if (exclusao()?.modo === 'excluir') {
        <ui-button footer variant="danger" [loading]="store.processando()" (click)="excluir()">
          Excluir funcionário
        </ui-button>
      }
      <ui-button footer variant="outline" (click)="exclusao.set(null)">Cancelar</ui-button>
    </ui-modal>

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class EquipePage {
  protected readonly store = inject(EquipeStore);
  private readonly permissoes = inject(PERMISSION_CHECKER);
  private readonly toast = inject(ToastService);

  protected readonly tutorial = TUTORIAL_EQUIPE;
  protected readonly tutorialAberto = signal(false);
  protected readonly linhasDeEspera = [1, 2, 3, 4, 5, 6];

  protected readonly emEdicao = signal<Funcionario | null>(null);
  protected readonly reinicio = signal(0);
  protected readonly exclusao = signal<Exclusao | null>(null);

  protected readonly chips = computed(() => opcoesDosChips(this.store.contadores()));
  protected readonly podeGravar = computed(
    () => this.permissoes.pode('equipe:criar') || this.permissoes.pode('equipe:editar'),
  );
  protected readonly podeInativar = computed(() => {
    const exclusao = this.exclusao();
    return (
      exclusao?.modo === 'inativar' &&
      exclusao.funcionario.ativo &&
      this.permissoes.pode('equipe:editar')
    );
  });
  protected readonly tituloDaExclusao = computed(() =>
    this.exclusao()?.modo === 'inativar' ? 'Este funcionário tem vínculos' : 'Excluir funcionário',
  );
  protected readonly textoDaExclusao = computed(() => {
    const exclusao = this.exclusao();
    if (!exclusao) {
      return '';
    }
    const { nome, ativo } = exclusao.funcionario;
    if (exclusao.modo === 'excluir') {
      return `Excluir ${nome}? Essa ação não pode ser desfeita.`;
    }
    return ativo
      ? `${nome} tem alunos ou aulas vinculados e não pode ser excluído. Inative o cadastro para tirar a pessoa das escolhas; o histórico fica.`
      : `${nome} tem alunos ou aulas vinculados e não pode ser excluído.`;
  });

  constructor() {
    this.store.carregar();
  }

  protected buscar(evento: Event): void {
    this.store.buscar((evento.target as HTMLInputElement).value);
  }

  protected filtrar(valores: readonly string[]): void {
    const [filtro] = valores;
    if (filtro) {
      this.store.filtrar(filtro as FiltroDaEquipe);
    }
  }

  protected limparFiltros(): void {
    this.store.buscar('');
    this.store.filtrar('todos');
  }

  protected novo(): void {
    this.emEdicao.set(null);
    this.reinicio.update((valor) => valor + 1);
    this.store.limparErro();
  }

  protected editar(funcionario: Funcionario): void {
    this.store.limparErro();
    this.emEdicao.set(funcionario);
  }

  protected salvar(dados: DadosDoFuncionario): void {
    const editando = this.emEdicao();
    this.store.salvar(dados, editando?.id ?? null).subscribe({
      next: (funcionario) => {
        this.toast.show({ message: 'Funcionário salvo.', tone: 'success' });
        if (editando) {
          this.emEdicao.set(funcionario);
        } else {
          this.novo();
        }
      },
      // O motivo já está no painel (`erroAoSalvar`).
      error: () => undefined,
    });
  }

  protected pedirExclusao(funcionario: Funcionario): void {
    this.exclusao.set({ funcionario, modo: 'excluir' });
  }

  protected aoMudarModal(aberto: boolean): void {
    if (!aberto) {
      this.exclusao.set(null);
    }
  }

  protected excluir(): void {
    const funcionario = this.exclusao()?.funcionario;
    if (!funcionario || this.store.processando()) {
      return;
    }
    this.store.excluir(funcionario).subscribe({
      next: () => {
        this.exclusao.set(null);
        this.toast.show({ message: 'Funcionário excluído.', tone: 'success' });
        if (this.emEdicao()?.id === funcionario.id) {
          this.novo();
        }
      },
      error: (falha: unknown) => {
        if (falha instanceof HttpErrorResponse && falha.status === 409) {
          // Tem alunos ou aulas vinculados: oferece inativar.
          this.exclusao.set({ funcionario, modo: 'inativar' });
          return;
        }
        this.exclusao.set(null);
        this.toast.show({
          message: mensagemDaApi(falha, 'Não foi possível excluir o funcionário.'),
          tone: 'error',
        });
      },
    });
  }

  protected inativar(): void {
    const funcionario = this.exclusao()?.funcionario;
    if (!funcionario || this.store.processando()) {
      return;
    }
    this.store.inativar(funcionario).subscribe({
      next: (inativo) => {
        this.exclusao.set(null);
        this.toast.show({ message: 'Funcionário inativado.', tone: 'success' });
        if (this.emEdicao()?.id === funcionario.id) {
          this.emEdicao.set(inativo);
        }
      },
      error: (falha: unknown) => {
        this.exclusao.set(null);
        this.toast.show({
          message: mensagemDaApi(falha, 'Não foi possível inativar o funcionário.'),
          tone: 'error',
        });
      },
    });
  }
}
