import {
  Body,
  ConflictException,
  Controller,
  GoneException,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Optional,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiGoneResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { Tenant } from '../../../platform/domain/tenant';
import { ContextoDoTenant } from '../../../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../../../platform/infra/contexto/executor-de-tenant';
import { Publica } from '../../../platform/interface/http/acesso-publico';
import { ACADEMIA_NAO_ENCONTRADA } from '../../../platform/interface/http/resolucao-de-tenant.middleware';
import { AceitarConvite } from '../../application/convites';
import {
  EntrarComoAluno,
  EntrarComoEquipe,
  PrimeiroAcessoDoAluno,
  type ResultadoDaEntrada,
  type Tentativa,
} from '../../application/entrada';
import {
  LoginUnico,
  logotipoDaAcademia,
  type ResultadoDoLoginUnico,
} from '../../infra/entrada-unica';
import { RedefinirSenha, SolicitarRedefinicaoDeSenha } from '../../application/senhas';
import { type SessaoAberta, Sessoes } from '../../application/sessoes';
import { academiaDoToken, type Publico } from '../../domain/credenciais';
import { apagarRefresh, exigirMesmaOrigem, gravarRefresh, lerRefresh } from './cookies';
import {
  type AcademiaDaSessaoDto,
  AceitarConviteDto,
  EntradaDto,
  EntrarNoAppDto,
  EntrarNoPainelDto,
  EsqueciSenhaDoAppDto,
  EsqueciSenhaDoPainelDto,
  PrimeiroAcessoDto,
  RedefinirSenhaDto,
  SessaoDto,
} from './dto';

export const CREDENCIAIS_INVALIDAS = 'E-mail, CPF ou senha incorretos.';
export const MUITAS_TENTATIVAS = 'Muitas tentativas erradas. Tente de novo em alguns minutos.';
const SESSAO_ENCERRADA = 'Sessão encerrada. Entre de novo.';

export function academiaDaSessao(tenant: Tenant): AcademiaDaSessaoDto {
  return {
    id: tenant.id,
    slug: tenant.slug,
    nome: tenant.nome,
    corDestaque: tenant.corDestaque,
    logotipoUrl: logotipoDaAcademia(tenant),
  };
}

export function responder(
  res: Response,
  publico: Publico,
  sessao: SessaoAberta,
  tenant: Tenant,
): SessaoDto {
  gravarRefresh(res, publico, sessao);
  return {
    accessToken: sessao.accessToken,
    expiraEm: sessao.expiraEm.toISOString(),
    academia: academiaDaSessao(tenant),
  };
}

/** Login com resultado: inválido 401, bloqueado 429 (o limite fica no Redis, nada a desfazer). */
function sessaoDaEntrada(
  res: Response,
  publico: Publico,
  resultado: ResultadoDaEntrada,
  tenant: Tenant,
): SessaoDto {
  if (resultado.tipo === 'bloqueado') {
    throw new HttpException(MUITAS_TENTATIVAS, HttpStatus.TOO_MANY_REQUESTS);
  }
  if (resultado.tipo === 'invalido') {
    throw new UnauthorizedException(CREDENCIAIS_INVALIDAS);
  }
  return responder(res, publico, resultado.sessao, tenant);
}

/** Login único: a sessão (uma academia) ou a lista para a tela "Escolha a academia". */
export function entradaUnica(
  res: Response,
  publico: Publico,
  resultado: ResultadoDoLoginUnico,
): EntradaDto {
  switch (resultado.tipo) {
    case 'bloqueado':
      throw new HttpException(MUITAS_TENTATIVAS, HttpStatus.TOO_MANY_REQUESTS);
    case 'invalido':
      throw new UnauthorizedException(CREDENCIAIS_INVALIDAS);
    case 'sessao':
      return responder(res, publico, resultado.sessao, resultado.tenant);
    case 'escolha':
      return {
        escolha: { ...resultado.escolha, expiraEm: resultado.escolha.expiraEm.toISOString() },
      };
  }
}

export function ipDaRequisicao(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'desconhecido';
}

/**
 * Renovação, saída, convite e senha comuns aos dois apps; cada um só lê o próprio cookie. Sem
 * academia no endereço (login único), o tenant vem do prefixo do token (`<tenantId>.<segredo>`).
 */
abstract class SessaoDoApp {
  protected abstract readonly publico: Publico;

  constructor(
    protected readonly contexto: ContextoDoTenant,
    private readonly executor: ExecutorDeTenant,
    private readonly sessoes: Sessoes,
    private readonly solicitar: SolicitarRedefinicaoDeSenha,
    private readonly redefinir: RedefinirSenha,
    private readonly unico: LoginUnico | undefined,
  ) {}

  protected comAcademia(): Tenant | null {
    return this.contexto.estado()?.tenant ?? null;
  }

  protected tentativa(req: Request): Tentativa {
    return { tenantId: this.contexto.tenant().id, ip: ipDaRequisicao(req) };
  }

  /** O login único só existe com o LoginUnicoModule (a API completa; não nos módulos de teste). */
  protected loginUnico(): LoginUnico {
    if (!this.unico) {
      throw new NotFoundException(ACADEMIA_NAO_ENCONTRADA);
    }
    return this.unico;
  }

  /**
   * Roda na academia da requisição (transação do interceptor) ou, sem ela, na do prefixo do token.
   * Devolve null quando não há academia nenhuma.
   */
  protected async naAcademiaDoToken<T>(
    token: string | null,
    fn: () => Promise<T>,
  ): Promise<{ valor: T; tenant: Tenant } | null> {
    if (this.comAcademia()) {
      return { valor: await fn(), tenant: this.contexto.tenant() };
    }
    const tenantId = academiaDoToken(token);
    if (!tenantId) {
      return null;
    }
    try {
      return await this.executor.runAsTenant(tenantId, async () => ({
        valor: await fn(),
        tenant: this.contexto.tenant(),
      }));
    } catch (error) {
      if (error instanceof Error && error.name === 'TenantDesconhecidoError') {
        return null;
      }
      throw error;
    }
  }

  /**
   * Refresh recusado devolve 401 sem lançar: a revogação da família por reuso precisa do commit da
   * transação da requisição.
   */
  protected async renovarSessao(req: Request, res: Response): Promise<SessaoDto | object> {
    exigirMesmaOrigem(req);
    const token = lerRefresh(req, this.publico);
    const resultado = token
      ? await this.naAcademiaDoToken(token, () =>
          this.sessoes.renovar(this.publico, this.contexto.tenant().id, token),
        )
      : null;
    if (resultado?.valor.tipo === 'ok') {
      return responder(res, this.publico, resultado.valor.sessao, resultado.tenant);
    }
    apagarRefresh(res, this.publico);
    res.status(HttpStatus.UNAUTHORIZED);
    return { statusCode: HttpStatus.UNAUTHORIZED, message: SESSAO_ENCERRADA };
  }

  protected async encerrarSessao(req: Request, res: Response): Promise<void> {
    exigirMesmaOrigem(req);
    const token = lerRefresh(req, this.publico);
    if (token) {
      await this.naAcademiaDoToken(token, () => this.sessoes.encerrar(this.publico, token));
    }
    apagarRefresh(res, this.publico);
  }

  protected solicitarRedefinicao(identificador: string): Promise<void> {
    const tenant = this.comAcademia();
    return tenant
      ? this.solicitar.executar(tenant, this.publico, identificador)
      : this.loginUnico().solicitarRedefinicaoDeSenha(this.publico, identificador);
  }

  protected async redefinirSenha(dados: RedefinirSenhaDto): Promise<void> {
    const resultado = await this.naAcademiaDoToken(dados.token, () =>
      this.redefinir.executar(this.publico, dados),
    );
    if (resultado?.valor !== 'ok') {
      throw new GoneException('Link de redefinição expirado ou já usado.');
    }
  }
}

@ApiTags('autenticacao')
@Publica()
@Controller('auth/staff')
export class AutenticacaoDaEquipeController extends SessaoDoApp {
  protected readonly publico = 'staff';

  constructor(
    contexto: ContextoDoTenant,
    executor: ExecutorDeTenant,
    sessoes: Sessoes,
    solicitar: SolicitarRedefinicaoDeSenha,
    redefinir: RedefinirSenha,
    private readonly entrar: EntrarComoEquipe,
    private readonly aceitarConvite: AceitarConvite,
    @Optional() unico?: LoginUnico,
  ) {
    super(contexto, executor, sessoes, solicitar, redefinir, unico);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'entrarNoPainel',
    summary:
      'Login da equipe (e-mail e senha). Sem academia no endereço, usa o login único: uma academia ' +
      'entra direto; duas ou mais devolvem `escolha` (POST /auth/staff/escolher).',
  })
  @ApiOkResponse({ type: EntradaDto, description: 'Com sessão, grava o cookie gymos_rt_staff.' })
  @ApiUnauthorizedResponse({ description: CREDENCIAIS_INVALIDAS })
  @ApiTooManyRequestsResponse({ description: MUITAS_TENTATIVAS })
  async login(
    @Body() corpo: EntrarNoPainelDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<EntradaDto> {
    const tenant = this.comAcademia();
    if (!tenant) {
      const resultado = await this.loginUnico().entrarComoEquipe(ipDaRequisicao(req), corpo);
      return entradaUnica(res, this.publico, resultado);
    }
    const resultado = await this.entrar.executar(this.tentativa(req), corpo);
    return sessaoDaEntrada(res, this.publico, resultado, tenant);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'renovarSessaoDoPainel',
    summary: 'Troca o refresh do cookie por um novo par (rotativo; reuso revoga a família).',
  })
  @ApiOkResponse({ type: SessaoDto })
  @ApiUnauthorizedResponse({ description: SESSAO_ENCERRADA })
  @ApiForbiddenResponse({ description: 'Sem o cabeçalho x-gymos-csrf ou de outra origem.' })
  renovar(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessaoDto | object> {
    return this.renovarSessao(req, res);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'sairDoPainel', summary: 'Encerra a sessão e apaga o cookie.' })
  @ApiNoContentResponse()
  sair(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    return this.encerrarSessao(req, res);
  }

  @Post('convites/aceitar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'aceitarConvite',
    summary: 'Cria a senha pelo link do convite e já entra no painel.',
  })
  @ApiOkResponse({ type: SessaoDto })
  @ApiNotFoundResponse({ description: 'Convite inexistente.' })
  @ApiGoneResponse({ description: 'Convite expirado ou já usado.' })
  @ApiConflictResponse({ description: 'Já existe usuário com este e-mail.' })
  async aceitar(
    @Body() corpo: AceitarConviteDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessaoDto> {
    const aceite = await this.naAcademiaDoToken(corpo.token, () =>
      this.aceitarConvite.executar(this.contexto.tenant().id, corpo),
    );
    const resultado = aceite?.valor ?? ({ tipo: 'inexistente' } as const);
    switch (resultado.tipo) {
      case 'inexistente':
        throw new NotFoundException('Convite não encontrado.');
      case 'indisponivel':
        throw new GoneException('Convite expirado ou já usado.');
      case 'email-em-uso':
        throw new ConflictException('Já existe um usuário com este e-mail.');
      case 'ok':
        return responder(res, this.publico, resultado.sessao, aceite?.tenant as Tenant);
    }
  }

  @Post('esqueci-senha')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'esqueciSenhaDoPainel',
    summary:
      'Envia o link de redefinição se o e-mail tiver conta (a resposta é sempre 204). Sem academia ' +
      'no endereço, um link por academia em que o e-mail tem acesso.',
  })
  @ApiNoContentResponse()
  esqueci(@Body() corpo: EsqueciSenhaDoPainelDto): Promise<void> {
    return this.solicitarRedefinicao(corpo.email);
  }

  @Post('redefinir-senha')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'redefinirSenhaDoPainel', summary: 'Nova senha pelo link.' })
  @ApiNoContentResponse()
  @ApiGoneResponse({ description: 'Link expirado ou já usado.' })
  redefinirPeloLink(@Body() corpo: RedefinirSenhaDto): Promise<void> {
    return this.redefinirSenha(corpo);
  }
}

@ApiTags('autenticacao')
@Publica()
@Controller('auth/aluno')
export class AutenticacaoDoAlunoController extends SessaoDoApp {
  protected readonly publico = 'aluno';

  constructor(
    contexto: ContextoDoTenant,
    executor: ExecutorDeTenant,
    sessoes: Sessoes,
    solicitar: SolicitarRedefinicaoDeSenha,
    redefinir: RedefinirSenha,
    private readonly entrar: EntrarComoAluno,
    private readonly primeiroAcesso: PrimeiroAcessoDoAluno,
    @Optional() unico?: LoginUnico,
  ) {
    super(contexto, executor, sessoes, solicitar, redefinir, unico);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'entrarNoApp',
    summary:
      'Login do aluno (CPF ou e-mail e senha). Sem academia no endereço, usa o login único: uma ' +
      'academia entra direto; duas ou mais devolvem `escolha` (POST /auth/aluno/escolher).',
  })
  @ApiOkResponse({ type: EntradaDto, description: 'Com sessão, grava o cookie gymos_rt_aluno.' })
  @ApiUnauthorizedResponse({ description: CREDENCIAIS_INVALIDAS })
  @ApiTooManyRequestsResponse({ description: MUITAS_TENTATIVAS })
  async login(
    @Body() corpo: EntrarNoAppDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<EntradaDto> {
    const tenant = this.comAcademia();
    if (!tenant) {
      const resultado = await this.loginUnico().entrarComoAluno(ipDaRequisicao(req), corpo);
      return entradaUnica(res, this.publico, resultado);
    }
    const resultado = await this.entrar.executar(this.tentativa(req), corpo);
    return sessaoDaEntrada(res, this.publico, resultado, tenant);
  }

  @Post('primeiro-acesso')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'primeiroAcessoNoApp',
    summary: 'Cria a senha com o código entregue pela recepção e já entra no app.',
  })
  @ApiOkResponse({ type: SessaoDto })
  @ApiUnauthorizedResponse({ description: 'Identificador ou código inválido ou expirado.' })
  @ApiTooManyRequestsResponse({ description: MUITAS_TENTATIVAS })
  async criarSenha(
    @Body() corpo: PrimeiroAcessoDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessaoDto> {
    const tenant = this.comAcademia();
    if (!tenant) {
      const resultado = await this.loginUnico().primeiroAcesso(ipDaRequisicao(req), corpo);
      return entradaUnica(res, this.publico, resultado) as SessaoDto;
    }
    const resultado = await this.primeiroAcesso.executar(this.tentativa(req), corpo);
    return sessaoDaEntrada(res, this.publico, resultado, tenant);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'renovarSessaoDoApp',
    summary: 'Troca o refresh do cookie por um novo par (rotativo; reuso revoga a família).',
  })
  @ApiOkResponse({ type: SessaoDto })
  @ApiUnauthorizedResponse({ description: SESSAO_ENCERRADA })
  @ApiForbiddenResponse({ description: 'Sem o cabeçalho x-gymos-csrf ou de outra origem.' })
  renovar(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessaoDto | object> {
    return this.renovarSessao(req, res);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'sairDoApp', summary: 'Encerra a sessão e apaga o cookie.' })
  @ApiNoContentResponse()
  sair(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    return this.encerrarSessao(req, res);
  }

  @Post('esqueci-senha')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'esqueciSenhaDoApp',
    summary: 'Envia o link de redefinição ao e-mail da conta, se houver (a resposta é sempre 204).',
  })
  @ApiNoContentResponse()
  esqueci(@Body() corpo: EsqueciSenhaDoAppDto): Promise<void> {
    return this.solicitarRedefinicao(corpo.identificador);
  }

  @Post('redefinir-senha')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'redefinirSenhaDoApp', summary: 'Nova senha pelo link.' })
  @ApiNoContentResponse()
  @ApiGoneResponse({ description: 'Link expirado ou já usado.' })
  redefinirPeloLink(@Body() corpo: RedefinirSenhaDto): Promise<void> {
    return this.redefinirSenha(corpo);
  }
}
