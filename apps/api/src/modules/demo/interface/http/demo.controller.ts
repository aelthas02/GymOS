import {
  Body,
  Controller,
  Get,
  GoneException,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiGoneResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import type { Tentativa } from '../../../autenticacao/application/entrada';
import { gravarRefresh } from '../../../autenticacao/interface/http/cookies';
import { SessaoDto } from '../../../autenticacao/interface/http/dto';
import { ContextoDoTenant } from '../../../platform/infra/contexto/contexto-do-tenant';
import { Publica } from '../../../platform/interface/http/acesso-publico';
import { EntradaNaDemo, type ResultadoDaEntradaNaDemo } from '../../application/entrada-na-demo';

export const DEMO_INDISPONIVEL = 'Demonstração indisponível.';
export const LINK_INVALIDO = 'Link de demonstração inválido.';
export const LINK_EXPIRADO = 'Este link de demonstração expirou.';
export const LINK_REVOGADO = 'Este link de demonstração foi revogado.';
const MUITAS_TENTATIVAS = 'Muitas tentativas. Tente de novo em alguns minutos.';

export class DemoPublicaDto {
  @ApiProperty({
    description: 'Mostra "Entrar com conta de teste" no Entrar (DEMO_LOGIN_ENABLED).',
  })
  entradaDisponivel!: boolean;
}

export class EntrarPeloLinkDto {
  @ApiProperty({ description: 'O `token` do link /app/demo?token=...' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  token!: string;
}

/** Corpo do 410: o app mostra a tela do link vencido ou revogado. */
export class LinkRecusadoDto {
  @ApiProperty({ example: 410 })
  statusCode!: number;

  @ApiProperty()
  message!: string;

  @ApiProperty({ enum: ['expirado', 'revogado'] })
  motivo!: 'expirado' | 'revogado';
}

/** Sessão no cookie e no corpo, ou a recusa. Nenhuma recusa vem depois de gravar algo. */
function responder(res: Response, resultado: ResultadoDaEntradaNaDemo): SessaoDto {
  switch (resultado.tipo) {
    case 'ok':
      gravarRefresh(res, 'aluno', resultado.sessao);
      return {
        accessToken: resultado.sessao.accessToken,
        expiraEm: resultado.sessao.expiraEm.toISOString(),
      };
    case 'indisponivel':
      throw new NotFoundException(DEMO_INDISPONIVEL);
    case 'bloqueado':
      throw new HttpException(MUITAS_TENTATIVAS, HttpStatus.TOO_MANY_REQUESTS);
    case 'invalido':
      throw new UnauthorizedException(LINK_INVALIDO);
    case 'expirado':
    case 'revogado':
      throw new GoneException({
        statusCode: HttpStatus.GONE,
        message: resultado.tipo === 'expirado' ? LINK_EXPIRADO : LINK_REVOGADO,
        motivo: resultado.tipo,
      } satisfies LinkRecusadoDto);
  }
}

/**
 * Entrada na academia demo (D2) como o aluno fictício. As duas entradas respondem como o login do
 * app: refresh no cookie httpOnly `gymos_rt_aluno`, acesso só no corpo. A requisição precisa cair na
 * academia demo (subdomínio `demo` ou o cabeçalho x-gymos-demo); fora dela, ou com
 * DEMO_LOGIN_ENABLED=false, é 404.
 */
@ApiTags('demo')
@Publica()
@Controller()
export class DemoController {
  constructor(
    private readonly contexto: ContextoDoTenant,
    private readonly entrada: EntradaNaDemo,
  ) {}

  @Get('public/demo')
  @ApiOperation({
    operationId: 'obterDemoPublica',
    summary: 'Se o Entrar do app mostra o botão "Entrar com conta de teste".',
  })
  @ApiOkResponse({ type: DemoPublicaDto })
  obter(): DemoPublicaDto {
    return { entradaDisponivel: this.entrada.disponivel() };
  }

  @Post('auth/aluno/demo')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'entrarNaDemo',
    summary: 'Botão "Entrar com conta de teste": entra como o aluno fictício da academia demo.',
  })
  @ApiOkResponse({ type: SessaoDto, description: 'Grava o cookie gymos_rt_aluno.' })
  @ApiNotFoundResponse({ description: DEMO_INDISPONIVEL })
  @ApiTooManyRequestsResponse({ description: MUITAS_TENTATIVAS })
  async entrarPeloBotao(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessaoDto> {
    return responder(res, await this.entrada.peloBotao(this.tentativa(req)));
  }

  @Post('auth/aluno/demo/link')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'entrarPeloLinkDeDemo',
    summary: 'Troca o token do link mágico por uma sessão do aluno fictício e conta o uso.',
  })
  @ApiOkResponse({ type: SessaoDto, description: 'Grava o cookie gymos_rt_aluno.' })
  @ApiUnauthorizedResponse({ description: LINK_INVALIDO })
  @ApiGoneResponse({ type: LinkRecusadoDto, description: 'Link expirado ou revogado.' })
  @ApiNotFoundResponse({ description: DEMO_INDISPONIVEL })
  @ApiTooManyRequestsResponse({ description: MUITAS_TENTATIVAS })
  async entrarPeloLink(
    @Body() corpo: EntrarPeloLinkDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessaoDto> {
    return responder(res, await this.entrada.peloLink(this.tentativa(req), corpo.token));
  }

  private tentativa(req: Request): Tentativa {
    return {
      tenantId: this.contexto.tenant().id,
      ip: req.ip ?? req.socket.remoteAddress ?? 'desconhecido',
    };
  }
}
