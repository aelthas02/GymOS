import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import type { ReivindicacoesDoAcesso } from '../../application/portas';
import { TrocarSenha } from '../../application/senhas';
import type { Publico } from '../../domain/credenciais';
import { ipDaRequisicao, MUITAS_TENTATIVAS } from './autenticacao.controller';
import { lerRefresh } from './cookies';
import { Autenticado, SessaoAtual } from './decoradores';
import { TrocarSenhaDto } from './dto';

/** Genérica de propósito: não diz qual parte falhou. */
export const TROCA_RECUSADA = 'Não foi possível trocar a senha. Confira os dados e tente de novo.';
export const SENHA_IGUAL = 'A nova senha precisa ser diferente da atual.';
export const TROCA_NA_DEMO = 'A conta de teste da demonstração não pode trocar a senha.';

/**
 * Troca da própria senha (E3). Fica sob `/auth/<app>` para receber o cookie de refresh (o Path dele)
 * e manter a sessão atual; as outras sessões da conta são encerradas. Vale só para esta academia.
 */
abstract class TrocaDaPropriaSenha {
  protected abstract readonly publico: Publico;

  constructor(private readonly trocarSenha: TrocarSenha) {}

  protected async trocar(
    sessao: ReivindicacoesDoAcesso,
    corpo: TrocarSenhaDto,
    req: Request,
  ): Promise<void> {
    const resultado = await this.trocarSenha.executar(sessao, {
      ...corpo,
      ip: ipDaRequisicao(req),
      refreshAtual: lerRefresh(req, this.publico),
    });
    switch (resultado) {
      case 'ok':
        return;
      case 'demo':
        throw new ForbiddenException(TROCA_NA_DEMO);
      case 'bloqueado':
        throw new HttpException(MUITAS_TENTATIVAS, HttpStatus.TOO_MANY_REQUESTS);
      case 'igual':
        throw new BadRequestException(SENHA_IGUAL);
      case 'invalido':
        throw new BadRequestException(TROCA_RECUSADA);
    }
  }
}

@ApiTags('autenticacao')
@Controller('auth/staff')
export class SenhaDaEquipeController extends TrocaDaPropriaSenha {
  protected readonly publico = 'staff';

  constructor(trocarSenha: TrocarSenha) {
    super(trocarSenha);
  }

  @Post('senha')
  @Autenticado('staff')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'trocarSenhaDoPainel',
    summary:
      'Troca a própria senha (confere a atual; encerra as outras sessões; vale só nesta academia).',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: `${TROCA_RECUSADA} Ou: ${SENHA_IGUAL}` })
  @ApiTooManyRequestsResponse({ description: MUITAS_TENTATIVAS })
  trocarSenhaDoPainel(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: TrocarSenhaDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.trocar(sessao, corpo, req);
  }
}

@ApiTags('autenticacao')
@Controller('auth/aluno')
export class SenhaDoAlunoController extends TrocaDaPropriaSenha {
  protected readonly publico = 'aluno';

  constructor(trocarSenha: TrocarSenha) {
    super(trocarSenha);
  }

  @Post('senha')
  @Autenticado('aluno')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'trocarSenhaDoApp',
    summary:
      'Troca a própria senha (confere a atual; encerra as outras sessões; vale só nesta academia).',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: `${TROCA_RECUSADA} Ou: ${SENHA_IGUAL}` })
  @ApiForbiddenResponse({ description: TROCA_NA_DEMO })
  @ApiTooManyRequestsResponse({ description: MUITAS_TENTATIVAS })
  trocarSenhaDoApp(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: TrocarSenhaDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.trocar(sessao, corpo, req);
  }
}
