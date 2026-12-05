import { Inject, Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { semearDemo } from '../../../seed/demo';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { ExecutorDeTenant } from '../../platform/infra/contexto/executor-de-tenant';
import { EMAIL_DO_ALUNO_DEMO } from '../domain/links';
import {
  CONFIGURACAO_DA_DEMO,
  type ConfiguracaoDaDemo,
  LimpezaDaDemo,
} from '../application/portas';

/**
 * "Restaurar dados de demonstração" (D3): apaga as escritas da academia demo e aplica o seed de
 * novo, numa transação só. Só toca no tenant de DEMO_TENANT_ID.
 */
@Injectable()
export class RestauracaoDaDemo {
  private readonly logger = new Logger(RestauracaoDaDemo.name);

  constructor(
    @Inject(CONFIGURACAO_DA_DEMO) private readonly config: ConfiguracaoDaDemo,
    private readonly executor: ExecutorDeTenant,
    private readonly limpeza: LimpezaDaDemo,
    private readonly alunos: RepositorioDeAlunos,
    private readonly modulos: ModuleRef,
  ) {}

  async executar(): Promise<void> {
    const { tenantId } = this.config;
    await this.executor.runAsTenant(tenantId, async () => {
      // O aluno volta com o mesmo id: as sessões abertas continuam valendo.
      const alunoId = await this.alunos.idPorEmail(EMAIL_DO_ALUNO_DEMO);
      await this.limpeza.apagar(tenantId);
      await semearDemo(
        { get: (token: never) => this.modulos.get(token, { strict: false }) },
        alunoId ?? undefined,
      );
    });
    this.logger.log('Dados de demonstração restaurados.');
  }
}
