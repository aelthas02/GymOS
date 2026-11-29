import { Module, type OnModuleInit } from '@nestjs/common';
import { AcessoModule } from '../acesso/acesso.module';
import { RegistroDeAtividade } from '../alunos/application/autoria';
import { AlunosModule } from '../alunos/alunos.module';
import { CobrancaModule } from '../cobranca/cobranca.module';
import { IntegracoesModule } from '../integracoes/integracoes.module';
import { RegistroDeConsumidores } from '../platform/infra/eventos/registro-de-consumidores';
import { MensagensAoVivo } from './application/ao-vivo';
import { AtendimentoDaRecepcao } from './application/atendimento';
import { RecepcaoController } from './interface/http/recepcao.controller';

/**
 * Recepção (T18): as leituras compostas das telas Recepção e Falar com aluno, o envio de mensagens
 * do atendimento e o tempo real das respostas (SSE por tenant sobre `MensagemRecebida`).
 */
@Module({
  imports: [AlunosModule, CobrancaModule, AcessoModule, IntegracoesModule],
  controllers: [RecepcaoController],
  providers: [RegistroDeAtividade, AtendimentoDaRecepcao, MensagensAoVivo],
})
export class RecepcaoModule implements OnModuleInit {
  constructor(
    private readonly consumidores: RegistroDeConsumidores,
    private readonly aoVivo: MensagensAoVivo,
  ) {}

  onModuleInit(): void {
    // Publica do consumidor, depois do commit: a conversa já está no banco quando a tela relê.
    this.consumidores.registrar({
      nome: 'recepcao.ao-vivo-mensagem',
      evento: 'MensagemRecebida',
      tratar: (evento) => this.aoVivo.mensagemRecebida(evento),
    });
  }
}
