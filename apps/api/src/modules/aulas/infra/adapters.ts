import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { AlunosParaAcesso } from '../../acesso/application/portas';
import { ModulosDoTenant } from '../../autenticacao/application/perfil';
import { Funcionarios } from '../../funcionarios/application/funcionarios';
import {
  type FonteDeVinculos,
  RepositorioDeFuncionarios,
} from '../../funcionarios/application/portas';
import type { ProvedorDeDadosDoTitular } from '../../platform/application/direitos-do-titular';
import { Relogio } from '../../platform/domain/relogio';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../../platform/infra/contexto/executor-de-tenant';
import {
  CONFIGURACAO_DAS_FILAS,
  type ConfiguracaoDasFilas,
} from '../../platform/infra/filas/configuracao-das-filas';
import {
  type AlunoDaAula,
  AlunosDasAulas,
  ModuloDasAulas,
  type ProfessorDaAula,
  ProfessoresDasAulas,
  RepositorioDeAulas,
  RepositorioDeConfiguracaoDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDePenalidades,
  RepositorioDeReservas,
} from '../application/portas';
import { Reservas } from '../application/reservas';
import { ManutencaoDasAulas } from '../application/rotina';

/** Contrato e plano do aluno pela mesma porta do acesso (T23a), com o atraso da Cobrança. */
@Injectable()
export class AlunosDasAulasAdapter extends AlunosDasAulas {
  constructor(private readonly alunos: AlunosParaAcesso) {
    super();
  }

  async contexto(alunoId: string): Promise<AlunoDaAula | null> {
    const contexto = await this.alunos.contexto(alunoId);
    return contexto
      ? {
          nome: contexto.nome,
          podeFrequentar: contexto.contrato === 'ativo' || contexto.contrato === 'tolerancia',
          modalidadesDoPlano: contexto.modalidadesDoPlano,
        }
      : null;
  }

  async nomes(ids: readonly string[]): Promise<Map<string, string>> {
    const resumos = await this.alunos.resumos([...new Set(ids)]);
    return new Map([...resumos].map(([id, { nome }]) => [id, nome]));
  }
}

@Injectable()
export class ProfessoresDasAulasAdapter extends ProfessoresDasAulas {
  constructor(
    private readonly funcionarios: Funcionarios,
    private readonly repositorio: RepositorioDeFuncionarios,
  ) {
    super();
  }

  async ativos(): Promise<ProfessorDaAula[]> {
    const lista = await this.funcionarios.profissionais(['professor']);
    return lista.map(({ id, nome }) => ({ id, nome }));
  }

  async usuarioDo(funcionarioId: string): Promise<string | null> {
    return (await this.repositorio.porId(funcionarioId))?.usuarioId ?? null;
  }
}

@Injectable()
export class ModuloDasAulasDoTenant extends ModuloDasAulas {
  constructor(
    private readonly modulos: ModulosDoTenant,
    private readonly contexto: ContextoDoTenant,
  ) {
    super();
  }

  ligado(): Promise<boolean> {
    return this.modulos.ativo(this.contexto.tenant(), 'aulas');
  }
}

/** Professor de aula da grade (ou substituto num dia que ainda vem) não pode ser excluído. */
@Injectable()
export class VinculoComAulas implements FonteDeVinculos {
  readonly nome = 'aulas';

  constructor(
    private readonly aulas: RepositorioDeAulas,
    private readonly ocorrencias: RepositorioDeOcorrencias,
    private readonly relogio: Relogio,
  ) {}

  async descrever(funcionarioId: string): Promise<string | null> {
    const aulas = await this.aulas.contarDoProfessor(funcionarioId);
    if (aulas > 0) {
      return aulas === 1 ? 'é professor de 1 aula' : `é professor de ${aulas} aulas`;
    }
    const substituicoes = await this.ocorrencias.contarComoSubstituto(
      funcionarioId,
      this.relogio.agora(),
    );
    return substituicoes > 0 ? 'é professor substituto de uma próxima aula' : null;
  }
}

/**
 * LGPD (T13c): reservas, presenças, faltas e bloqueios do aluno. Sem retenção legal: a exclusão
 * apaga tudo, e a vaga que sobrar numa aula futura vai para a fila na rotina seguinte.
 */
@Injectable()
export class DadosDoTitularDasAulas implements ProvedorDeDadosDoTitular {
  readonly dominio = 'aulas';

  constructor(
    private readonly aulas: RepositorioDeAulas,
    private readonly reservas: RepositorioDeReservas,
    private readonly penalidades: RepositorioDePenalidades,
    private readonly motor: Reservas,
    private readonly ocorrencias: RepositorioDeOcorrencias,
    private readonly configuracoes: RepositorioDeConfiguracaoDeAulas,
    private readonly relogio: Relogio,
  ) {}

  async exportar(alunoId: string): Promise<unknown> {
    const nomes = new Map((await this.aulas.todas()).map((aula) => [aula.id, aula.nome]));
    const reservas = await this.reservas.doAluno(alunoId);
    return {
      reservas: reservas.map((reserva) => ({
        aula: nomes.get(reserva.ocorrencia.aulaId) ?? null,
        dia: reserva.ocorrencia.data,
        situacao: reserva.situacao,
        origem: reserva.origem,
        faltaEm: reserva.faltaEm,
        presencaEm: reserva.presencaEm,
        canceladaEm: reserva.canceladaEm,
      })),
      bloqueios: await this.penalidades.doAluno(alunoId),
    };
  }

  async excluirOuAnonimizar(alunoId: string): Promise<{ registros: number }> {
    const agora = this.relogio.agora().getTime();
    const futuras = (await this.reservas.doAluno(alunoId)).filter(
      (reserva) => reserva.ocorrencia.inicio.getTime() > agora && reserva.situacao !== 'cancelada',
    );
    const registros =
      (await this.reservas.excluirDoAluno(alunoId)) +
      (await this.penalidades.excluirDoAluno(alunoId));
    const config = await this.configuracoes.obter();
    for (const { ocorrencia } of futuras) {
      const aula = await this.aulas.porId(ocorrencia.aulaId);
      if (aula) {
        await this.motor.promover(aula, await this.ocorrencias.travar(ocorrencia), config, true);
      }
    }
    return { registros };
  }
}

export const INTERVALO_DA_ROTINA_DAS_AULAS_MS = 60_000;

/**
 * A cada minuto, nos processos com `FILAS_PROCESSAR`, roda a manutenção das aulas de cada academia
 * com o módulo ligado, em `runAsTenant`.
 */
@Injectable()
export class RotinaDasAulas implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RotinaDasAulas.name);
  private temporizador?: NodeJS.Timeout;
  private rodando = false;

  constructor(
    private readonly executor: ExecutorDeTenant,
    private readonly modulo: ModuloDasAulas,
    private readonly manutencao: ManutencaoDasAulas,
    @Optional()
    @Inject(CONFIGURACAO_DAS_FILAS)
    private readonly filas?: ConfiguracaoDasFilas,
  ) {}

  async executar(): Promise<void> {
    await this.executor.paraCadaTenant(async () => {
      if (await this.modulo.ligado()) {
        await this.manutencao.executar();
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
        .catch((err: unknown) => this.logger.error({ err }, 'Falha na rotina das aulas'))
        .finally(() => {
          this.rodando = false;
        });
    };
    this.temporizador = setInterval(rodar, INTERVALO_DA_ROTINA_DAS_AULAS_MS);
    this.temporizador.unref();
    rodar();
  }

  onModuleDestroy(): void {
    clearInterval(this.temporizador);
  }
}
