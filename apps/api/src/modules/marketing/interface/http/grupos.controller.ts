import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UseFilters,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  RequireModule,
  RequirePermission,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import { type GrupoComResumo, GruposDeMarketing } from '../../application/grupos';
import type { DadosDoGrupo } from '../../domain/grupo';
import { agendamento, envioDto, ErrosDoMarketingFilter, executor, uuid } from './comum';
import {
  AvisoAoGrupoDto,
  DadosDoGrupoDto,
  EnvioDto,
  GrupoCriadoDto,
  GrupoDto,
  InclusaoNoGrupoDto,
  MembroDoGrupoDto,
  NovosMembrosDto,
  OpcoesDeGrupoDto,
  SituacaoDoMembroDto,
} from './dto';

const dadosDoGrupo = (corpo: DadosDoGrupoDto): DadosDoGrupo => ({
  nome: corpo.nome,
  tipo: corpo.tipo,
  origem: corpo.origem,
  origemId: corpo.origemId ?? null,
  convidarNovos: corpo.convidarNovos,
  soAdministradores: corpo.soAdministradores,
});

const grupoDto = (grupo: GrupoComResumo): GrupoDto => ({
  id: grupo.id,
  nome: grupo.nome,
  tipo: grupo.tipo,
  origem: grupo.origem,
  origemId: grupo.origemId,
  origemNome: grupo.origemNome,
  convidarNovos: grupo.convidarNovos,
  soAdministradores: grupo.soAdministradores,
  membros: grupo.membros,
  ultimaMensagemEm: grupo.ultimaMensagemEm?.toISOString() ?? null,
  situacao: grupo.situacao,
});

/** Aba Grupos de WhatsApp (T31a). */
@ApiTags('marketing')
@UseFilters(ErrosDoMarketingFilter)
@RequireModule('marketing')
@Controller('marketing/grupos')
export class GruposDoMarketingController {
  constructor(private readonly grupos: GruposDeMarketing) {}

  @Get()
  @RequirePermission('marketing:ver')
  @ApiOperation({
    operationId: 'gruposDoMarketing',
    summary: 'Grupos com membros, última mensagem e situação.',
  })
  @ApiOkResponse({ type: [GrupoDto] })
  async listar(): Promise<GrupoDto[]> {
    return (await this.grupos.listar()).map(grupoDto);
  }

  @Get('opcoes')
  @RequirePermission('marketing:ver')
  @ApiOperation({ operationId: 'opcoesDeGrupo', summary: 'Planos e aulas do "Novo grupo".' })
  @ApiOkResponse({ type: OpcoesDeGrupoDto })
  opcoes(): Promise<OpcoesDeGrupoDto> {
    return this.grupos.opcoes();
  }

  @Post()
  @RequirePermission('marketing:criar')
  @ApiOperation({
    operationId: 'criarGrupoDoMarketing',
    summary: '"Criar grupo": convida, de quem aceitou marketing, os alunos do plano ou da aula.',
  })
  @ApiCreatedResponse({ type: GrupoCriadoDto })
  @ApiConflictResponse({ description: 'Nome repetido.' })
  async criar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: DadosDoGrupoDto,
  ): Promise<GrupoCriadoDto> {
    const { grupo, inclusao } = await this.grupos.criar(executor(sessao), dadosDoGrupo(corpo));
    return { grupo: grupoDto(grupo), inclusao };
  }

  @Put(':id')
  @RequirePermission('marketing:editar')
  @ApiOperation({ operationId: 'editarGrupoDoMarketing', summary: 'Edita o grupo.' })
  @ApiOkResponse({ type: GrupoDto })
  @ApiNotFoundResponse()
  async editar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: DadosDoGrupoDto,
  ): Promise<GrupoDto> {
    return grupoDto(await this.grupos.editar(executor(sessao), id, dadosDoGrupo(corpo)));
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('marketing:excluir')
  @ApiOperation({ operationId: 'excluirGrupoDoMarketing', summary: 'Exclui o grupo.' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  excluir(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    return this.grupos.excluir(executor(sessao), id);
  }

  @Get(':id/membros')
  @RequirePermission('marketing:ver')
  @ApiOperation({ operationId: 'membrosDoGrupo', summary: '"Membros", por nome.' })
  @ApiOkResponse({ type: [MembroDoGrupoDto] })
  @ApiNotFoundResponse()
  membros(@Param('id', uuid) id: string): Promise<MembroDoGrupoDto[]> {
    return this.grupos.membros(id);
  }

  @Post(':id/membros')
  @HttpCode(200)
  @RequirePermission('marketing:editar')
  @ApiOperation({ operationId: 'adicionarMembrosAoGrupo', summary: 'Convida alunos à mão.' })
  @ApiOkResponse({ type: InclusaoNoGrupoDto })
  @ApiNotFoundResponse()
  adicionar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: NovosMembrosDto,
  ): Promise<InclusaoNoGrupoDto> {
    return this.grupos.adicionar(executor(sessao), id, corpo.alunoIds);
  }

  @Put(':id/membros/:alunoId')
  @HttpCode(204)
  @RequirePermission('marketing:editar')
  @ApiOperation({ operationId: 'confirmarMembroDoGrupo', summary: 'O convidado entrou.' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  confirmar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Param('alunoId', uuid) alunoId: string,
    @Body() corpo: SituacaoDoMembroDto,
  ): Promise<void> {
    return this.grupos.definirSituacao(executor(sessao), id, alunoId, corpo.situacao);
  }

  @Delete(':id/membros/:alunoId')
  @HttpCode(204)
  @RequirePermission('marketing:editar')
  @ApiOperation({
    operationId: 'removerMembroDoGrupo',
    summary: 'Tira do grupo; o convite automático não o traz de volta.',
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  remover(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Param('alunoId', uuid) alunoId: string,
  ): Promise<void> {
    return this.grupos.definirSituacao(executor(sessao), id, alunoId, 'removido');
  }

  @Post(':id/avisos')
  @RequirePermission('marketing:criar')
  @ApiOperation({
    operationId: 'enviarAvisoAoGrupo',
    summary: '"Enviar aviso": mensagem individual aos membros, com as regras de marketing.',
  })
  @ApiCreatedResponse({ type: EnvioDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Grupo da equipe ou WhatsApp desconectado.' })
  async avisar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: AvisoAoGrupoDto,
  ): Promise<EnvioDto> {
    return envioDto(
      await this.grupos.enviarAviso(executor(sessao), id, {
        texto: corpo.texto,
        ...agendamento(corpo.agendarPara),
      }),
    );
  }
}
