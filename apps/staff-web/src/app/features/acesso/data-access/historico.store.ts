import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import { catchError, finalize, forkJoin, map, of, type Subscription } from 'rxjs';
import type {
  EstadoDaTela,
  FrequenciaDoAluno,
  FrequenciaPorHorario,
  PaginaDeAlunosEmRisco,
} from '../models/acesso';
import { estadoDoErro } from '../utils/apresentacao';

const ALUNOS_POR_PAGINA = 50;
const MAXIMO_EM_RISCO = 200;

export interface ResumoDoPeriodo {
  /** Presenças (aluno-dia) do mês. */
  presencas: number;
  alunosAtivos: number;
  /** Todos os alunos da academia (a base do percentual de ativos). */
  alunos: number;
  horarioMaisCheio: FrequenciaPorHorario['horarioMaisCheio'];
}

/** Aba "Histórico de frequência": resumo do mês e frequência por aluno, paginada no servidor. */
@Injectable()
export class HistoricoStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly permissoes = inject(PERMISSION_CHECKER);
  private readonly destroyRef = inject(DestroyRef);
  private leitura: Subscription | null = null;

  readonly estado = signal<EstadoDaTela>('carregando');
  readonly mes = signal('');
  readonly resumo = signal<ResumoDoPeriodo | null>(null);
  readonly alunos = signal<readonly FrequenciaDoAluno[]>([]);
  readonly proximoCursor = signal<string | null>(null);
  readonly carregandoMais = signal(false);
  /** Nulo quando o perfil não está entre os destinatários dos alertas. */
  readonly emRisco = signal<PaginaDeAlunosEmRisco | null>(null);
  /** "Urgente após N dias" das Configurações; nulo sem acesso a elas. */
  readonly urgenteAposDias = signal<number | null>(null);

  carregar(mes = this.mes()): void {
    this.mes.set(mes);
    this.estado.set('carregando');
    this.leitura?.unsubscribe();
    this.leitura = forkJoin({
      pagina: this.lerPagina(mes),
      presencas: this.api.get('/api/acesso/frequencia/presencas-do-mes', { consulta: { mes } }),
      porHorario: this.api.get('/api/acesso/frequencia/por-horario'),
      emRisco: this.api
        .get('/api/acesso/frequencia/alunos-em-risco', { consulta: { limite: MAXIMO_EM_RISCO } })
        .pipe(catchError(() => of(null))),
      alertas: this.lerConfiguracaoDosAlertas(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ pagina, presencas, porHorario, emRisco, alertas }) => {
          this.alunos.set(pagina.itens);
          this.proximoCursor.set(pagina.proximoCursor);
          this.resumo.set({
            presencas: presencas.total,
            alunosAtivos: presencas.alunos.length,
            alunos: pagina.total,
            horarioMaisCheio: porHorario.horarioMaisCheio,
          });
          this.emRisco.set(emRisco);
          this.urgenteAposDias.set(alertas?.urgenteAposDias ?? null);
          this.estado.set('pronto');
        },
        error: (falha: unknown) => this.estado.set(estadoDoErro(falha)),
      });
  }

  carregarMais(aoFalhar: () => void): void {
    const cursor = this.proximoCursor();
    if (!cursor || this.carregandoMais()) {
      return;
    }
    this.carregandoMais.set(true);
    this.lerPagina(this.mes(), cursor)
      .pipe(
        finalize(() => this.carregandoMais.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pagina) => {
          this.alunos.update((atuais) => [...atuais, ...pagina.itens]);
          this.proximoCursor.set(pagina.proximoCursor);
        },
        error: aoFalhar,
      });
  }

  private lerPagina(mes: string, cursor?: string) {
    return this.api.get('/api/acesso/frequencia/por-aluno', {
      consulta: { mes, limite: ALUNOS_POR_PAGINA, ...(cursor ? { cursor } : {}) },
    });
  }

  private lerConfiguracaoDosAlertas() {
    if (!this.permissoes.pode('configuracoes.alertas:ver')) {
      return of(null);
    }
    return this.api.get('/api/configuracoes/alertas').pipe(
      map((config): Schemas['ConfiguracaoDosAlertasDto'] | null => config),
      catchError(() => of(null)),
    );
  }
}
