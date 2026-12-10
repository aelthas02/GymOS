import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { catchError, EMPTY, type Observable, Subject, switchMap, tap } from 'rxjs';
import type { AlunoDoProfessor, EstadoDaTela, MeusAlunos } from '../models/aluno';

/** Seções da tela: "Em risco" é sem treinar há 7 dias ou mais ou índice caindo há 2 semanas. */
export type SecaoDosMeusAlunos = 'em_risco' | 'sem_treinar' | 'indice_caindo' | 'todos';

const NA_SECAO: Record<SecaoDosMeusAlunos, (aluno: AlunoDoProfessor) => boolean> = {
  em_risco: (aluno) => aluno.sinais.emRisco,
  sem_treinar: (aluno) => aluno.sinais.semTreinar,
  indice_caindo: (aluno) => aluno.sinais.indiceCaindo,
  todos: () => true,
};

/**
 * Meus alunos (`/alunos/meus`): a lista inteira vem de uma vez da API (já com índice, sinais, ficha e
 * meta) e as seções e a busca filtram aqui. Trocar de professor pede de novo.
 */
@Injectable()
export class MeusAlunosStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly painel = signal<MeusAlunos | null>(null);
  readonly secao = signal<SecaoDosMeusAlunos>('em_risco');
  readonly busca = signal('');
  /** Vazio: o padrão da API (o professor da sessão ou todos). */
  readonly professorId = signal('');

  readonly alunos = computed(() => this.painel()?.alunos ?? []);
  readonly contadores = computed<Record<SecaoDosMeusAlunos, number>>(() => {
    const alunos = this.alunos();
    return {
      em_risco: alunos.filter(NA_SECAO.em_risco).length,
      sem_treinar: alunos.filter(NA_SECAO.sem_treinar).length,
      indice_caindo: alunos.filter(NA_SECAO.indice_caindo).length,
      todos: alunos.length,
    };
  });
  readonly visiveis = computed(() => {
    const termo = normalizar(this.busca().trim());
    return this.alunos()
      .filter(NA_SECAO[this.secao()])
      .filter((aluno) => !termo || normalizar(aluno.nome).includes(termo))
      .sort(
        (a, b) =>
          Number(b.sinais.emRisco) - Number(a.sinais.emRisco) ||
          a.indice.atual - b.indice.atual ||
          a.nome.localeCompare(b.nome, 'pt-BR'),
      );
  });

  private readonly pedidos = new Subject<void>();

  constructor() {
    this.pedidos
      .pipe(
        switchMap(() => this.listar()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  carregar(): void {
    this.estado.set('carregando');
    this.pedidos.next();
  }

  escolherProfessor(id: string): void {
    this.professorId.set(id);
    this.carregar();
  }

  private listar(): Observable<unknown> {
    const professorId = this.professorId();
    return this.api
      .get('/api/acompanhamento/meus-alunos', {
        consulta: professorId ? { professorId } : {},
      })
      .pipe(
        tap((painel) => {
          this.painel.set(painel);
          // Sem ninguém em risco, a primeira seção útil é "Todos".
          if (this.estado() === 'carregando' && painel.alunos.every((a) => !a.sinais.emRisco)) {
            this.secao.set('todos');
          }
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

const normalizar = (texto: string): string =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');
