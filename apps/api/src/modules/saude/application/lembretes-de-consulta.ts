import { Injectable } from '@nestjs/common';
import { Notificador } from '../../avisos/application/notificador';
import { Relogio } from '../../platform/domain/relogio';
import { diaEHorarioDe } from '../domain/agenda';
import type { Consulta } from './portas-da-nutricao';

export const chaveDoLembreteDaConsulta = (consultaId: string): string =>
  `consulta-de-nutricao:${consultaId}`;

/** "20/11 às 09h00". */
function quando(instante: Date): string {
  const { data, horario } = diaEHorarioDe(instante);
  return `${data.slice(8)}/${data.slice(5, 7)} às ${horario.replace(':', 'h')}`;
}

/**
 * Lembrete da consulta pelo `Notificador` (T13e), N horas antes. O texto não diz de que é a consulta
 * (o push passa pelo provedor do navegador). O módulo desligado cancela o envio (tipo `saude`).
 */
@Injectable()
export class LembretesDeConsulta {
  constructor(
    private readonly notificador: Notificador,
    private readonly relogio: Relogio,
  ) {}

  /** Substitui o lembrete pendente; sem hora futura (ou desligado), só cancela. */
  async reagendar(consulta: Consulta, horasAntes: number): Promise<void> {
    const hora = new Date(consulta.inicio.getTime() - horasAntes * 60 * 60 * 1000);
    if (horasAntes === 0 || hora.getTime() <= this.relogio.agora().getTime()) {
      await this.cancelar(consulta.id);
      return;
    }
    await this.notificador.notificarEm(
      hora,
      {
        destinatario: { tipo: 'aluno', id: consulta.alunoId },
        tipo: 'saude',
        titulo: 'Lembrete de consulta',
        texto: `Você tem uma consulta marcada em ${quando(consulta.inicio)}. Veja em Saúde.`,
        link: '/saude',
        push: true,
      },
      { chave: chaveDoLembreteDaConsulta(consulta.id) },
    );
  }

  async cancelar(consultaId: string): Promise<void> {
    await this.notificador.cancelarAgendamentos(chaveDoLembreteDaConsulta(consultaId));
  }
}
