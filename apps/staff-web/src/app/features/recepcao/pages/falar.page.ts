import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  EmptyState,
  ErrorState,
  Modal,
  NoPermissionState,
  PageHeader,
  Skeleton,
  TutorialOverlay,
} from '@gymos/ui';
import { map } from 'rxjs';
import { ConversaDoAluno } from '../components/conversa-do-aluno';
import { FormularioDeNovaData } from '../components/formulario-de-nova-data';
import { FormularioDePagamento } from '../components/formulario-de-pagamento';
import { ListaDeConversas } from '../components/lista-de-conversas';
import { ResumoDoAluno } from '../components/resumo-do-aluno';
import { FalarStore } from '../data-access/falar.store';
import { TUTORIAL_DE_FALAR } from '../utils/tutorial';

/** Falar com aluno (`/recepcao/falar?aluno=<id>`, `RecepcaoFalar.html`). */
@Component({
  selector: 'app-falar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [FalarStore],
  imports: [
    PageHeader,
    ListaDeConversas,
    ConversaDoAluno,
    ResumoDoAluno,
    FormularioDeNovaData,
    FormularioDePagamento,
    Modal,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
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
    /* A trilha de RecepcaoFalar.html: toda em cinza e com mais folga até o título. */
    :host ::ng-deep ui-page-header .ui-page-header {
      gap: 22px;
    }
    :host ::ng-deep ui-page-header .ui-page-header ol {
      gap: 0.28em;
    }
    :host ::ng-deep ui-page-header .ui-page-header ol a {
      text-decoration: none;
    }
    :host ::ng-deep ui-page-header .ui-page-header ol [aria-current='page'] {
      color: var(--muted);
      font-weight: var(--font-weight-regular);
    }
    .colunas {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      align-items: flex-start;
    }
    app-lista-de-conversas {
      flex: 0 0 290px;
      min-width: 0;
    }
    .conversa {
      flex: 1 1 380px;
      min-width: 0;
    }
    app-resumo-do-aluno {
      flex: 0 0 250px;
      min-width: 0;
    }
    .nota {
      margin: 0;
      color: var(--muted);
      font-size: 12px;
    }
    .espera {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
  `,
  template: `
    <ui-page-header
      heading="Falar com aluno"
      subtitle="Cobranças, lembretes e conversas pelo WhatsApp, num só lugar."
      breadcrumbSeparator="›"
      [breadcrumb]="trilha"
      (helpClick)="tutorialAberto.set(true)"
    />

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
          heading="Não foi possível carregar as conversas"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="colunas">
          <app-lista-de-conversas
            data-tutorial="conversas"
            [conversas]="store.conversas()"
            [contadores]="store.contadores()"
            [filtro]="store.filtro()"
            [selecionado]="store.selecionado()"
            [busca]="store.busca()"
            [temMais]="store.proximoCursor() !== null"
            (buscar)="store.buscar($event)"
            (filtrar)="store.filtrar($event)"
            (escolher)="abrir($event)"
            (mostrarMais)="store.mostrarMais()"
          />
          @if (store.conversa(); as conversa) {
            <app-conversa-do-aluno
              class="conversa"
              data-tutorial="conversa"
              [conversa]="conversa"
              (combinarNovaData)="editandoData.set(true)"
            />
            <app-resumo-do-aluno
              data-tutorial="resumo"
              [conversa]="conversa"
              (registrarPagamento)="pagando.set(true)"
              (abrirFicha)="abrirFicha(conversa.aluno.id)"
            />
          } @else {
            <div class="conversa">
              @switch (store.estadoDaConversa()) {
                @case ('carregando') {
                  <ui-skeleton height="360px" />
                }
                @case ('erro') {
                  <ui-error-state
                    heading="Não foi possível abrir a conversa"
                    description="Confira a conexão e tente de novo."
                    (retry)="store.selecionar(store.selecionado()!)"
                  />
                }
                @default {
                  <ui-empty-state
                    heading="Nenhuma conversa aberta"
                    description="Escolha um aluno na lista ou busque pelo nome."
                  />
                }
              }
            </div>
          }
        </div>
        <p class="nota">
          {{
            store.semConexao()
              ? 'Sem conexão em tempo real. Tentando reconectar…'
              : 'Mensagens de WhatsApp seguem as regras e custos da Meta.'
          }}
        </p>
      }
    }

    @if (store.conversa(); as conversa) {
      <ui-modal heading="Combinar nova data" [(open)]="editandoData">
        @if (editandoData() && conversa.parcela) {
          <app-formulario-de-nova-data
            [parcelaId]="conversa.parcela.id"
            (concluido)="editandoData.set(false)"
          />
        }
      </ui-modal>
      <ui-modal heading="Registrar pagamento no balcão" [(open)]="pagando">
        @if (pagando() && conversa.parcela) {
          <app-formulario-de-pagamento
            [alunoId]="conversa.aluno.id"
            [parcelaId]="conversa.parcela.id"
            [saldoCentavos]="conversa.parcela.saldoCentavos"
            (concluido)="pagando.set(false)"
          />
        }
      </ui-modal>
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class FalarPage {
  protected readonly store = inject(FalarStore);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);

  protected readonly trilha = [
    { label: 'Recepção', link: '/recepcao' },
    { label: 'Falar com aluno' },
  ];
  protected readonly tutorial = TUTORIAL_DE_FALAR;
  protected readonly tutorialAberto = signal(false);
  protected readonly editandoData = signal(false);
  protected readonly pagando = signal(false);
  protected readonly linhasDeEspera = [1, 2, 3, 4, 5];

  private readonly alunoDaUrl = toSignal(
    this.rota.queryParamMap.pipe(map((parametros) => parametros.get('aluno'))),
    { initialValue: this.rota.snapshot.queryParamMap.get('aluno') },
  );

  constructor() {
    this.store.carregar(this.alunoDaUrl());
    // Voltar e avançar no navegador (ou um link novo) trocam a conversa.
    effect(() => {
      const alunoId = this.alunoDaUrl();
      untracked(() => {
        if (alunoId && alunoId !== this.store.selecionado()) {
          this.store.selecionar(alunoId);
        }
      });
    });
  }

  protected abrir(alunoId: string): void {
    this.store.selecionar(alunoId);
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: { aluno: alunoId },
      replaceUrl: true,
    });
  }

  protected abrirFicha(alunoId: string): void {
    void this.router.navigate(['/alunos', alunoId, 'acompanhamento']);
  }
}
