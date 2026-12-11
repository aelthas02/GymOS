import { Injectable } from '@nestjs/common';
import { Notificador } from '../../avisos/application/notificador';
import { dataCivilEm, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { type Aula, horarioDaTela } from '../domain/aula';
import type { Ocorrencia, Reserva } from './portas';

const LINK = '/aulas';

/** "19/11" em São Paulo. */
const diaMes = (instante: Date): string => {
  const [, mes = '', dia = ''] = dataCivilEm(instante, FUSO_PADRAO).split('-');
  return `${dia}/${mes}`;
};

const hora = (instante: Date): string =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO_PADRAO,
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(instante)
    .replace(':', 'h');

const quandoDa = (aula: Aula, ocorrencia: Ocorrencia): string =>
  `${aula.nome}, ${diaMes(ocorrencia.inicio)} às ${horarioDaTela(aula.horario)}`;

export const chaveDoLembrete = (reservaId: string): string => `aula:${reservaId}`;

/** Os avisos das aulas, sempre pelo `Notificador` (T13e), dentro da transação do caso de uso. */
@Injectable()
export class AvisosDasAulas {
  constructor(
    private readonly notificador: Notificador,
    private readonly relogio: Relogio,
  ) {}

  /** Agenda o lembrete "N min antes", se a aula notifica e a hora ainda não passou. */
  async agendarLembrete(aula: Aula, ocorrencia: Ocorrencia, reserva: Reserva): Promise<void> {
    await this.cancelarLembrete(reserva.id);
    if (!aula.notificar) {
      return;
    }
    const quando = new Date(ocorrencia.inicio.getTime() - aula.notificarMinutosAntes * 60_000);
    if (quando.getTime() <= this.relogio.agora().getTime()) {
      return;
    }
    await this.notificador.notificarEm(
      quando,
      {
        destinatario: { tipo: 'aluno', id: reserva.alunoId },
        tipo: 'aula',
        titulo: `${aula.nome} começa em ${aula.notificarMinutosAntes} min`,
        texto: `Sua aula é às ${horarioDaTela(aula.horario)}.`,
        link: LINK,
        push: true,
      },
      { chave: chaveDoLembrete(reserva.id) },
    );
  }

  async cancelarLembrete(reservaId: string): Promise<void> {
    await this.notificador.cancelarAgendamentos(chaveDoLembrete(reservaId));
  }

  async vagaParaConfirmar(
    aula: Aula,
    ocorrencia: Ocorrencia,
    alunoId: string,
    confirmarAte: Date,
  ): Promise<void> {
    await this.aoAluno(
      alunoId,
      'reserva',
      'Vaga liberada para você',
      `${quandoDa(aula, ocorrencia)}. Confirme até ${hora(confirmarAte)}.`,
    );
  }

  async vagaAberta(aula: Aula, ocorrencia: Ocorrencia, alunoId: string): Promise<void> {
    await this.aoAluno(
      alunoId,
      'reserva',
      'Abriu uma vaga',
      `${quandoDa(aula, ocorrencia)}. Reserve antes que acabe.`,
    );
  }

  /** A mensagem de AulasConfig, com `{aula}` e `{data}` trocados; o bloqueio vai no fim. */
  async falta(
    aula: Aula,
    ocorrencia: Ocorrencia,
    alunoId: string,
    bloqueadoAte: Date | null,
    mensagem: string,
  ): Promise<void> {
    const bloqueio = bloqueadoAte ? ` Reservas bloqueadas até ${diaMes(bloqueadoAte)}.` : '';
    const texto = mensagem
      .replaceAll('{aula}', aula.nome)
      .replaceAll('{data}', diaMes(ocorrencia.inicio))
      .trim();
    await this.aoAluno(alunoId, 'reserva', 'Falta registrada', `${texto}${bloqueio}`);
  }

  async aulaAlterada(aula: Aula, ocorrencia: Ocorrencia, alunoId: string): Promise<void> {
    await this.aoAluno(
      alunoId,
      'aula',
      'Aula alterada',
      `${quandoDa(aula, ocorrencia)}. Confira o horário e o professor.`,
    );
  }

  async aulaCancelada(aula: Aula, ocorrencia: Ocorrencia, alunoId: string): Promise<void> {
    await this.aoAluno(
      alunoId,
      'aula',
      'Aula cancelada',
      `A aula ${aula.nome} de ${diaMes(ocorrencia.inicio)} não vai acontecer.`,
    );
  }

  async resumoAoProfessor(usuarioId: string, texto: string): Promise<void> {
    await this.notificador.notificar({
      destinatario: { tipo: 'funcionario', id: usuarioId },
      tipo: 'aula',
      titulo: 'Suas aulas de hoje',
      texto: texto.slice(0, 500),
      link: LINK,
      push: true,
    });
  }

  private async aoAluno(
    alunoId: string,
    tipo: 'aula' | 'reserva',
    titulo: string,
    texto: string,
  ): Promise<void> {
    await this.notificador.notificar({
      destinatario: { tipo: 'aluno', id: alunoId },
      tipo,
      titulo,
      texto: texto.slice(0, 500),
      link: LINK,
      push: true,
    });
  }
}
