import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PERMISSION_CHECKER, Permission } from '@gymos/shared-forms';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  NoPermissionState,
  PageHeader,
  Skeleton,
  TutorialOverlay,
} from '@gymos/ui';
import { type AlunoEncontrado, BuscaRapida } from '../../../core/componentes/busca-rapida';
import { FormularioDeCheckin } from '../components/formulario-de-checkin';
import { RecepcaoStore } from '../data-access/recepcao.store';
import { etiquetaDaChegada, prazoDaCobranca } from '../utils/apresentacao';
import { TUTORIAL_DA_RECEPCAO } from '../utils/tutorial';

/** Quantas cobranças cabem na tela; as demais ficam em Falar com aluno. */
const COBRANCAS_NA_TELA = 8;

/** Recepção (`/recepcao`, `Recepcao.html`). */
@Component({
  selector: 'app-recepcao-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [RecepcaoStore],
  imports: [
    PageHeader,
    RouterLink,
    Permission,
    BuscaRapida,
    FormularioDeCheckin,
    Badge,
    Button,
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
    .atalhos {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
    }
    .atalho {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: flex-start;
      min-height: 110px;
      padding: 20px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
      text-align: left;
      text-decoration: none;
      cursor: pointer;
    }
    .atalho b {
      font-size: 18px;
    }
    .atalho span {
      color: var(--muted);
      font-size: 13px;
    }
    .atalho--destaque {
      border: 0;
      background: var(--accent);
      color: var(--accent-contrast);
    }
    .atalho--destaque span {
      color: var(--accent-contrast);
    }
    .atalho:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .linha {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      align-items: flex-start;
    }
    section {
      flex: 1 1 320px;
      min-width: 0;
      padding: 20px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    h2 {
      margin: 0 0 12px;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 12px 0;
      border-top: 1px solid var(--divider);
      font-size: 14px;
    }
    .cobrancas li {
      padding: 10px 0;
    }
    li span > span {
      color: var(--muted);
    }
    .aviso {
      margin: 0 0 8px;
      color: var(--muted);
      font-size: 13px;
    }
    .todas {
      display: inline-block;
      margin-top: 8px;
      color: var(--accent-text);
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .espera {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
  `,
  template: `
    <ui-page-header
      heading="Recepção"
      subtitle="Check-in, cobranças e atendimento no balcão."
      (helpClick)="tutorialAberto.set(true)"
    />

    @if (podeBuscar) {
      <div data-tutorial="busca">
        <app-busca-rapida
          rotulo="Buscar aluno por nome, CPF ou telefone"
          [grande]="true"
          (escolhido)="abrirAluno($event)"
        />
      </div>
    }

    <div class="atalhos" data-tutorial="acoes">
      <button
        *appPermission="'acesso:criar'"
        type="button"
        class="atalho atalho--destaque"
        (click)="registrandoCheckin.set(true)"
      >
        <b>Registrar check-in</b>
        <span>Buscar aluno e liberar</span>
      </button>
      <a *appPermission="'alunos:criar'" class="atalho" routerLink="/alunos/novo">
        <b>Cadastrar aluno</b>
        <span>Novo ou aula experimental</span>
      </a>
      <a class="atalho" routerLink="/recepcao/falar">
        <b>Falar com aluno</b>
        <span>Cobrança e conversa pelo WhatsApp</span>
      </a>
    </div>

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
          heading="Não foi possível carregar a Recepção"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        <div class="linha">
          @if (store.podeVerAcessos) {
            <section data-tutorial="chegando">
              <h2>Chegando agora</h2>
              @if (store.semConexao()) {
                <p class="aviso" role="status">Sem conexão em tempo real. Tentando reconectar…</p>
              }
              @if (chegadas().length === 0) {
                <ui-empty-state
                  heading="Ninguém chegou ainda hoje"
                  description="As próximas entradas aparecem aqui sozinhas."
                />
              } @else {
                <ul aria-live="polite">
                  @for (chegada of chegadas(); track chegada.id) {
                    <li>
                      <span>
                        <b>{{ chegada.nome }}</b>&ngsp;<span>{{ chegada.plano }}</span>
                      </span>
                      <ui-badge [variant]="chegada.tom">{{ chegada.etiqueta }}</ui-badge>
                    </li>
                  }
                </ul>
              }
            </section>
          }
          <section class="cobrancas" data-tutorial="cobrancas">
            <h2>Cobranças de hoje</h2>
            @if (cobrancas().length === 0) {
              <ui-empty-state
                heading="Nenhuma cobrança hoje"
                description="Atrasos e vencimentos próximos aparecem aqui."
              />
            } @else {
              <ul>
                @for (cobranca of cobrancas(); track cobranca.alunoId) {
                  <li>
                    <span>
                      <b>{{ cobranca.nome }}</b>&ngsp;<span>{{ cobranca.prazo }}</span>
                    </span>
                    <ui-button variant="outline" size="sm" (click)="falarCom(cobranca.alunoId)">
                      Falar com aluno
                    </ui-button>
                  </li>
                }
              </ul>
              @if (totalDeCobrancas() > cobrancas().length) {
                <a class="todas" routerLink="/recepcao/falar">
                  Ver todas as {{ totalDeCobrancas() }}
                </a>
              }
            }
          </section>
        </div>
      }
    }

    <ui-modal heading="Registrar check-in" [(open)]="registrandoCheckin">
      @if (registrandoCheckin()) {
        <app-formulario-de-checkin
          (registrado)="store.atualizarAcessos()"
          (concluido)="registrandoCheckin.set(false)"
        />
      }
    </ui-modal>

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class RecepcaoPage {
  protected readonly store = inject(RecepcaoStore);
  private readonly router = inject(Router);

  protected readonly podeBuscar = inject(PERMISSION_CHECKER).pode('alunos:ver');
  protected readonly tutorial = TUTORIAL_DA_RECEPCAO;
  protected readonly tutorialAberto = signal(false);
  protected readonly registrandoCheckin = signal(false);
  protected readonly linhasDeEspera = [1, 2, 3, 4];

  protected readonly chegadas = computed(() =>
    this.store.chegadas().map((acesso) => {
      const { texto, tom } = etiquetaDaChegada(acesso);
      return {
        id: acesso.acessoId,
        nome: acesso.nome ?? 'Não identificado',
        plano: acesso.planoNome ?? '',
        etiqueta: texto,
        tom,
      };
    }),
  );

  protected readonly totalDeCobrancas = computed(() => this.store.cobrancas().length);

  protected readonly cobrancas = computed(() =>
    this.store
      .cobrancas()
      .slice(0, COBRANCAS_NA_TELA)
      .map((cobranca) => ({
        alunoId: cobranca.alunoId,
        nome: cobranca.nome,
        prazo: prazoDaCobranca(cobranca),
      })),
  );

  constructor() {
    this.store.carregar();
  }

  protected falarCom(alunoId: string): void {
    void this.router.navigate(['/recepcao', 'falar'], { queryParams: { aluno: alunoId } });
  }

  protected abrirAluno(aluno: AlunoEncontrado): void {
    void this.router.navigate(['/alunos', aluno.id, 'acompanhamento']);
  }
}
