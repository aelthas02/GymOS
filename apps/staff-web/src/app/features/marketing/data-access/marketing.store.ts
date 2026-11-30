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
  type Observable,
  of,
  Subject,
  switchMap,
  tap,
  timer,
} from 'rxjs';
import type {
  Agenda,
  Canal,
  CanalDeEnvio,
  Configuracao,
  ContagemDoPublico,
  DadosDaPublicacao,
  DadosDoGrupo,
  DadosDoModelo,
  EstadoDaTela,
  Grupo,
  MembroDoGrupo,
  ModeloDeArte,
  ModeloDeMensagem,
  NovaCampanha,
  OpcoesDeGrupo,
  Publicacao,
  Publico,
  Resultados,
} from '../models/marketing';
import { estadoDoErro, mesAtual } from '../utils/apresentacao';

const ESPERA_DA_PREVIA_MS = 300;
const ESPERA_DA_BUSCA_MS = 300;

/** Carregamento comum das abas: carregando, pronto, erro ou sem permissão. */
abstract class StoreDeAba {
  protected readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly processando = signal(false);

  protected aoCarregar<T>(pedido: Observable<T>, guardar: (dados: T) => void): void {
    pedido
      .pipe(
        tap((dados) => {
          guardar(dados);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  protected processar<T>(pedido: Observable<T>): Observable<T> {
    this.processando.set(true);
    return pedido.pipe(finalize(() => this.processando.set(false)));
  }
}

@Injectable()
export class PublicarStore extends StoreDeAba {
  private readonly http = inject(HttpClient);
  private readonly base = inject(URL_BASE_DA_API);

  readonly canais = signal<readonly Canal[]>([]);
  readonly modelos = signal<readonly ModeloDeArte[]>([]);
  readonly pendentes = signal<readonly Publicacao[]>([]);
  readonly sugerindo = signal(false);
  readonly enviandoImagem = signal(false);

  carregar(aoPronto: (canais: readonly Canal[]) => void): void {
    this.estado.set('carregando');
    this.aoCarregar(
      forkJoin({
        canais: this.api.get('/api/marketing/canais'),
        modelos: this.api.get('/api/marketing/modelos-de-arte'),
      }),
      ({ canais, modelos }) => {
        this.canais.set(canais);
        this.modelos.set(modelos);
        aoPronto(canais);
      },
    );
  }

  /** Só quem aprova pede a lista; a falha não derruba a tela. */
  carregarPendentes(): void {
    this.api
      .get('/api/marketing/publicacoes', {
        consulta: { situacao: 'aguardando_aprovacao', limite: 20 },
      })
      .pipe(catchError(() => EMPTY))
      .subscribe((pagina) => this.pendentes.set(pagina.itens));
  }

  decidir(id: string, decisao: 'aprovar' | 'recusar'): Observable<Publicacao> {
    const opcoes = { caminho: { id } };
    const pedido =
      decisao === 'aprovar'
        ? this.api.post('/api/marketing/publicacoes/{id}/aprovar', undefined as never, opcoes)
        : this.api.post('/api/marketing/publicacoes/{id}/recusar', undefined as never, opcoes);
    return this.processar(pedido).pipe(tap(() => this.carregarPendentes()));
  }

  /**
   * Grava o rascunho (cria, ou edita o que já foi criado nesta tela) e pede a publicação. A resposta
   * diz se saiu, ficou agendada ou foi para aprovação.
   */
  publicar(
    dados: DadosDaPublicacao,
    rascunhoId: string | null,
    aoGravar: (id: string) => void,
    agendarPara?: string,
  ): Observable<Publicacao> {
    const gravacao = rascunhoId
      ? this.api.put('/api/marketing/publicacoes/{id}', dados, { caminho: { id: rascunhoId } })
      : this.api.post('/api/marketing/publicacoes', dados);
    return this.processar(
      gravacao.pipe(
        tap(({ id }) => aoGravar(id)),
        switchMap(({ id }) =>
          this.api.post(
            '/api/marketing/publicacoes/{id}/publicar',
            agendarPara ? { agendarPara } : {},
            { caminho: { id } },
          ),
        ),
      ),
    );
  }

  sugerirLegenda(pedido: Pick<DadosDaPublicacao, 'modeloDeArte' | 'titulo' | 'texto'>) {
    this.sugerindo.set(true);
    return this.api
      .post('/api/marketing/legendas', pedido)
      .pipe(finalize(() => this.sugerindo.set(false)));
  }

  /** "Trocar imagem": sobe para a pasta `marketing` e devolve a chave. */
  enviarImagem(arquivo: File): Observable<{ chave: string }> {
    const corpo = new FormData();
    corpo.append('pasta', 'marketing');
    corpo.append('arquivo', arquivo);
    this.enviandoImagem.set(true);
    return this.http
      .post<{ chave: string }>(`${this.base}/api/arquivos`, corpo)
      .pipe(finalize(() => this.enviandoImagem.set(false)));
  }
}

export interface PedidoDePrevia {
  texto: string;
  canal: CanalDeEnvio;
  publico: Publico | null;
}

@Injectable()
export class MensagensStore extends StoreDeAba {
  readonly publicos = signal<readonly ContagemDoPublico[]>([]);
  readonly modelos = signal<readonly ModeloDeMensagem[]>([]);
  /** O texto resolvido pela API: a tela não resolve variáveis. */
  readonly previa = signal('');
  readonly erroDaPrevia = signal<unknown>(null);

  private readonly previas = new Subject<PedidoDePrevia>();

  constructor() {
    super();
    this.previas
      .pipe(
        // `timer` e não `debounceTime`: com o relógio fixo do E2E este nunca emitiria (T15b).
        debounce(() => timer(ESPERA_DA_PREVIA_MS)),
        switchMap(({ texto, canal, publico }) => {
          this.erroDaPrevia.set(null);
          if (!texto.trim()) {
            return of({ texto: '' });
          }
          return this.api
            .post('/api/marketing/mensagens/previa', {
              texto,
              canal,
              ...(publico ? { publico } : {}),
            })
            .pipe(
              catchError((falha: unknown) => {
                this.erroDaPrevia.set(falha);
                return EMPTY;
              }),
            );
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(({ texto }) => this.previa.set(texto));
  }

  carregar(aoPronto: () => void): void {
    this.estado.set('carregando');
    this.aoCarregar(
      forkJoin({
        publicos: this.api.get('/api/marketing/publicos'),
        modelos: this.api.get('/api/marketing/mensagens/modelos'),
      }),
      ({ publicos, modelos }) => {
        this.publicos.set(publicos);
        this.modelos.set(modelos);
        aoPronto();
      },
    );
  }

  atualizarPrevia(pedido: PedidoDePrevia): void {
    this.previas.next(pedido);
  }

  enviar(campanha: NovaCampanha) {
    return this.processar(this.api.post('/api/marketing/envios', campanha));
  }

  salvarModelo(dados: DadosDoModelo, id: string | null): Observable<ModeloDeMensagem> {
    const pedido = id
      ? this.api.put('/api/marketing/mensagens/modelos/{id}', dados, { caminho: { id } })
      : this.api.post('/api/marketing/mensagens/modelos', dados);
    return this.processar(pedido).pipe(
      tap((salvo) =>
        this.modelos.update((atuais) =>
          id ? atuais.map((m) => (m.id === id ? salvo : m)) : [...atuais, salvo],
        ),
      ),
    );
  }
}

@Injectable()
export class GruposStore extends StoreDeAba {
  readonly grupos = signal<readonly Grupo[]>([]);
  readonly opcoes = signal<OpcoesDeGrupo>({ planos: [], aulas: [] });
  readonly membros = signal<readonly MembroDoGrupo[] | null>(null);
  readonly erroDosMembros = signal(false);
  readonly encontrados = signal<readonly { id: string; nome: string }[]>([]);

  private readonly buscas = new Subject<string>();

  constructor() {
    super();
    this.buscas
      .pipe(
        debounce(() => timer(ESPERA_DA_BUSCA_MS)),
        switchMap((busca) =>
          busca.trim().length < 2
            ? of({ itens: [] })
            : this.api
                .get('/api/alunos', { consulta: { busca: busca.trim(), limite: 5 } })
                .pipe(catchError(() => of({ itens: [] }))),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(({ itens }) => this.encontrados.set(itens.map(({ id, nome }) => ({ id, nome }))));
  }

  buscarAlunos(busca: string): void {
    this.buscas.next(busca);
  }

  adicionarMembro(grupoId: string, alunoId: string) {
    return this.processar(
      this.api.post(
        '/api/marketing/grupos/{id}/membros',
        { alunoIds: [alunoId] },
        { caminho: { id: grupoId } },
      ),
    ).pipe(
      tap(() => {
        this.carregarMembros(grupoId, false);
        this.carregar(false);
      }),
    );
  }

  carregar(comEspera = true): void {
    if (comEspera) {
      this.estado.set('carregando');
    }
    this.aoCarregar(
      forkJoin({
        grupos: this.api.get('/api/marketing/grupos'),
        opcoes: this.api.get('/api/marketing/grupos/opcoes'),
      }),
      ({ grupos, opcoes }) => {
        this.grupos.set(grupos);
        this.opcoes.set(opcoes);
      },
    );
  }

  criar(dados: DadosDoGrupo) {
    return this.processar(this.api.post('/api/marketing/grupos', dados)).pipe(
      tap(() => this.carregar(false)),
    );
  }

  avisar(id: string, texto: string, agendarPara?: string) {
    return this.processar(
      this.api.post(
        '/api/marketing/grupos/{id}/avisos',
        { texto, ...(agendarPara ? { agendarPara } : {}) },
        { caminho: { id } },
      ),
    ).pipe(tap(() => this.carregar(false)));
  }

  carregarMembros(id: string, limpar = true): void {
    if (limpar) {
      this.membros.set(null);
    }
    this.erroDosMembros.set(false);
    this.api
      .get('/api/marketing/grupos/{id}/membros', { caminho: { id } })
      .pipe(
        catchError(() => {
          this.erroDosMembros.set(true);
          return EMPTY;
        }),
      )
      .subscribe((membros) => this.membros.set(membros));
  }

  confirmarMembro(grupoId: string, alunoId: string) {
    return this.processar(
      this.api.put(
        '/api/marketing/grupos/{id}/membros/{alunoId}',
        { situacao: 'membro' },
        { caminho: { id: grupoId, alunoId } },
      ),
    ).pipe(tap(() => this.carregarMembros(grupoId, false)));
  }

  removerMembro(grupoId: string, alunoId: string) {
    return this.processar(
      this.api.delete('/api/marketing/grupos/{id}/membros/{alunoId}', {
        caminho: { id: grupoId, alunoId },
      }),
    ).pipe(
      tap(() => {
        this.carregarMembros(grupoId, false);
        this.carregar(false);
      }),
    );
  }
}

@Injectable()
export class ResultadosStore extends StoreDeAba {
  readonly resultados = signal<Resultados | null>(null);
  readonly agenda = signal<Agenda | null>(null);
  readonly modelos = signal<readonly ModeloDeArte[]>([]);

  carregar(): void {
    this.estado.set('carregando');
    this.aoCarregar(
      forkJoin({
        resultados: this.api.get('/api/marketing/resultados', { consulta: { mes: mesAtual() } }),
        agenda: this.api.get('/api/marketing/agenda'),
        modelos: this.api.get('/api/marketing/modelos-de-arte'),
      }),
      ({ resultados, agenda, modelos }) => {
        this.resultados.set(resultados);
        this.agenda.set(agenda);
        this.modelos.set(modelos);
      },
    );
  }
}

@Injectable()
export class ConfiguracoesDoMarketingStore extends StoreDeAba {
  readonly salva = signal<Configuracao | null>(null);
  readonly canais = signal<readonly Canal[]>([]);

  carregar(aoPronto: (configuracao: Configuracao) => void): void {
    this.estado.set('carregando');
    this.aoCarregar(
      forkJoin({
        configuracao: this.api.get('/api/marketing/configuracoes'),
        canais: this.api.get('/api/marketing/canais'),
      }),
      ({ configuracao: { regras, identidade }, canais }) => {
        this.salva.set({ regras, identidade });
        this.canais.set(canais);
        aoPronto({ regras, identidade });
      },
    );
  }

  salvar({ regras, identidade }: Configuracao) {
    return this.processar(
      this.api.put('/api/marketing/configuracoes', { regras, identidade }),
    ).pipe(tap((salva) => this.salva.set({ regras: salva.regras, identidade: salva.identidade })));
  }
}
