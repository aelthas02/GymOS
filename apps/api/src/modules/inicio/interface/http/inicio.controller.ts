import { Controller, Get, UnauthorizedException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ObterPerfil } from '../../../autenticacao/application/perfil';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import type { Permissao } from '../../../autenticacao/domain/permissoes';
import { RequirePermission, SessaoAtual } from '../../../autenticacao/interface/http/decoradores';
import { ContextoDoTenant } from '../../../platform/infra/contexto/contexto-do-tenant';
import { PainelDoInicio } from '../../application/painel';
import { HojeNaAcademiaDto, PendenciaDoInicioDto } from './dto';

/** A tela Início (T18): o que os provedores ativos do tenant têm a dizer a quem está logado. */
@ApiTags('inicio')
@Controller('inicio')
export class InicioController {
  constructor(
    private readonly painel: PainelDoInicio,
    private readonly perfil: ObterPerfil,
    private readonly contexto: ContextoDoTenant,
  ) {}

  private async permissoes(sessao: ReivindicacoesDoAcesso): Promise<Permissao[]> {
    const perfil = await this.perfil.executar(this.contexto.tenant(), sessao);
    if (!perfil) {
      throw new UnauthorizedException();
    }
    return perfil.permissoes;
  }

  @Get('pendencias')
  @RequirePermission('inicio:ver')
  @ApiOperation({
    operationId: 'listarPendenciasDoInicio',
    summary:
      '"Precisa da sua atenção": urgentes primeiro, depois por data. Cache de 60 s por academia.',
  })
  @ApiOkResponse({ type: [PendenciaDoInicioDto] })
  async pendencias(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<PendenciaDoInicioDto[]> {
    return this.painel.pendencias(this.contexto.tenant(), await this.permissoes(sessao));
  }

  @Get('hoje')
  @RequirePermission('inicio:ver')
  @ApiOperation({
    operationId: 'obterHojeNaAcademia',
    summary: '"Hoje na academia" e a frequência por horário. Cache de 60 s por academia.',
  })
  @ApiOkResponse({ type: HojeNaAcademiaDto })
  async hoje(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<HojeNaAcademiaDto> {
    const hoje = await this.painel.hoje(this.contexto.tenant(), await this.permissoes(sessao));
    return { ...hoje, frequenciaPorHorario: hoje.frequenciaPorHorario ?? null };
  }
}
