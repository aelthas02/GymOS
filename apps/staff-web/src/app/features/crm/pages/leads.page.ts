import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  KeyboardSafe,
  MascaraTelefone,
  mensagemVisivel,
  PERMISSION_CHECKER,
  Permission,
  Trim,
  Validadores,
} from '@gymos/shared-forms';
import { formatarTelefone } from '@gymos/shared-pipes/formatadores';
import {
  Badge,
  type BadgeVariant,
  Button,
  EmptyState,
  ErrorState,
  Field,
  FieldControl,
  Modal,
  NoPermissionState,
  PageHeader,
  Select,
  type SelectOption,
  Skeleton,
  Table,
  TableCell,
  type TableColumn,
  TableSettings,
  ToastService,
} from '@gymos/ui';
import { preferenciasDeTabela } from '../../../core/preferencias/preferencias-de-tabela';
import { mensagemDaApi } from '../../../core/mensagem-da-api';
import {
  type Lead,
  LeadsStore,
  type NovoLead,
  type SituacaoDoLead,
} from '../data-access/leads.store';

const FILTROS: readonly { chave: SituacaoDoLead | null; rotulo: string }[] = [
  { chave: null, rotulo: 'Todos' },
  { chave: 'novo', rotulo: 'Novos' },
  { chave: 'respondido', rotulo: 'Respondidos' },
  { chave: 'convertido', rotulo: 'Convertidos' },
  { chave: 'perdido', rotulo: 'Perdidos' },
];

const ORIGENS: readonly SelectOption[] = [
  { value: 'balcao', label: 'Balcão' },
  { value: 'site', label: 'Site' },
  { value: 'indicacao', label: 'Indicação' },
  { value: 'marketing', label: 'Marketing' },
];

const TOM: Readonly<Record<SituacaoDoLead, BadgeVariant>> = {
  novo: 'soon',
  respondido: 'off',
  convertido: 'ok',
  perdido: 'late',
};

export const mensagemInicial = (lead: Pick<Lead, 'nome'>): string =>
  `Oi, ${lead.nome.split(' ')[0] ?? lead.nome}! Recebemos o seu contato e queremos ajudar. ` +
  'Qual o melhor horário para conversar?';

/** Colunas da tabela de leads; nome e ações não podem ser escondidos. */
const COLUNAS_DE_LEADS: readonly TableColumn[] = [
  { key: 'nome', label: 'Lead', width: 'minmax(170px, 1.3fr)', hideable: false },
  { key: 'situacao', label: 'Situação', width: 'minmax(110px, 0.7fr)' },
  { key: 'telefone', label: 'Telefone', width: 'minmax(140px, 0.8fr)' },
  { key: 'origem', label: 'Origem', width: 'minmax(90px, 0.6fr)' },
  { key: 'interesse', label: 'Interesse', width: 'minmax(130px, 1fr)' },
  { key: 'criadoEm', label: 'Chegou em', width: 'minmax(130px, 0.7fr)' },
  { key: 'acoes', label: 'Ações', width: 'minmax(330px, 2fr)', hideable: false },
];

const aberto = (lead: Lead): boolean => lead.situacao === 'novo' || lead.situacao === 'respondido';

/** Leads (T22): lista, formulário simples e resposta pelo WhatsApp. Tela sem referência visual. */
@Component({
  selector: 'app-leads-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LeadsStore],
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    Permission,
    MascaraTelefone,
    KeyboardSafe,
    Trim,
    PageHeader,
    Button,
    Badge,
    Modal,
    Field,
    FieldControl,
    Select,
    Skeleton,
    EmptyState,
    ErrorState,
    NoPermissionState,
    Table,
    TableCell,
    TableSettings,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .chip {
      min-height: 36px;
      padding: 0 14px;
      border: 1px solid var(--border);
      border-radius: var(--radius-pill);
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-semibold) 13px var(--font);
      cursor: pointer;
    }
    .chip[aria-pressed='true'] {
      border-color: var(--ink);
      background: var(--ink);
      color: var(--on-ink);
    }
    .chip:focus-visible {
      outline: 2px solid var(--accent-text);
      outline-offset: 2px;
    }
    .barra {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
    }
    .apagado {
      color: var(--muted);
      font-size: 13px;
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .acoes a {
      color: var(--accent-text);
      font-size: 13px;
      font-weight: var(--font-weight-semibold);
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .campo {
      box-sizing: border-box;
      width: 100%;
      height: 44px;
      padding: 0 14px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      font: var(--font-weight-regular) 14px var(--font);
    }
    textarea.campo {
      height: auto;
      padding: 10px 14px;
      resize: vertical;
    }
    .falha {
      margin: 8px 0 0;
      font-size: 13px;
      color: var(--badge-late-fg);
    }
    .mais {
      align-self: center;
    }
  `,
  template: `
    <ui-page-header
      heading="Leads"
      subtitle="Contatos que ainda não viraram alunos."
      [help]="false"
    >
      <div actions>
        <ui-button *appPermission="'crm:criar'" (click)="abrirNovo()">Novo lead</ui-button>
      </div>
    </ui-page-header>

    <div class="barra">
      <div class="filtros" role="group" aria-label="Situação">
        @for (filtro of filtros; track filtro.rotulo) {
          <button
            type="button"
            class="chip"
            [attr.aria-pressed]="store.situacao() === filtro.chave"
            (click)="store.filtrar(filtro.chave)"
          >
            {{ filtro.rotulo }}
          </button>
        }
      </div>
      <ui-table-settings
        [columns]="colunas"
        [density]="exibicao.densidade()"
        [hidden]="exibicao.ocultas()"
        (densityChange)="exibicao.mudarDensidade($event)"
        (hiddenChange)="exibicao.mudarOcultas($event)"
      />
    </div>

    @switch (store.estado()) {
      @case ('carregando') {
        <div aria-busy="true"><ui-skeleton height="240px" /></div>
      }
      @case ('erro') {
        <ui-error-state
          heading="Não foi possível carregar os leads"
          description="Confira a conexão e tente de novo."
          (retry)="store.carregar()"
        />
      }
      @case ('sem-permissao') {
        <ui-no-permission-state />
      }
      @default {
        @if (store.itens().length === 0) {
          <ui-empty-state
            heading="Nenhum lead aqui"
            description="Cadastre quem entrou em contato e ainda não é aluno."
          />
        } @else {
          <ui-table
            label="Leads"
            minWidth="1080px"
            [columns]="colunas"
            [rows]="store.itens()"
            [density]="exibicao.densidade()"
            [hiddenColumns]="exibicao.ocultas()"
          >
            <ng-template uiTableCell="nome" let-lead>
              <b>{{ lead.nome }}</b>
            </ng-template>
            <ng-template uiTableCell="situacao" let-lead>
              <ui-badge [variant]="tom[situacaoDe(lead)]">{{ lead.situacaoRotulo }}</ui-badge>
            </ng-template>
            <ng-template uiTableCell="telefone" let-lead>
              <span class="apagado">{{ telefoneDe(lead.telefone) }}</span>
            </ng-template>
            <ng-template uiTableCell="origem" let-lead>
              <span class="apagado">{{ lead.origemRotulo }}</span>
            </ng-template>
            <ng-template uiTableCell="interesse" let-lead>
              <span class="apagado">{{ lead.interesse || '—' }}</span>
            </ng-template>
            <ng-template uiTableCell="criadoEm" let-lead>
              <span class="apagado">{{ lead.criadoEm | date: 'dd/MM/yyyy HH:mm' : '-0300' }}</span>
            </ng-template>
            <ng-template uiTableCell="acoes" let-lead>
              <div class="acoes">
                @if (estaAberto(lead)) {
                  @if (podeCadastrarAluno) {
                    <a routerLink="/alunos/novo" [queryParams]="{ lead: lead.id }"
                      >Cadastrar como aluno</a
                    >
                  }
                  <ui-button
                    *appPermission="'crm:editar'"
                    size="sm"
                    variant="outline"
                    (click)="perder(lead)"
                  >
                    Marcar como perdido
                  </ui-button>
                  <ui-button
                    *appPermission="'crm:editar'"
                    size="sm"
                    variant="accent"
                    (click)="abrirResposta(lead)"
                  >
                    Responder
                  </ui-button>
                }
              </div>
            </ng-template>
          </ui-table>
          @if (store.cursor()) {
            <ui-button
              class="mais"
              variant="outline"
              [loading]="store.carregandoMais()"
              (click)="store.carregarMais()"
            >
              Carregar mais
            </ui-button>
          }
        }
      }
    }

    <ui-modal heading="Novo lead" [open]="novo()" (openChange)="novo.set($event)">
      <form appKeyboardSafe novalidate [formGroup]="form" (ngSubmit)="criar()">
        <ui-field label="Nome" [error]="erroDe('nome')">
          <input
            uiFieldControl
            appTrim
            class="campo"
            formControlName="nome"
            autocomplete="off"
            enterkeyhint="next"
            maxlength="120"
          />
        </ui-field>
        <ui-field label="Telefone (WhatsApp)" [error]="erroDe('telefone')">
          <input uiFieldControl appTelefone class="campo" formControlName="telefone" />
        </ui-field>
        <ui-field label="Origem">
          <ui-select
            [options]="origens"
            [value]="form.controls.origem.value"
            (valueChange)="escolherOrigem($event)"
          />
        </ui-field>
        <ui-field label="Interesse" hint="Ex.: Aula experimental">
          <input
            uiFieldControl
            appTrim
            class="campo"
            formControlName="interesse"
            autocomplete="off"
            enterkeyhint="done"
            maxlength="120"
          />
        </ui-field>
        <button type="submit" hidden></button>
      </form>
      @if (falha(); as texto) {
        <p class="falha" role="alert">{{ texto }}</p>
      }
      <ng-container footer>
        <ui-button variant="outline" (click)="novo.set(false)">Cancelar</ui-button>
        <ui-button [loading]="gravando()" (click)="criar()">Salvar lead</ui-button>
      </ng-container>
    </ui-modal>

    @if (respondendo(); as lead) {
      <ui-modal [heading]="'Responder ' + lead.nome" [open]="true" (openChange)="fecharResposta()">
        <ui-field label="Mensagem no WhatsApp" [hint]="telefoneDe(lead.telefone)">
          <textarea
            uiFieldControl
            class="campo"
            rows="4"
            maxlength="500"
            [value]="mensagem()"
            (input)="digitarMensagem($event)"
          ></textarea>
        </ui-field>
        @if (falha(); as texto) {
          <p class="falha" role="alert">{{ texto }}</p>
        }
        <ng-container footer>
          <ui-button variant="outline" [disabled]="gravando()" (click)="responder(false)">
            Marcar como respondido
          </ui-button>
          <ui-button
            variant="accent"
            [loading]="gravando()"
            [disabled]="!mensagem().trim()"
            (click)="responder(true)"
          >
            Enviar pelo WhatsApp
          </ui-button>
        </ng-container>
      </ui-modal>
    }
  `,
})
export class LeadsPage {
  protected readonly store = inject(LeadsStore);
  private readonly toast = inject(ToastService);

  protected readonly podeCadastrarAluno = inject(PERMISSION_CHECKER).pode('alunos:criar');
  private readonly podeResponder = inject(PERMISSION_CHECKER).pode('crm:editar');
  private readonly podeCriar = inject(PERMISSION_CHECKER).pode('crm:criar');
  private readonly router = inject(Router);
  protected readonly filtros = FILTROS;
  protected readonly origens = ORIGENS;
  protected readonly tom = TOM;
  protected readonly estaAberto = aberto;
  protected readonly telefoneDe = formatarTelefone;
  protected readonly colunas = COLUNAS_DE_LEADS;
  /** Densidade e colunas da tabela, lembradas por usuário neste navegador. */
  protected readonly exibicao = preferenciasDeTabela('leads');
  protected readonly situacaoDe = (lead: Lead): SituacaoDoLead => lead.situacao;

  protected readonly novo = signal(false);
  protected readonly respondendo = signal<Lead | null>(null);
  protected readonly mensagem = signal('');
  protected readonly gravando = signal(false);
  protected readonly falha = signal<string | null>(null);
  private readonly enviado = signal(false);

  protected readonly form = new FormGroup({
    nome: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    telefone: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validadores.telefone()],
    }),
    origem: new FormControl<NovoLead['origem']>('balcao', { nonNullable: true }),
    interesse: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    this.store.carregar();
    // "Responder" da pendência do Início e a busca "aluno ou lead" chegam com `?lead=`.
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((parametros) => {
        const id = parametros.get('lead');
        if (id) {
          this.abrirDaRota(id);
        }
        // "Cadastrar lead" da busca global chega com `?novo=1`.
        if (parametros.get('novo') === '1') {
          if (this.podeCriar) this.abrirNovo();
          // Sem o parâmetro na barra, recarregar a página não reabre o formulário.
          void this.router.navigate([], {
            queryParams: { novo: null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
        }
      });
  }

  private abrirDaRota(id: string): void {
    this.store.obter(id).subscribe({
      next: (lead) => {
        if (aberto(lead) && this.podeResponder) {
          this.abrirResposta(lead);
        }
      },
      error: (erro: unknown) => this.toast.show({ message: mensagemDaApi(erro), tone: 'error' }),
    });
  }

  protected erroDe(campo: 'nome' | 'telefone'): string | undefined {
    return mensagemVisivel(this.form.controls[campo], this.enviado()) ?? undefined;
  }

  protected escolherOrigem(origem: string): void {
    this.form.controls.origem.setValue(origem as NovoLead['origem']);
  }

  protected abrirNovo(): void {
    this.form.reset();
    this.enviado.set(false);
    this.falha.set(null);
    this.novo.set(true);
  }

  protected criar(): void {
    this.enviado.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.gravando()) {
      return;
    }
    const { nome, telefone, origem, interesse } = this.form.getRawValue();
    this.gravando.set(true);
    this.falha.set(null);
    this.store.criar({ nome, telefone, origem, ...(interesse ? { interesse } : {}) }).subscribe({
      next: () => {
        this.gravando.set(false);
        this.novo.set(false);
        this.toast.show({ message: 'Lead cadastrado.', tone: 'success' });
        this.store.carregar();
      },
      error: (erro: unknown) => {
        this.gravando.set(false);
        this.falha.set(mensagemDaApi(erro));
      },
    });
  }

  protected abrirResposta(lead: Lead): void {
    this.falha.set(null);
    this.mensagem.set(mensagemInicial(lead));
    this.respondendo.set(lead);
  }

  protected fecharResposta(): void {
    this.respondendo.set(null);
  }

  protected digitarMensagem(evento: Event): void {
    this.mensagem.set((evento.target as HTMLTextAreaElement).value);
  }

  protected responder(enviar: boolean): void {
    const lead = this.respondendo();
    if (!lead || this.gravando()) {
      return;
    }
    this.gravando.set(true);
    this.falha.set(null);
    this.store.responder(lead.id, enviar ? this.mensagem().trim() : undefined).subscribe({
      next: (respondido) => {
        this.gravando.set(false);
        this.respondendo.set(null);
        this.store.substituir(respondido);
        this.toast.show({
          message: enviar ? 'Mensagem enviada.' : 'Lead marcado como respondido.',
          tone: 'success',
        });
      },
      error: (erro: unknown) => {
        this.gravando.set(false);
        this.falha.set(mensagemDaApi(erro));
      },
    });
  }

  protected perder(lead: Lead): void {
    this.store.perder(lead.id).subscribe({
      next: (perdido) => {
        this.store.substituir(perdido);
        this.toast.show({ message: 'Lead marcado como perdido.', tone: 'success' });
      },
      error: (erro: unknown) => this.toast.show({ message: mensagemDaApi(erro), tone: 'error' }),
    });
  }
}
