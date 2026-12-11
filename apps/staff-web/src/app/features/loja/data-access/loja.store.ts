import { HttpClient } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API, URL_BASE_DA_API } from '@gymos/api-contracts';
import {
  catchError,
  debounce,
  EMPTY,
  finalize,
  forkJoin,
  map,
  type Observable,
  Subject,
  switchMap,
  tap,
  timer,
} from 'rxjs';
import type {
  Categoria,
  DadosDaCategoria,
  EdicaoDoProduto,
  EstadoDaTela,
  FormaDoBalcao,
  NovoProduto,
  PedidoDoPainel,
  Produto,
  RegrasDaLoja,
  ResumoDaLoja,
} from '../models/loja';
import { CORES_SUGERIDAS, estadoDoErro } from '../utils/apresentacao';

const TAMANHO_DA_PAGINA = 50;
export const ESPERA_DA_BUSCA_MS = 300;

export interface Filtro {
  busca: string;
  categoriaId: string | null;
}

/** Produtos: a lista com busca e categoria, e o cadastro. */
@Injectable()
export class ProdutosStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly http = inject(HttpClient);
  private readonly base = inject(URL_BASE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly produtos = signal<readonly Produto[]>([]);
  readonly categorias = signal<readonly Categoria[]>([]);
  readonly total = signal(0);
  readonly proximoCursor = signal<string | null>(null);
  readonly filtro = signal<Filtro>({ busca: '', categoriaId: null });
  readonly salvando = signal(false);
  readonly enviandoFoto = signal(false);

  private readonly buscas = new Subject<number>();

  constructor() {
    this.buscas
      .pipe(
        // `timer` e não `debounceTime`: com o relógio fixo do E2E este nunca emitiria (T15b).
        debounce((espera) => timer(espera)),
        switchMap(() => this.pagina().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((pagina) => {
        this.produtos.set(pagina.itens);
        this.total.set(pagina.total);
        this.proximoCursor.set(pagina.proximoCursor);
      });
  }

  carregar(comEspera = true): void {
    if (comEspera) {
      this.estado.set('carregando');
    }
    forkJoin({ pagina: this.pagina(), categorias: this.api.get('/api/loja/categorias') })
      .pipe(
        tap(({ pagina, categorias }) => {
          this.produtos.set(pagina.itens);
          this.total.set(pagina.total);
          this.proximoCursor.set(pagina.proximoCursor);
          this.categorias.set(categorias);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  filtrar(mudanca: Partial<Filtro>): void {
    this.filtro.update((filtro) => ({ ...filtro, ...mudanca }));
    this.buscas.next('busca' in mudanca ? ESPERA_DA_BUSCA_MS : 0);
  }

  carregarMais(): void {
    const cursor = this.proximoCursor();
    if (!cursor) {
      return;
    }
    this.pagina(cursor)
      .pipe(catchError(() => EMPTY))
      .subscribe((pagina) => {
        this.produtos.update((atuais) => [...atuais, ...pagina.itens]);
        this.proximoCursor.set(pagina.proximoCursor);
      });
  }

  criar(dados: NovoProduto): Observable<Produto> {
    return this.gravando(this.api.post('/api/loja/produtos', dados));
  }

  editar(id: string, dados: EdicaoDoProduto): Observable<Produto> {
    return this.gravando(this.api.put('/api/loja/produtos/{id}', dados, { caminho: { id } }));
  }

  /** Envia a imagem para a pasta `loja` e devolve a chave e a URL para a prévia. */
  enviarFoto(arquivo: File): Observable<{ chave: string; url: string }> {
    const corpo = new FormData();
    corpo.append('pasta', 'loja');
    corpo.append('arquivo', arquivo);
    this.enviandoFoto.set(true);
    return this.http.post<{ chave: string }>(`${this.base}/api/arquivos`, corpo).pipe(
      switchMap(({ chave }) =>
        this.http
          .get<{ url: string }>(`${this.base}/api/arquivos/url`, { params: { chave } })
          .pipe(map(({ url }) => ({ chave, url }))),
      ),
      finalize(() => this.enviandoFoto.set(false)),
    );
  }

  private gravando(pedido: Observable<Produto>): Observable<Produto> {
    this.salvando.set(true);
    return pedido.pipe(
      tap(() => this.carregar(false)),
      finalize(() => this.salvando.set(false)),
    );
  }

  private pagina(cursor?: string) {
    const { busca, categoriaId } = this.filtro();
    return this.api.get('/api/loja/produtos', {
      consulta: {
        limite: TAMANHO_DA_PAGINA,
        ...(busca.trim() ? { busca: busca.trim() } : {}),
        ...(categoriaId ? { categoriaId } : {}),
        ...(cursor ? { cursor } : {}),
      },
    });
  }
}

/** Categorias da vitrine. */
@Injectable()
export class CategoriasStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly categorias = signal<readonly Categoria[]>([]);
  readonly salvando = signal(false);
  readonly excluindo = signal(false);
  readonly sugeridas = signal<readonly string[]>(CORES_SUGERIDAS);
  readonly personalizadas = signal<readonly string[]>([]);
  readonly salvandoCores = signal(false);

  /** Sem as cores da API, o seletor segue com as sugestões locais. */
  carregarCores(): void {
    this.api
      .get('/api/loja/categorias/cores')
      .pipe(catchError(() => EMPTY))
      .subscribe((cores) => {
        this.sugeridas.set(cores.sugeridas);
        this.personalizadas.set(cores.personalizadas);
      });
  }

  /** Troca a lista das cores guardadas (adicionar e remover). */
  salvarCores(personalizadas: readonly string[]): Observable<unknown> {
    this.salvandoCores.set(true);
    return this.api.put('/api/loja/categorias/cores', { personalizadas: [...personalizadas] }).pipe(
      tap((cores) => {
        this.sugeridas.set(cores.sugeridas);
        this.personalizadas.set(cores.personalizadas);
      }),
      finalize(() => this.salvandoCores.set(false)),
    );
  }

  carregar(comEspera = true): void {
    if (comEspera) {
      this.estado.set('carregando');
    }
    this.api
      .get('/api/loja/categorias')
      .pipe(
        tap((categorias) => {
          this.categorias.set(categorias);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  salvar(dados: DadosDaCategoria, id: string | null): Observable<unknown> {
    this.salvando.set(true);
    const pedido: Observable<unknown> = id
      ? this.api.put('/api/loja/categorias/{id}', dados, { caminho: { id } })
      : this.api.post('/api/loja/categorias', dados);
    return pedido.pipe(
      tap(() => this.carregar(false)),
      finalize(() => this.salvando.set(false)),
    );
  }

  excluir(id: string, destinoId: string | null): Observable<unknown> {
    this.excluindo.set(true);
    return this.api
      .delete('/api/loja/categorias/{id}', {
        caminho: { id },
        consulta: destinoId ? { destinoId } : {},
      })
      .pipe(
        tap(() => this.carregar(false)),
        finalize(() => this.excluindo.set(false)),
      );
  }
}

/** Pedidos e estoque: indicadores, pedidos recentes e o que está acabando. */
@Injectable()
export class PedidosStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly http = inject(HttpClient);
  private readonly base = inject(URL_BASE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly resumo = signal<ResumoDaLoja | null>(null);
  readonly pedidos = signal<readonly PedidoDoPainel[]>([]);
  readonly proximoCursor = signal<string | null>(null);
  readonly processando = signal(false);
  readonly exportando = signal(false);

  carregar(comEspera = true): void {
    if (comEspera) {
      this.estado.set('carregando');
    }
    forkJoin({
      resumo: this.api.get('/api/loja/pedidos/resumo'),
      pagina: this.api.get('/api/loja/pedidos'),
    })
      .pipe(
        tap(({ resumo, pagina }) => {
          this.resumo.set(resumo);
          this.pedidos.set(pagina.itens);
          this.proximoCursor.set(pagina.proximoCursor);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  carregarMais(): void {
    const cursor = this.proximoCursor();
    if (!cursor) {
      return;
    }
    this.api
      .get('/api/loja/pedidos', { consulta: { cursor } })
      .pipe(catchError(() => EMPTY))
      .subscribe((pagina) => {
        this.pedidos.update((atuais) => [...atuais, ...pagina.itens]);
        this.proximoCursor.set(pagina.proximoCursor);
      });
  }

  entregar(id: string, formaDoPagamento?: FormaDoBalcao): Observable<PedidoDoPainel> {
    return this.agindo(
      this.api.post(
        '/api/loja/pedidos/{id}/entrega',
        formaDoPagamento ? { formaDoPagamento } : {},
        { caminho: { id } },
      ),
    );
  }

  cancelar(id: string): Observable<PedidoDoPainel> {
    return this.agindo(
      this.api.post('/api/loja/pedidos/{id}/cancelamento', undefined as never, {
        caminho: { id },
      }),
    );
  }

  /** CSV das vendas do mês (o cliente gerado só fala JSON). */
  exportar(): Observable<Blob> {
    this.exportando.set(true);
    return this.http
      .get(`${this.base}/api/loja/pedidos/exportacao`, { responseType: 'blob' })
      .pipe(finalize(() => this.exportando.set(false)));
  }

  private agindo(pedido: Observable<PedidoDoPainel>): Observable<PedidoDoPainel> {
    this.processando.set(true);
    return pedido.pipe(
      tap(() => this.carregar(false)),
      finalize(() => this.processando.set(false)),
    );
  }
}

/** Regras da loja. */
@Injectable()
export class RegrasDaLojaStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly regras = signal<RegrasDaLoja | null>(null);
  readonly salvando = signal(false);

  carregar(): void {
    this.estado.set('carregando');
    this.api
      .get('/api/loja/configuracoes')
      .pipe(
        tap((regras) => {
          this.regras.set(regras);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  salvar(regras: RegrasDaLoja): Observable<RegrasDaLoja> {
    this.salvando.set(true);
    return this.api.put('/api/loja/configuracoes', regras).pipe(
      tap((salvas) => this.regras.set(salvas)),
      finalize(() => this.salvando.set(false)),
    );
  }
}
