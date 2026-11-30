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
  ConsultaAberta,
  ConsultaDeNutricao,
  GradeDeNutricao,
  HorarioDaConsulta,
  NovaConsulta,
  NovoPlano,
  PagamentoDeConsulta,
  PlanoAberto,
  PlanoNaLista,
  ResumoDaNutricao,
} from '../models/nutricao';
import type { AlunoEncontrado, EstadoDaTela } from '../models/saude';
import { estadoDoErro } from '../utils/apresentacao';
import { ESPERA_DA_DIGITACAO_MS } from './saude.store';

const ALUNOS_NA_BUSCA = 6;

/** Aba Nutrição: indicadores, consultas, planos alimentares e a agenda da semana. */
@Injectable()
export class NutricaoStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly resumo = signal<ResumoDaNutricao | null>(null);
  readonly consultas = signal<readonly ConsultaDeNutricao[]>([]);
  readonly agenda = signal<GradeDeNutricao | null>(null);
  /** Nulo para quem não vê dado de saúde: a lista nem é pedida. */
  readonly planos = signal<readonly PlanoNaLista[] | null>(null);
  readonly proximoCursor = signal<string | null>(null);
  readonly encontrados = signal<readonly AlunoEncontrado[]>([]);
  readonly horarios = signal<readonly string[]>([]);
  readonly ocupado = signal(false);

  private podeVerPlanos = false;
  private readonly buscas = new Subject<string>();
  private readonly dias = new Subject<string>();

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
    this.dias
      .pipe(
        switchMap((data) =>
          data
            ? this.api.get('/api/saude/nutricao/horarios', { consulta: { data } }).pipe(
                map(({ horarios }) => horarios),
                catchError(() => of([])),
              )
            : of([]),
        ),
        takeUntilDestroyed(destruicao),
      )
      .subscribe((horarios) => this.horarios.set(horarios));
  }

  carregar(podeVerPlanos: boolean, comEspera = true): void {
    this.podeVerPlanos = podeVerPlanos;
    if (comEspera) {
      this.estado.set('carregando');
    }
    const semana = comEspera ? undefined : this.agenda()?.semana;
    forkJoin({
      resumo: this.api.get('/api/saude/nutricao/resumo'),
      consultas: this.api.get('/api/saude/nutricao/consultas'),
      agenda: this.api.get('/api/saude/nutricao/agenda', { consulta: { semana } }),
      planos: podeVerPlanos ? this.api.get('/api/saude/nutricao/planos') : of(null),
    })
      .pipe(
        tap(({ resumo, consultas, agenda, planos }) => {
          this.resumo.set(resumo);
          this.consultas.set(consultas);
          this.agenda.set(agenda);
          this.planos.set(planos?.itens ?? null);
          this.proximoCursor.set(planos?.proximoCursor ?? null);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  /** A semana anterior ou a seguinte à mostrada. */
  mostrarSemana(semana: string): void {
    this.api
      .get('/api/saude/nutricao/agenda', { consulta: { semana } })
      .pipe(catchError(() => EMPTY))
      .subscribe((agenda) => this.agenda.set(agenda));
  }

  maisPlanos(): void {
    const cursor = this.proximoCursor();
    if (!cursor) {
      return;
    }
    this.api
      .get('/api/saude/nutricao/planos', { consulta: { cursor } })
      .pipe(catchError(() => EMPTY))
      .subscribe((pagina) => {
        this.planos.update((atuais) => [...(atuais ?? []), ...pagina.itens]);
        this.proximoCursor.set(pagina.proximoCursor);
      });
  }

  buscarAlunos(termo: string): void {
    this.encontrados.set([]);
    this.buscas.next(termo.trim());
  }

  buscarHorarios(data: string): void {
    this.horarios.set([]);
    this.dias.next(data);
  }

  autorizacaoDoAluno(alunoId: string): Observable<boolean> {
    return this.api
      .get('/api/saude/avaliacoes/alunos/{alunoId}/autorizacao', { caminho: { alunoId } })
      .pipe(
        map(({ autorizado }) => autorizado),
        catchError(() => of(false)),
      );
  }

  abrirConsulta(id: string): Observable<ConsultaAberta> {
    return this.api.get('/api/saude/nutricao/consultas/{id}', { caminho: { id } });
  }

  abrirPlano(id: string): Observable<PlanoAberto> {
    return this.api.get('/api/saude/nutricao/planos/{id}', { caminho: { id } });
  }

  agendar(consulta: NovaConsulta): Observable<unknown> {
    return this.gravar(this.api.post('/api/saude/nutricao/consultas', consulta));
  }

  remarcar(id: string, horario: HorarioDaConsulta): Observable<unknown> {
    return this.gravar(
      this.api.put('/api/saude/nutricao/consultas/{id}/horario', horario, { caminho: { id } }),
    );
  }

  confirmar(id: string): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/nutricao/consultas/{id}/confirmacao', undefined as never, {
        caminho: { id },
      }),
    );
  }

  registrarPresenca(id: string): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/nutricao/consultas/{id}/presenca', undefined as never, {
        caminho: { id },
      }),
    );
  }

  cancelar(id: string): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/nutricao/consultas/{id}/cancelamento', undefined as never, {
        caminho: { id },
      }),
    );
  }

  receber(id: string, pagamento: PagamentoDeConsulta): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/nutricao/consultas/{id}/pagamento', pagamento, {
        caminho: { id },
      }),
    );
  }

  criarPlano(plano: NovoPlano): Observable<unknown> {
    return this.gravar(this.api.post('/api/saude/nutricao/planos', plano));
  }

  definirSituacaoDoPlano(id: string, situacao: 'ativo' | 'revisar'): Observable<unknown> {
    return this.gravar(
      this.api.put('/api/saude/nutricao/planos/{id}/situacao', { situacao }, { caminho: { id } }),
    );
  }

  enviarPlano(id: string): Observable<unknown> {
    return this.gravar(
      this.api.post('/api/saude/nutricao/planos/{id}/envio', undefined as never, {
        caminho: { id },
      }),
    );
  }

  /** Grava e recarrega a tela sem voltar ao esqueleto, na semana que está à mostra. */
  private gravar(pedido: Observable<unknown>): Observable<unknown> {
    this.ocupado.set(true);
    return pedido.pipe(
      tap(() => this.carregar(this.podeVerPlanos, false)),
      finalize(() => this.ocupado.set(false)),
    );
  }
}
