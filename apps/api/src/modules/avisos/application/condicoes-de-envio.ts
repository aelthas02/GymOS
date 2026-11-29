import { Injectable } from '@nestjs/common';
import type { TipoDeAviso } from '../domain/aviso';

/**
 * Condição conferida na hora de enviar um aviso agendado, por tipo. O módulo atrás de flag registra
 * no `onModuleInit` a pergunta "ainda estou ligado?": entre o agendamento e a hora marcada ele pode
 * ter sido desligado. Roda no contexto do tenant do agendamento.
 */
@Injectable()
export class CondicoesDeEnvioAgendado {
  private readonly porTipo = new Map<TipoDeAviso, () => Promise<boolean>>();

  registrar(tipo: TipoDeAviso, podeEnviar: () => Promise<boolean>): void {
    if (this.porTipo.has(tipo)) {
      throw new Error(`Condição de envio do tipo ${tipo} registrada duas vezes.`);
    }
    this.porTipo.set(tipo, podeEnviar);
  }

  /** Sem condição registrada, pode. */
  async permite(tipo: TipoDeAviso): Promise<boolean> {
    return (await this.porTipo.get(tipo)?.()) ?? true;
  }
}
