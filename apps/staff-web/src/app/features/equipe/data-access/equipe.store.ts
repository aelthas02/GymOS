import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import {
  catchError,
  debounce,
  EMPTY,
  finalize,
  type Observable,
  Subject,
  switchMap,
  tap,
  timer,
} from 'rxjs';
import {
  CHAVE_SEM_ACESSO,
  type TipoDeAcesso,
  TiposDeAcessoApi,
} from '../../../core/tipos-de-acesso/tipos-de-acesso.api';
import type {
  DadosDoFuncionario,
  FiltroDaEquipe,
  Funcionario,
  PaginaDaEquipe,
} from '../models/equipe';
import { mensagemDaApi } from '../../../core/mensagem-da-api';

export type EstadoDaEquipe = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';

const ESPERA_DA_DIGITACAO_MS = 300;

/**
 * Espera a digitação parar. Usa `timer` e não `debounceTime`: este confere `Date.now()` ao disparar e
 * nunca emite com o relógio fixo da regressão visual.
 */
const esperarDigitacao = <T>() => debounce<T>(() => timer(ESPERA_DA_DIGITACAO_MS));

interface Consulta {
  readonly filtro: FiltroDaEquipe;
  readonly busca: string;
  readonly pagina: number;
}

/** Estado da tela Equipe: lista com chips e busca (no servidor), tipos de acesso e gravações. */
@Injectable()
export class EquipeStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly tiposApi = inject(TiposDeAcessoApi);

  readonly estado = signal<EstadoDaEquipe>('carregando');
  readonly pagina = signal<PaginaDaEquipe | null>(null);
  readonly filtro = signal<FiltroDaEquipe>('todos');
  readonly busca = signal('');
  readonly numeroDaPagina = signal(1);
  readonly tipos = signal<readonly TipoDeAcesso[]>([]);

  readonly salvando = signal(false);
  readonly erroAoSalvar = signal<string | null>(null);
  readonly processando = signal(false);

  readonly funcionarios = computed(() => this.pagina()?.itens ?? []);
  readonly contadores = computed(() => this.pagina()?.contadores ?? null);
  readonly semFuncionarios = computed(
    () =>
      this.estado() === 'pronto' &&
      this.funcionarios().length === 0 &&
      this.filtro() === 'todos' &&
      this.busca() === '',
  );
  readonly semResultado = computed(
    () =>
      this.estado() === 'pronto' &&
      this.funcionarios().length === 0 &&
      (this.filtro() !== 'todos' || this.busca() !== ''),
  );

  private readonly pedidosDeLista = new Subject<Consulta>();
  private readonly digitacoes = new Subject<string>();

  constructor() {
    this.pedidosDeLista
      .pipe(
        switchMap((consulta) => this.listar(consulta)),
        takeUntilDestroyed(),
      )
      .subscribe();
    this.digitacoes.pipe(esperarDigitacao(), takeUntilDestroyed()).subscribe(() => {
      this.numeroDaPagina.set(1);
      this.pedirLista();
    });
  }

  /** Carrega a lista (e a recarrega, com os filtros atuais) e os tipos de acesso do formulário. */
  carregar(): void {
    this.estado.set('carregando');
    this.pedirLista();
    this.carregarTipos();
  }

  buscar(texto: string): void {
    this.busca.set(texto);
    this.digitacoes.next(texto);
  }

  filtrar(filtro: FiltroDaEquipe): void {
    this.filtro.set(filtro);
    this.numeroDaPagina.set(1);
    this.pedirLista();
  }

  irParaPagina(numero: number): void {
    this.numeroDaPagina.set(numero);
    this.pedirLista();
  }

  salvar(dados: DadosDoFuncionario, id: string | null): Observable<Funcionario> {
    this.salvando.set(true);
    this.erroAoSalvar.set(null);
    const corpo = dados as never;
    const requisicao = (
      id
        ? this.api.put('/api/funcionarios/{id}', corpo, { caminho: { id } })
        : this.api.post('/api/funcionarios', corpo)
    ) as Observable<Funcionario>;
    return requisicao.pipe(
      tap({
        next: () => this.pedirLista(),
        error: (falha: unknown) =>
          this.erroAoSalvar.set(mensagemDaApi(falha, 'Não foi possível salvar o funcionário.')),
      }),
      finalize(() => this.salvando.set(false)),
    );
  }

  excluir(funcionario: Funcionario): Observable<void> {
    this.processando.set(true);
    return this.api.delete('/api/funcionarios/{id}', { caminho: { id: funcionario.id } }).pipe(
      tap(() => this.pedirLista()),
      finalize(() => this.processando.set(false)),
    );
  }

  inativar(funcionario: Funcionario): Observable<Funcionario> {
    this.processando.set(true);
    return (
      this.api.post('/api/funcionarios/{id}/inativar', undefined as never, {
        caminho: { id: funcionario.id },
      }) as Observable<Funcionario>
    ).pipe(
      tap(() => this.pedirLista()),
      finalize(() => this.processando.set(false)),
    );
  }

  limparErro(): void {
    this.erroAoSalvar.set(null);
  }

  /** O tipo "Sem acesso" fica só no cadastro: não há login nem e-mail obrigatório. */
  semAcessoAoSistema(tipoId: string | null): boolean {
    if (!tipoId) {
      return true;
    }
    return this.tipos().find((tipo) => tipo.id === tipoId)?.chave === CHAVE_SEM_ACESSO;
  }

  private pedirLista(): void {
    this.pedidosDeLista.next({
      filtro: this.filtro(),
      busca: this.busca(),
      pagina: this.numeroDaPagina(),
    });
  }

  private carregarTipos(): void {
    this.tiposApi.listar().subscribe({
      next: (tipos) => this.tipos.set(tipos),
      // Sem a lista de tipos, o formulário só cadastra "Sem acesso"; a lista da equipe segue.
      error: () => this.tipos.set([]),
    });
  }

  private listar({ filtro, busca, pagina }: Consulta): Observable<unknown> {
    const consulta = {
      ...(filtro !== 'todos' ? { cargo: filtro } : {}),
      ...(busca ? { busca } : {}),
      ...(pagina > 1 ? { pagina } : {}),
    };
    return this.api.get('/api/funcionarios', { consulta }).pipe(
      tap((resposta) => {
        this.pagina.set(resposta as unknown as PaginaDaEquipe);
        this.estado.set('pronto');
      }),
      catchError((falha: unknown) => {
        this.estado.set(
          falha instanceof HttpErrorResponse && falha.status === 403 ? 'sem-permissao' : 'erro',
        );
        return EMPTY;
      }),
    );
  }
}
