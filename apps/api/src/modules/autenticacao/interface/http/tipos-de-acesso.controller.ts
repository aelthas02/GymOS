import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseFilters,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type ReivindicacoesDoAcesso, RepositorioDeUsuarios } from '../../application/portas';
import { type TipoComContagem, TiposDeAcesso } from '../../application/tipos-de-acesso';
import { PermissoesInvalidasError } from '../../domain/tipos-de-acesso';
import { ConcessaoNegadaFilter } from './concessao-negada.filter';
import { RequireAnyPermission, RequirePermission, SessaoAtual } from './decoradores';
import {
  NovoTipoDeAcessoDto,
  PermissoesDoTipoDto,
  TipoDeAcessoDto,
  UsuarioDoPainelDto,
} from './dto';

const paraDto = (tipo: TipoComContagem): TipoDeAcessoDto => ({
  id: tipo.id,
  nome: tipo.nome,
  chave: tipo.chave,
  funcionarios: tipo.funcionarios,
  permissoes: [...tipo.permissoes],
});

@ApiTags('permissoes')
@UseFilters(ConcessaoNegadaFilter)
@Controller('tipos-de-acesso')
export class TiposDeAcessoController {
  constructor(private readonly tipos: TiposDeAcesso) {}

  @Get()
  @RequireAnyPermission('permissoes:ver', 'equipe:ver')
  @ApiOperation({
    operationId: 'listarTiposDeAcesso',
    summary: 'Tipos de acesso com permissões e contagem (Permissões e o cadastro da Equipe).',
  })
  @ApiOkResponse({ type: [TipoDeAcessoDto] })
  async listar(): Promise<TipoDeAcessoDto[]> {
    return (await this.tipos.listar()).map(paraDto);
  }

  @Post()
  @RequirePermission('permissoes:editar')
  @ApiOperation({
    operationId: 'criarTipoDeAcesso',
    summary: 'Cria um tipo de acesso da academia, só com o básico de todo login.',
  })
  @ApiCreatedResponse({ type: TipoDeAcessoDto })
  @ApiBadRequestResponse({ description: 'Nome inválido.' })
  @ApiConflictResponse({ description: 'Já existe um tipo de acesso com este nome.' })
  async criar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovoTipoDeAcessoDto,
  ): Promise<TipoDeAcessoDto> {
    const resultado = await this.tipos.criar(sessao.sujeitoId, corpo.nome);
    if (resultado.tipo === 'nome-em-uso') {
      throw new ConflictException('Já existe um tipo de acesso com este nome.');
    }
    return paraDto(resultado.criado);
  }

  @Put(':id')
  @RequirePermission('permissoes:editar')
  @ApiOperation({
    operationId: 'salvarPermissoesDoTipo',
    summary: 'Substitui as permissões do tipo; audita "Alterou permissão" como sensível.',
  })
  @ApiOkResponse({ type: TipoDeAcessoDto })
  @ApiBadRequestResponse({
    description: 'Permissão inexistente, do módulo Permissões ou sem o "ver" do módulo.',
  })
  @ApiNotFoundResponse({ description: 'Tipo de acesso inexistente.' })
  @ApiConflictResponse({ description: 'Administrador e "Sem acesso" são somente leitura.' })
  async salvar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() corpo: PermissoesDoTipoDto,
  ): Promise<TipoDeAcessoDto> {
    try {
      const resultado = await this.tipos.salvarPermissoes(sessao.sujeitoId, id, corpo.permissoes);
      switch (resultado.tipo) {
        case 'inexistente':
          throw new NotFoundException('Tipo de acesso não encontrado.');
        case 'somente-leitura':
          throw new ConflictException('Este tipo de acesso não pode ser alterado.');
        case 'ok':
          return paraDto(resultado.salvo);
      }
    } catch (erro) {
      if (erro instanceof PermissoesInvalidasError) {
        throw new BadRequestException(erro.message);
      }
      throw erro;
    }
  }
}

@ApiTags('permissoes')
@Controller('usuarios')
export class UsuariosDoPainelController {
  constructor(private readonly usuarios: RepositorioDeUsuarios) {}

  @Get()
  @RequirePermission('permissoes:ver')
  @ApiOperation({
    operationId: 'listarUsuariosDoPainel',
    summary: 'Usuários do painel, ativos ou não (filtro "Usuário" do Log de atividades).',
  })
  @ApiOkResponse({ type: [UsuarioDoPainelDto] })
  listar(): Promise<UsuarioDoPainelDto[]> {
    return this.usuarios.listar();
  }
}
