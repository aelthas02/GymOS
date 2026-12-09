import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Publica } from '../../../platform/interface/http/acesso-publico';
import { LoginUnico } from '../../infra/entrada-unica';
import type { ReivindicacoesDoAcesso } from '../../application/portas';
import { Sessoes } from '../../application/sessoes';
import type { Publico } from '../../domain/credenciais';
import {
  CREDENCIAIS_INVALIDAS,
  entradaUnica,
  ipDaRequisicao,
  MUITAS_TENTATIVAS,
} from './autenticacao.controller';
import { lerRefresh } from './cookies';
import { Autenticado, SessaoAtual } from './decoradores';
import {
  AcademiasDaPessoaDto,
  EntradaDto,
  EscolherAcademiaDto,
  SessaoDto,
  TrocarDeAcademiaDto,
} from './dto';

const ACADEMIA_FORA_DA_LISTA = 'Academia não encontrada entre as suas.';
const ESCOLHA_EXPIRADA = 'A escolha da academia expirou. Entre de novo.';

/**
 * Login único: a escolha depois do login com 2+ academias (sem tenant no pedido; o token diz quais
 * valem) e, com a sessão aberta, a lista das academias da pessoa e a troca (exige a senha de novo).
 */
abstract class LoginUnicoDoApp {
  protected abstract readonly publico: Publico;

  constructor(
    private readonly unico: LoginUnico,
    private readonly sessoes: Sessoes,
  ) {}

  protected async escolherAcademia(corpo: EscolherAcademiaDto, res: Response): Promise<EntradaDto> {
    const resultado = await this.unico.escolher(this.publico, corpo);
    if (resultado.tipo === 'invalido') {
      throw new UnauthorizedException(ESCOLHA_EXPIRADA);
    }
    return entradaUnica(res, this.publico, resultado);
  }

  protected async listar(sessao: ReivindicacoesDoAcesso): Promise<AcademiasDaPessoaDto> {
    return {
      atualId: sessao.tenantId,
      academias: await this.unico.academiasDaPessoa(this.publico, sessao),
    };
  }

  /** A sessão atual é encerrada (o cookie passa a ser o da academia de destino). */
  protected async trocarDeAcademia(
    sessao: ReivindicacoesDoAcesso,
    corpo: TrocarDeAcademiaDto,
    req: Request,
    res: Response,
  ): Promise<SessaoDto> {
    const resultado = await this.unico.trocar(this.publico, sessao, {
      ...corpo,
      ip: ipDaRequisicao(req),
    });
    if (resultado.tipo === 'nao-encontrada') {
      throw new NotFoundException(ACADEMIA_FORA_DA_LISTA);
    }
    const resposta = entradaUnica(res, this.publico, resultado) as SessaoDto;
    const atual = lerRefresh(req, this.publico);
    if (atual) {
      await this.sessoes.encerrar(this.publico, atual);
    }
    return resposta;
  }
}

@ApiTags('autenticacao')
@Controller('auth/staff')
export class LoginUnicoDaEquipeController extends LoginUnicoDoApp {
  protected readonly publico = 'staff';

  constructor(unico: LoginUnico, sessoes: Sessoes) {
    super(unico, sessoes);
  }

  @Post('escolher')
  @Publica()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'escolherAcademiaNoPainel',
    summary: 'Escolha da academia depois do login com 2+ academias (token de 5 min, uso único).',
  })
  @ApiOkResponse({ type: EntradaDto, description: 'Grava o cookie gymos_rt_staff.' })
  @ApiUnauthorizedResponse({ description: ESCOLHA_EXPIRADA })
  escolher(
    @Body() corpo: EscolherAcademiaDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<EntradaDto> {
    return this.escolherAcademia(corpo, res);
  }

  @Get('academias')
  @Autenticado('staff')
  @ApiOperation({
    operationId: 'academiasDaEquipe',
    summary: 'As academias em que o mesmo e-mail tem acesso ao painel (para trocar sem sair).',
  })
  @ApiOkResponse({ type: AcademiasDaPessoaDto })
  academias(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<AcademiasDaPessoaDto> {
    return this.listar(sessao);
  }

  @Post('trocar-academia')
  @Autenticado('staff')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'trocarAcademiaDoPainel',
    summary: 'Troca de academia com a sessão aberta; a senha é conferida na academia de destino.',
  })
  @ApiOkResponse({
    type: SessaoDto,
    description: 'Grava o cookie gymos_rt_staff da nova academia.',
  })
  @ApiNotFoundResponse({ description: ACADEMIA_FORA_DA_LISTA })
  @ApiTooManyRequestsResponse({ description: MUITAS_TENTATIVAS })
  trocar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: TrocarDeAcademiaDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessaoDto> {
    return this.trocarDeAcademia(sessao, corpo, req, res);
  }
}

@ApiTags('autenticacao')
@Controller('auth/aluno')
export class LoginUnicoDoAlunoController extends LoginUnicoDoApp {
  protected readonly publico = 'aluno';

  constructor(unico: LoginUnico, sessoes: Sessoes) {
    super(unico, sessoes);
  }

  @Post('escolher')
  @Publica()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'escolherAcademiaNoApp',
    summary: 'Escolha da academia depois do login com 2+ academias (token de 5 min, uso único).',
  })
  @ApiOkResponse({ type: EntradaDto, description: 'Grava o cookie gymos_rt_aluno.' })
  @ApiUnauthorizedResponse({ description: ESCOLHA_EXPIRADA })
  escolher(
    @Body() corpo: EscolherAcademiaDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<EntradaDto> {
    return this.escolherAcademia(corpo, res);
  }

  @Get('academias')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'academiasDoAluno',
    summary: 'As academias em que o mesmo e-mail ou CPF tem cadastro (para trocar sem sair).',
  })
  @ApiOkResponse({ type: AcademiasDaPessoaDto })
  academias(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<AcademiasDaPessoaDto> {
    return this.listar(sessao);
  }

  @Post('trocar-academia')
  @Autenticado('aluno')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'trocarAcademiaDoApp',
    summary: 'Troca de academia com a sessão aberta; a senha é conferida na academia de destino.',
  })
  @ApiOkResponse({
    type: SessaoDto,
    description: 'Grava o cookie gymos_rt_aluno da nova academia.',
  })
  @ApiUnauthorizedResponse({ description: CREDENCIAIS_INVALIDAS })
  @ApiNotFoundResponse({ description: ACADEMIA_FORA_DA_LISTA })
  @ApiTooManyRequestsResponse({ description: MUITAS_TENTATIVAS })
  trocar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: TrocarDeAcademiaDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessaoDto> {
    return this.trocarDeAcademia(sessao, corpo, req, res);
  }
}
