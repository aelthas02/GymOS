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
import type {
  HorarioDaSessao,
  NovaSessao,
  PacoteDeSessoes,
  PacoteVendido,
  ProfessorDoPersonal,
  RecebimentoDoPacote,
  ResumoDoPersonal,
  SessaoAberta,
  SessaoDePersonal,
  VendaDePacote,
} from '../models/personal';
import type { AlunoEncontrado, EstadoDaTela } from '../models/saude';
import { estadoDoErro } from '../utils/apresentacao';
import { ESPERA_DA_DIGITACAO_MS } from './saude.store';

const ALUNOS_NA_BUSCA = 6;

/** Aba Personal trainer: indicadores, sessões agendadas e pacotes. */
@Injectable()
export class PersonalStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly resumo = signal<ResumoDoPersonal | null>(null);
  readonly sessoes = signal<readonly SessaoDePersonal[]>([]);
  readonly pacotes = signal<readonly PacoteDeSessoes[]>([]);
  readonly proximoCursor = signal<string | null>(null);
  readonly professores = signal<readonly ProfessorDoPersonal[]>([]);
  readonly encontrados = signal<readonly AlunoEncontrado[]>([]);
  readonly ocupado = signal(false);

  private readonly buscas = new Subject<string>();

  constructor() {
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
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((alunos) => this.encontrados.set(alunos));
  }

  carregar(comEspera = true): void {
    if (comEspera) {
      this.estado.set('carregando');
    }
    forkJoin({
      resumo: this.api.get('/api/saude/personal/resumo'),
      sessoes: this.api.get('/api/saude/personal/sessoes'),
      pacotes: this.api.get('/api/saude/personal/pacotes'),
    })
      .pipe(
        tap(({ resumo, sessoes, pacotes }) => {
          this.resumo.set(resumo);
          this.sessoes.set(sessoes);
          this.pacotes.set(pacotes.itens);
          this.proximoCursor.set(pacotes.proximoCursor);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  maisPacotes(): void {
    const cursor = this.proximoCursor();
    if (!cursor) {
      return;
    }
    this.api
      .get('/api/saude/personal/pacotes', { consulta: { cursor } })
      .pipe(catchError(() => EMPTY))
      .subscribe((pagina) => {
        this.pacotes.update((atuais) => [...atuais, ...pagina.itens]);
        this.proximoCursor.set(pagina.proximoCursor);
      });
  }

  carregarProfessores(): void {
    this.api
      .get('/api/saude/personal/professores')
      .pipe(catchError(() => of([])))
      .subscribe((professores) => this.professores.set(professores));
  }

  buscarAlunos(termo: string): void {
    this.encontrados.set([]);
    this.buscas.next(termo.trim());
  }

  abrirSessao(id: string): Observable<SessaoAberta> {
    return this.api.get('/api/saude/personal/sessoes/{id}', { caminho: { id } });
  }

  agendar(sessao: NovaSessao): Observable<unknown> {
    return this.gravar(this.api.post('/api/saude/personal/sessoes', sessao));
  }

  confirmar(id: string): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/personal/sessoes/{id}/confirmacao', undefined as never, {
        caminho: { id },
      }),
    );
  }

  registrarPresenca(id: string): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/personal/sessoes/{id}/presenca', undefined as never, {
        caminho: { id },
      }),
    );
  }

  cancelar(id: string): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/personal/sessoes/{id}/cancelamento', undefined as never, {
        caminho: { id },
      }),
    );
  }

  remarcar(id: string, horario: HorarioDaSessao): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/personal/sessoes/{id}/remarcacao', horario, { caminho: { id } }),
    );
  }

  receber(id: string, recebimento: RecebimentoDoPacote): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/personal/pacotes/{id}/recebimento', recebimento, {
        caminho: { id },
      }),
    );
  }

  vender(venda: VendaDePacote): Observable<PacoteVendido> {
    return this.gravar(this.api.post('/api/saude/personal/pacotes', venda));
  }

  cancelarVenda(id: string): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/personal/pacotes/{id}/cancelamento', undefined as never, {
        caminho: { id },
      }),
    );
  }

  /** Grava e recarrega a tela sem voltar ao esqueleto. */
  private gravar<T>(pedido: Observable<T>): Observable<T> {
    this.ocupado.set(true);
    return pedido.pipe(
      tap(() => this.carregar(false)),
      finalize(() => this.ocupado.set(false)),
    );
  }
}
