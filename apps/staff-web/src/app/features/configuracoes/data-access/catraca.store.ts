import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import {
  EMPTY,
  filter,
  forkJoin,
  map,
  type Observable,
  type Subscription,
  switchMap,
  take,
  takeWhile,
  timer,
} from 'rxjs';
import type { Agente, Dispositivo, SincronizacaoDoAgente } from '../utils/apresentacao';
import { mensagemDaApi } from '../utils/erros';
import { Recurso } from './recurso';

export interface Catracas {
  readonly dispositivos: readonly Dispositivo[];
  readonly agentes: readonly Agente[];
}

export type ResultadoDoTeste = Schemas['ResultadoDoTesteDto'];

export type Teste =
  | { readonly fase: 'aguardando' }
  | { readonly fase: 'respondido'; readonly resultado: ResultadoDoTeste }
  | { readonly fase: 'erro'; readonly mensagem: string };

const INTERVALO_DA_CONSULTA_MS = 2000;
/** A API expira o teste em 60 s; a folga cobre a última consulta. */
const CONSULTAS_ATE_DESISTIR = 35;
/** A sincronização vale 10 minutos na API; a tela acompanha enquanto houver pedido pendente. */
const INTERVALO_DA_SINCRONIZACAO_MS = 3000;
const CONSULTAS_DA_SINCRONIZACAO = 210;

const pendente = (lista: readonly SincronizacaoDoAgente[]): boolean =>
  lista.some((item) => item.ultima?.estado === 'aguardando');

/**
 * Bloco "Catraca" (T23b): dados do equipamento, "Testar conexão" e "Sincronizar alunos" (E6), os dois
 * assíncronos, pelo agente no batimento.
 */
@Injectable()
export class CatracaStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly destroyRef = inject(DestroyRef);
  private consulta: Subscription | null = null;
  private acompanhamento: Subscription | null = null;

  readonly catracas = new Recurso<Catracas>(() => this.ler());
  readonly teste = signal<Teste | null>(null);
  /** `null` até a primeira leitura (ou se ela falhar: a situação é complementar). */
  readonly sincronizacoes = signal<readonly SincronizacaoDoAgente[] | null>(null);
  readonly sincronizando = signal(false);
  readonly erroDaSincronizacao = signal<string | null>(null);

  /** Lê a situação da sincronização e segue acompanhando se houver pedido pendente. */
  carregarSincronizacoes(): void {
    this.acompanhar(this.api.get('/api/agentes-da-catraca/sincronizacoes'));
  }

  /** Pede a carga completa aos agentes pareados e acompanha até todos responderem ou expirarem. */
  sincronizar(): void {
    this.sincronizando.set(true);
    this.erroDaSincronizacao.set(null);
    this.acompanhar(
      this.api
        .post('/api/agentes-da-catraca/sincronizacoes', undefined as never)
        .pipe(switchMap(() => this.api.get('/api/agentes-da-catraca/sincronizacoes'))),
      'Não foi possível pedir a sincronização.',
    );
  }

  private acompanhar(
    primeira: Observable<{ itens: SincronizacaoDoAgente[] }>,
    mensagemDeErro?: string,
  ): void {
    this.acompanhamento?.unsubscribe();
    this.acompanhamento = primeira
      .pipe(
        switchMap(({ itens }) => {
          this.sincronizacoes.set(itens);
          this.sincronizando.set(pendente(itens));
          return pendente(itens)
            ? timer(INTERVALO_DA_SINCRONIZACAO_MS, INTERVALO_DA_SINCRONIZACAO_MS).pipe(
                take(CONSULTAS_DA_SINCRONIZACAO),
                switchMap(() => this.api.get('/api/agentes-da-catraca/sincronizacoes')),
                map(({ itens: atuais }) => atuais),
                takeWhile((atuais) => pendente(atuais), true),
              )
            : EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (itens) => {
          this.sincronizacoes.set(itens);
          if (!pendente(itens)) {
            this.sincronizando.set(false);
            // O agente que respondeu também atualiza a "última sincronização" da catraca.
            this.atualizarSemSkeleton();
          }
        },
        error: (falha: unknown) => {
          this.sincronizando.set(false);
          if (mensagemDeErro) {
            this.erroDaSincronizacao.set(mensagemDaApi(falha, mensagemDeErro));
          }
        },
        complete: () => this.sincronizando.set(false),
      });
  }

  salvar(dispositivo: Dispositivo, aoSalvar: () => void): void {
    const atuais = this.catracas.dados();
    if (!atuais) {
      return;
    }
    const { id, nome, tipo, local, metodos, unidadeId, agenteId } = dispositivo;
    this.catracas.salvar(
      this.api
        .put(
          '/api/dispositivos/{id}',
          { nome, tipo, local, metodos, unidadeId, agenteId },
          { caminho: { id } },
        )
        .pipe(
          map((salvo) => ({
            ...atuais,
            dispositivos: atuais.dispositivos.map((item) => (item.id === salvo.id ? salvo : item)),
          })),
        ),
      'Não foi possível salvar a catraca.',
      aoSalvar,
    );
  }

  /** Envia o ping e consulta o resultado até o agente responder ou o teste expirar. */
  testar(id: string): void {
    this.consulta?.unsubscribe();
    this.teste.set({ fase: 'aguardando' });
    this.consulta = this.api
      .post('/api/dispositivos/{id}/testes', undefined as never, { caminho: { id } })
      .pipe(
        switchMap(({ comandoId }) =>
          timer(INTERVALO_DA_CONSULTA_MS, INTERVALO_DA_CONSULTA_MS).pipe(
            take(CONSULTAS_ATE_DESISTIR),
            switchMap(() =>
              this.api.get('/api/agentes-da-catraca/testes/{comandoId}', {
                caminho: { comandoId },
              }),
            ),
          ),
        ),
        filter((resultado) => resultado.estado !== 'aguardando'),
        take(1),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (resultado) => {
          this.teste.set({ fase: 'respondido', resultado });
          // O batimento que respondeu ao ping também atualiza a situação da catraca.
          this.atualizarSemSkeleton();
        },
        error: (falha: unknown) =>
          this.teste.set({
            fase: 'erro',
            mensagem: mensagemDaApi(falha, 'Não foi possível testar a conexão.'),
          }),
        complete: () => {
          if (this.teste()?.fase === 'aguardando') {
            this.teste.set({ fase: 'respondido', resultado: { estado: 'expirou' } });
          }
        },
      });
  }

  private ler(): Observable<Catracas> {
    return forkJoin({
      dispositivos: this.api.get('/api/dispositivos'),
      agentes: this.api.get('/api/agentes-da-catraca'),
    }).pipe(
      map(({ dispositivos, agentes }) => ({
        dispositivos: dispositivos.itens,
        agentes: agentes.itens,
      })),
    );
  }

  private atualizarSemSkeleton(): void {
    this.ler()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (catracas) => this.catracas.dados.set(catracas),
        error: () => undefined,
      });
  }
}
