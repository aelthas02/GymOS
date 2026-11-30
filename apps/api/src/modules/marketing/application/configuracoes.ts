import { Injectable } from '@nestjs/common';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { type ConfiguracaoDoMarketing, validarConfiguracao } from '../domain/regras';
import { RepositorioDeConfiguracaoDoMarketing } from './portas';

/** Aba Configurações do Marketing (MktConfig.html): identidade das artes, envio e aprovação. */
@Injectable()
export class ConfiguracoesDoMarketing {
  constructor(
    private readonly repositorio: RepositorioDeConfiguracaoDoMarketing,
    private readonly atividade: RegistroDeAtividade,
  ) {}

  obter(): Promise<ConfiguracaoDoMarketing> {
    return this.repositorio.obter();
  }

  async salvar(
    executor: Executor,
    config: ConfiguracaoDoMarketing,
  ): Promise<ConfiguracaoDoMarketing> {
    const validada = validarConfiguracao(config);
    await this.repositorio.salvar(validada);
    const { regras } = validada;
    await this.atividade.registrar(executor, {
      acao: 'alterou-regras-do-marketing',
      detalhe: `Envio das ${regras.horarioInicio} às ${regras.horarioFim}, ${regras.limitePorSemana} por semana, aprovação ${regras.precisaAprovacao ? 'obrigatória' : 'desligada'}`,
    });
    return validada;
  }
}
