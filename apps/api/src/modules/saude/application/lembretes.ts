import { Injectable } from '@nestjs/common';
import { Notificador } from '../../avisos/application/notificador';
import { Relogio } from '../../platform/domain/relogio';
import { diaDoAviso } from '../domain/avaliacao';
import type { ConfiguracaoDeAvaliacoes } from '../domain/configuracao';
import type { ResumoDaAvaliacao } from './portas';

/** O aviso sai às 09:00 de São Paulo (UTC−3, sem horário de verão desde 2019). */
const HORA_DO_AVISO = 'T09:00:00-03:00';

export const chaveDoLembrete = (alunoId: string): string => `avaliacao-fisica:${alunoId}`;

/**
 * O lembrete de refazer a avaliação, pelo `Notificador` (T13e): um pendente por aluno, o da avaliação
 * mais recente. O texto não leva dado de saúde (o push passa pelo provedor do navegador).
 */
@Injectable()
export class LembretesDeAvaliacao {
  constructor(
    private readonly notificador: Notificador,
    private readonly relogio: Relogio,
  ) {}

  /** Substitui o lembrete pendente do aluno pelo da `ultima`; sem hora futura, só cancela. */
  async reagendar(ultima: ResumoDaAvaliacao, config: ConfiguracaoDeAvaliacoes): Promise<void> {
    const dia = diaDoAviso(ultima.data, config.periodicidadeDias, config.avisoAntesDias);
    const quando = new Date(`${dia}${HORA_DO_AVISO}`);
    if (quando.getTime() <= this.relogio.agora().getTime()) {
      await this.cancelar(ultima.alunoId);
      return;
    }
    await this.notificador.notificarEm(
      quando,
      {
        destinatario: { tipo: 'aluno', id: ultima.alunoId },
        tipo: 'saude',
        titulo: 'Avaliação física',
        texto: 'Está chegando a hora de refazer a sua avaliação. Veja em Saúde.',
        link: '/saude',
        push: true,
      },
      { chave: chaveDoLembrete(ultima.alunoId) },
    );
  }

  async cancelar(alunoId: string): Promise<void> {
    await this.notificador.cancelarAgendamentos(chaveDoLembrete(alunoId));
  }
}
