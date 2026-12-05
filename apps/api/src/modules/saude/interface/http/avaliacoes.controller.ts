import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseFilters,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  Autenticado,
  RequireModule,
  RequirePermission,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import {
  type AvaliacaoAberta,
  type AvaliacaoNoApp,
  Avaliacoes,
} from '../../application/avaliacoes';
import { imcEmDecimos } from '../../domain/avaliacao';
import {
  AutorizacaoDoAlunoDto,
  AvaliacaoAbertaDto,
  AvaliacaoCriadaDto,
  AvaliacaoNoAppDto,
  ConsultaDeAvaliacoesDto,
  ImcDto,
  NovaAvaliacaoDto,
  OpcoesDaAvaliacaoDto,
  PaginaDeAvaliacoesDto,
  PedidoDeImcDto,
  ResumoDasAvaliacoesDto,
  UltimaAvaliacaoDto,
} from './dto';
import { ErrosDaSaudeFilter } from './erros.filter';

const uuid = new ParseUUIDPipe({ version: '4' });
const ITENS_POR_PAGINA = 20;

const abertaDto = (avaliacao: AvaliacaoAberta): AvaliacaoAbertaDto => ({
  id: avaliacao.id,
  alunoId: avaliacao.alunoId,
  alunoNome: avaliacao.alunoNome,
  avaliadorNome: avaliacao.avaliadorNome,
  data: avaliacao.data,
  pesoDecimos: avaliacao.pesoDecimos,
  alturaCm: avaliacao.alturaCm,
  imcDecimos: avaliacao.imcDecimos,
  gorduraDecimos: avaliacao.gorduraDecimos,
  massaMagraDecimos: avaliacao.massaMagraDecimos,
  cinturaDecimos: avaliacao.cinturaDecimos,
  quadrilDecimos: avaliacao.quadrilDecimos,
  bracoDecimos: avaliacao.bracoDecimos,
  restricoes: avaliacao.restricoes,
  mostrarNoApp: avaliacao.mostrarNoApp,
  situacao: avaliacao.situacao,
  venceEmDias: avaliacao.venceEmDias,
});

const noAppDto = (avaliacao: AvaliacaoNoApp): AvaliacaoNoAppDto => ({
  data: avaliacao.data,
  avaliadorNome: avaliacao.avaliadorNome,
  pesoDecimos: avaliacao.pesoDecimos,
  alturaCm: avaliacao.alturaCm,
  imcDecimos: avaliacao.imcDecimos,
  gorduraDecimos: avaliacao.gorduraDecimos,
  massaMagraDecimos: avaliacao.massaMagraDecimos,
  cinturaDecimos: avaliacao.cinturaDecimos,
  quadrilDecimos: avaliacao.quadrilDecimos,
  bracoDecimos: avaliacao.bracoDecimos,
  restricoes: avaliacao.restricoes,
  tipo: avaliacao.tipo ?? null,
  variacoes: avaliacao.variacoes,
});

/**
 * Avaliações físicas no painel (T30a). Com o módulo desligado, toda rota responde 404. Ler dado de
 * saúde exige `saude:avaliacoes:ver` (quem pode ver, por tipo de acesso); registrar, `saude:criar`.
 */
@ApiTags('saude')
@UseFilters(ErrosDaSaudeFilter)
@RequireModule('saude')
@Controller('saude/avaliacoes')
export class AvaliacoesController {
  constructor(private readonly avaliacoes: Avaliacoes) {}

  @Get('resumo')
  @RequirePermission('saude:avaliacoes:ver')
  @ApiOperation({ operationId: 'resumoDasAvaliacoes', summary: 'Os indicadores da tela.' })
  @ApiOkResponse({ type: ResumoDasAvaliacoesDto })
  resumo(): Promise<ResumoDasAvaliacoesDto> {
    return this.avaliacoes.resumo();
  }

  @Get()
  @RequirePermission('saude:avaliacoes:ver')
  @ApiOperation({
    operationId: 'listarAvaliacoes',
    summary: 'A última avaliação de cada aluno; cada aluno exibido vai para o log de acesso.',
  })
  @ApiOkResponse({ type: PaginaDeAvaliacoesDto })
  listar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Query() consulta: ConsultaDeAvaliacoesDto,
  ): Promise<PaginaDeAvaliacoesDto> {
    return this.avaliacoes.listar(
      sessao.sujeitoId,
      consulta.limite ?? ITENS_POR_PAGINA,
      consulta.cursor,
    );
  }

  @Get('opcoes')
  @RequirePermission('saude:criar')
  @ApiOperation({
    operationId: 'opcoesDaNovaAvaliacao',
    summary: 'Campos obrigatórios, padrões e o avaliador do usuário, para o formulário.',
  })
  @ApiOkResponse({ type: OpcoesDaAvaliacaoDto })
  opcoes(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<OpcoesDaAvaliacaoDto> {
    return this.avaliacoes.opcoes(sessao.sujeitoId);
  }

  @Get('alunos/:alunoId/autorizacao')
  @RequirePermission('saude:criar')
  @ApiOperation({
    operationId: 'autorizacaoDeSaudeDoAluno',
    summary: 'Se o aluno já autorizou o tratamento de dados de saúde.',
  })
  @ApiOkResponse({ type: AutorizacaoDoAlunoDto })
  @ApiNotFoundResponse()
  async autorizacao(@Param('alunoId', uuid) alunoId: string): Promise<AutorizacaoDoAlunoDto> {
    return { autorizado: await this.avaliacoes.autorizacaoDoAluno(alunoId) };
  }

  /** POST para o peso não ir na URL (e daí para os logs de acesso do servidor). */
  @Post('imc')
  @HttpCode(200)
  @RequirePermission('saude:criar')
  @ApiOperation({ operationId: 'calcularImc', summary: 'IMC do formulário; nada é gravado.' })
  @ApiOkResponse({ type: ImcDto })
  imc(@Body() corpo: PedidoDeImcDto): ImcDto {
    return { imcDecimos: imcEmDecimos(corpo.pesoDecimos, corpo.alturaCm) };
  }

  @Post()
  @RequirePermission('saude:criar')
  @ApiOperation({
    operationId: 'registrarAvaliacao',
    summary: 'Registra a avaliação; exige a autorização do aluno.',
  })
  @ApiCreatedResponse({ type: AvaliacaoCriadaDto })
  @ApiUnprocessableEntityResponse({ description: 'Sem a autorização do aluno.' })
  registrar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: NovaAvaliacaoDto,
  ): Promise<AvaliacaoCriadaDto> {
    return this.avaliacoes.registrar({ usuarioId: sessao.sujeitoId }, { ...corpo });
  }

  @Get(':id')
  @RequirePermission('saude:avaliacoes:ver')
  @ApiOperation({
    operationId: 'abrirAvaliacao',
    summary: '"Ver": a avaliação inteira; a leitura vai para o log de acesso.',
  })
  @ApiOkResponse({ type: AvaliacaoAbertaDto })
  @ApiNotFoundResponse()
  @ApiUnprocessableEntityResponse({ description: 'O aluno retirou a autorização.' })
  async abrir(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<AvaliacaoAbertaDto> {
    return abertaDto(await this.avaliacoes.abrir(sessao.sujeitoId, id));
  }
}

/** A última avaliação no app do aluno (T34). */
@ApiTags('saude')
@UseFilters(ErrosDaSaudeFilter)
@RequireModule('saude')
@Controller('app/saude')
export class SaudeDoAppController {
  constructor(private readonly avaliacoes: Avaliacoes) {}

  @Get('avaliacao')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'ultimaAvaliacaoNoApp',
    summary: 'A última avaliação marcada "mostrar no app", com as variações; senão, nulo.',
  })
  @ApiOkResponse({ type: UltimaAvaliacaoDto })
  async ultima(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<UltimaAvaliacaoDto> {
    const avaliacao = await this.avaliacoes.ultimaNoApp(sessao.sujeitoId);
    return { avaliacao: avaliacao ? noAppDto(avaliacao) : null };
  }
}
