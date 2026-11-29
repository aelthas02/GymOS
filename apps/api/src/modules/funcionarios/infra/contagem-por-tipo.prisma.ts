import { Injectable } from '@nestjs/common';
import {
  ContagemDeFuncionariosPorTipo,
  type FuncionariosPorTipo,
} from '../../autenticacao/application/portas';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';

/** Funcionários cadastrados (ativos ou não) por tipo de acesso, no tenant do contexto. */
@Injectable()
export class ContagemDeFuncionariosPorTipoPrisma extends ContagemDeFuncionariosPorTipo {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async contar(): Promise<FuncionariosPorTipo> {
    const grupos = await this.contexto
      .cliente()
      .funcionario.groupBy({ by: ['tipoDeAcessoId'], _count: { _all: true } });
    const porTipo = new Map<string, number>();
    let semTipo = 0;
    for (const grupo of grupos) {
      if (grupo.tipoDeAcessoId === null) {
        semTipo = grupo._count._all;
      } else {
        porTipo.set(grupo.tipoDeAcessoId, grupo._count._all);
      }
    }
    return { porTipo, semTipo };
  }
}
