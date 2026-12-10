import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import { NoPermissionState, PageHeader, TutorialOverlay } from '@gymos/ui';
import { AuthStore } from '../../../core/sessao/auth.store';
import { BlocoAlertas } from '../components/bloco-alertas';
import { BlocoCatraca } from '../components/bloco-catraca';
import { BlocoContatos } from '../components/bloco-contatos';
import { BlocoContratos } from '../components/bloco-contratos';
import { BlocoDemo } from '../components/bloco-demo';
import { BlocoFiscal } from '../components/bloco-fiscal';
import { BlocoIdentidade } from '../components/bloco-identidade';
import { BlocoRedes } from '../components/bloco-redes';
import { BlocoSenha } from '../components/bloco-senha';
import { TROCA_DE_SENHA } from '../data-access/troca-de-senha';
import { TUTORIAL_CONFIGURACOES } from '../utils/tutorial';

/**
 * Configurações (`/configuracoes`, `Configuracoes.html`). Cada bloco é de um domínio, carrega e salva
 * sozinho, e só existe para quem tem `configuracoes.<bloco>:ver`: bloco oculto não chama a API.
 */
@Component({
  selector: 'app-configuracoes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeader,
    NoPermissionState,
    TutorialOverlay,
    BlocoIdentidade,
    BlocoContatos,
    BlocoRedes,
    BlocoAlertas,
    BlocoFiscal,
    BlocoCatraca,
    BlocoContratos,
    BlocoSenha,
    BlocoDemo,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 24px;
      /* Com o teclado aberto, o último campo ainda consegue rolar até o centro. */
      padding-bottom: var(--teclado-altura, 0px);
    }
    .acesso {
      padding: 8px 14px;
      border: 1px solid var(--border);
      border-radius: 20px;
      background: var(--surface);
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .colunas {
      display: flex;
      flex-wrap: wrap;
      gap: var(--gap);
      align-items: stretch;
    }
    .colunas > * {
      flex: 1 1 280px;
      min-width: 0;
    }
    /* Fora do fluxo: fechado, o tutorial não cria um vão no fim da página. */
    ui-tutorial-overlay {
      position: absolute;
    }
    .rodape {
      margin: 0;
      color: var(--muted);
      font-size: 13px;
    }
  `,
  template: `
    <ui-page-header
      heading="Configurações"
      subtitle="Ajuste a identidade da academia, a catraca, sua senha e o financeiro."
      (helpClick)="tutorialAberto.set(true)"
    >
      @if (tipoDeAcesso()) {
        <span actions class="acesso">Seu acesso: {{ tipoDeAcesso() }}</span>
      }
    </ui-page-header>

    @if (nenhumBloco) {
      <ui-no-permission-state />
    }
    @if (visivel.identidade) {
      <app-bloco-identidade data-tutorial="identidade" />
      <app-bloco-contatos />
    }
    @if (visivel.redes) {
      <app-bloco-redes data-tutorial="redes" />
    }
    @if (visivel.alertas) {
      <app-bloco-alertas data-tutorial="alertas" />
    }
    @if (visivel.fiscal) {
      <app-bloco-fiscal />
    }
    @if (visivel.demo) {
      <app-bloco-demo />
    }
    @if (visivel.catraca || visivel.contratos || visivel.senha) {
      <div class="colunas">
        @if (visivel.catraca) {
          <app-bloco-catraca data-tutorial="catraca" />
        }
        @if (visivel.contratos) {
          <app-bloco-contratos data-tutorial="contratos" />
        }
        @if (visivel.senha) {
          <app-bloco-senha data-tutorial="senha" />
        }
      </div>
    }

    <p class="rodape">
      Algumas opções só aparecem para quem tem permissão. Quem define isso é o módulo Permissões.
    </p>

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class ConfiguracoesPage {
  private readonly auth = inject(AuthStore);
  private readonly permissoes = inject(PERMISSION_CHECKER);
  private readonly trocaDeSenha = inject(TROCA_DE_SENHA);

  protected readonly tutorial = TUTORIAL_CONFIGURACOES;
  protected readonly tutorialAberto = signal(false);
  protected readonly tipoDeAcesso = computed(() => this.auth.perfil()?.tipoDeAcesso?.nome ?? null);

  protected readonly visivel = {
    identidade: this.pode('identidade'),
    redes: this.pode('redes-sociais'),
    alertas: this.pode('alertas'),
    fiscal: this.pode('fiscal'),
    catraca: this.pode('catraca'),
    contratos: this.pode('contratos'),
    // A própria senha não depende de permissão (E3).
    senha: this.trocaDeSenha !== null,
    demo: this.pode('demo'),
  };
  protected readonly nenhumBloco = !Object.values(this.visivel).includes(true);

  private pode(bloco: string): boolean {
    return this.permissoes.pode(`configuracoes.${bloco}:ver`);
  }
}
