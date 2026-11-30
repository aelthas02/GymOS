import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { KeyboardSafe, PERMISSION_CHECKER } from '@gymos/shared-forms';
import {
  Button,
  Checkbox,
  ErrorState,
  Modal,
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
import { AbasDaSaude } from '../components/abas-da-saude';
import { BlocoDeNutricao, type CampoNumericoDaNutricao } from '../components/bloco-de-nutricao';
import { BlocoDoPersonal, type CampoDoPersonal } from '../components/bloco-do-personal';
import { ConfiguracaoDaSaudeStore } from '../data-access/saude.store';
import type { ConfiguracaoDaAgenda, ConfiguracaoDeNutricao } from '../models/nutricao';
import type { ConfiguracaoDePersonal } from '../models/personal';
import type { CampoDeMedida, ConfiguracaoDeAvaliacoes } from '../models/saude';
import { textoDeQuemVe, textoDosCampos } from '../utils/apresentacao';
import {
  ESTILOS_DA_CHAVE,
  ESTILOS_DA_SAUDE,
  ESTILOS_DAS_LINHAS,
  ESTILOS_DOS_CONTROLES,
} from '../utils/estilos';
import { TUTORIAL_CONFIGURACOES } from '../utils/tutorial';

type CampoDeDias = 'periodicidadeDias' | 'avisoAntesDias';

const DIAS: readonly { campo: CampoDeDias; titulo: string; descricao: string }[] = [
  {
    campo: 'periodicidadeDias',
    titulo: 'Refazer avaliação a cada',
    descricao: 'Depois disso o aluno aparece como "Refazer"',
  },
  { campo: 'avisoAntesDias', titulo: 'Avisar o aluno antes', descricao: 'No app e por mensagem' },
];

const OPCOES_DE_CAMPOS: readonly (readonly CampoDeMedida[])[] = [
  ['peso', 'altura'],
  ['peso', 'altura', 'gordura'],
  ['peso', 'altura', 'gordura', 'massaMagra'],
  ['peso', 'altura', 'gordura', 'massaMagra', 'cintura', 'quadril', 'braco'],
];

const TODOS_OS_CAMPOS = 7;

const nomeDaOpcao = (campos: readonly CampoDeMedida[]): string =>
  campos.length === TODOS_OS_CAMPOS ? 'Todas as medidas' : textoDosCampos(campos);

const mesmoConjunto = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every((item) => b.has(item));

/**
 * Configurações da Saúde (`/saude/configuracoes`, `SaudeConfig.html`): os blocos "Avaliações
 * físicas", "Privacidade" (T30a), "Nutrição" (T30b) e "Personal trainer" (T30c). "Descartar" volta
 * todos ao que está salvo.
 */
@Component({
  selector: 'app-configuracoes-da-saude-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfiguracaoDaSaudeStore],
  imports: [
    KeyboardSafe,
    PageHeader,
    Button,
    Checkbox,
    Modal,
    Select,
    Toggle,
    Skeleton,
    ErrorState,
    NoPermissionState,
    TutorialOverlay,
    AbasDaSaude,
    BlocoDeNutricao,
    BlocoDoPersonal,
  ],
  styles: [
    ESTILOS_DA_SAUDE,
    ESTILOS_DOS_CONTROLES,
    ESTILOS_DA_CHAVE,
    ESTILOS_DAS_LINHAS,
    `
      :host {
        /* Com o teclado aberto, o último campo ainda consegue rolar até o centro. */
        padding-bottom: var(--teclado-altura, 0px);
      }
      .colunas {
        display: flex;
        flex-wrap: wrap;
        gap: 20px;
        align-items: flex-start;
      }
      .coluna {
        display: flex;
        flex: 1 1 420px;
        flex-direction: column;
        gap: 20px;
        min-width: 0;
      }
      :host ::ng-deep .linha ui-select {
        flex: none;
        width: 190px;
      }
      :host ::ng-deep .linha ui-select select {
        height: 38px;
      }
      /* "Quem pode ver" de SaudeConfig.html: 200 px, com o texto quebrando em duas linhas. */
      .escolher--quem-ve {
        display: flex;
        width: 200px;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        text-align: left;
      }
      .tipos {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
    `,
  ],
  template: `
    <ui-page-header
      heading="Saúde"
      subtitle="Regras de avaliações, nutrição, personal e privacidade."
      (helpClick)="tutorialAberto.set(true)"
    >
      @if (podeSalvar()) {
        <ui-button actions variant="outline" size="lg" (click)="descartar()">Descartar</ui-button>
      }
      @if (podeSalvar()) {
        <ui-button
          actions
          variant="accent"
          size="lg"
          [loading]="store.salvando()"
          (click)="salvar()"
        >
          Salvar alterações
        </ui-button>
      }
    </ui-page-header>

    <app-abas-da-saude />

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true">
          <ui-skeleton height="480px" />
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
        @if (erro()) {
          <p class="erro" role="alert">{{ erro() }}</p>
        }
        <div class="colunas" appKeyboardSafe>
          <div class="coluna">
            <section class="cartao" data-tutorial="avaliacoes">
              <h2 class="titulo">Avaliações físicas</h2>
              <p class="subtitulo">Periodicidade e avisos</p>
              @for (linha of dias; track linha.campo) {
                <div class="linha">
                  <div class="linha__texto">
                    <div class="linha__titulo">{{ linha.titulo }}</div>
                    <div class="linha__descricao">{{ linha.descricao }}</div>
                  </div>
                  <span class="numero">
                    <input
                      class="campo"
                      inputmode="numeric"
                      autocomplete="off"
                      enterkeyhint="next"
                      maxlength="3"
                      [attr.aria-label]="linha.titulo + ' (dias)'"
                      [disabled]="!podeEditar"
                      [value]="textos()[linha.campo]"
                      (input)="digitar(linha.campo, $event)"
                    />
                    <span>dias</span>
                  </span>
                </div>
              }
              <div class="linha">
                <div class="linha__texto">
                  <div class="linha__titulo">Campos obrigatórios</div>
                  <div class="linha__descricao">Itens exigidos na avaliação</div>
                </div>
                <ui-select
                  ariaLabel="Campos obrigatórios"
                  [disabled]="!podeEditar"
                  [options]="opcoesDeCampos()"
                  [value]="camposEscolhidos()"
                  (valueChange)="definirCampos($event)"
                />
              </div>
            </section>

            <section class="cartao" data-tutorial="privacidade">
              <h2 class="titulo">Privacidade</h2>
              <p class="subtitulo">Dados de saúde são sensíveis</p>
              <div class="linha">
                <div class="linha__texto">
                  <div class="linha__titulo">Exigir autorização do aluno</div>
                  <div class="linha__descricao">Antes de registrar dados</div>
                </div>
                <!-- Obrigatória pela LGPD: a chave mostra a regra e não desliga. -->
                <ui-toggle
                  label="Exigir autorização do aluno (obrigatório pela LGPD)"
                  title="Obrigatório pela LGPD"
                  [hideLabel]="true"
                  [checked]="sempre()"
                  (checkedChange)="manterLigada()"
                />
              </div>
              <div class="linha">
                <div class="linha__texto">
                  <div class="linha__titulo">Quem pode ver</div>
                  <div class="linha__descricao">Em Permissões, por tipo de acesso</div>
                </div>
                <button
                  type="button"
                  class="escolher escolher--quem-ve"
                  (click)="escolhendo.set(true)"
                >
                  {{ quemVe() }} <span aria-hidden="true">▾</span>
                </button>
              </div>
              <div class="linha">
                <div class="linha__texto">
                  <div class="linha__titulo">Registrar todo acesso no log</div>
                  <div class="linha__descricao">Quem viu e quando</div>
                </div>
                <ui-toggle
                  label="Registrar todo acesso no log (obrigatório pela LGPD)"
                  title="Obrigatório pela LGPD"
                  [hideLabel]="true"
                  [checked]="sempre()"
                  (checkedChange)="manterLigada()"
                />
              </div>
              <div class="linha">
                <div class="linha__texto">
                  <div class="linha__titulo">Mostrar resultado no app</div>
                  <div class="linha__descricao">Padrão para novas avaliações</div>
                </div>
                <ui-toggle
                  label="Mostrar resultado no app"
                  [hideLabel]="true"
                  [disabled]="!podeEditar"
                  [checked]="rascunho()?.mostrarNoAppPorPadrao ?? true"
                  (checkedChange)="definir({ mostrarNoAppPorPadrao: $event })"
                />
              </div>
            </section>
          </div>

          <div class="coluna">
            <app-bloco-de-nutricao
              [configuracao]="nutricao()"
              [textos]="textosDaNutricao()"
              [desligado]="!podeEditar"
              (mudar)="definirNutricao($event)"
              (digitou)="digitarNaNutricao($event)"
            />
            <app-bloco-do-personal
              [textos]="textosDoPersonal()"
              [desligado]="!podeEditar"
              (digitou)="digitarNoPersonal($event)"
            />
          </div>
        </div>
      }
    }

    <ui-modal heading="Quem pode ver os dados de saúde" [(open)]="escolhendo">
      <p class="subtitulo">
        {{
          podeEscolherQuemVe
            ? 'O Administrador sempre vê. Salve as alterações para valer.'
            : 'Só quem altera Permissões muda quem vê. O Administrador sempre vê.'
        }}
      </p>
      <div class="tipos">
        @for (tipo of tipos(); track tipo.id) {
          <ui-checkbox
            [disabled]="!podeEscolherQuemVe"
            [checked]="tipo.marcado"
            (checkedChange)="marcar(tipo.id, $event)"
          >
            {{ tipo.nome }}
          </ui-checkbox>
        }
      </div>
      <ui-button footer variant="accent" (click)="escolhendo.set(false)">Pronto</ui-button>
    </ui-modal>

    <ui-tutorial-overlay [config]="tutorial" [(open)]="tutorialAberto" />
  `,
})
export class ConfiguracoesDaSaudePage {
  protected readonly store = inject(ConfiguracaoDaSaudeStore);
  private readonly toast = inject(ToastService);
  private readonly permissoes = inject(PERMISSION_CHECKER);

  protected readonly dias = DIAS;
  protected readonly tutorial = TUTORIAL_CONFIGURACOES;
  protected readonly tutorialAberto = signal(false);
  protected readonly escolhendo = signal(false);
  protected readonly podeEditar = this.permissoes.pode('saude:editar');
  protected readonly podeEscolherQuemVe = this.permissoes.pode('permissoes:editar');
  protected readonly erro = signal<string | null>(null);
  /** As duas chaves obrigatórias; recriado quando alguém tenta desligar, para a tela voltar. */
  protected readonly sempre = signal(true);

  /** O que foi mexido sobre o que a API devolveu; "Descartar" volta a ele. */
  private readonly mudancas = signal<Partial<ConfiguracaoDeAvaliacoes>>({});
  private readonly digitados = signal<Partial<Record<CampoDeDias, string>>>({});
  private readonly marcados = signal<ReadonlySet<string> | null>(null);
  private readonly mudancasDaNutricao = signal<Partial<ConfiguracaoDeNutricao>>({});
  private readonly digitadosDaNutricao = signal<Partial<Record<CampoNumericoDaNutricao, string>>>(
    {},
  );

  private readonly digitadosDoPersonal = signal<Partial<Record<CampoDoPersonal, string>>>({});
  protected readonly textosDoPersonal = computed<Record<CampoDoPersonal, string>>(() => {
    const salva = this.store.personal();
    return {
      duracaoMinutos: String(salva?.duracaoMinutos ?? ''),
      validadeDias: String(salva?.validadeDias ?? ''),
      cancelamentoSemPerderHoras: String(salva?.cancelamentoSemPerderHoras ?? ''),
      lembreteHorasAntes: String(salva?.lembreteHorasAntes ?? ''),
      ...this.digitadosDoPersonal(),
    };
  });

  protected readonly nutricao = computed<ConfiguracaoDaAgenda | null>(() => {
    const salva = this.store.nutricao();
    return salva ? { ...salva, ...this.mudancasDaNutricao() } : null;
  });
  protected readonly textosDaNutricao = computed<Record<CampoNumericoDaNutricao, string>>(() => {
    const salva = this.store.nutricao();
    return {
      duracaoMinutos: String(salva?.duracaoMinutos ?? ''),
      cancelamentoSemPenalidadeHoras: String(salva?.cancelamentoSemPenalidadeHoras ?? ''),
      ...this.digitadosDaNutricao(),
    };
  });

  protected readonly podeSalvar = computed(
    () => (this.podeEditar || this.podeEscolherQuemVe) && this.store.estado() === 'pronto',
  );
  protected readonly rascunho = computed<ConfiguracaoDeAvaliacoes | null>(() => {
    const salva = this.store.configuracao();
    return salva ? { ...salva, ...this.mudancas() } : null;
  });
  protected readonly textos = computed<Record<CampoDeDias, string>>(() => {
    const salva = this.store.configuracao();
    return {
      periodicidadeDias: String(salva?.periodicidadeDias ?? ''),
      avisoAntesDias: String(salva?.avisoAntesDias ?? ''),
      ...this.digitados(),
    };
  });
  protected readonly camposEscolhidos = computed(() =>
    (this.rascunho()?.camposObrigatorios ?? []).join(','),
  );
  /** As combinações comuns, mais a gravada se for outra. */
  protected readonly opcoesDeCampos = computed<SelectOption[]>(() => {
    const salvos = this.store.configuracao()?.camposObrigatorios;
    const opcoes = OPCOES_DE_CAMPOS.map((campos) => ({
      value: campos.join(','),
      label: nomeDaOpcao(campos),
    }));
    return salvos && !opcoes.some((opcao) => opcao.value === salvos.join(','))
      ? [...opcoes, { value: salvos.join(','), label: nomeDaOpcao(salvos) }]
      : opcoes;
  });
  private readonly salvosQueVeem = computed(
    () =>
      new Set(
        this.store
          .quemVe()
          .filter((tipo) => tipo.pode)
          .map((tipo) => tipo.tipoDeAcessoId),
      ),
  );
  private readonly escolhidos = computed(() => this.marcados() ?? this.salvosQueVeem());
  protected readonly quemVe = computed(() => textoDeQuemVe(this.store.quemVe(), this.escolhidos()));
  protected readonly tipos = computed(() =>
    this.store.quemVe().map((tipo) => ({
      id: tipo.tipoDeAcessoId,
      nome: tipo.nome,
      marcado: this.escolhidos().has(tipo.tipoDeAcessoId),
    })),
  );

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.descartar();
    this.store.carregar();
  }

  protected descartar(): void {
    this.mudancas.set({});
    this.digitados.set({});
    this.marcados.set(null);
    this.mudancasDaNutricao.set({});
    this.digitadosDaNutricao.set({});
    this.digitadosDoPersonal.set({});
    this.erro.set(null);
  }

  protected digitarNoPersonal(digitado: { campo: CampoDoPersonal; valor: string }): void {
    this.digitadosDoPersonal.update((atuais) => ({ ...atuais, [digitado.campo]: digitado.valor }));
  }

  /** O corpo do bloco Personal, se algo mudou; `undefined` quando falta preencher um número. */
  private personalAGravar(): ConfiguracaoDePersonal | null | undefined {
    if (Object.keys(this.digitadosDoPersonal()).length === 0 || !this.podeEditar) {
      return null;
    }
    const textos = this.textosDoPersonal();
    if (Object.values(textos).includes('')) {
      return undefined;
    }
    return {
      duracaoMinutos: Number(textos.duracaoMinutos),
      validadeDias: Number(textos.validadeDias),
      cancelamentoSemPerderHoras: Number(textos.cancelamentoSemPerderHoras),
      lembreteHorasAntes: Number(textos.lembreteHorasAntes),
    };
  }

  protected definirNutricao(mudanca: Partial<ConfiguracaoDeNutricao>): void {
    this.mudancasDaNutricao.update((mudancas) => ({ ...mudancas, ...mudanca }));
  }

  protected digitarNaNutricao(digitado: { campo: CampoNumericoDaNutricao; valor: string }): void {
    this.digitadosDaNutricao.update((atuais) => ({ ...atuais, [digitado.campo]: digitado.valor }));
  }

  /** O corpo do bloco Nutrição, se algo mudou; `undefined` quando falta preencher um número. */
  private nutricaoAGravar(): ConfiguracaoDeNutricao | null | undefined {
    const rascunho = this.nutricao();
    const mudou =
      Object.keys(this.mudancasDaNutricao()).length > 0 ||
      Object.keys(this.digitadosDaNutricao()).length > 0;
    if (!rascunho || !mudou || !this.podeEditar) {
      return null;
    }
    const { duracaoMinutos, cancelamentoSemPenalidadeHoras } = this.textosDaNutricao();
    if (duracaoMinutos === '' || cancelamentoSemPenalidadeHoras === '') {
      return undefined;
    }
    return {
      profissionalId: rascunho.profissionalId,
      diasDeAtendimento: rascunho.diasDeAtendimento,
      inicio: rascunho.inicio,
      fim: rascunho.fim,
      duracaoMinutos: Number(duracaoMinutos),
      almocoInicio: rascunho.almocoInicio,
      almocoFim: rascunho.almocoFim,
      cancelamentoSemPenalidadeHoras: Number(cancelamentoSemPenalidadeHoras),
      faltaAutomatica: rascunho.faltaAutomatica,
      lembreteHorasAntes: rascunho.lembreteHorasAntes,
    };
  }

  protected definir(mudanca: Partial<ConfiguracaoDeAvaliacoes>): void {
    this.mudancas.update((mudancas) => ({ ...mudancas, ...mudanca }));
  }

  protected definirCampos(valor: string): void {
    this.definir({ camposObrigatorios: valor.split(',') as CampoDeMedida[] });
  }

  protected digitar(campo: CampoDeDias, evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const valor = entrada.value.replace(/\D/g, '');
    entrada.value = valor;
    this.digitados.update((digitados) => ({ ...digitados, [campo]: valor }));
  }

  protected marcar(id: string, marcado: boolean): void {
    const novos = new Set(this.escolhidos());
    if (marcado) {
      novos.add(id);
    } else {
      novos.delete(id);
    }
    this.marcados.set(novos);
  }

  protected manterLigada(): void {
    this.sempre.set(false);
    queueMicrotask(() => this.sempre.set(true));
  }

  protected salvar(): void {
    const rascunho = this.rascunho();
    if (!rascunho) {
      return;
    }
    const periodicidadeDias = Number(this.textos().periodicidadeDias);
    const avisoAntesDias = Number(this.textos().avisoAntesDias);
    if (this.textos().periodicidadeDias === '' || this.textos().avisoAntesDias === '') {
      this.erro.set('Informe os dois prazos em dias.');
      return;
    }
    const nutricao = this.nutricaoAGravar();
    if (nutricao === undefined) {
      this.erro.set('Informe a duração da consulta e o prazo para cancelar.');
      return;
    }
    const personal = this.personalAGravar();
    if (personal === undefined) {
      this.erro.set('Preencha os quatro números do personal.');
      return;
    }
    const quemVeMudou = !mesmoConjunto(this.escolhidos(), this.salvosQueVeem());
    this.erro.set(null);
    this.store
      .salvar(
        this.podeEditar ? { ...rascunho, periodicidadeDias, avisoAntesDias } : null,
        quemVeMudou ? [...this.escolhidos()] : null,
        nutricao,
        personal,
      )
      .subscribe({
        next: () => {
          this.descartar();
          this.toast.show({ message: 'Configurações salvas.', tone: 'success' });
        },
        error: (falha: unknown) =>
          this.erro.set(mensagemDaApi(falha, 'Não foi possível salvar as configurações.')),
      });
  }
}
