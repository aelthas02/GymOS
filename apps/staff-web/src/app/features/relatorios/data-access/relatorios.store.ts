import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { filter, type Observable, switchMap, take, takeWhile, timer } from 'rxjs';
import type {
  Bloco,
  ChaveDeBloco,
  ChaveDeTabela,
  EstadoDaTela,
  EstadoDoItem,
  Exportacao,
  FiltrosDaTela,
  FormatoDeExportacao,
  Gaveta,
  OpcoesDosRelatorios,
  RelatorioSalvo,
  Tabela,
} from '../models/relatorios';
import { consultaDosFiltros, type Origem, TIPO_PADRAO } from '../utils/relatorios';

const INTERVALO_DA_EXPORTACAO_MS = 1_500;
const TENTATIVAS_DA_EXPORTACAO = 40;

/**
 * Store de `/relatorios`: opções, filtros (rascunho e aplicados), um estado por bloco (carregado
 * quando o bloco aparece), a tabela do tipo, a gaveta, os salvos e a exportação.
 */
@Injectable()
export class RelatoriosStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly fim = inject(DestroyRef);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly opcoes = signal<OpcoesDosRelatorios | null>(null);
  /** O que o usuário está editando; só vale depois de "Aplicar". */
  readonly rascunho = signal<FiltrosDaTela | null>(null);
  readonly aplicados = signal<FiltrosDaTela | null>(null);
  readonly blocos = signal<Partial<Record<ChaveDeBloco, EstadoDoItem<Bloco>>>>({});
  readonly principal = signal<EstadoDoItem<Tabela>>({ estado: 'carregando' });
  readonly gaveta = signal<Gaveta | null>(null);
  readonly salvos = signal<readonly RelatorioSalvo[]>([]);
  readonly exportando = signal<FormatoDeExportacao | null>(null);

  /** Blocos que já apareceram: são recarregados quando os filtros mudam. */
  private readonly pedidos = new Set<ChaveDeBloco>();
  private versao = 0;

  /** Todos os blocos visíveis e a tabela já responderam (para imprimir). */
  readonly tudoCarregado = computed(() => {
    const blocos = this.blocos();
    return (
      (this.opcoes()?.blocos ?? []).every(
        ({ chave }) => blocos[chave] && blocos[chave]?.estado !== 'carregando',
      ) && this.principal().estado !== 'carregando'
    );
  });

  carregar(origem: Origem | null = null): void {
    this.estado.set('carregando');
    this.api
      .get('/api/relatorios/opcoes', {
        consulta: {
          periodo: origem?.periodo,
          de: origem?.de,
          ate: origem?.ate,
        } as never,
      })
      .pipe(takeUntilDestroyed(this.fim))
      .subscribe({
        next: (opcoes) => {
          this.opcoes.set(opcoes);
          const iniciais = this.filtrosIniciais(opcoes, origem);
          this.rascunho.set(iniciais);
          this.estado.set('pronto');
          this.usar(iniciais);
          this.carregarSalvos();
        },
        error: (erro: unknown) =>
          this.estado.set(
            erro instanceof HttpErrorResponse && erro.status === 403 ? 'sem-permissao' : 'erro',
          ),
      });
  }

  private filtrosIniciais(opcoes: OpcoesDosRelatorios, origem: Origem | null): FiltrosDaTela {
    const tipo =
      opcoes.tipos.find((item) => item.chave === TIPO_PADRAO)?.chave ??
      opcoes.tipos[0]?.chave ??
      TIPO_PADRAO;
    // Academia de uma unidade só: o filtro já mostra a unidade.
    const unica = opcoes.unidades.length === 1 ? opcoes.unidades[0]?.id : undefined;
    const unidadeId = origem?.unidadeId ?? unica;
    return {
      tipo,
      de: opcoes.periodo.de,
      ate: opcoes.periodo.ate,
      agrupar: 'mes',
      ...(unidadeId ? { unidadeId } : {}),
      ...(origem?.planoId ? { planoId: origem.planoId } : {}),
      ...(origem?.forma ? { forma: origem.forma } : {}),
    };
  }

  alterar(campos: Partial<FiltrosDaTela>): void {
    this.rascunho.update((atual) => (atual ? { ...atual, ...campos } : atual));
  }

  aplicar(): void {
    const filtros = this.rascunho();
    if (filtros) {
      this.usar(filtros);
    }
  }

  limpar(): void {
    const opcoes = this.opcoes();
    if (opcoes) {
      this.rascunho.set(this.filtrosIniciais(opcoes, null));
      this.aplicar();
    }
  }

  /** Reabre um relatório salvo com os mesmos valores. */
  abrirSalvo(salvo: RelatorioSalvo): void {
    this.rascunho.set({ ...salvo.filtros });
    this.aplicar();
  }

  private usar(filtros: FiltrosDaTela): void {
    this.versao += 1;
    this.aplicados.set({ ...filtros });
    this.blocos.set({});
    for (const chave of this.pedidos) {
      this.carregarBloco(chave);
    }
    this.carregarPrincipal();
  }

  /** O bloco apareceu na tela. */
  pedirBloco(chave: ChaveDeBloco): void {
    this.pedidos.add(chave);
    if (!this.blocos()[chave]) {
      this.carregarBloco(chave);
    }
  }

  carregarBloco(chave: ChaveDeBloco): void {
    const filtros = this.aplicados();
    if (!filtros) {
      return;
    }
    const guardar = (item: EstadoDoItem<Bloco>): void =>
      this.blocos.update((atual) => ({ ...atual, [chave]: item }));
    guardar({ estado: 'carregando' });
    this.responder(
      this.api.get('/api/relatorios/blocos/{bloco}', {
        caminho: { bloco: chave },
        consulta: consultaDosFiltros(filtros) as never,
      }),
      (dados) => guardar({ estado: 'pronto', dados }),
      () => guardar({ estado: 'erro' }),
    );
  }

  carregarPrincipal(): void {
    const filtros = this.aplicados();
    const tabela = this.opcoes()?.tipos.find((tipo) => tipo.chave === filtros?.tipo)?.tabela;
    if (!filtros || !tabela) {
      this.principal.set({ estado: 'erro' });
      return;
    }
    this.principal.set({ estado: 'carregando' });
    this.responder(
      this.buscarTabela(tabela, filtros),
      (dados) => this.principal.set({ estado: 'pronto', dados }),
      () => this.principal.set({ estado: 'erro' }),
    );
  }

  /** Relatório pronto (filtros aplicados) ou o "Detalhar" de uma linha (o intervalo dela). */
  abrirGaveta(chave: ChaveDeTabela, intervalo?: { de: string; ate: string }): void {
    const aplicados = this.aplicados();
    if (!aplicados) {
      return;
    }
    const filtros = { ...aplicados, ...intervalo };
    this.gaveta.set({ chave, filtros, tabela: { estado: 'carregando' } });
    this.carregarGaveta();
  }

  carregarGaveta(): void {
    const gaveta = this.gaveta();
    if (!gaveta) {
      return;
    }
    const guardar = (tabela: EstadoDoItem<Tabela>): void =>
      this.gaveta.update((atual) =>
        atual && atual.chave === gaveta.chave && atual.filtros === gaveta.filtros
          ? { ...atual, tabela }
          : atual,
      );
    guardar({ estado: 'carregando' });
    this.responder(
      this.buscarTabela(gaveta.chave, gaveta.filtros),
      (dados) => guardar({ estado: 'pronto', dados }),
      () => guardar({ estado: 'erro' }),
    );
  }

  fecharGaveta(): void {
    this.gaveta.set(null);
  }

  private buscarTabela(chave: ChaveDeTabela, filtros: FiltrosDaTela): Observable<Tabela> {
    return this.api.get('/api/relatorios/tabelas/{tabela}', {
      caminho: { tabela: chave },
      consulta: consultaDosFiltros(filtros) as never,
    });
  }

  /** Resposta de filtros que já mudaram é descartada. */
  private responder<T>(
    pedido: Observable<T>,
    aoReceber: (dados: T) => void,
    aoFalhar: () => void,
  ): void {
    const versao = this.versao;
    pedido.pipe(takeUntilDestroyed(this.fim)).subscribe({
      next: (dados) => versao === this.versao && aoReceber(dados),
      error: () => versao === this.versao && aoFalhar(),
    });
  }

  // --- salvos --------------------------------------------------------------------------------

  private carregarSalvos(): void {
    this.api
      .get('/api/relatorios/salvos')
      .pipe(takeUntilDestroyed(this.fim))
      .subscribe({ next: (salvos) => this.salvos.set(salvos), error: () => this.salvos.set([]) });
  }

  salvar(nome: string): Observable<RelatorioSalvo> {
    return this.api.post('/api/relatorios/salvos', {
      nome,
      filtros: this.aplicados() as FiltrosDaTela,
    });
  }

  incluirSalvo(salvo: RelatorioSalvo): void {
    this.salvos.update((atual) =>
      [...atual.filter((item) => item.id !== salvo.id), salvo].sort((a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR'),
      ),
    );
  }

  excluirSalvo(id: string): Observable<unknown> {
    return this.api.delete('/api/relatorios/salvos/{id}', { caminho: { id } });
  }

  retirarSalvo(id: string): void {
    this.salvos.update((atual) => atual.filter((item) => item.id !== id));
  }

  // --- exportação ----------------------------------------------------------------------------

  /** Pede a exportação e acompanha a fila até o arquivo ficar pronto (ou falhar). */
  exportar(
    formato: FormatoDeExportacao,
    aoTerminar: (exportacao: Exportacao | null) => void,
    origem?: Pick<Gaveta, 'chave' | 'filtros'>,
  ): void {
    const filtros = origem?.filtros ?? this.aplicados();
    if (!filtros || this.exportando()) {
      return;
    }
    this.exportando.set(formato);
    const terminar = (exportacao: Exportacao | null): void => {
      this.exportando.set(null);
      aoTerminar(exportacao);
    };
    let terminou = false;
    this.api
      .post('/api/relatorios/exportacoes', {
        formato,
        filtros,
        ...(origem ? { tabela: origem.chave } : {}),
      })
      .pipe(
        switchMap(({ id }) =>
          timer(INTERVALO_DA_EXPORTACAO_MS, INTERVALO_DA_EXPORTACAO_MS).pipe(
            take(TENTATIVAS_DA_EXPORTACAO),
            switchMap(() => this.api.get('/api/relatorios/exportacoes/{id}', { caminho: { id } })),
          ),
        ),
        takeWhile((exportacao) => exportacao.situacao === 'na_fila', true),
        filter((exportacao) => exportacao.situacao !== 'na_fila'),
        takeUntilDestroyed(this.fim),
      )
      .subscribe({
        next: (exportacao) => {
          terminou = true;
          terminar(exportacao);
        },
        error: () => terminar(null),
        // A fila não entregou dentro do prazo.
        complete: () => {
          if (!terminou) {
            terminar(null);
          }
        },
      });
  }
}
