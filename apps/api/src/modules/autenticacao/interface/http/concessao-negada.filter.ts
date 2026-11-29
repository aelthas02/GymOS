import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ContextoDoTenant } from '../../../platform/infra/contexto/contexto-do-tenant';
import { ConcessaoNegadaError } from '../../application/concessao-de-acesso';
import { AoNegarPermissao } from '../../application/portas';

/**
 * 403 da concessão recusada, com o mesmo registro "Tentativa negada" do guard. O filtro roda depois
 * que a transação da requisição foi desfeita: o registro vai numa transação própria e fica.
 */
@Injectable()
@Catch(ConcessaoNegadaError)
export class ConcessaoNegadaFilter implements ExceptionFilter {
  constructor(
    private readonly contexto: ContextoDoTenant,
    private readonly aoNegar: AoNegarPermissao,
  ) {}

  async catch(erro: ConcessaoNegadaError, host: ArgumentsHost): Promise<void> {
    const req = host.switchToHttp().getRequest<Request>();
    await this.aoNegar.registrar({
      tenantId: this.contexto.tenant().id,
      usuarioId: erro.autorId,
      permissao: erro.permissao,
      rota: `${req.method} ${(req.route as { path?: string } | undefined)?.path ?? req.path}`,
    });
    const resposta = new ForbiddenException(erro.message);
    host.switchToHttp().getResponse<Response>().status(403).json(resposta.getResponse());
  }
}
