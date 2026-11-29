import { Injectable } from '@nestjs/common';
import type { ProvedorDeResumoDoDia, ResumoDoDia } from '../../platform/application/inicio';
import { Frequencia } from '../application/frequencia';

/** "Check-ins até agora" e o gráfico de frequência por horário do Início (T23a → T18). */
@Injectable()
export class FrequenciaNoInicio implements ProvedorDeResumoDoDia {
  readonly nome = 'acesso.frequencia';
  readonly permissoes = ['acesso:ver'] as const;

  constructor(private readonly frequencia: Frequencia) {}

  async resumo(): Promise<ResumoDoDia> {
    // Em série: as duas leituras usam a conexão da transação.
    const hoje = await this.frequencia.checkinsDeHoje();
    const porHorario = await this.frequencia.frequenciaPorHorario();
    return {
      indicadores: [
        { chave: 'checkins', rotulo: 'Check-ins até agora', valor: hoje.liberados, ordem: 1 },
      ],
      frequenciaPorHorario: {
        dias: porHorario.dias,
        faixas: porHorario.faixas.map(({ hora, mediaPorDia }) => ({ hora, mediaPorDia })),
        horarioMaisCheio: porHorario.horarioMaisCheio,
      },
    };
  }
}
