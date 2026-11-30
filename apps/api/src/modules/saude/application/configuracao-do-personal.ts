import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { Relogio } from '../../platform/domain/relogio';
import { type ConfiguracaoDePersonal, validarConfiguracaoDePersonal } from '../domain/personal';
import { LembretesDeSessao } from './lembretes-de-sessao';
import { RepositorioDeConfiguracaoDaSaude } from './portas';
import { RepositorioDeSessoes } from './portas-do-personal';

/** Bloco "Personal trainer" da aba Configurações. */
@Injectable()
export class ConfiguracaoDoPersonal {
  constructor(
    private readonly configuracoes: RepositorioDeConfiguracaoDaSaude,
    private readonly sessoes: RepositorioDeSessoes,
    private readonly lembretes: LembretesDeSessao,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  obter(): Promise<ConfiguracaoDePersonal> {
    return this.configuracoes.personal();
  }

  /** A validade vale para os pacotes novos; o lembrete, também para as sessões já marcadas. */
  async salvar(
    executor: Executor,
    entrada: ConfiguracaoDePersonal,
  ): Promise<ConfiguracaoDePersonal> {
    const nova = validarConfiguracaoDePersonal(entrada);
    const antes = await this.configuracoes.personal();
    await this.configuracoes.salvarPersonal(nova);
    if (antes.lembreteHorasAntes !== nova.lembreteHorasAntes) {
      // Em sequência: a transação do tenant tem uma conexão só.
      for (const sessao of await this.sessoes.proximas(this.relogio.agora())) {
        await this.lembretes.reagendar(sessao, nova.lembreteHorasAntes);
      }
    }
    await this.atividade.registrar(executor, {
      acao: 'alterou-regras-de-saude',
      detalhe: `Personal: sessão de ${nova.duracaoMinutos} min, pacotes por ${nova.validadeDias} dias, cancelamento até ${nova.cancelamentoSemPerderHoras} h antes, lembrete ${nova.lembreteHorasAntes} h antes`,
    });
    return nova;
  }
}
