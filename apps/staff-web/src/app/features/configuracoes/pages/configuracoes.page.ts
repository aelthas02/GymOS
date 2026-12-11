import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FEATURE_FLAGS, PERMISSION_CHECKER } from '@gymos/shared-forms';
import { Icon, NoPermissionState, PageHeader, TutorialOverlay } from '@gymos/ui';
import { AuthStore } from '../../../core/sessao/auth.store';
import { AtalhoDeConfiguracao } from '../components/atalho-de-configuracao';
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
import { aplicarBusca } from '../utils/busca';
import { TUTORIAL_CONFIGURACOES } from '../utils/tutorial';

interface AtalhoDeModulo {
  readonly modulo: string;
  readonly titulo: string;
  readonly subtitulo: string;
  readonly link: string;
  readonly opcoes: readonly string[];
}

/** As configurações dos módulos extras moram na área de cada módulo; aqui ficam os atalhos. */
const ATALHOS_DOS_MODULOS: readonly AtalhoDeModulo[] = [
  {
    modulo: 'aulas',
    titulo: 'Aulas',
    subtitulo: 'Regras de reserva, presença e avisos das aulas',
    link: '/aulas/configuracoes',
    opcoes: ['Reservas', 'Cancelamento', 'Falta', 'Lista de espera', 'Avisos das aulas'],
  },
  {
    modulo: 'saude',
    titulo: 'Saúde',
    subtitulo: 'Avaliações, nutrição, personal e privacidade',
    link: '/saude/configuracoes',
    opcoes: ['Avaliação física', 'Nutrição', 'Personal', 'Quem vê os dados de saúde'],
  },
  {
    modulo: 'loja',
    titulo: 'Loja',
    subtitulo: 'Pagamentos, estoque, entrega e vitrine',
    link: '/loja/configuracoes',
    opcoes: ['Pagamentos da loja', 'Estoque', 'Entrega e retirada', 'Vitrine'],
  },
  {
    modulo: 'marketing',
    titulo: 'Marketing',
    subtitulo: 'Contas, identidade das artes e regras de envio',
    link: '/marketing/configuracoes',
    opcoes: ['Contas', 'Identidade das artes', 'Regras de envio'],
  },
];

/**
 * Configurações (`/configuracoes`, `Configuracoes.html`) em quatro grupos: Academia, Cobrança,
 * Módulos e Integrações, com a busca no topo filtrando cartões e opções pelo texto. Cada bloco é de
 * um domínio, carrega e salva sozinho, e só existe para quem tem `configuracoes.<bloco>:ver`: bloco
 * oculto não chama a API. Os módulos extras aparecem como atalhos para a configuração de cada um.
 */
@Component({
  selector: 'app-configuracoes-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeader,
    NoPermissionState,
    TutorialOverlay,
    Icon,
    AtalhoDeConfiguracao,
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
    /* A busca esconde cartões, opções e grupos sem resultado. */
    :host ::ng-deep [data-fora-da-busca] {
      display: none !important;
    }
    .acesso {
      padding: 8px 14px;
      border: 1px solid var(--border);
      border-radius: 20px;
      background: var(--surface);
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    .busca {
      position: sticky;
      top: 0;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
    }
    .busca:focus-within {
      border-color: var(--ink);
    }
    .busca input {
      flex: 1;
      min-width: 0;
      border: 0;
      background: transparent;
      color: var(--ink);
      font: inherit;
      font-size: 15px;
      outline: none;
    }
    .busca__limpar {
      padding: 4px 8px;
      border: 0;
      background: none;
      color: var(--muted);
      font: inherit;
      font-size: 13px;
      cursor: pointer;
    }
    .busca__limpar:focus-visible {
      outline: 2px solid var(--accent-text);
    }
    .grupo {
      display: flex;
      flex-direction: column;
      gap: var(--gap);
    }
    .grupo__titulo {
      margin: 8px 0 0;
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
      letter-spacing: 0.8px;
      text-transform: uppercase;
      color: var(--muted);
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
    .sem-resultado {
      margin: 0;
      padding: 24px;
      border: 1px dashed var(--border);
      border-radius: var(--radius-card);
      color: var(--muted);
      text-align: center;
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
      subtitle="Ajuste a academia, a cobrança, os módulos e as integrações."
      (helpClick)="tutorialAberto.set(true)"
    >
      @if (tipoDeAcesso()) {
        <span actions class="acesso">Seu acesso: {{ tipoDeAcesso() }}</span>
      }
    </ui-page-header>

    @if (nenhumBloco) {
      <ui-no-permission-state />
    } @else {
      <label class="busca">
        <ui-icon name="search" [size]="18" />
        <input
          type="search"
          placeholder="Buscar configuração (ex.: catraca, nota fiscal, cor)"
          aria-label="Buscar configuração"
          autocomplete="off"
          [value]="busca()"
          (input)="busca.set(valorDe($event))"
          (keydown.escape)="busca.set('')"
        />
        @if (busca()) {
          <button type="button" class="busca__limpar" (click)="busca.set('')">Limpar</button>
        }
      </label>
    }

    <div #raiz style="display: contents">
      @if (grupos.academia) {
        <section class="grupo" data-grupo aria-labelledby="grupo-academia">
          <h2 class="grupo__titulo" id="grupo-academia">Academia</h2>
          @if (visivel.identidade) {
            <app-bloco-identidade data-cartao data-tutorial="identidade" />
            <app-bloco-contatos data-cartao />
          }
          @if (visivel.senha) {
            <div class="colunas">
              <app-bloco-senha data-cartao data-tutorial="senha" />
            </div>
          }
          <!-- Fora das colunas: fora da academia demo o bloco fica vazio e não pode ocupar meia linha. -->
          @if (visivel.demo) {
            <app-bloco-demo data-cartao />
          }
        </section>
      }

      @if (grupos.cobranca) {
        <section class="grupo" data-grupo aria-labelledby="grupo-cobranca">
          <h2 class="grupo__titulo" id="grupo-cobranca">Cobrança</h2>
          @if (visivel.contratos) {
            <app-bloco-contratos data-cartao data-tutorial="contratos" />
          }
          @if (visivel.fiscal) {
            <app-bloco-fiscal data-cartao />
          }
        </section>
      }

      @if (grupos.modulos) {
        <section class="grupo" data-grupo aria-labelledby="grupo-modulos">
          <h2 class="grupo__titulo" id="grupo-modulos">Módulos</h2>
          @if (visivel.alertas) {
            <app-bloco-alertas data-cartao data-tutorial="alertas" />
          }
          @if (atalhos().length) {
            <div class="colunas">
              @for (atalho of atalhos(); track atalho.modulo) {
                <app-atalho-de-configuracao
                  data-cartao
                  [titulo]="atalho.titulo"
                  [subtitulo]="atalho.subtitulo"
                  [link]="atalho.link"
                  [opcoes]="atalho.opcoes"
                />
              }
            </div>
          }
        </section>
      }

      @if (grupos.integracoes) {
        <section class="grupo" data-grupo aria-labelledby="grupo-integracoes">
          <h2 class="grupo__titulo" id="grupo-integracoes">Integrações</h2>
          @if (visivel.catraca) {
            <app-bloco-catraca data-cartao data-tutorial="catraca" />
          }
          @if (visivel.redes) {
            <app-bloco-redes data-cartao data-tutorial="redes" />
          }
        </section>
      }
    </div>

    @if (semResultado()) {
      <p class="sem-resultado" role="status">
        Nenhuma configuração com “{{ busca() }}”. Tente outra palavra.
      </p>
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
  private readonly modulos = inject(FEATURE_FLAGS);
  private readonly trocaDeSenha = inject(TROCA_DE_SENHA);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('raiz');

  protected readonly tutorial = TUTORIAL_CONFIGURACOES;
  protected readonly tutorialAberto = signal(false);
  protected readonly tipoDeAcesso = computed(() => this.auth.perfil()?.tipoDeAcesso?.nome ?? null);
  protected readonly busca = signal('');
  protected readonly semResultado = signal(false);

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

  /** Módulo extra ativo na academia e com `modulo:ver` (as mesmas guardas das rotas). */
  protected readonly atalhos = computed(() =>
    ATALHOS_DOS_MODULOS.filter(
      ({ modulo }) => this.modulos.ativa(modulo) && this.permissoes.pode(`${modulo}:ver`),
    ),
  );

  protected readonly grupos = {
    academia: this.visivel.identidade || this.visivel.senha || this.visivel.demo,
    cobranca: this.visivel.contratos || this.visivel.fiscal,
    modulos: this.visivel.alertas || this.atalhos().length > 0,
    integracoes: this.visivel.catraca || this.visivel.redes,
  };
  protected readonly nenhumBloco = !Object.values(this.grupos).includes(true);

  constructor() {
    effect(() => this.filtrar(this.busca()));
    // Os blocos carregam sozinhos: quando o conteúdo de um chega, a busca vale para ele também.
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const raiz = this.raiz()?.nativeElement;
      if (!raiz || typeof MutationObserver === 'undefined') {
        return;
      }
      const observador = new MutationObserver(() => {
        if (this.busca()) {
          this.filtrar(this.busca());
        }
      });
      observador.observe(raiz, { childList: true, subtree: true });
      destroy.onDestroy(() => observador.disconnect());
    });
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  private filtrar(termo: string): void {
    const raiz = this.raiz()?.nativeElement;
    if (raiz) {
      this.semResultado.set(!aplicarBusca(raiz, termo));
    }
  }

  private pode(bloco: string): boolean {
    return this.permissoes.pode(`configuracoes.${bloco}:ver`);
  }
}
