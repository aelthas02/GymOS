import { inject, Injectable, signal } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { catchError, EMPTY, finalize, forkJoin, type Observable, of, tap } from 'rxjs';
import type {
  AulasCadastradas,
  AulasDeHoje,
  DadosDaAula,
  DetalheDaOcorrencia,
  EstadoDaTela,
  GradeDaSemana,
  Professor,
  RegrasDasAulas,
} from '../models/aulas';
import { estadoDoErro } from '../utils/apresentacao';

/** Grade semanal: a semana, os professores e o formulário "Nova aula". */
@Injectable()
export class GradeStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly grade = signal<GradeDaSemana | null>(null);
  readonly professores = signal<readonly Professor[]>([]);
  readonly padraoDoLembrete = signal(15);
  readonly salvando = signal(false);

  carregar(semana?: string, comEspera = true): void {
    if (comEspera) {
      this.estado.set('carregando');
    }
    this.api
      .get('/api/aulas/grade', { consulta: semana ? { semana } : {} })
      .pipe(
        tap((grade) => {
          this.grade.set(grade);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  /** O que o painel precisa; se falhar, ele abre sem professores e com o padrão de 15 min. */
  carregarDoPainel(): void {
    forkJoin({
      professores: this.api
        .get('/api/funcionarios/profissionais', { consulta: { cargo: 'professor' } })
        .pipe(catchError(() => of<Professor[]>([]))),
      regras: this.api.get('/api/aulas/configuracoes').pipe(catchError(() => of(null))),
    }).subscribe(({ professores, regras }) => {
      this.professores.set(professores);
      if (regras) {
        this.padraoDoLembrete.set(regras.lembreteMinutos);
      }
    });
  }

  salvar(dados: DadosDaAula, id: string | null): Observable<unknown> {
    this.salvando.set(true);
    const pedido: Observable<unknown> = id
      ? this.api.put('/api/aulas/{id}', dados, { caminho: { id } })
      : this.api.post('/api/aulas', dados);
    return pedido.pipe(
      tap(() => this.carregar(this.grade()?.inicio, false)),
      finalize(() => this.salvando.set(false)),
    );
  }
}

/** Aulas cadastradas: KPIs e tabela. */
@Injectable()
export class CadastradasStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly painel = signal<AulasCadastradas | null>(null);
  readonly excluindo = signal(false);

  carregar(comEspera = true): void {
    if (comEspera) {
      this.estado.set('carregando');
    }
    this.api
      .get('/api/aulas')
      .pipe(
        tap((painel) => {
          this.painel.set(painel);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  excluir(id: string): Observable<unknown> {
    this.excluindo.set(true);
    return this.api.delete('/api/aulas/{id}', { caminho: { id } }).pipe(
      tap(() => this.carregar(false)),
      finalize(() => this.excluindo.set(false)),
    );
  }
}

/** Reservas e presença: as aulas de hoje e a aula escolhida. */
@Injectable()
export class ReservasStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly hoje = signal<AulasDeHoje | null>(null);
  readonly detalhe = signal<DetalheDaOcorrencia | null>(null);
  readonly processando = signal(false);

  /** Abre a aula pedida (a que veio da grade) ou a primeira de hoje. */
  carregar(preferida?: { aulaId: string; data: string }): void {
    this.estado.set('carregando');
    this.api
      .get('/api/aulas/hoje')
      .pipe(
        tap((hoje) => {
          this.hoje.set(hoje);
          const primeira = preferida ?? hoje.aulas[0];
          if (primeira) {
            this.selecionar(primeira.aulaId, primeira.data);
          } else {
            this.detalhe.set(null);
            this.estado.set('pronto');
          }
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  selecionar(aulaId: string, data: string): void {
    this.api
      .get('/api/aulas/{id}/ocorrencias/{data}', { caminho: { id: aulaId, data } })
      .pipe(
        tap((detalhe) => {
          this.detalhe.set(detalhe);
          this.estado.set('pronto');
        }),
        catchError((falha: unknown) => {
          this.estado.set(estadoDoErro(falha));
          return EMPTY;
        }),
      )
      .subscribe();
  }

  marcarPresenca(reservaId: string): Observable<unknown> {
    this.processando.set(true);
    return this.api
      .post('/api/aulas/reservas/{id}/presenca', undefined as never, {
        caminho: { id: reservaId },
      })
      .pipe(
        tap(() => this.atualizar()),
        finalize(() => this.processando.set(false)),
      );
  }

  reservar(alunoId: string): Observable<{ situacao: string; posicaoNaFila: number | null }> {
    const aula = this.detalhe();
    if (!aula) {
      return EMPTY;
    }
    this.processando.set(true);
    return this.api
      .post(
        '/api/aulas/{id}/ocorrencias/{data}/reservas',
        { alunoId },
        { caminho: { id: aula.aulaId, data: aula.data } },
      )
      .pipe(
        tap(() => this.atualizar()),
        finalize(() => this.processando.set(false)),
      );
  }

  /** Relê a aula aberta e a ocupação do dia, sem voltar ao esqueleto. */
  private atualizar(): void {
    const aula = this.detalhe();
    if (aula) {
      this.selecionar(aula.aulaId, aula.data);
    }
    this.api
      .get('/api/aulas/hoje')
      .pipe(catchError(() => EMPTY))
      .subscribe((hoje) => this.hoje.set(hoje));
  }
}

/** Regras das aulas. */
@Injectable()
export class RegrasStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly regras = signal<RegrasDasAulas | null>(null);
  readonly salvando = signal(false);

  carregar(): void {
    this.estado.set('carregando');
    this.api
      .get('/api/aulas/configuracoes')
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

  salvar(regras: RegrasDasAulas): Observable<RegrasDasAulas> {
    this.salvando.set(true);
    return this.api.put('/api/aulas/configuracoes', regras).pipe(
      tap((salvas) => this.regras.set(salvas)),
      finalize(() => this.salvando.set(false)),
    );
  }
}
