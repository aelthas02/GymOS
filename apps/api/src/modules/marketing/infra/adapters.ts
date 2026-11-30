import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { RepositorioDeAlunos, RepositorioDeContratos } from '../../alunos/application/portas';
import { Planos } from '../../alunos/application/planos';
import { RepositorioDeAcessos } from '../../acesso/application/portas';
import {
  RepositorioDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDeReservas,
} from '../../aulas/application/portas';
import { ModulosDoTenant } from '../../autenticacao/application/perfil';
import { RepositorioDeFuncionarios } from '../../funcionarios/application/portas';
import { Logotipo } from '../../integracoes/application/logotipo';
import { logotipoPodeSerDesenhado, type LogotipoDoIcone } from '../../integracoes/domain/pwa';
import type { ProvedorDeDadosDoTitular } from '../../platform/application/direitos-do-titular';
import { type DataCivil, dataCivilEm, FUSO_PADRAO, Relogio } from '../../platform/domain/relogio';
import { CAMINHO_DO_LOGOTIPO, ehCaminhoDoLogotipo } from '../../platform/domain/tenant';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../../platform/infra/contexto/executor-de-tenant';
import {
  CONFIGURACAO_DAS_FILAS,
  type ConfiguracaoDasFilas,
} from '../../platform/infra/filas/configuracao-das-filas';
import { DespachoDeEnvios } from '../application/envios';
import { GruposDeMarketing } from '../application/grupos';
import {
  type AcademiaDaArte,
  AcademiaDoMarketing,
  AlunosDoMarketing,
  EquipeDoMarketing,
  ModuloDoMarketing,
  type OpcaoDeGrupo,
  RepositorioDeEnvios,
  RepositorioDeGrupos,
  RepositorioDePublicacoes,
  TurmasDoMarketing,
} from '../application/portas';
import { Publicacoes } from '../application/publicacoes';
import type { CandidatoAoPublico } from '../domain/publico';

@Injectable()
export class AlunosDoMarketingAdapter extends AlunosDoMarketing {
  constructor(
    private readonly alunos: RepositorioDeAlunos,
    private readonly contratos: RepositorioDeContratos,
    private readonly acessos: RepositorioDeAcessos,
    private readonly planosDaAcademia: Planos,
  ) {
    super();
  }

  async candidatos(): Promise<CandidatoAoPublico[]> {
    // Em sequência: a transação do tenant tem uma conexão só.
    const cadastros = await this.alunos.datasDeCadastro();
    const vigentes = new Map(
      (await this.contratos.vigentesEmAndamento()).map((c) => [c.alunoId, c]),
    );
    const entradas = await this.acessos.ultimoDiaComEntrada();
    return [...cadastros].map(([alunoId, criadoEm]) => {
      const contrato = vigentes.get(alunoId);
      return {
        alunoId,
        cadastradoEm: dataCivilEm(criadoEm, FUSO_PADRAO),
        contrato: contrato
          ? {
              estado: contrato.estado,
              proximoVencimento: contrato.proximoVencimento,
              vencimentoEmAtraso: contrato.vencimentoEmAtraso,
            }
          : null,
        ultimaEntrada: entradas.get(alunoId) ?? null,
      };
    });
  }

  async aniversariantes(diasDoAno: readonly string[]): Promise<string[]> {
    return (await this.alunos.aniversariantes(diasDoAno)).map((aluno) => aluno.id);
  }

  async nomes(ids: readonly string[]): Promise<Map<string, string>> {
    const resumos = await this.alunos.resumos(ids);
    return new Map([...resumos].map(([id, { nome }]) => [id, nome]));
  }

  async doPlano(planoId: string): Promise<string[]> {
    return (await this.contratos.vigentesEmAndamento())
      .filter((contrato) => contrato.planoId === planoId)
      .map((contrato) => contrato.alunoId);
  }

  async planos(): Promise<OpcaoDeGrupo[]> {
    return (await this.planosDaAcademia.listar()).map(({ id, nome }) => ({ id, nome }));
  }
}

@Injectable()
export class TurmasDoMarketingAdapter extends TurmasDoMarketing {
  constructor(
    private readonly modulos: ModulosDoTenant,
    private readonly contexto: ContextoDoTenant,
    private readonly aulas: RepositorioDeAulas,
    private readonly ocorrencias: RepositorioDeOcorrencias,
    private readonly reservas: RepositorioDeReservas,
  ) {
    super();
  }

  private aulasLigadas(): Promise<boolean> {
    return this.modulos.ativo(this.contexto.tenant(), 'aulas');
  }

  /** "Funcional 19h": o nome da aula e o horário. */
  async turmas(): Promise<OpcaoDeGrupo[]> {
    if (!(await this.aulasLigadas())) {
      return [];
    }
    return (await this.aulas.todas()).map((aula) => ({
      id: aula.id,
      nome: `${aula.nome} ${aula.horario.replace(':00', 'h').replace(':', 'h')}`,
    }));
  }

  async alunosDaAula(aulaId: string, de: DataCivil, ate: DataCivil): Promise<string[]> {
    if (!(await this.aulasLigadas())) {
      return [];
    }
    const daAula = (await this.ocorrencias.doPeriodo(de, ate)).filter(
      (ocorrencia) => ocorrencia.aulaId === aulaId,
    );
    const reservas = await this.reservas.dasOcorrencias(daAula.map((o) => o.id));
    return [
      ...new Set(
        reservas.filter((r) => r.situacao !== 'cancelada').map((reserva) => reserva.alunoId),
      ),
    ];
  }
}

@Injectable()
export class EquipeDoMarketingAdapter extends EquipeDoMarketing {
  constructor(private readonly funcionarios: RepositorioDeFuncionarios) {
    super();
  }

  async ativos(): Promise<{ id: string; nome: string }[]> {
    // Sem filtro de cargo: todos os ativos.
    return (await this.funcionarios.ativosPorCargo([])).map(({ id, nome }) => ({ id, nome }));
  }
}

/** Nome, cor e logotipo da academia, como o cadastro de identidade os guarda. */
@Injectable()
export class AcademiaDoMarketingAdapter extends AcademiaDoMarketing {
  constructor(
    private readonly contexto: ContextoDoTenant,
    private readonly logotipos: Logotipo,
  ) {
    super();
  }

  async atual(): Promise<AcademiaDaArte> {
    const { nome, corDestaque, logotipoUrl } = this.contexto.tenant();
    return { nome, corDestaque, logotipo: await this.logotipo(logotipoUrl) };
  }

  private async logotipo(url: string | null): Promise<LogotipoDoIcone | null> {
    if (!url || !ehCaminhoDoLogotipo(url)) {
      return null;
    }
    const arquivo = url.slice(CAMINHO_DO_LOGOTIPO.length + 1);
    const conteudo = await this.logotipos.ler(arquivo);
    if (!conteudo) {
      return null;
    }
    const logotipo: LogotipoDoIcone = {
      tipo: arquivo.endsWith('.svg') ? 'image/svg+xml' : 'image/png',
      conteudo,
    };
    return logotipoPodeSerDesenhado(logotipo) ? logotipo : null;
  }
}

@Injectable()
export class ModuloDoMarketingDoTenant extends ModuloDoMarketing {
  constructor(
    private readonly modulos: ModulosDoTenant,
    private readonly contexto: ContextoDoTenant,
  ) {
    super();
  }

  ligado(): Promise<boolean> {
    return this.modulos.ativo(this.contexto.tenant(), 'marketing');
  }
}

/** LGPD (T13c): sem guarda legal; apaga as campanhas recebidas e a participação em grupos. */
@Injectable()
export class DadosDoTitularDoMarketing implements ProvedorDeDadosDoTitular {
  readonly dominio = 'marketing';

  constructor(
    private readonly envios: RepositorioDeEnvios,
    private readonly grupos: RepositorioDeGrupos,
  ) {}

  async exportar(alunoId: string): Promise<unknown> {
    return {
      campanhas: (await this.envios.doAluno(alunoId)).map((item) => ({
        situacao: item.situacao,
        motivo: item.motivo,
        enviadaEm: item.enviadaEm,
      })),
      grupos: (await this.grupos.doAluno(alunoId)).map((membro) => ({
        grupo: membro.grupo,
        situacao: membro.situacao,
        adicionadoEm: membro.adicionadoEm,
      })),
    };
  }

  async excluirOuAnonimizar(alunoId: string): Promise<{ registros: number }> {
    return {
      registros:
        (await this.envios.excluirDoAluno(alunoId)) + (await this.grupos.excluirDoAluno(alunoId)),
    };
  }
}

export const INTERVALO_DA_ROTINA_DO_MARKETING_MS = 60_000;
/** As métricas das publicações dos últimos 30 dias são relidas de hora em hora. */
const INTERVALO_DAS_METRICAS_MS = 60 * 60 * 1000;
const DIAS_COM_METRICAS = 30;

/**
 * A cada minuto, nos processos com `FILAS_PROCESSAR`, em cada academia com o módulo ligado: publica
 * os agendamentos vencidos, despacha as campanhas cuja hora chegou, sincroniza os grupos com convite
 * automático e relê as métricas. Cada passo é uma transação própria.
 */
@Injectable()
export class RotinaDoMarketing implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RotinaDoMarketing.name);
  private temporizador?: NodeJS.Timeout;
  private rodando = false;

  constructor(
    private readonly executor: ExecutorDeTenant,
    private readonly modulo: ModuloDoMarketing,
    private readonly publicacoes: Publicacoes,
    private readonly despacho: DespachoDeEnvios,
    private readonly grupos: GruposDeMarketing,
    private readonly repositorio: RepositorioDePublicacoes,
    private readonly relogio: Relogio,
    @Optional()
    @Inject(CONFIGURACAO_DAS_FILAS)
    private readonly filas?: ConfiguracaoDasFilas,
  ) {}

  async executar(): Promise<void> {
    const tarefas = await this.executor.paraCadaTenant(async (tenant) => {
      const ligado = await this.modulo.ligado();
      return {
        tenantId: tenant.id,
        grupos: ligado ? await this.grupos.aSincronizar() : [],
        publicacoes: ligado ? await this.publicacoes.aSair() : [],
        ligado,
      };
    });
    for (const { tenantId, grupos, publicacoes, ligado } of tarefas) {
      if (!ligado) {
        continue;
      }
      for (const id of grupos) {
        await this.passo(tenantId, 'sincronizar grupo', id, () => this.grupos.sincronizar(id));
      }
      for (const id of publicacoes) {
        await this.passo(tenantId, 'publicar agendamento', id, () =>
          this.publicacoes.executarAgendada(id),
        );
      }
      // Depois dos grupos: os convites recém-criados já saem nesta volta.
      const envios = await this.executor.runAsTenant(tenantId, () => this.despacho.prontos());
      for (const id of envios) {
        await this.despachar(tenantId, id);
      }
    }
  }

  /** Relê as métricas das publicações recentes que não são lidas há uma hora. */
  async atualizarMetricas(): Promise<void> {
    const agora = this.relogio.agora();
    const de = new Date(agora.getTime() - DIAS_COM_METRICAS * 86_400_000);
    const vencidas = await this.executor.paraCadaTenant(async (tenant) => ({
      tenantId: tenant.id,
      ids: (await this.modulo.ligado())
        ? (await this.repositorio.publicadasEntre(de, new Date(agora.getTime() + 1)))
            .filter((publicacao) =>
              publicacao.entregas.some(
                (entrega) =>
                  entrega.idExterno &&
                  (!entrega.metricasEm ||
                    Date.parse(entrega.metricasEm) <= agora.getTime() - INTERVALO_DAS_METRICAS_MS),
              ),
            )
            .map((publicacao) => publicacao.id)
        : [],
    }));
    for (const { tenantId, ids } of vencidas) {
      for (const id of ids) {
        await this.passo(tenantId, 'ler métricas', id, () =>
          this.publicacoes.atualizarMetricas(id),
        );
      }
    }
  }

  /** Um aluno por transação: o que já saiu fica registrado mesmo se o resto falhar. */
  async despachar(tenantId: string, envioId: string): Promise<void> {
    const noTenant = <T>(corpo: () => Promise<T>): Promise<T> =>
      this.executor.runAsTenant(tenantId, corpo);
    try {
      const pendentes = await noTenant(() => this.despacho.preparar(envioId));
      for (const destinatarioId of pendentes) {
        try {
          const passo = await noTenant(() => this.despacho.enviarUm(envioId, destinatarioId));
          if (passo === 'fora_do_horario') {
            break;
          }
        } catch (err) {
          this.logger.error({ err, envioId, destinatarioId }, 'Falha ao enviar a um aluno');
          await noTenant(() => this.despacho.desistir(destinatarioId));
        }
      }
      await noTenant(() => this.despacho.concluir(envioId));
    } catch (err) {
      this.logger.error({ err, envioId }, 'Falha ao despachar a campanha');
    }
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
        .then(() => this.atualizarMetricas())
        .catch((err: unknown) => this.logger.error({ err }, 'Falha na rotina do marketing'))
        .finally(() => {
          this.rodando = false;
        });
    };
    this.temporizador = setInterval(rodar, INTERVALO_DA_ROTINA_DO_MARKETING_MS);
    this.temporizador.unref();
    rodar();
  }

  onModuleDestroy(): void {
    clearInterval(this.temporizador);
  }

  private async passo(
    tenantId: string,
    nome: string,
    id: string,
    corpo: () => Promise<unknown>,
  ): Promise<void> {
    try {
      await this.executor.runAsTenant(tenantId, corpo);
    } catch (err) {
      this.logger.error({ err, id }, `Falha no marketing: ${nome}`);
    }
  }
}
