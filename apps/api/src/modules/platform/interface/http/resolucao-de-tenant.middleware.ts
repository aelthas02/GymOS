import { Inject, Injectable, type NestMiddleware, NotFoundException } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { RepositorioDeTenants } from '../../application/portas';
import { slugDoHost, type Tenant } from '../../domain/tenant';
import {
  CONFIGURACAO_DA_PLATAFORMA,
  type ConfiguracaoDaPlataforma,
  permiteRecursosDeDesenvolvimento,
} from '../../infra/configuracao';
import { ContextoDoTenant } from '../../infra/contexto/contexto-do-tenant';
import { cabecalho } from './cabecalho';

export const CABECALHO_DO_TENANT = 'x-tenant';
/**
 * O app do aluno em modo demonstração manda este cabeçalho em toda chamada: a academia demo é
 * pública e fictícia, e uma sessão de outra academia não vale nela (o guard confere o tenant do
 * token). Só vale com a entrada na demo ligada; desligada, o cabeçalho é ignorado.
 */
export const CABECALHO_DA_DEMO = 'x-gymos-demo';
/**
 * Login único sem subdomínio: depois de entrar, os fronts mandam o id da academia da sessão neste
 * cabeçalho (o guard ainda confere o tenant do token). Imagens, que não levam cabeçalho, usam o
 * parâmetro `?academia=<id>`. Escolher a academia assim equivale a escolher o subdomínio.
 */
export const CABECALHO_DA_ACADEMIA = 'x-gymos-academia';
export const PARAMETRO_DA_ACADEMIA = 'academia';
export const ACADEMIA_NAO_ENCONTRADA = 'Academia não encontrada.';

/**
 * Rotas que funcionam sem academia no pedido (login único): login, escolha, primeiro acesso,
 * esqueci a senha, e as que levam a academia no prefixo do token (refresh, logout, convite e
 * redefinição de senha), mais o "tem demonstração?" do Entrar do app (não usa a academia). Com
 * academia no pedido, seguem como antes.
 */
const ROTAS_COM_TENANT_OPCIONAL =
  /^(?:\/api)?\/(?:auth\/(?:staff|aluno)\/(?:login|escolher|primeiro-acesso|refresh|logout|esqueci-senha|redefinir-senha|convites\/aceitar)|public\/demo)\/?$/;

/**
 * Resolve o tenant antes de tocar no banco com contexto (ADR-004), nesta ordem: a demo (x-gymos-demo,
 * com a entrada ligada), o x-tenant (dev e teste), a academia escolhida no login único
 * (x-gymos-academia ou ?academia=), o subdomínio do Host e o TENANT_PADRAO (opcional). Tenant
 * desconhecido responde 404 sem abrir transação; nas rotas do login único, segue sem tenant.
 */
@Injectable()
export class ResolucaoDeTenantMiddleware implements NestMiddleware {
  constructor(
    private readonly tenants: RepositorioDeTenants,
    private readonly contexto: ContextoDoTenant,
    @Inject(CONFIGURACAO_DA_PLATAFORMA) private readonly config: ConfiguracaoDaPlataforma,
  ) {}

  async use(req: IncomingMessage, _res: unknown, next: () => void): Promise<void> {
    const estado = this.contexto.estado();
    if (!estado) {
      throw new Error('ContextoDaRequisicaoMiddleware precisa rodar antes da resolução do tenant.');
    }
    const tenant = await this.tenantDaRequisicao(req);
    if (tenant) {
      estado.tenant = tenant;
    } else if (!this.tenantOpcional(req)) {
      throw new NotFoundException(ACADEMIA_NAO_ENCONTRADA);
    }
    next();
  }

  private async tenantDaRequisicao(req: IncomingMessage): Promise<Tenant | null> {
    const demo = this.config.academiaDemoAberta;
    if (demo && cabecalho(req, CABECALHO_DA_DEMO) === '1') {
      return this.tenants.porId(demo);
    }
    const doCabecalho = cabecalho(req, CABECALHO_DO_TENANT)?.trim().toLowerCase();
    if (doCabecalho && permiteRecursosDeDesenvolvimento(this.config)) {
      return this.tenants.porSlug(doCabecalho);
    }
    const academia = this.academiaEscolhida(req);
    if (academia) {
      return this.tenants.porId(academia);
    }
    const slug =
      slugDoHost(cabecalho(req, 'host'), this.config.dominioBase) ?? this.config.tenantPadrao;
    return slug ? this.tenants.porSlug(slug) : null;
  }

  private academiaEscolhida(req: IncomingMessage): string | null {
    const doCabecalho = cabecalho(req, CABECALHO_DA_ACADEMIA)?.trim();
    if (doCabecalho) {
      return doCabecalho;
    }
    const url = new URL(req.url ?? '/', 'http://local');
    return url.searchParams.get(PARAMETRO_DA_ACADEMIA)?.trim() || null;
  }

  private tenantOpcional(req: IncomingMessage): boolean {
    const original = (req as IncomingMessage & { originalUrl?: string }).originalUrl ?? req.url;
    const caminho = new URL(original ?? '/', 'http://local').pathname;
    return ROTAS_COM_TENANT_OPCIONAL.test(caminho);
  }
}
