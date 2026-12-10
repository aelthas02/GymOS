import { Body, Controller, Get, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AtualizarIdentidadeDoTenant } from '../../application/casos-de-uso';
import { ContatosDaAcademiaCasos } from '../../application/contatos';
import type { Tenant } from '../../domain/tenant';
import { ContextoDoTenant } from '../../infra/contexto/contexto-do-tenant';
import { Autenticado, RequirePermission } from '../../../autenticacao/interface/http/decoradores';
import { Publica } from './acesso-publico';
import { ContatosDaAcademiaDto } from './dto/contatos.dto';
import { IdentidadeDoTenantDto } from './dto/identidade.dto';
import { ACADEMIA_NAO_ENCONTRADA } from './resolucao-de-tenant.middleware';

function identidade(tenant: Tenant): IdentidadeDoTenantDto {
  return { nome: tenant.nome, corDestaque: tenant.corDestaque, logotipoUrl: tenant.logotipoUrl };
}

@ApiTags('tenant')
@ApiNotFoundResponse({ description: ACADEMIA_NAO_ENCONTRADA })
@Controller()
export class TenantController {
  constructor(
    private readonly contexto: ContextoDoTenant,
    private readonly atualizarIdentidade: AtualizarIdentidadeDoTenant,
    private readonly contatos: ContatosDaAcademiaCasos,
  ) {}

  @Get('public/tenant')
  @Publica()
  @ApiOperation({
    operationId: 'obterTenantPublico',
    summary: 'Identidade da academia do subdomínio, antes do login (Entrar, manifesto do PWA).',
  })
  @ApiOkResponse({ type: IdentidadeDoTenantDto })
  obterPublico(): IdentidadeDoTenantDto {
    return identidade(this.contexto.tenant());
  }

  @Put('tenant/identidade')
  @RequirePermission('configuracoes.identidade:editar')
  @ApiOperation({
    operationId: 'atualizarIdentidadeDoTenant',
    summary: 'Nome, cor de destaque e logotipo (Primeiros passos e Configurações).',
  })
  @ApiOkResponse({ type: IdentidadeDoTenantDto })
  @ApiBadRequestResponse({ description: 'Campos inválidos.' })
  async atualizar(@Body() corpo: IdentidadeDoTenantDto): Promise<IdentidadeDoTenantDto> {
    return identidade(
      await this.atualizarIdentidade.executar({
        nome: corpo.nome,
        corDestaque: corpo.corDestaque,
        logotipoUrl: corpo.logotipoUrl,
      }),
    );
  }

  @Get('tenant/contatos')
  @RequirePermission('configuracoes.identidade:ver')
  @ApiOperation({
    operationId: 'obterContatosDaAcademia',
    summary: 'Telefone, WhatsApp, e-mail, endereço, horário, site e Instagram (Configurações).',
  })
  @ApiOkResponse({ type: ContatosDaAcademiaDto })
  obterContatos(): Promise<ContatosDaAcademiaDto> {
    return this.contatos.obter();
  }

  @Put('tenant/contatos')
  @RequirePermission('configuracoes.identidade:editar')
  @ApiOperation({
    operationId: 'atualizarContatosDaAcademia',
    summary: 'Grava os contatos da academia; texto vazio vira nulo.',
  })
  @ApiOkResponse({ type: ContatosDaAcademiaDto })
  @ApiBadRequestResponse({ description: 'Campos inválidos.' })
  atualizarContatos(@Body() corpo: ContatosDaAcademiaDto): Promise<ContatosDaAcademiaDto> {
    return this.contatos.salvar({
      telefone: corpo.telefone,
      whatsapp: corpo.whatsapp,
      email: corpo.email,
      endereco: corpo.endereco,
      horario: corpo.horario,
      site: corpo.site,
      instagram: corpo.instagram,
    });
  }

  @Get('app/academia/contatos')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'obterContatosDaMinhaAcademia',
    summary: 'Contatos da academia para a tela Ajuda do app (campos vazios são nulos).',
  })
  @ApiOkResponse({ type: ContatosDaAcademiaDto })
  obterContatosNoApp(): Promise<ContatosDaAcademiaDto> {
    return this.contatos.obter();
  }
}
