import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import {
  catchError,
  debounce,
  EMPTY,
  finalize,
  forkJoin,
  map,
  type Observable,
  of,
  Subject,
  switchMap,
  tap,
  timer,
} from 'rxjs';
import type { ConfiguracaoDePersonal } from '../models/personal';
import type {
  AlunoEncontrado,
  AvaliacaoAberta,
  AvaliacaoNaLista,
  ConfiguracaoDeAvaliacoes,
  EstadoDaTela,
  NovaAvaliacao,
  OpcoesDaAvaliacao,
  Profissional,
  ResumoDasAvaliacoes,
  TipoQueVe,
} from '../models/saude';
import type { ConfiguracaoDaAgenda, ConfiguracaoDeNutricao } from '../models/nutricao';
import { estadoDoErro } from '../utils/apresentacao';

export const ESPERA_DA_DIGITACAO_MS = 300;
const ALUNOS_NA_BUSCA = 6;

export interface PesoEAltura {
  pesoDecimos: number;
  alturaCm: number;
}

/** Aba Avaliações físicas: indicadores, avaliações recentes e o formulário. */
@Injectable()
export class AvaliacoesStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly resumo = signal<ResumoDasAvaliacoes | null>(null);
  readonly avaliacoes = signal<readonly AvaliacaoNaLista[]>([]);
  readonly proximoCursor = signal<string | null>(null);
  readonly opcoes = signal<OpcoesDaAvaliacao | null>(null);
  readonly profissionais = signal<readonly Profissional[]>([]);
  readonly encontrados = signal<readonly AlunoEncontrado[]>([]);
  /** IMC em décimos, calculado pela API; nulo sem peso e altura válidos. */
  readonly imc = signal<number | null>(null);
  readonly salvando = signal(false);

  private readonly buscas = new Subject<string>();
  private readonly medidas = new Subject<PesoEAltura | null>();

  constructor() {
    const destruicao = inject(DestroyRef);
    // `debounce(() => timer())` e não `debounceTime`: com o relógio fixo do E2E este não emite (T15b).
    this.buscas
      .pipe(
        debounce(() => timer(ESPERA_DA_DIGITACAO_MS)),
        switchMap((busca) =>
          busca.length < 2
            ? of([])
            : this.api.get('/api/alunos', { consulta: { busca, limite: ALUNOS_NA_BUSCA } }).pipe(
                map((pagina) => pagina.itens.map(({ id, nome }) => ({ id, nome }))),
                catchError(() => of([])),
              ),
        ),
        takeUntilDestroyed(destruicao),
      )
      .subscribe((alunos) => this.encontrados.set(alunos));
    this.medidas
      .pipe(
        debounce(() => timer(ESPERA_DA_DIGITACAO_MS)),
        switchMap((corpo) =>
          corpo
            ? this.api.post('/api/saude/avaliacoes/imc', corpo).pipe(
                map(({ imcDecimos }) => imcDecimos),
                catchError(() => of(null)),
              )
            : of(null),
        ),
        takeUntilDestroyed(destruicao),
      )
      .subscribe((imc) => this.imc.set(imc));
  }

  carregar(comEspera = true): void {
    if (comEspera) {
      this.estado.set('carregando');
    }
    forkJoin({
      resumo: this.api.get('/api/saude/avaliacoes/resumo'),
      pagina: this.api.get('/api/saude/avaliacoes'),
    })
      .pipe(
        tap(({ resumo, pagina }) => {
          this.resumo.set(resumo);
          this.avaliacoes.set(pagina.itens);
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

  /** Só para quem registra: campos obrigatórios, padrões e quem pode ser o avaliador. */
  carregarFormulario(): void {
    this.api
      .get('/api/saude/avaliacoes/opcoes')
      .pipe(
        tap((opcoes) => this.opcoes.set(opcoes)),
        switchMap((opcoes) =>
          opcoes.avaliadorPadraoId ? of([]) : this.api.get('/api/funcionarios/profissionais'),
        ),
        catchError(() => of([])),
      )
      .subscribe((profissionais) => this.profissionais.set(profissionais));
  }

  carregarMais(): void {
    const cursor = this.proximoCursor();
    if (!cursor) {
      return;
    }
    this.api
      .get('/api/saude/avaliacoes', { consulta: { cursor } })
      .pipe(catchError(() => EMPTY))
      .subscribe((pagina) => {
        this.avaliacoes.update((atuais) => [...atuais, ...pagina.itens]);
        this.proximoCursor.set(pagina.proximoCursor);
      });
  }

  buscarAlunos(termo: string): void {
    this.encontrados.set([]);
    this.buscas.next(termo.trim());
  }

  calcularImc(medidas: PesoEAltura | null): void {
    if (!medidas) {
      this.imc.set(null);
    }
    this.medidas.next(medidas);
  }

  autorizacaoDoAluno(alunoId: string): Observable<boolean> {
    return this.api
      .get('/api/saude/avaliacoes/alunos/{alunoId}/autorizacao', { caminho: { alunoId } })
      .pipe(
        map(({ autorizado }) => autorizado),
        catchError(() => of(false)),
      );
  }

  abrir(id: string): Observable<AvaliacaoAberta> {
    return this.api.get('/api/saude/avaliacoes/{id}', { caminho: { id } });
  }

  registrar(avaliacao: NovaAvaliacao): Observable<unknown> {
    this.salvando.set(true);
    return this.api.post('/api/saude/avaliacoes', avaliacao).pipe(
      tap(() => this.carregar(false)),
      finalize(() => this.salvando.set(false)),
    );
  }
}

/** Aba Configurações: blocos "Avaliações físicas", "Privacidade" e "Nutrição". */
@Injectable()
export class ConfiguracaoDaSaudeStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly configuracao = signal<ConfiguracaoDeAvaliacoes | null>(null);
  readonly quemVe = signal<readonly TipoQueVe[]>([]);
  readonly nutricao = signal<ConfiguracaoDaAgenda | null>(null);
  readonly personal = signal<ConfiguracaoDePersonal | null>(null);
  readonly salvando = signal(false);

  carregar(): void {
    this.estado.set('carregando');
    forkJoin({
      configuracao: this.api.get('/api/saude/configuracoes/avaliacoes'),
      personal: this.api.get('/api/saude/configuracoes/personal'),
      quemVe: this.api.get('/api/saude/configuracoes/quem-pode-ver'),
      nutricao: this.api.get('/api/saude/configuracoes/nutricao'),
    })
      .pipe(
        tap(({ configuracao, quemVe, nutricao, personal }) => {
          this.configuracao.set(configuracao);
          this.personal.set(personal);
          this.nutricao.set(nutricao);
          this.quemVe.set(quemVe);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  /** Grava o que veio: as regras, a agenda e quem pode ver (cada um com a sua permissão). */
  salvar(
    configuracao: ConfiguracaoDeAvaliacoes | null,
    tipoDeAcessoIds: string[] | null,
    nutricao: ConfiguracaoDeNutricao | null,
    personal: ConfiguracaoDePersonal | null,
  ): Observable<unknown> {
    this.salvando.set(true);
    const regras: Observable<unknown> = configuracao
      ? this.api
          .put('/api/saude/configuracoes/avaliacoes', configuracao)
          .pipe(tap((salva) => this.configuracao.set(salva)))
      : of(null);
    const agenda: Observable<unknown> = nutricao
      ? this.api
          .put('/api/saude/configuracoes/nutricao', nutricao)
          .pipe(tap((salva) => this.nutricao.set(salva)))
      : of(null);
    const sessoes: Observable<unknown> = personal
      ? this.api
          .put('/api/saude/configuracoes/personal', personal)
          .pipe(tap((salva) => this.personal.set(salva)))
      : of(null);
    return regras.pipe(
      switchMap(() => agenda),
      switchMap(() => sessoes),
      switchMap(() =>
        tipoDeAcessoIds
          ? this.api
              .put('/api/saude/configuracoes/quem-pode-ver', { tipoDeAcessoIds })
              .pipe(tap((quemVe) => this.quemVe.set(quemVe)))
          : of(null),
      ),
      finalize(() => this.salvando.set(false)),
    );
  }
}
