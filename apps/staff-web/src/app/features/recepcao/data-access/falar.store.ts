import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import {
  catchError,
  debounce,
  map,
  of,
  Subject,
  type Subscription,
  switchMap,
  tap,
  timer,
} from 'rxjs';
import { FluxoSse } from '../../../core/fluxo-sse';
import type {
  ContadoresDeConversa,
  Conversa,
  DetalheDaConversa,
  EstadoDaTela,
  FiltroDeConversa,
  MensagemAoVivoDaRecepcao,
  PagamentoNoBalcao,
} from '../models/recepcao';
import { estadoDoErro } from './estado-do-erro';

const ESPERA_DA_BUSCA_MS = 300;
const POR_PAGINA = 30;
const MAXIMO_POR_PAGINA = 100;

export type EstadoDaConversa = 'nenhuma' | 'carregando' | 'erro' | 'pronta';

interface PedidoDeLista {
  /** Quanto esperar antes de ler (digitação na busca). */
  esperaMs: number;
  /** Continua de onde a lista parou ("Mostrar mais"). */
  cursor?: string;
}

/**
 * Falar com aluno: a lista de conversas (filtro e busca no servidor), a conversa aberta e as ações,
 * que são os casos de uso da Cobrança (T19). As respostas do aluno chegam pelo SSE da Recepção.
 */
@Injectable()
export class FalarStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly sse = inject(FluxoSse);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pedidosDeLista = new Subject<PedidoDeLista>();
  private readonly pedidosDeConversa = new Subject<string | null>();
  private assinatura: Subscription | null = null;

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly filtro = signal<FiltroDeConversa>('todos');
  readonly busca = signal('');
  readonly conversas = signal<readonly Conversa[]>([]);
  readonly contadores = signal<ContadoresDeConversa | null>(null);
  readonly proximoCursor = signal<string | null>(null);
  readonly selecionado = signal<string | null>(null);
  readonly conversa = signal<DetalheDaConversa | null>(null);
  readonly estadoDaConversa = signal<EstadoDaConversa>('nenhuma');
  readonly semConexao = signal(false);

  constructor() {
    this.pedidosDeLista
      .pipe(
        debounce((pedido) => timer(pedido.esperaMs)),
        switchMap((pedido) =>
          this.lerLista(pedido.cursor).pipe(
            map((pagina) => ({ pagina, pedido, falha: null as unknown })),
            catchError((falha: unknown) => of({ pagina: null, pedido, falha })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ pagina, pedido, falha }) => {
        if (!pagina) {
          // Releitura que falha mantém o que já está na tela.
          if (this.estado() === 'carregando') {
            this.estado.set(estadoDoErro(falha));
          }
          return;
        }
        this.conversas.update((atuais) =>
          pedido.cursor ? [...atuais, ...pagina.itens] : pagina.itens,
        );
        this.contadores.set(pagina.contadores);
        this.proximoCursor.set(pagina.proximoCursor);
        if (this.estado() === 'carregando') {
          this.estado.set('pronto');
          const primeira = pagina.itens[0];
          if (!this.selecionado() && primeira) {
            this.selecionar(primeira.alunoId);
          }
          this.ligar();
        }
      });

    this.pedidosDeConversa
      .pipe(
        switchMap((alunoId) =>
          alunoId === null
            ? of(null)
            : this.api.get('/api/recepcao/conversas/{alunoId}', { caminho: { alunoId } }).pipe(
                catchError(() => {
                  if (this.conversa()?.aluno.id !== alunoId) {
                    this.estadoDaConversa.set('erro');
                  }
                  return of(null);
                }),
              ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((detalhe) => {
        if (detalhe && detalhe.aluno.id === this.selecionado()) {
          this.conversa.set(detalhe);
          this.estadoDaConversa.set('pronta');
        }
      });
  }

  /** `alunoId` vem do link ("Cobrar" no Início, "Falar com aluno" na Recepção). */
  carregar(alunoId: string | null = this.selecionado()): void {
    this.estado.set('carregando');
    if (alunoId) {
      this.selecionar(alunoId);
    }
    this.pedidosDeLista.next({ esperaMs: 0 });
  }

  filtrar(filtro: FiltroDeConversa): void {
    this.filtro.set(filtro);
    this.pedidosDeLista.next({ esperaMs: 0 });
  }

  buscar(texto: string): void {
    this.busca.set(texto);
    this.pedidosDeLista.next({ esperaMs: ESPERA_DA_BUSCA_MS });
  }

  mostrarMais(): void {
    const cursor = this.proximoCursor();
    if (cursor) {
      this.pedidosDeLista.next({ esperaMs: 0, cursor });
    }
  }

  selecionar(alunoId: string): void {
    if (this.selecionado() !== alunoId) {
      this.selecionado.set(alunoId);
      this.conversa.set(null);
      this.estadoDaConversa.set('carregando');
    }
    this.pedidosDeConversa.next(alunoId);
  }

  enviarMensagem(alunoId: string, texto: string) {
    return this.api
      .post('/api/recepcao/conversas/{alunoId}/mensagens', { texto }, { caminho: { alunoId } })
      .pipe(tap(() => this.reler()));
  }

  enviarLink(parcelaId: string) {
    return this.api
      .post('/api/cobranca/parcelas/{id}/link', { forma: 'link' }, { caminho: { id: parcelaId } })
      .pipe(tap(() => this.reler()));
  }

  segundaViaDoBoleto(parcelaId: string) {
    return this.api
      .post(
        '/api/cobranca/parcelas/{id}/segunda-via',
        { forma: 'boleto', enviar: true },
        { caminho: { id: parcelaId } },
      )
      .pipe(tap(() => this.reler()));
  }

  lembrarVencimento(parcelaId: string) {
    return this.api
      .post('/api/cobranca/parcelas/{id}/lembrete', undefined as never, {
        caminho: { id: parcelaId },
      })
      .pipe(tap(() => this.reler()));
  }

  combinarNovaData(parcelaId: string, vencimento: string, motivo: string | undefined) {
    return this.api
      .post(
        '/api/cobranca/parcelas/{id}/nova-data',
        { vencimento, ...(motivo ? { motivo } : {}) },
        { caminho: { id: parcelaId } },
      )
      .pipe(tap(() => this.reler()));
  }

  registrarPagamento(pagamento: PagamentoNoBalcao) {
    return this.api.post('/api/cobranca/pagamentos', pagamento).pipe(tap(() => this.reler()));
  }

  /** Relê a conversa aberta e a lista, do mesmo tamanho que já está na tela. */
  private reler(): void {
    this.pedidosDeLista.next({ esperaMs: 0 });
    this.pedidosDeConversa.next(this.selecionado());
  }

  private lerLista(cursor: string | undefined) {
    const naTela = cursor ? POR_PAGINA : Math.max(POR_PAGINA, this.conversas().length);
    return this.api.get('/api/recepcao/conversas', {
      consulta: {
        filtro: this.filtro(),
        busca: this.busca().trim() || undefined,
        limite: Math.min(naTela, MAXIMO_POR_PAGINA),
        cursor,
      },
    });
  }

  private ligar(): void {
    this.assinatura ??= this.sse
      .ouvir<MensagemAoVivoDaRecepcao>('/api/recepcao/mensagens/ao-vivo/stream', ['mensagem'])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((evento) => {
        if (evento.tipo === 'desconectado' || evento.tipo === 'sem-permissao') {
          this.semConexao.set(true);
        } else if (evento.tipo === 'conectado') {
          this.semConexao.set(false);
          // O que chegou antes da assinatura ou durante uma queda não volta pelo fluxo.
          this.reler();
        } else {
          this.pedidosDeLista.next({ esperaMs: 0 });
          if (evento.mensagem.alunoId === this.selecionado()) {
            this.pedidosDeConversa.next(evento.mensagem.alunoId);
          }
        }
      });
  }
}
