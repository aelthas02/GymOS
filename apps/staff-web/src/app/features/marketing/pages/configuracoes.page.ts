import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KeyboardSafe, PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Badge,
  Button,
  ErrorState,
  NoPermissionState,
  PageHeader,
  Select,
  type SelectOption,
  Skeleton,
  ToastService,
  Toggle,
  TutorialOverlay,
} from '@gymos/ui';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import { AbasDoMarketing } from '../components/abas-do-marketing';
import { ConfiguracoesDoMarketingStore } from '../data-access/marketing.store';
import type { Configuracao, Identidade, Regras } from '../models/marketing';
import { ESTADO_DA_CONEXAO, janelaEmTexto, lerJanela } from '../utils/apresentacao';
import { ESTILOS_DO_MARKETING } from '../utils/estilos';
import { TUTORIAL_CONFIGURACOES } from '../utils/tutorial';

const FONTES: readonly SelectOption[] = [
  { value: 'inter_bold', label: 'Inter Bold' },
  { value: 'inter_semibold', label: 'Inter Semibold' },
  { value: 'inter_regular', label: 'Inter Regular' },
];

type ChaveDeTexto = 'hashtags' | 'assinatura';

/** Configurações do marketing (`/marketing/configuracoes`, `MktConfig.html`). */
@Component({
  selector: 'app-configuracoes-do-marketing-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfiguracoesDoMarketingStore],
  imports: [
    RouterLink,
    KeyboardSafe,
    PageHeader,
    Button,
    Badge,
    Select,
    Toggle,
    Skeleton,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDoMarketing,
  ],
  styles: [
    ESTILOS_DO_MARKETING,
    `
      .coluna {
        flex: 1 1 420px;
      }
      .linha {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        padding: 13px 0;
        border-top: 1px solid var(--divider);
      }
      .linha__titulo {
        font-size: 14px;
        font-weight: var(--font-weight-semibold);
      }
      .linha__descricao {
        margin-top: 2px;
        color: var(--muted);
        font-size: 12px;
        line-height: 1.4;
      }
      .linha .campo {
        flex: none;
        height: 40px;
        font-weight: var(--font-weight-semibold);
        text-align: center;
      }
      .unidade {
        display: flex;
        flex: none;
        align-items: center;
        gap: 6px;
        color: var(--muted);
        font-size: 13px;
      }
      :host ::ng-deep .linha ui-select {
        flex: none;
        width: 152px;
      }
      :host ::ng-deep .linha ui-select select {
        height: 40px;
      }
    `,
  ],
  template: `
    <ui-page-header
      heading="Marketing"
      subtitle="Contas, identidade das artes e regras de envio."
      (helpClick)="tutorialAberto.set(true)"
    >
      @if (podeSalvar()) {
        <ui-button actions variant="outline" size="lg" (click)="descartar()">Descartar</ui-button>
      }
      @if (podeSalvar()) {
        <ui-button actions size="lg" [loading]="store.processando()" (click)="salvar()">
          Salvar alterações
        </ui-button>
      }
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
          heading="Não foi possível carregar as configurações"
          description="Confira a conexão e tente de novo."
          (retry)="carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (rascunho(); as config) {
          @if (erro()) {
            <p class="erro" role="alert">{{ erro() }}</p>
          }
          <div class="colunas" appKeyboardSafe>
            <div class="coluna">
              <section class="cartao" data-tutorial="contas">
                <h2 class="titulo titulo--com-subtitulo">Contas conectadas</h2>
                <p class="subtitulo">
                  As contas são conectadas em
                  <a routerLink="/configuracoes" fragment="redes">Configurações do sistema</a>
                </p>
                @for (conta of contas(); track conta.canal) {
                  <div class="linha">
                    <div>
                      <div class="linha__titulo">{{ conta.nome }}</div>
                      <div class="linha__descricao">{{ conta.descricao }}</div>
                    </div>
                    <ui-badge [variant]="conta.etiqueta.tom">{{ conta.etiqueta.texto }}</ui-badge>
                  </div>
                }
              </section>

              <section class="cartao" data-tutorial="identidade">
                <h2 class="titulo titulo--com-subtitulo">Identidade das artes</h2>
                <p class="subtitulo">Aplicada a todos os modelos</p>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Usar logo da academia</div>
                    <div class="linha__descricao">Canto inferior da arte</div>
                  </div>
                  <ui-toggle
                    label="Usar logo da academia"
                    [hideLabel]="true"
                    [disabled]="!podeSalvar()"
                    [checked]="config.identidade.usarLogo"
                    (checkedChange)="identidade({ usarLogo: $event })"
                  />
                </div>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Usar cores do app</div>
                    <div class="linha__descricao">Cor principal definida em Configurações</div>
                  </div>
                  <ui-toggle
                    label="Usar cores do app"
                    [hideLabel]="true"
                    [disabled]="!podeSalvar()"
                    [checked]="config.identidade.usarCores"
                    (checkedChange)="identidade({ usarCores: $event })"
                  />
                </div>
                <div class="linha">
                  <div class="linha__titulo">Fonte dos títulos</div>
                  <ui-select
                    ariaLabel="Fonte dos títulos"
                    [options]="fontes"
                    [disabled]="!podeSalvar()"
                    [value]="config.identidade.fonteDosTitulos"
                    (valueChange)="definirFonte($event)"
                  />
                </div>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Rodapé padrão</div>
                    <div class="linha__descricao">Aparece em todas as artes</div>
                  </div>
                  <input
                    class="campo"
                    style="width: 142px"
                    aria-label="Rodapé padrão"
                    autocomplete="off"
                    enterkeyhint="next"
                    maxlength="40"
                    [readOnly]="!podeSalvar()"
                    [value]="config.identidade.rodape"
                    (input)="identidade({ rodape: valor($event) })"
                  />
                </div>
              </section>
            </div>

            <div class="coluna">
              <section class="cartao" data-tutorial="regras">
                <h2 class="titulo titulo--com-subtitulo">Regras de envio de mensagens</h2>
                <p class="subtitulo">Protege o número da academia</p>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Horário permitido</div>
                    <div class="linha__descricao">Fora dele, a mensagem espera</div>
                  </div>
                  <input
                    class="campo"
                    style="width: 112px"
                    aria-label="Horário permitido"
                    autocomplete="off"
                    enterkeyhint="next"
                    [readOnly]="!podeSalvar()"
                    [value]="janela()"
                    (input)="janela.set(valor($event))"
                  />
                </div>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Limite por aluno</div>
                    <div class="linha__descricao">Mensagens em massa por semana</div>
                  </div>
                  <span class="unidade">
                    <input
                      class="campo"
                      style="width: 72px"
                      type="number"
                      inputmode="numeric"
                      aria-label="Limite por aluno"
                      autocomplete="off"
                      enterkeyhint="next"
                      min="1"
                      max="7"
                      [readOnly]="!podeSalvar()"
                      [value]="config.regras.limitePorSemana"
                      (input)="regras({ limitePorSemana: inteiro($event) })"
                    />
                    por semana
                  </span>
                </div>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Enviar só a quem aceitou</div>
                    <div class="linha__descricao">Alunos sem consentimento ficam de fora</div>
                  </div>
                  <ui-toggle
                    label="Enviar só a quem aceitou"
                    [hideLabel]="true"
                    [disabled]="true"
                    [checked]="true"
                  />
                </div>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Incluir opção de sair</div>
                    <div class="linha__descricao">Texto "Responda SAIR" ao final</div>
                  </div>
                  <ui-toggle
                    label="Incluir opção de sair"
                    [hideLabel]="true"
                    [disabled]="!podeSalvar()"
                    [checked]="config.regras.incluirSair"
                    (checkedChange)="regras({ incluirSair: $event })"
                  />
                </div>
              </section>

              <section class="cartao" data-tutorial="aprovacao">
                <h2 class="titulo titulo--com-subtitulo">Aprovação e padrões</h2>
                <p class="subtitulo">Controle antes de publicar</p>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Publicações precisam de aprovação</div>
                    <div class="linha__descricao">Gerente aprova antes de sair</div>
                  </div>
                  <ui-toggle
                    label="Publicações precisam de aprovação"
                    [hideLabel]="true"
                    [disabled]="!podeSalvar()"
                    [checked]="config.regras.precisaAprovacao"
                    (checkedChange)="regras({ precisaAprovacao: $event })"
                  />
                </div>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Hashtags padrão</div>
                    <div class="linha__descricao">Adicionadas à legenda</div>
                  </div>
                  <input
                    class="campo"
                    style="width: 192px"
                    aria-label="Hashtags padrão"
                    autocomplete="off"
                    enterkeyhint="next"
                    maxlength="200"
                    [readOnly]="!podeSalvar()"
                    [value]="config.regras.hashtags"
                    (input)="texto('hashtags', $event)"
                  />
                </div>
                <div class="linha">
                  <div>
                    <div class="linha__titulo">Assinatura das mensagens</div>
                    <div class="linha__descricao">Final de cada mensagem</div>
                  </div>
                  <input
                    class="campo"
                    style="width: 132px"
                    aria-label="Assinatura das mensagens"
                    autocomplete="off"
                    enterkeyhint="done"
                    maxlength="80"
                    [readOnly]="!podeSalvar()"
                    [value]="config.regras.assinatura"
                    (input)="texto('assinatura', $event)"
                  />
                </div>
              </section>
            </div>
          </div>
        }
      }
    }

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class ConfiguracoesDoMarketingPage {
  protected readonly store = inject(ConfiguracoesDoMarketingStore);
  private readonly toast = inject(ToastService);
  private readonly podeEditar = inject(PERMISSION_CHECKER).pode('marketing:editar');

  protected readonly fontes = FONTES;
  protected readonly tutorial = TUTORIAL_CONFIGURACOES;
  protected readonly tutorialAberto = signal(false);
  protected readonly rascunho = signal<Configuracao | null>(null);
  protected readonly janela = signal('');
  protected readonly erro = signal<string | null>(null);

  protected readonly podeSalvar = computed(
    () => this.podeEditar && this.store.estado() === 'pronto',
  );
  protected readonly contas = computed(() =>
    this.store.canais().map((canal) => ({
      canal: canal.canal,
      nome: canal.canal === 'whatsapp' ? 'WhatsApp Business' : canal.nome,
      descricao: canal.contaNome ?? 'Nenhuma conta conectada',
      etiqueta: ESTADO_DA_CONEXAO[canal.estado],
    })),
  );

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.store.carregar((configuracao) => this.preencher(configuracao));
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected inteiro(evento: Event): number {
    return Number(this.valor(evento));
  }

  protected identidade(mudanca: Partial<Identidade>): void {
    this.rascunho.update(
      (atual) => atual && { ...atual, identidade: { ...atual.identidade, ...mudanca } },
    );
  }

  protected definirFonte(fonte: string): void {
    this.identidade({ fonteDosTitulos: fonte as Identidade['fonteDosTitulos'] });
  }

  protected regras(mudanca: Partial<Regras>): void {
    this.rascunho.update((atual) => atual && { ...atual, regras: { ...atual.regras, ...mudanca } });
  }

  protected texto(campo: ChaveDeTexto, evento: Event): void {
    this.regras({ [campo]: this.valor(evento) });
  }

  protected descartar(): void {
    const salva = this.store.salva();
    if (salva) {
      this.preencher(salva);
    }
  }

  protected salvar(): void {
    const rascunho = this.rascunho();
    if (!rascunho) {
      return;
    }
    const janela = lerJanela(this.janela());
    if (!janela) {
      this.erro.set('Informe o horário como "08h às 20h".');
      return;
    }
    this.erro.set(null);
    const dados: Configuracao = {
      identidade: rascunho.identidade,
      regras: { ...rascunho.regras, horarioInicio: janela.inicio, horarioFim: janela.fim },
    };
    this.store.salvar(dados).subscribe({
      next: (salva) => {
        this.preencher(salva);
        this.toast.show({ message: 'Configurações salvas.', tone: 'success' });
      },
      error: (falha: unknown) =>
        this.erro.set(mensagemDaApi(falha, 'Não foi possível salvar as configurações.')),
    });
  }

  private preencher({ regras, identidade }: Configuracao): void {
    this.rascunho.set({ regras: { ...regras }, identidade: { ...identidade } });
    this.janela.set(janelaEmTexto(regras.horarioInicio, regras.horarioFim));
    this.erro.set(null);
  }
}
