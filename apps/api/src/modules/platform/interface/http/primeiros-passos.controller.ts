import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import { RequirePermission, SessaoAtual } from '../../../autenticacao/interface/http/decoradores';
import {
  type EstadoDosPrimeirosPassos,
  PrimeirosPassosDaAcademia,
} from '../../application/primeiros-passos';
import { ContextoDoTenant } from '../../infra/contexto/contexto-do-tenant';
import {
  EstadoDosPrimeirosPassosDto,
  ProgressoDosPrimeirosPassosDto,
} from './dto/primeiros-passos.dto';

/** Quem configura a identidade da academia (o Administrador) é quem faz os primeiros passos. */
const PERMISSAO = 'configuracoes.identidade:editar';

function estadoDto(estado: EstadoDosPrimeirosPassos): EstadoDosPrimeirosPassosDto {
  return {
    passoAtual: estado.passoAtual,
    situacoes: estado.situacoes,
    planos: estado.planos,
    funcionarioIds: estado.funcionarioIds,
    dispositivoId: estado.dispositivoId,
    importacao: estado.importacao,
    concluido: estado.concluido,
  };
}

@ApiTags('primeiros-passos')
@Controller('primeiros-passos')
export class PrimeirosPassosController {
  constructor(
    private readonly passos: PrimeirosPassosDaAcademia,
    private readonly contexto: ContextoDoTenant,
  ) {}

  @Get()
  @RequirePermission(PERMISSAO)
  @ApiOperation({
    operationId: 'obterPrimeirosPassos',
    summary: 'Onde o assistente parou e se a academia já está configurada.',
  })
  @ApiOkResponse({ type: EstadoDosPrimeirosPassosDto })
  async obter(): Promise<EstadoDosPrimeirosPassosDto> {
    return estadoDto(await this.passos.obter(this.contexto.tenant().id));
  }

  @Put()
  @RequirePermission(PERMISSAO)
  @ApiOperation({
    operationId: 'salvarPrimeirosPassos',
    summary: 'Salva o progresso (substitui o anterior, então repetir não duplica nada).',
  })
  @ApiOkResponse({ type: EstadoDosPrimeirosPassosDto })
  @ApiBadRequestResponse({ description: 'Campos inválidos.' })
  async salvar(
    @Body() corpo: ProgressoDosPrimeirosPassosDto,
  ): Promise<EstadoDosPrimeirosPassosDto> {
    return estadoDto(await this.passos.salvar(this.contexto.tenant().id, { ...corpo }));
  }

  @Post('concluir')
  @HttpCode(200)
  @RequirePermission(PERMISSAO)
  @ApiOperation({
    operationId: 'concluirPrimeirosPassos',
    summary: 'Marca a academia como configurada: o próximo login vai para o Início.',
  })
  @ApiOkResponse({ type: EstadoDosPrimeirosPassosDto })
  async concluir(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
  ): Promise<EstadoDosPrimeirosPassosDto> {
    return estadoDto(await this.passos.concluir(sessao.sujeitoId));
  }
}
