import { Injectable } from '@nestjs/common';
import { somarDias } from '../../alunos/domain/datas';
import type {
  PendenciaDoInicio,
  ProvedorDePendencias,
  ProvedorDeResumoDoDia,
  ResumoDoDia,
} from '../../platform/application/inicio';
import { FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { AgendaDasAulas, primeiroNome } from '../application/agenda';
import { diaDaSemana, diaPorExtenso, horarioDaTela, segundaDaSemanaDe } from '../domain/aula';

/** "Aula sem professor" no Início: as dos próximos 7 dias; a de hoje é urgente (T28 → T18). */
@Injectable()
export class AulasSemProfessorNoInicio implements ProvedorDePendencias {
  readonly nome = 'aulas.sem-professor';
  readonly modulo = 'aulas' as const;
  readonly permissoes = ['aulas:ver'] as const;

  constructor(
    private readonly agenda: AgendaDasAulas,
    private readonly relogio: Relogio,
  ) {}

  async pendencias(): Promise<PendenciaDoInicio[]> {
    const hoje = this.relogio.hojeEm(FUSO_PADRAO);
    const amanha = somarDias(hoje, 1);
    return (await this.agenda.semProfessorNosProximosDias()).map((item) => {
      const quando =
        item.data === hoje
          ? 'hoje'
          : item.data === amanha
            ? 'amanhã'
            : diaPorExtenso(diaDaSemana(item.data));
      return {
        id: `aula_sem_professor:${item.aula.id}:${item.data}`,
        tipo: 'aula_sem_professor',
        prioridade: item.data === hoje ? 'urgente' : 'proxima',
        data: item.inicio.toISOString(),
        titulo: 'Aula sem professor',
        detalhe: `${item.aula.nome} ${quando}, ${horarioDaTela(item.horario)}`,
        badge: item.data === hoje ? 'Hoje' : 'Em breve',
        acao: {
          rotulo: 'Escalar',
          rota: '/aulas/grade',
          parametros: { semana: segundaDaSemanaDe(item.data) },
        },
      };
    });
  }
}

/** "Aulas hoje" e a lista "Aulas do dia" do bloco "Hoje na academia" (T28 → T18). */
@Injectable()
export class AulasDoDiaNoInicio implements ProvedorDeResumoDoDia {
  readonly nome = 'aulas.do-dia';
  readonly modulo = 'aulas' as const;
  readonly permissoes = ['aulas:ver'] as const;

  constructor(private readonly agenda: AgendaDasAulas) {}

  async resumo(): Promise<ResumoDoDia> {
    const aulas = await this.agenda.hoje();
    return {
      indicadores: [{ chave: 'aulas', rotulo: 'Aulas hoje', valor: aulas.length, ordem: 2 }],
      listas: [
        {
          chave: 'aulas',
          titulo: 'Aulas do dia',
          ordem: 1,
          itens: aulas.map((item) => ({
            destaque: horarioDaTela(item.horario),
            texto: item.aula.nome,
            complemento: item.professor
              ? `Prof. ${primeiroNome(item.professor.nome)}`
              : 'Sem professor',
            alerta: item.professor === null,
          })),
        },
      ],
    };
  }
}
