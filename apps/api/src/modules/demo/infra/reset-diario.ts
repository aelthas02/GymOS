import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleInit,
} from '@nestjs/common';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/env.module';
import {
  CONFIGURACAO_DAS_FILAS,
  type ConfiguracaoDasFilas,
} from '../../platform/infra/filas/configuracao-das-filas';
import { FilasBullMQ } from '../../platform/infra/filas/filas.bullmq';
import { ProcessadorDeFilas } from '../../platform/infra/filas/processador-de-filas';
import { RestauracaoDaDemo } from './restauracao';

const FILA = 'importacao';
const JOB = 'restaurar-demo';

/** Reset diário da academia demo no horário de DEMO_RESET_CRON. Só com a demo ligada e as filas. */
@Injectable()
export class ResetDiarioDaDemo implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(ResetDiarioDaDemo.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CONFIGURACAO_DAS_FILAS) private readonly config: ConfiguracaoDasFilas,
    private readonly filas: FilasBullMQ,
    private readonly processador: ProcessadorDeFilas,
    private readonly restauracao: RestauracaoDaDemo,
  ) {}

  onModuleInit(): void {
    this.processador.registrarTrabalho(FILA, JOB, async () => {
      if (this.env.DEMO_LOGIN_ENABLED) {
        await this.restauracao.executar();
      }
    });
  }

  onApplicationBootstrap(): void {
    if (!this.config.processar || !this.env.DEMO_LOGIN_ENABLED) {
      return;
    }
    // Sem esperar: o Redis fora do ar não pode impedir a API de subir.
    this.filas
      .fila(FILA)
      .upsertJobScheduler(
        JOB,
        { pattern: this.env.DEMO_RESET_CRON, tz: 'America/Sao_Paulo' },
        { name: JOB, data: { tenantId: this.env.DEMO_TENANT_ID } },
      )
      .catch((err: unknown) => this.logger.error({ err }, 'Falha ao agendar o reset da demo'));
  }
}
