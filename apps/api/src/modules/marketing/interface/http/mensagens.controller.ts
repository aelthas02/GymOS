import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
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
import { EnviosDeMarketing } from '../../application/envios';
import { ModelosDeMensagem } from '../../application/modelos';
import type { DadosDoModelo, ModeloSalvo } from '../../application/portas';
import { PublicosDoMarketing } from '../../application/publicos';
import { nomeDoPublico, type Publico } from '../../domain/publico';
import { agendamento, envioDto, ErrosDoMarketingFilter, executor, uuid } from './comum';
import {
  ConsultaDoPublicoDto,
  ContagemDoPublicoDto,
  DadosDoModeloDeMensagemDto,
  EnvioDto,
  ModeloDeMensagemDto,
  NovaCampanhaDto,
  PaginacaoDoMarketingDto,
  PaginaDeEnviosDto,
  PedidoDePreviaDto,
  PreviaDaMensagemDto,
  type PublicoDto,
} from './dto';

const publicoDoDto = (publico: PublicoDto): Publico => ({
  tipo: publico.tipo,
  dias: publico.dias ?? null,
});

const dadosDoModelo = (corpo: DadosDoModeloDeMensagemDto): DadosDoModelo => ({
  nome: corpo.nome,
  tipo: corpo.tipo,
  texto: corpo.texto,
  publico: publicoDoDto(corpo.publico),
});

const modeloDto = (modelo: ModeloSalvo): ModeloDeMensagemDto => ({
  ...modelo,
  publicoNome: nomeDoPublico(modelo.publico),
});

/** Aba Mensagens (T31a): modelos, públicos, prévia e envios em massa. */
@ApiTags('marketing')
@UseFilters(ErrosDoMarketingFilter)
@RequireModule('marketing')
@Controller('marketing')
export class MensagensDoMarketingController {
  constructor(
    private readonly modelos: ModelosDeMensagem,
    private readonly publicos: PublicosDoMarketing,
    private readonly envios: EnviosDeMarketing,
  ) {}

  @Get('publicos')
  @RequirePermission('marketing:ver')
  @ApiOperation({
    operationId: 'publicosDoMarketing',
    summary: 'Os cinco públicos, com os dias padrão e quantos receberiam agora.',
  })
  @ApiOkResponse({ type: [ContagemDoPublicoDto] })
  todos(): Promise<ContagemDoPublicoDto[]> {
    return this.publicos.todos();
  }

  @Get('publicos/contagem')
  @RequirePermission('marketing:ver')
  @ApiOperation({
    operationId: 'contarPublico',
    summary: 'Um público com os dias escolhidos.',
  })
  @ApiOkResponse({ type: ContagemDoPublicoDto })
  contar(@Query() consulta: ConsultaDoPublicoDto): Promise<ContagemDoPublicoDto> {
    return this.publicos.contar({ tipo: consulta.tipo, dias: consulta.dias ?? null });
  }

  @Get('mensagens/modelos')
  @RequirePermission('marketing:ver')
  @ApiOperation({ operationId: 'modelosDeMensagem', summary: 'Modelos salvos, com o uso.' })
  @ApiOkResponse({ type: [ModeloDeMensagemDto] })
  async listar(): Promise<ModeloDeMensagemDto[]> {
    return (await this.modelos.listar()).map(modeloDto);
  }

  @Post('mensagens/modelos')
  @RequirePermission('marketing:criar')
  @ApiOperation({ operationId: 'criarModeloDeMensagem', summary: '"Salvar modelo".' })
  @ApiCreatedResponse({ type: ModeloDeMensagemDto })
  @ApiConflictResponse({ description: 'Nome repetido.' })
  async criar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: DadosDoModeloDeMensagemDto,
  ): Promise<ModeloDeMensagemDto> {
    return modeloDto(await this.modelos.criar(executor(sessao), dadosDoModelo(corpo)));
  }

  @Put('mensagens/modelos/:id')
  @RequirePermission('marketing:editar')
  @ApiOperation({ operationId: 'editarModeloDeMensagem', summary: 'Edita o modelo.' })
  @ApiOkResponse({ type: ModeloDeMensagemDto })
  @ApiNotFoundResponse()
  async editar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
    @Body() corpo: DadosDoModeloDeMensagemDto,
  ): Promise<ModeloDeMensagemDto> {
    return modeloDto(await this.modelos.editar(executor(sessao), id, dadosDoModelo(corpo)));
  }

  @Delete('mensagens/modelos/:id')
  @HttpCode(204)
  @RequirePermission('marketing:excluir')
  @ApiOperation({ operationId: 'excluirModeloDeMensagem', summary: 'Exclui o modelo.' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  excluir(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<void> {
    return this.modelos.excluir(executor(sessao), id);
  }

  @Post('mensagens/previa')
  @HttpCode(200)
  @RequirePermission('marketing:ver')
  @ApiOperation({
    operationId: 'previaDaMensagemDeMarketing',
    summary: 'A mensagem resolvida pelo servidor, com assinatura e opção de sair.',
  })
  @ApiOkResponse({ type: PreviaDaMensagemDto })
  previa(@Body() corpo: PedidoDePreviaDto): Promise<PreviaDaMensagemDto> {
    return this.modelos.previa({
      texto: corpo.texto,
      canal: corpo.canal,
      ...(corpo.publico ? { publico: publicoDoDto(corpo.publico) } : {}),
    });
  }

  @Get('envios')
  @RequirePermission('marketing:ver')
  @ApiOperation({ operationId: 'enviosDoMarketing', summary: 'Envios em massa por cursor.' })
  @ApiOkResponse({ type: PaginaDeEnviosDto })
  async listarEnvios(@Query() consulta: PaginacaoDoMarketingDto): Promise<PaginaDeEnviosDto> {
    const pagina = await this.envios.listar({
      limite: consulta.limite,
      cursor: consulta.cursor,
    });
    return { ...pagina, itens: pagina.itens.map(envioDto) };
  }

  @Get('envios/:id')
  @RequirePermission('marketing:ver')
  @ApiOperation({ operationId: 'envioDoMarketing', summary: 'Um envio, com a contagem.' })
  @ApiOkResponse({ type: EnvioDto })
  @ApiNotFoundResponse()
  async obterEnvio(@Param('id', uuid) id: string): Promise<EnvioDto> {
    return envioDto(await this.envios.obter(id));
  }

  @Post('envios')
  @RequirePermission('marketing:criar')
  @ApiOperation({
    operationId: 'criarEnvioDeMarketing',
    summary:
      '"Enviar agora" ou "Agendar": entra na fila; fora do horário permitido, na próxima abertura.',
  })
  @ApiCreatedResponse({ type: EnvioDto })
  @ApiConflictResponse({ description: 'WhatsApp desconectado ou público sem aceite (leads).' })
  async criarEnvio(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovaCampanhaDto,
  ): Promise<EnvioDto> {
    return envioDto(
      await this.envios.criarCampanha(executor(sessao), {
        texto: corpo.texto,
        publico: publicoDoDto(corpo.publico),
        canal: corpo.canal,
        ...(corpo.modeloId ? { modeloId: corpo.modeloId } : {}),
        ...agendamento(corpo.agendarPara),
      }),
    );
  }

  @Delete('envios/:id')
  @RequirePermission('marketing:excluir')
  @ApiOperation({
    operationId: 'cancelarEnvioDeMarketing',
    summary: 'Cancela o que ainda não saiu.',
  })
  @ApiOkResponse({ type: EnvioDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'O envio já terminou.' })
  async cancelar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<EnvioDto> {
    return envioDto(await this.envios.cancelar(executor(sessao), id));
  }
}
