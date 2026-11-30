import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { ModulosDoTenant } from '../../autenticacao/application/perfil';
import type { FonteDeVinculos } from '../../funcionarios/application/portas';
import type { ProvedorDeDadosDoTitular } from '../../platform/application/direitos-do-titular';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../../platform/infra/contexto/executor-de-tenant';
import {
  CONFIGURACAO_DAS_FILAS,
  type ConfiguracaoDasFilas,
} from '../../platform/infra/filas/configuracao-das-filas';
import { Consultas } from '../application/consultas';
import { LembretesDeConsulta } from '../application/lembretes-de-consulta';
import {
  type PlanoAlimentar,
  RepositorioDeConsultas,
  RepositorioDePlanosAlimentares,
} from '../application/portas-da-nutricao';

/** Quem atendeu ou assinou um plano não pode ser excluído da equipe: só inativado. */
@Injectable()
export class VinculoComNutricao implements FonteDeVinculos {
  readonly nome = 'saude.nutricao';

  constructor(
    private readonly consultas: RepositorioDeConsultas,
    private readonly planos: RepositorioDePlanosAlimentares,
  ) {}

  async descrever(funcionarioId: string): Promise<string | null> {
    const consultas = await this.consultas.contarDoProfissional(funcionarioId);
    const planos = await this.planos.contarDoProfissional(funcionarioId);
    if (consultas + planos === 0) {
      return null;
    }
    return `nutricionista de ${consultas} ${consultas === 1 ? 'consulta' : 'consultas'} e ${planos} ${planos === 1 ? 'plano alimentar' : 'planos alimentares'}`;
  }
}

/**
 * LGPD (T13c): exporta as consultas e os planos alimentares do aluno (revelados, com log de acesso,
 * mesmo depois de a autorização ser retirada). Sem guarda legal: a exclusão apaga tudo e cancela os
 * lembretes. O pagamento da consulta é da Cobrança, que tem a própria retenção.
 */
@Injectable()
export class DadosDoTitularDaNutricao implements ProvedorDeDadosDoTitular {
  readonly dominio = 'nutricao';

  constructor(
    private readonly consultas: RepositorioDeConsultas,
    private readonly planos: RepositorioDePlanosAlimentares,
    private readonly lembretes: LembretesDeConsulta,
  ) {}

  async exportar(alunoId: string): Promise<unknown> {
    const planos: PlanoAlimentar[] = [];
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const { id } of await this.planos.resumosDoAluno(alunoId)) {
      const plano = await this.planos.abrir(id, 'sistema:saude.exportar');
      if (plano) {
        planos.push(plano);
      }
    }
    return { consultas: await this.consultas.doAluno(alunoId), planosAlimentares: planos };
  }

  async excluirOuAnonimizar(alunoId: string): Promise<{ registros: number }> {
    for (const consulta of await this.consultas.doAluno(alunoId)) {
      await this.lembretes.cancelar(consulta.id);
    }
    return {
      registros:
        (await this.consultas.excluirDoAluno(alunoId)) +
        (await this.planos.excluirDoAluno(alunoId)),
    };
  }
}

export const INTERVALO_DA_ROTINA_DA_SAUDE_MS = 60_000;

/**
 * A cada minuto, nos processos com `FILAS_PROCESSAR`, marca "Não compareceu" nas consultas que
 * terminaram sem check-in, em cada academia com o módulo ligado, em `runAsTenant`.
 */
@Injectable()
export class RotinaDaSaude implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RotinaDaSaude.name);
  private temporizador?: NodeJS.Timeout;
  private rodando = false;

  constructor(
    private readonly executor: ExecutorDeTenant,
    private readonly modulos: ModulosDoTenant,
    private readonly contexto: ContextoDoTenant,
    private readonly consultas: Consultas,
    @Optional()
    @Inject(CONFIGURACAO_DAS_FILAS)
    private readonly filas?: ConfiguracaoDasFilas,
  ) {}

  async executar(): Promise<void> {
    await this.executor.paraCadaTenant(async () => {
      if (await this.modulos.ativo(this.contexto.tenant(), 'saude')) {
        await this.consultas.marcarFaltas();
      }
    });
  }

  onApplicationBootstrap(): void {
    if (!this.filas?.processar) {
      return;
    }
    const rodar = (): void => {
      if (this.rodando) {
        return;
      }
      this.rodando = true;
      this.executar()
        .catch((err: unknown) => this.logger.error({ err }, 'Falha na rotina da saúde'))
        .finally(() => {
          this.rodando = false;
        });
    };
    this.temporizador = setInterval(rodar, INTERVALO_DA_ROTINA_DA_SAUDE_MS);
    this.temporizador.unref();
    rodar();
  }

  onModuleDestroy(): void {
    clearInterval(this.temporizador);
  }
}
