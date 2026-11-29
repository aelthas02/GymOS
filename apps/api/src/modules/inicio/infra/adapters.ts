import { Injectable } from '@nestjs/common';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { AcademiaDoInicio } from '../application/portas';

@Injectable()
export class AcademiaDoInicioPrisma extends AcademiaDoInicio {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  async nomeDaUnidade(): Promise<string | null> {
    const unidade = await this.contexto
      .cliente()
      .unidade.findFirst({ orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }] });
    return unidade?.nome ?? null;
  }
}
