import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { FEATURE_FLAGS } from '@gymos/shared-forms';
import { catchError, forkJoin, map, type Observable, of, throwError } from 'rxjs';
import { diaEMes, diaEmSaoPaulo, horaCurta, quandoSera } from '../../../core/datas';
import { criarRecurso } from '../../../core/recurso';

export interface DadosDoInicio {
  contrato: Schemas['MeuContratoDto'] | null;
  /** Nula quando o aluno não tem ficha ativa. */
  ficha: Schemas['FichaDoAppDto'] | null;
  desempenho: Schemas['DesempenhoDoAlunoDto'] | null;
  reserva: Schemas['ReservaDoAppDto'] | null;
}

@Injectable()
export class InicioStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly flags = inject(FEATURE_FLAGS);

  readonly recurso = criarRecurso(() => this.buscar());

  readonly primeiroNome = computed(
    () => this.recurso.dados()?.contrato?.nome.split(' ')[0] ?? null,
  );

  readonly treinoDeHoje = computed(() => {
    const ficha = this.recurso.dados()?.ficha;
    const treino =
      ficha?.treinos.find((t) => t.nome === ficha.treinoDeHoje) ?? ficha?.treinos[0] ?? null;
    return treino
      ? {
          foco: treino.foco,
          resumo: `${treino.exercicios.length} exercícios, cerca de ${treino.duracaoEstimadaMin} min`,
        }
      : null;
  });

  readonly proximaAula = computed(() => {
    const reserva = this.recurso.dados()?.reserva;
    if (!reserva) {
      return null;
    }
    const naFila = reserva.posicaoNaFila;
    return {
      titulo: `${reserva.nome}, ${horaCurta(reserva.horario)}`,
      detalhe: `${quandoSera(reserva.data, new Date())}, ${naFila ? 'na fila de espera' : reserva.posto ? `${reserva.posto} reservada` : 'sua vaga está reservada'}`,
      selo: naFila
        ? `Fila ${naFila}º`
        : reserva.situacao === 'reservada'
          ? 'Reservado'
          : 'Confirmar',
    };
  });

  readonly desempenho = computed(() => {
    const desempenho = this.recurso.dados()?.desempenho;
    if (!desempenho) {
      return null;
    }
    const carga = desempenho.carga;
    return {
      feitos: desempenho.mes.feitos,
      meta: desempenho.mes.meta,
      percentual: desempenho.mes.percentual,
      semana: desempenho.semana.map((dia) => dia.treinou),
      carga: carga
        ? {
            exercicio: carga.exercicio,
            variacao: `${carga.variacaoKg > 0 ? '+' : ''}${carga.variacaoKg.toLocaleString('pt-BR')} kg`,
            valores: carga.pontos.map((ponto) => ponto.cargaKg),
          }
        : null,
    };
  });

  readonly avisoDoPlano = computed(() => {
    const contrato = this.recurso.dados()?.contrato;
    const fim = contrato?.contrato?.fim;
    if (!contrato?.avisarRenovacao || !fim) {
      return null;
    }
    return fim === diaEmSaoPaulo(new Date())
      ? 'Seu plano vence hoje.'
      : `Seu plano vence em ${diaEMes(fim)}.`;
  });

  private buscar(): Observable<DadosDoInicio> {
    const comAulas = this.flags.ativa('aulas');
    let falhas = 0;
    let ultimaFalha: unknown;
    // Cada cartão vive sozinho: sem rede, o treino guardado aparece e os outros ficam de fora.
    const opcional = <T>(busca: Observable<T>) =>
      busca.pipe(
        catchError((erro: unknown) => {
          if (!(erro instanceof HttpErrorResponse && erro.status === 404)) {
            falhas += 1;
            ultimaFalha = erro;
          }
          return of(null);
        }),
      );
    return forkJoin({
      contrato: opcional(this.api.get('/api/app/contrato')),
      ficha: opcional(this.api.get('/api/app/treino')),
      desempenho: opcional(this.api.get('/api/app/treino/desempenho')),
      reserva: comAulas
        ? opcional(this.api.get('/api/app/aulas/reservas')).pipe(
            map((reservas) => reservas?.[0] ?? null),
          )
        : of(null),
    }).pipe(
      map((dados) => {
        const vazio = !dados.contrato && !dados.ficha && !dados.desempenho;
        if (falhas > 0 && vazio) {
          throw ultimaFalha;
        }
        return dados;
      }),
      catchError((erro: unknown) => throwError(() => erro)),
    );
  }
}
