import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { Contratos } from '../../alunos/application/contratos';
import { Planos } from '../../alunos/application/planos';
import { RepositorioDeAlunos } from '../../alunos/application/portas';
import { ModulosDoTenant } from '../../autenticacao/application/perfil';
import {
  RepositorioDeTiposDeAcesso,
  RepositorioDeUsuarios,
} from '../../autenticacao/application/portas';
import { RepositorioDeNotas } from '../../fiscal/application/portas';
import type { ProvedorDeDadosDoTitular } from '../../platform/application/direitos-do-titular';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../../platform/infra/contexto/executor-de-tenant';
import {
  CONFIGURACAO_DAS_FILAS,
  type ConfiguracaoDasFilas,
} from '../../platform/infra/filas/configuracao-das-filas';
import { PedidosDaLoja } from '../application/pedidos';
import {
  AlunosDaLoja,
  EquipeDaLoja,
  ModuloDaLoja,
  NotasDaLoja,
  RepositorioDePedidos,
  type SituacaoDaNotaDoPedido,
} from '../application/portas';

/** Desconto do plano anual: planos de 12 meses ou mais. */
export const MESES_DO_PLANO_ANUAL = 12;
const TIPOS_QUE_RECEBEM_O_AVISO: readonly string[] = ['gerente', 'recepcao'];

@Injectable()
export class AlunosDaLojaAdapter extends AlunosDaLoja {
  constructor(
    private readonly alunos: RepositorioDeAlunos,
    private readonly contratos: Contratos,
    private readonly planos: Planos,
  ) {
    super();
  }

  async nomes(ids: readonly string[]): Promise<Map<string, string>> {
    const nomes = new Map<string, string>();
    // Em sequência: a transação do tenant tem uma conexão só.
    for (const id of new Set(ids)) {
      const nome = await this.alunos.nome(id);
      if (nome !== null) {
        nomes.set(id, nome);
      }
    }
    return nomes;
  }

  async temPlanoAnual(alunoId: string): Promise<boolean> {
    const { contrato, avaliacao } = await this.contratos.situacao(alunoId);
    if (!contrato || (avaliacao?.estado !== 'ativo' && avaliacao?.estado !== 'tolerancia')) {
      return false;
    }
    const plano = await this.planos.obter(contrato.planoId);
    return plano.duracaoMeses >= MESES_DO_PLANO_ANUAL;
  }
}

/** A NFC-e do pagamento, do módulo fiscal (T20). */
@Injectable()
export class NotasDaLojaAdapter extends NotasDaLoja {
  constructor(private readonly notas: RepositorioDeNotas) {
    super();
  }

  async doPagamento(pagamentoId: string): Promise<SituacaoDaNotaDoPedido | null> {
    const nota = (await this.notas.doPagamento(pagamentoId)).find((n) => n.tipo === 'nfce');
    return nota?.situacao ?? null;
  }
}

/** Gerência e recepção com acesso ativo ao painel. */
@Injectable()
export class EquipeDaLojaAdapter extends EquipeDaLoja {
  constructor(
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly tipos: RepositorioDeTiposDeAcesso,
  ) {
    super();
  }

  async usuariosDoAvisoDeEstoque(): Promise<string[]> {
    const chaves = new Set(
      (await this.tipos.listar())
        .filter((tipo) => TIPOS_QUE_RECEBEM_O_AVISO.includes(tipo.chave ?? ''))
        .map((tipo) => tipo.id),
    );
    const destinatarios: string[] = [];
    for (const { id, ativo } of await this.usuarios.listar()) {
      if (ativo && chaves.has((await this.usuarios.porId(id))?.tipoDeAcesso.id ?? '')) {
        destinatarios.push(id);
      }
    }
    return destinatarios;
  }
}

@Injectable()
export class ModuloDaLojaDoTenant extends ModuloDaLoja {
  constructor(
    private readonly modulos: ModulosDoTenant,
    private readonly contexto: ContextoDoTenant,
  ) {
    super();
  }

  ligado(): Promise<boolean> {
    return this.modulos.ativo(this.contexto.tenant(), 'loja');
  }
}

/**
 * LGPD (T13c): os pedidos são venda com nota fiscal, então a exclusão anonimiza. O que ainda não foi
 * pago é cancelado e o estoque volta.
 */
@Injectable()
export class DadosDoTitularDaLoja implements ProvedorDeDadosDoTitular {
  readonly dominio = 'loja';
  readonly retencao = { motivo: 'Registros de venda (obrigação fiscal)', prazoEmAnos: 5 };

  constructor(
    private readonly pedidos: RepositorioDePedidos,
    private readonly daLoja: PedidosDaLoja,
  ) {}

  async exportar(alunoId: string): Promise<unknown> {
    return {
      pedidos: (await this.pedidos.doAluno(alunoId)).map((pedido) => ({
        numero: pedido.numero,
        criadoEm: pedido.criadoEm,
        itens: pedido.itens,
        totalCentavos: pedido.totalCentavos,
        entrega: pedido.entrega,
        forma: pedido.forma,
        situacao: pedido.situacao,
        pagoEm: pedido.pagoEm,
        entregueEm: pedido.entregueEm,
        canceladoEm: pedido.canceladoEm,
      })),
    };
  }

  /** Com retenção, o modo é sempre `anonimizar`. */
  async excluirOuAnonimizar(alunoId: string): Promise<{ registros: number }> {
    for (const { id, pagamentoId, situacao } of await this.pedidos.doAluno(alunoId)) {
      if (
        !pagamentoId &&
        (situacao === 'pagamento_pendente' || situacao === 'aguardando_retirada')
      ) {
        const travado = await this.pedidos.travar(id);
        if (travado && !travado.pagamentoId && travado.situacao === situacao) {
          await this.daLoja.encerrar(travado, 'exclusao_do_titular', null, false);
        }
      }
    }
    return { registros: await this.pedidos.anonimizarDoAluno(alunoId) };
  }
}

export const INTERVALO_DA_ROTINA_DA_LOJA_MS = 60_000;

/**
 * A cada minuto, nos processos com `FILAS_PROCESSAR`, devolve as reservas de PIX vencidas e cancela os
 * pedidos não retirados de cada academia com o módulo ligado. Um pedido por transação: a falha de um
 * não segura os outros nem acumula travas.
 */
@Injectable()
export class RotinaDaLoja implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RotinaDaLoja.name);
  private temporizador?: NodeJS.Timeout;
  private rodando = false;

  constructor(
    private readonly executor: ExecutorDeTenant,
    private readonly modulo: ModuloDaLoja,
    private readonly pedidos: PedidosDaLoja,
    @Optional()
    @Inject(CONFIGURACAO_DAS_FILAS)
    private readonly filas?: ConfiguracaoDasFilas,
  ) {}

  async executar(): Promise<void> {
    const vencidos = await this.executor.paraCadaTenant(async (tenant) => ({
      tenantId: tenant.id,
      ids: (await this.modulo.ligado()) ? await this.pedidos.vencidos() : [],
    }));
    for (const { tenantId, ids } of vencidos) {
      for (const id of ids) {
        try {
          await this.executor.runAsTenant(tenantId, () => this.pedidos.processarVencido(id));
        } catch (err) {
          this.logger.error({ err, pedidoId: id }, 'Falha ao processar pedido vencido da loja');
        }
      }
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
        .catch((err: unknown) => this.logger.error({ err }, 'Falha na rotina da loja'))
        .finally(() => {
          this.rodando = false;
        });
    };
    this.temporizador = setInterval(rodar, INTERVALO_DA_ROTINA_DA_LOJA_MS);
    this.temporizador.unref();
    rodar();
  }

  onModuleDestroy(): void {
    clearInterval(this.temporizador);
  }
}
