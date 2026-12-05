import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  RepositorioDeUsuarios,
  type ReivindicacoesDoAcesso,
} from '../../../autenticacao/application/portas';
import { RequirePermission, SessaoAtual } from '../../../autenticacao/interface/http/decoradores';
import { ContextoDoTenant } from '../../../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../../../platform/infra/contexto/executor-de-tenant';
import { type AutorDoLink, LinksDeDemonstracao } from '../../application/links';
import { CONFIGURACAO_DA_DEMO, type ConfiguracaoDaDemo } from '../../application/portas';
import { VALIDADE_MAXIMA_DO_LINK_HORAS } from '../../domain/links';

const INDISPONIVEL = 'O link de demonstração não está disponível nesta academia.';
const NAO_ENCONTRADO = 'Link de demonstração não encontrado.';

export class GerarLinkDeDemoDto {
  @ApiPropertyOptional({
    description: 'Validade em horas; sem ela, DEMO_LINK_TTL_HOURS.',
    minimum: 1,
    maximum: VALIDADE_MAXIMA_DO_LINK_HORAS,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(VALIDADE_MAXIMA_DO_LINK_HORAS)
  horas?: number;
}

export class LinkDeDemoGeradoDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ description: 'Só aparece aqui: o token não é guardado.' })
  url!: string;

  @ApiProperty({ format: 'date-time' })
  expiraEm!: string;
}

export class LinkDeDemoDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ format: 'date-time' })
  criadoEm!: string;

  @ApiProperty({ format: 'date-time' })
  expiraEm!: string;

  @ApiProperty()
  usos!: number;

  @ApiProperty()
  criadoPor!: string;

  @ApiProperty({ enum: ['valido', 'expirado', 'revogado'] })
  situacao!: 'valido' | 'expirado' | 'revogado';
}

/**
 * Links de demonstração no painel (D5), só nas academias de DEMO_TENANTS_VENDEDORES. A permissão é
 * conferida na academia da sessão; os links, os usos e a auditoria ficam na academia demo.
 */
@ApiTags('demo')
@Controller('demo/links')
export class LinksDoPainelController {
  constructor(
    @Inject(CONFIGURACAO_DA_DEMO) private readonly config: ConfiguracaoDaDemo,
    private readonly links: LinksDeDemonstracao,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly contexto: ContextoDoTenant,
    private readonly executor: ExecutorDeTenant,
  ) {}

  @Get()
  @RequirePermission('configuracoes.demo:ver')
  @ApiOperation({ operationId: 'listarLinksDeDemo', summary: 'Os últimos links de demonstração.' })
  @ApiOkResponse({ type: [LinkDeDemoDto] })
  @ApiNotFoundResponse({ description: INDISPONIVEL })
  async listar(): Promise<LinkDeDemoDto[]> {
    this.exigirVendedora();
    const links = await this.naDemo(() => this.links.listar());
    return links.map((link) => ({
      id: link.id,
      criadoEm: link.criadoEm.toISOString(),
      expiraEm: link.expiraEm.toISOString(),
      usos: link.usos,
      criadoPor: link.criadoPor,
      situacao: link.situacao,
    }));
  }

  @Post()
  @RequirePermission('configuracoes.demo:editar')
  @ApiOperation({ operationId: 'gerarLinkDeDemo', summary: 'Gera um link de demonstração.' })
  @ApiCreatedResponse({ type: LinkDeDemoGeradoDto })
  @ApiNotFoundResponse({ description: INDISPONIVEL })
  async gerar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: GerarLinkDeDemoDto,
  ): Promise<LinkDeDemoGeradoDto> {
    this.exigirVendedora();
    const autor = await this.autor(sessao);
    const gerado = await this.naDemo(() =>
      this.links.gerar(this.config.tenantId, autor, corpo.horas),
    );
    if (gerado.tipo !== 'ok') {
      throw new NotFoundException(INDISPONIVEL);
    }
    return { id: gerado.id, url: gerado.url, expiraEm: gerado.expiraEm.toISOString() };
  }

  @Post(':id/revogar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission('configuracoes.demo:editar')
  @ApiOperation({ operationId: 'revogarLinkDeDemo', summary: 'Revoga um link de demonstração.' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: NAO_ENCONTRADO })
  async revogar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    this.exigirVendedora();
    const autor = await this.autor(sessao);
    if ((await this.naDemo(() => this.links.revogar(this.config.tenantId, autor, id))) !== 'ok') {
      throw new NotFoundException(NAO_ENCONTRADO);
    }
  }

  private exigirVendedora(): void {
    if (!this.links.disponivelNoPainel(this.contexto.tenant().slug)) {
      throw new NotFoundException(INDISPONIVEL);
    }
  }

  /** Quem e de qual academia. Sem id: o usuário não existe na academia demo. */
  private async autor(sessao: ReivindicacoesDoAcesso): Promise<AutorDoLink> {
    const usuario = await this.usuarios.porId(sessao.sujeitoId);
    return {
      id: null,
      nome: `${usuario?.nome ?? 'Equipe'} (academia ${this.contexto.tenant().slug})`,
      papel: usuario?.tipoDeAcesso.nome ?? 'Equipe',
    };
  }

  /** Sai do contexto da academia vendedora e abre a transação da academia demo. */
  private naDemo<T>(fn: () => Promise<T>): Promise<T> {
    const instanteFixo = this.contexto.estado()?.instanteFixo;
    return this.contexto.executar({ ...(instanteFixo ? { instanteFixo } : {}) }, () =>
      this.executor.runAsTenant(this.config.tenantId, fn),
    );
  }
}
