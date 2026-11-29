import { Injectable } from '@nestjs/common';
import type { EventoDeDominio } from '@gymos/shared-events';
import { TempoRealPorTenant } from '../../platform/application/eventos';

/** Tópico do canal `tenant:<id>:recepcao.mensagens`: respostas de alunos que chegaram. */
export const TOPICO_DAS_MENSAGENS = 'recepcao.mensagens';

/** Só os ids: o texto da conversa é relido pela API, com a permissão de quem olha. */
export interface MensagemDaRecepcaoAoVivo {
  tipo: 'mensagem';
  alunoId: string;
  mensagemId: string;
}

/**
 * Tempo real de "Falar com aluno": a resposta que entra pelo webhook (`MensagemRecebida`) chega à
 * conversa aberta sem recarregar. Publica do consumidor, depois do commit.
 */
@Injectable()
export class MensagensAoVivo {
  constructor(private readonly tempoReal: TempoRealPorTenant) {}

  mensagemRecebida({ payload }: EventoDeDominio<'MensagemRecebida'>): Promise<void> {
    return this.tempoReal.publicar(TOPICO_DAS_MENSAGENS, {
      tipo: 'mensagem',
      alunoId: payload.alunoId,
      mensagemId: payload.mensagemId,
    } satisfies MensagemDaRecepcaoAoVivo);
  }

  /** Assina o canal do tenant do contexto; devolve o cancelamento. */
  assinar(aoReceber: (mensagem: MensagemDaRecepcaoAoVivo) => void): Promise<() => Promise<void>> {
    return this.tempoReal.assinar(TOPICO_DAS_MENSAGENS, (mensagem) =>
      aoReceber(mensagem as MensagemDaRecepcaoAoVivo),
    );
  }
}
