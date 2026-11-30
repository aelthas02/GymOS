import { Injectable } from '@nestjs/common';
import { Notificador } from '../../avisos/application/notificador';
import { Relogio } from '../../platform/domain/relogio';
import { diaEHorarioDe } from '../domain/agenda';
import type { Sessao } from './portas-do-personal';

export const chaveDoLembreteDaSessao = (sessaoId: string): string =>
  `sessao-de-personal:${sessaoId}`;

/**
 * Lembrete da sessão pelo `Notificador` (T13e), M horas antes. O módulo desligado cancela o envio
 * (tipo `saude`).
 */
@Injectable()
export class LembretesDeSessao {
  constructor(
    private readonly notificador: Notificador,
    private readonly relogio: Relogio,
  ) {}

  /** Substitui o lembrete pendente; sem hora futura (ou desligado), só cancela. */
  async reagendar(sessao: Sessao, horasAntes: number): Promise<void> {
    const hora = new Date(sessao.inicio.getTime() - horasAntes * 60 * 60 * 1000);
    if (horasAntes === 0 || hora.getTime() <= this.relogio.agora().getTime()) {
      await this.cancelar(sessao.id);
      return;
    }
    const { data, horario } = diaEHorarioDe(sessao.inicio);
    await this.notificador.notificarEm(
      hora,
      {
        destinatario: { tipo: 'aluno', id: sessao.alunoId },
        tipo: 'saude',
        titulo: 'Lembrete de sessão',
        texto: `Sua sessão com o personal é em ${data.slice(8)}/${data.slice(5, 7)} às ${horario.replace(':', 'h')}.`,
        link: '/saude',
        push: true,
      },
      { chave: chaveDoLembreteDaSessao(sessao.id) },
    );
  }

  async cancelar(sessaoId: string): Promise<void> {
    await this.notificador.cancelarAgendamentos(chaveDoLembreteDaSessao(sessaoId));
  }
}
