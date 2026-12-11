import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { FEATURE_FLAGS, PERMISSION_CHECKER } from '@gymos/shared-forms';
import { Icon, ThemeService } from '@gymos/ui';
import { catchError, debounceTime, map, of, Subject, switchMap } from 'rxjs';
import { chaveDoUsuario } from '../preferencias/preferencias-de-tabela';
import { armazenamento } from '../sessao/armazenamento-local';
import { AuthStore } from '../sessao/auth.store';
import { ACAO_DO_TEMA, combina, type ItemDaBusca, montarCatalogo } from './catalogo';

const ESPERA_DA_BUSCA_MS = 250;
const ALUNOS_NA_BUSCA = 6;
const RECENTES = 5;
const TELAS_SEM_TERMO = 6;

const SITUACAO: Readonly<Record<string, string>> = {
  em_dia: 'Em dia',
  a_vencer: 'A vencer',
  em_atraso: 'Em atraso',
};

interface Grupo {
  readonly titulo: string;
  readonly itens: readonly ItemDaBusca[];
}

type EstadoDosAlunos = 'parado' | 'buscando' | 'pronto' | 'erro';

/**
 * Busca global do painel (Ctrl+K / Cmd+K): alunos pela API (nome, CPF, telefone ou e-mail, com
 * `alunos:ver`), telas do menu e ações rápidas que o perfil pode abrir, e os recentes do usuário.
 * Carregada sob demanda pelo shell (`@defer`), fora do pacote inicial.
 */
@Component({
  selector: 'app-paleta-de-comandos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: {
    '(document:keydown.escape)': 'fechar()',
  },
  styles: `
    .fundo {
      position: fixed;
      inset: 0;
      z-index: 400;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      padding: min(12vh, 96px) 16px 16px;
      background: color-mix(in srgb, var(--scrim) 50%, transparent);
    }
    .janela {
      display: flex;
      flex-direction: column;
      width: min(640px, 100%);
      max-height: min(560px, 100%);
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
      color: var(--ink);
      box-shadow: 0 24px 64px color-mix(in srgb, var(--scrim) 35%, transparent);
    }
    .campo {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 16px;
      border-bottom: 1px solid var(--divider);
      color: var(--muted);
    }
    input {
      flex: 1;
      min-width: 0;
      height: 56px;
      border: 0;
      background: none;
      color: var(--ink);
      font: var(--font-weight-regular) 16px var(--font);
      outline: none;
    }
    input::placeholder {
      color: var(--muted);
      opacity: 1;
    }
    .campo:focus-within {
      box-shadow: inset 0 -2px 0 var(--accent-text);
    }
    kbd {
      padding: 2px 6px;
      border: 1px solid var(--border);
      border-radius: 6px;
      background: var(--page);
      color: var(--muted);
      font: var(--font-weight-medium) 11px var(--font);
    }
    .lista {
      flex: 1;
      margin: 0;
      padding: 6px;
      overflow-y: auto;
      list-style: none;
    }
    .grupo {
      padding: 10px 10px 4px;
      color: var(--muted);
      font-size: 11px;
      font-weight: var(--font-weight-semibold);
      letter-spacing: 0.8px;
      text-transform: uppercase;
    }
    .opcao {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 44px;
      padding: 6px 10px;
      border-radius: var(--radius-control);
      cursor: pointer;
    }
    .opcao__icone {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 30px;
      height: 30px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--page);
      color: var(--muted);
    }
    .opcao__texto {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
      font-size: 14px;
    }
    .opcao__texto small {
      overflow: hidden;
      color: var(--muted);
      font-size: 12px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .opcao__ir {
      color: var(--muted);
      font-size: 12px;
      visibility: hidden;
    }
    .opcao:hover {
      background: var(--page);
    }
    .opcao--ativa {
      background: color-mix(in srgb, var(--accent) 14%, var(--surface));
    }
    .opcao--ativa .opcao__icone {
      border-color: transparent;
      background: var(--accent);
      color: var(--accent-contrast);
    }
    .opcao--ativa .opcao__ir {
      visibility: visible;
    }
    .aviso {
      margin: 0;
      padding: 20px 16px;
      color: var(--muted);
      font-size: 14px;
      text-align: center;
    }
    .rodape {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 16px;
      padding: 10px 16px;
      border-top: 1px solid var(--divider);
      color: var(--muted);
      font-size: 12px;
    }
    .rodape span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    @media (max-width: 599.98px) {
      .fundo {
        padding: 8px;
      }
      .janela {
        max-height: 100%;
      }
      .rodape {
        display: none;
      }
    }
  `,
  template: `
    @if (aberta()) {
      <div class="fundo" role="presentation" (click)="cliqueNoFundo($event)">
        <div
          class="janela"
          role="dialog"
          aria-modal="true"
          aria-label="Busca global"
          (keydown)="teclado($event)"
        >
          <div class="campo">
            <ui-icon name="search" [size]="20" />
            <input
              #campo
              type="text"
              role="combobox"
              autocomplete="off"
              spellcheck="false"
              aria-label="Buscar alunos, telas e ações"
              aria-autocomplete="list"
              aria-controls="paleta-lista"
              [attr.aria-expanded]="opcoes().length > 0"
              [attr.aria-activedescendant]="idDaAtiva()"
              placeholder="Buscar alunos, telas e ações"
              [value]="termo()"
              (input)="digitar($event)"
            />
            <kbd>Esc</kbd>
          </div>

          @if (opcoes().length > 0) {
            <div id="paleta-lista" class="lista" role="listbox" aria-label="Resultados">
              @for (grupo of grupos(); track grupo.titulo) {
                <div role="group" [attr.aria-labelledby]="'paleta-grupo-' + $index">
                  <div class="grupo" [id]="'paleta-grupo-' + $index">{{ grupo.titulo }}</div>
                  @for (item of grupo.itens; track item.id) {
                    <div
                      role="option"
                      tabindex="-1"
                      class="opcao"
                      [id]="idDa(item)"
                      [class.opcao--ativa]="ativa()?.id === item.id"
                      [attr.aria-selected]="ativa()?.id === item.id"
                      (mousemove)="marcar(item)"
                      (click)="escolher(item)"
                      (keydown.enter)="escolher(item)"
                    >
                      <span class="opcao__icone" aria-hidden="true">
                        <ui-icon [name]="item.icone" [size]="16" />
                      </span>
                      <span class="opcao__texto">
                        {{ item.rotulo }}
                        @if (item.detalhe) {
                          <small>{{ item.detalhe }}</small>
                        }
                      </span>
                      <span class="opcao__ir" aria-hidden="true">Enter ↵</span>
                    </div>
                  }
                </div>
              }
            </div>
          }
          @if (aviso(); as texto) {
            <p class="aviso" role="status">{{ texto }}</p>
          }

          <div class="rodape" aria-hidden="true">
            <span><kbd>↑</kbd><kbd>↓</kbd> navegar</span>
            <span><kbd>Enter</kbd> abrir</span>
            <span><kbd>Esc</kbd> fechar</span>
          </div>
        </div>
      </div>
    }
  `,
})
export class PaletaDeComandos {
  readonly aberta = model(false);

  private readonly api = inject(CLIENTE_DA_API);
  private readonly permissoes = inject(PERMISSION_CHECKER);
  private readonly flags = inject(FEATURE_FLAGS);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly tema = inject(ThemeService);
  private readonly documento = inject(DOCUMENT);
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');
  private readonly termos = new Subject<string>();
  private gatilho: HTMLElement | null = null;

  protected readonly termo = signal('');
  private readonly alunos = signal<readonly ItemDaBusca[]>([]);
  private readonly estadoDosAlunos = signal<EstadoDosAlunos>('parado');
  private readonly recentes = signal<readonly ItemDaBusca[]>([]);
  private readonly indice = signal(0);

  private readonly chaveDosRecentes = computed(() =>
    chaveDoUsuario('busca', 'recentes', this.auth.perfil()?.id),
  );
  private readonly podeVerAlunos = computed(() => {
    this.auth.perfil();
    return this.permissoes.pode('alunos:ver');
  });
  private readonly catalogo = computed(() => {
    this.auth.perfil();
    return montarCatalogo(
      (permissao) => this.permissoes.pode(permissao),
      (modulo) => this.flags.ativa(modulo),
    );
  });

  protected readonly grupos = computed((): Grupo[] => {
    const termo = this.termo().trim();
    const { telas, acoes } = this.catalogo();
    const tema: ItemDaBusca[] = acoes
      .filter((item) => item.id === ACAO_DO_TEMA)
      .map((item) => ({
        ...item,
        rotulo: this.tema.dark() ? 'Usar o modo claro' : 'Usar o modo escuro',
        icone: this.tema.dark() ? 'sol' : 'lua',
      }));
    const acoesComTema = [...acoes.filter((item) => item.id !== ACAO_DO_TEMA), ...tema];

    if (termo === '') {
      return [
        { titulo: 'Recentes', itens: this.recentes() },
        { titulo: 'Ações rápidas', itens: acoesComTema },
        { titulo: 'Telas', itens: telas.slice(0, TELAS_SEM_TERMO) },
      ].filter((grupo) => grupo.itens.length > 0);
    }
    return [
      { titulo: 'Alunos', itens: this.alunos() },
      { titulo: 'Ações rápidas', itens: acoesComTema.filter((item) => combina(item, termo)) },
      { titulo: 'Telas', itens: telas.filter((item) => combina(item, termo)) },
    ].filter((grupo) => grupo.itens.length > 0);
  });

  protected readonly opcoes = computed(() => this.grupos().flatMap((grupo) => grupo.itens));
  protected readonly ativa = computed(() => {
    const opcoes = this.opcoes();
    return opcoes.length === 0 ? null : opcoes[Math.min(this.indice(), opcoes.length - 1)];
  });

  protected readonly idDaAtiva = computed(() => {
    const item = this.ativa();
    return item ? this.idDa(item) : null;
  });

  protected readonly aviso = computed(() => {
    const termo = this.termo().trim();
    const estado = this.estadoDosAlunos();
    if (termo === '') return '';
    if (estado === 'erro') return 'Não foi possível buscar os alunos agora.';
    if (estado === 'buscando' && this.alunos().length === 0) return 'Buscando alunos…';
    if (this.opcoes().length === 0) {
      return termo.length < 2 && this.podeVerAlunos()
        ? 'Digite ao menos 2 letras para buscar alunos.'
        : `Nada encontrado para "${termo}".`;
    }
    return '';
  });

  constructor() {
    this.termos
      .pipe(
        debounceTime(ESPERA_DA_BUSCA_MS),
        switchMap((termo) => {
          if (termo.length < 2 || !this.podeVerAlunos()) {
            return of({ termo, itens: [] as ItemDaBusca[], erro: false });
          }
          return this.api
            .get('/api/alunos', { consulta: { busca: termo, limite: ALUNOS_NA_BUSCA } })
            .pipe(
              map(({ itens }) => ({
                termo,
                erro: false,
                itens: itens.map((aluno): ItemDaBusca => ({
                  id: `aluno:${aluno.id}`,
                  tipo: 'aluno',
                  rotulo: aluno.nome,
                  detalhe: [aluno.plano?.nome, SITUACAO[aluno.situacao]]
                    .filter(Boolean)
                    .join(' · '),
                  icone: 'user',
                  link: `/alunos/${aluno.id}/acompanhamento`,
                })),
              })),
              catchError(() => of({ termo, itens: [] as ItemDaBusca[], erro: true })),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ termo, itens, erro }) => {
        // Resposta de um texto que já mudou não substitui a lista.
        if (termo !== this.termo().trim()) return;
        this.alunos.set(itens);
        this.estadoDosAlunos.set(erro ? 'erro' : 'pronto');
      });

    // Ao abrir: limpa, lê os recentes e põe o foco no campo; ao fechar, devolve o foco.
    effect(() => {
      const aberta = this.aberta();
      const campo = this.campo()?.nativeElement;
      untracked(() => {
        if (aberta && campo && this.documento.activeElement !== campo) {
          this.gatilho = this.documento.activeElement as HTMLElement | null;
          this.recentes.set(
            armazenamento.ler<ItemDaBusca[]>(this.chaveDosRecentes())?.slice(0, RECENTES) ?? [],
          );
          campo.focus();
        }
      });
    });
  }

  protected idDa(item: ItemDaBusca): string {
    return `paleta-${item.id.replace(/[^\w-]/g, '-')}`;
  }

  protected digitar(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value;
    this.termo.set(texto);
    this.indice.set(0);
    this.alunos.set([]);
    const termo = texto.trim();
    this.estadoDosAlunos.set(termo.length >= 2 && this.podeVerAlunos() ? 'buscando' : 'parado');
    this.termos.next(termo);
  }

  protected marcar(item: ItemDaBusca): void {
    const posicao = this.opcoes().findIndex((opcao) => opcao.id === item.id);
    if (posicao >= 0 && posicao !== this.indice()) this.indice.set(posicao);
  }

  protected teclado(evento: KeyboardEvent): void {
    const total = this.opcoes().length;
    switch (evento.key) {
      case 'ArrowDown':
        evento.preventDefault();
        if (total > 0) this.indice.set((this.indiceAtual() + 1) % total);
        break;
      case 'ArrowUp':
        evento.preventDefault();
        if (total > 0) this.indice.set((this.indiceAtual() - 1 + total) % total);
        break;
      case 'Home':
        if (total > 0 && evento.ctrlKey) {
          evento.preventDefault();
          this.indice.set(0);
        }
        break;
      case 'End':
        if (total > 0 && evento.ctrlKey) {
          evento.preventDefault();
          this.indice.set(total - 1);
        }
        break;
      case 'Enter': {
        const item = this.ativa();
        if (item) {
          evento.preventDefault();
          this.escolher(item);
        }
        break;
      }
      case 'Tab':
        // O foco fica no campo: a lista se percorre pelas setas.
        evento.preventDefault();
        break;
    }
    this.rolarAteAAtiva();
  }

  protected escolher(item: ItemDaBusca): void {
    if (item.id === ACAO_DO_TEMA) {
      this.tema.toggleDark();
      this.fechar();
      return;
    }
    this.lembrar(item);
    this.fechar(false);
    if (item.link) {
      void this.router.navigate([item.link], { queryParams: item.consulta });
    }
  }

  protected cliqueNoFundo(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.fechar();
  }

  protected fechar(devolverFoco = true): void {
    if (!this.aberta()) return;
    this.aberta.set(false);
    this.termo.set('');
    this.alunos.set([]);
    this.estadoDosAlunos.set('parado');
    this.indice.set(0);
    if (devolverFoco) this.gatilho?.focus();
    this.gatilho = null;
  }

  private indiceAtual(): number {
    return Math.min(this.indice(), Math.max(this.opcoes().length - 1, 0));
  }

  private rolarAteAAtiva(): void {
    const item = this.ativa();
    if (!item) return;
    queueMicrotask(() =>
      this.documento.getElementById(this.idDa(item))?.scrollIntoView({ block: 'nearest' }),
    );
  }

  /** Recentes por usuário: o último escolhido primeiro, sem repetir. */
  private lembrar(item: ItemDaBusca): void {
    const { id, tipo, rotulo, detalhe, icone, link, consulta } = item;
    const recentes = [
      { id, tipo, rotulo, detalhe, icone, link, consulta },
      ...(armazenamento.ler<ItemDaBusca[]>(this.chaveDosRecentes()) ?? []).filter(
        (antigo) => antigo.id !== id,
      ),
    ].slice(0, RECENTES);
    armazenamento.gravar(this.chaveDosRecentes(), recentes);
  }
}
