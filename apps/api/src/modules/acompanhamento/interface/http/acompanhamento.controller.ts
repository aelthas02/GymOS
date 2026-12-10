import {
  type ArgumentsHost,
  BadRequestException,
  Body,
  Catch,
  Controller,
  Delete,
  ForbiddenException,
  type ExceptionFilter,
  Get,
  HttpCode,
  type HttpException,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UnauthorizedException,
  UnprocessableEntityException,
  UseFilters,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ObterPerfil } from '../../../autenticacao/application/perfil';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import {
  Autenticado,
  RequireAnyPermission,
  RequirePermission,
  SessaoAtual,
} from '../../../autenticacao/interface/http/decoradores';
import {
  AcompanhamentoDoAluno,
  type GeracaoDoPdf,
  type Leitor,
  type MetaComProgresso,
  type PdfPronto,
} from '../../application/acompanhamento';
import {
  NaoEncontradoError,
  SemConsentimentoError,
  SemPermissaoDeSaudeError,
} from '../../application/erros';
import { ContextoDoTenant } from '../../../platform/infra/contexto/contexto-do-tenant';
import { MetaInvalidaError, TEXTO_DA_SITUACAO } from '../../domain/meta';
import { MensagemInvalidaError } from '../../domain/meus-alunos';
import { type AlunoDoProfessor, MeusAlunos } from '../../application/meus-alunos';
import { PassosInvalidosError } from '../../domain/proximos-passos';
import { fraseDaMeta } from '../../domain/textos';
import {
  ConsultaDoValorInicialDto,
  DefinirMetaDto,
  GeracaoDoPdfDto,
  GerarPdfDto,
  ConsultaDosMeusAlunosDto,
  MensagemAoAlunoDto,
  MeusAlunosDto,
  type AlunoDoProfessorDto,
  MetaComProgressoDto,
  MetaDoAcompanhamentoDto,
  PdfProntoDto,
  PreviaDoPdfDto,
  UrlDoPdfDto,
  ValorInicialDto,
} from './dto';

function paraHttp(erro: Error): HttpException {
  if (erro instanceof NaoEncontradoError) {
    return new NotFoundException(erro.message);
  }
  if (erro instanceof SemPermissaoDeSaudeError) {
    return new ForbiddenException(erro.message);
  }
  if (erro instanceof SemConsentimentoError) {
    return new UnprocessableEntityException(erro.message);
  }
  return new BadRequestException(erro.message);
}

/** Erros do acompanhamento: 404, 403 (sem ver saúde), 422 (sem consentimento) ou 400 com a mensagem do domínio. */
@Catch(
  NaoEncontradoError,
  SemConsentimentoError,
  SemPermissaoDeSaudeError,
  MetaInvalidaError,
  PassosInvalidosError,
  MensagemInvalidaError,
)
export class ErrosDoAcompanhamentoFilter implements ExceptionFilter {
  catch(erro: Error, host: ArgumentsHost): void {
    const http = paraHttp(erro);
    host.switchToHttp().getResponse<Response>().status(http.getStatus()).json(http.getResponse());
  }
}

const executor = (sessao: ReivindicacoesDoAcesso) => ({ usuarioId: sessao.sujeitoId });
const uuid = new ParseUUIDPipe({ version: '4' });

function metaDto({ meta, progresso }: MetaComProgresso): MetaComProgressoDto {
  return {
    meta: {
      id: meta.id,
      tipo: meta.tipo,
      exercicio: meta.exercicio,
      valorInicial: meta.valorInicial,
      valorAlvo: meta.valorAlvo,
      inicio: meta.inicio,
      prazo: meta.prazo,
      atualizadaEm: meta.atualizadaEm.toISOString(),
    },
    progresso: { ...progresso, situacaoTexto: TEXTO_DA_SITUACAO[progresso.situacao] },
    frase: fraseDaMeta(meta),
  };
}

const geracaoDto = (geracao: GeracaoDoPdf): GeracaoDoPdfDto => ({
  id: geracao.id,
  geradoEm: geracao.geradoEm.toISOString(),
  geradoPorNome: geracao.geradoPorNome,
  enviadoEm: geracao.enviadoEm?.toISOString() ?? null,
});

const alunoDoProfessorDto = ({ meta, ...aluno }: AlunoDoProfessor): AlunoDoProfessorDto => ({
  ...aluno,
  meta: meta ? metaDto(meta) : null,
});

const prontoDto = (pdf: PdfPronto): PdfProntoDto => ({
  ...geracaoDto(pdf),
  nomeDoArquivo: pdf.nomeDoArquivo,
  url: pdf.url,
  expiraEm: pdf.expiraEm.toISOString(),
});

/**
 * Acompanhamento do aluno no painel: a meta mensurável e o PDF de uma página. Ver e gerar exigem
 * quem pode ver o acompanhamento (`alunos:ver`); definir a meta, editar o aluno ou a ficha.
 */
@ApiTags('acompanhamento')
@UseFilters(ErrosDoAcompanhamentoFilter)
@Controller('acompanhamento')
export class AcompanhamentoController {
  constructor(
    private readonly acompanhamento: AcompanhamentoDoAluno,
    private readonly meusAlunos: MeusAlunos,
    private readonly perfil: ObterPerfil,
    private readonly contexto: ContextoDoTenant,
  ) {}

  /** Quem pede e se vê dado de saúde (`saude:avaliacoes:ver`, T30a). */
  private async leitor(sessao: ReivindicacoesDoAcesso): Promise<Leitor & { veEquipe: boolean }> {
    const perfil = await this.perfil.executar(this.contexto.tenant(), sessao);
    if (!perfil) {
      throw new UnauthorizedException();
    }
    return {
      usuarioId: sessao.sujeitoId,
      veSaude: perfil.permissoes.includes('saude:avaliacoes:ver'),
      veEquipe: perfil.permissoes.includes('equipe:ver'),
    };
  }

  @Get('meus-alunos')
  @RequirePermission('alunos:ver')
  @ApiOperation({
    operationId: 'meusAlunos',
    summary:
      'Meus alunos: os alunos com contrato vigente do professor (do cadastro ou da ficha), com índice de desempenho, tendência, dias sem treinar, frequência, ficha e meta. Quem tem `equipe:ver` escolhe o professor.',
  })
  @ApiOkResponse({ type: MeusAlunosDto })
  async listarMeusAlunos(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Query() consulta: ConsultaDosMeusAlunosDto,
  ): Promise<MeusAlunosDto> {
    const painel = await this.meusAlunos.painel(
      await this.leitor(sessao),
      consulta.professorId?.toLowerCase() ?? null,
    );
    return { ...painel, alunos: painel.alunos.map(alunoDoProfessorDto) };
  }

  @Post('alunos/:alunoId/mensagem')
  @HttpCode(204)
  @RequireAnyPermission('alunos:editar', 'treinos:editar')
  @ApiOperation({
    operationId: 'enviarMensagemAoAluno',
    summary: '"Falar com o aluno": aviso no app (e push) com o texto de quem envia.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'Mensagem vazia ou longa demais.' })
  @ApiNotFoundResponse({ description: 'O aluno não existe.' })
  async enviarMensagem(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', uuid) alunoId: string,
    @Body() corpo: MensagemAoAlunoDto,
  ): Promise<void> {
    await this.meusAlunos.enviarMensagem(executor(sessao), alunoId, corpo.texto);
  }

  @Get('alunos/:alunoId/meta')
  @RequirePermission('alunos:ver')
  @ApiOperation({
    operationId: 'metaDoAluno',
    summary:
      'A meta mensurável com o progresso até hoje (meta da avaliação física: leitura no log) e os exercícios para a meta de carga.',
  })
  @ApiOkResponse({ type: MetaDoAcompanhamentoDto })
  @ApiNotFoundResponse({ description: 'O aluno não existe.' })
  async meta(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', uuid) alunoId: string,
  ): Promise<MetaDoAcompanhamentoDto> {
    const { meta, restrita, exercicios } = await this.acompanhamento.meta(
      alunoId,
      await this.leitor(sessao),
    );
    return { meta: meta ? metaDto(meta) : null, restrita, exercicios };
  }

  @Get('alunos/:alunoId/meta/valor-inicial')
  @RequireAnyPermission('alunos:editar', 'treinos:editar')
  @ApiOperation({
    operationId: 'valorInicialDaMeta',
    summary:
      'Valor inicial sugerido: a última avaliação (com consentimento, leitura no log), a última carga do exercício ou a média semanal de treinos.',
  })
  @ApiOkResponse({ type: ValorInicialDto })
  async valorInicial(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', uuid) alunoId: string,
    @Query() consulta: ConsultaDoValorInicialDto,
  ): Promise<ValorInicialDto> {
    return {
      medida: await this.acompanhamento.valorInicial(
        alunoId,
        await this.leitor(sessao),
        consulta.tipo,
        consulta.exercicio?.trim() || null,
      ),
    };
  }

  @Put('alunos/:alunoId/meta')
  @RequireAnyPermission('alunos:editar', 'treinos:editar')
  @ApiOperation({
    operationId: 'definirMetaDoAluno',
    summary: 'Define (ou troca) a meta mensurável do aluno: tipo, valor inicial, alvo e prazo.',
  })
  @ApiOkResponse({ type: MetaComProgressoDto })
  @ApiBadRequestResponse({ description: 'Valores ou datas inválidos.' })
  @ApiUnprocessableEntityResponse({
    description: 'Meta da avaliação física sem o consentimento de dados de saúde.',
  })
  @ApiForbiddenResponse({
    description: 'Meta de composição corporal sem a permissão `saude:avaliacoes:ver`.',
  })
  async definirMeta(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', uuid) alunoId: string,
    @Body() corpo: DefinirMetaDto,
  ): Promise<MetaComProgressoDto> {
    return metaDto(
      await this.acompanhamento.definirMeta(await this.leitor(sessao), alunoId, corpo),
    );
  }

  @Delete('alunos/:alunoId/meta')
  @HttpCode(204)
  @RequireAnyPermission('alunos:editar', 'treinos:editar')
  @ApiOperation({ operationId: 'removerMetaDoAluno', summary: 'Remove a meta do aluno.' })
  @ApiNoContentResponse()
  async removerMeta(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', uuid) alunoId: string,
  ): Promise<void> {
    await this.acompanhamento.removerMeta(await this.leitor(sessao), alunoId);
  }

  @Get('alunos/:alunoId/pdf/previa')
  @RequirePermission('alunos:ver')
  @ApiOperation({
    operationId: 'previaDoPdfDoAcompanhamento',
    summary: 'Próximos passos sugeridos por regras e as gerações anteriores, antes de gerar o PDF.',
  })
  @ApiOkResponse({ type: PreviaDoPdfDto })
  async previa(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', uuid) alunoId: string,
  ): Promise<PreviaDoPdfDto> {
    const previa = await this.acompanhamento.previa(alunoId, await this.leitor(sessao));
    return { ...previa, geracoes: previa.geracoes.map(geracaoDto) };
  }

  @Post('alunos/:alunoId/pdf')
  @RequirePermission('alunos:ver')
  @ApiOperation({
    operationId: 'gerarPdfDoAcompanhamento',
    summary:
      'Gera o PDF (A4, uma página) com os próximos passos do professor, registra a geração e devolve a URL assinada.',
  })
  @ApiCreatedResponse({ type: PdfProntoDto })
  @ApiBadRequestResponse({ description: 'Passos inválidos.' })
  async gerar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', uuid) alunoId: string,
    @Body() corpo: GerarPdfDto,
  ): Promise<PdfProntoDto> {
    return prontoDto(
      await this.acompanhamento.gerarPdf(
        await this.leitor(sessao),
        alunoId,
        corpo.passos,
        corpo.objetivo,
      ),
    );
  }

  @Get('alunos/:alunoId/pdf')
  @RequirePermission('alunos:ver')
  @ApiOperation({
    operationId: 'geracoesDoPdfDoAcompanhamento',
    summary: 'As últimas gerações do PDF do aluno (data, quem gerou e se foi enviado).',
  })
  @ApiOkResponse({ type: [GeracaoDoPdfDto] })
  async geracoes(@Param('alunoId', uuid) alunoId: string): Promise<GeracaoDoPdfDto[]> {
    return (await this.acompanhamento.geracoes(alunoId)).map(geracaoDto);
  }

  @Get('pdfs/:id')
  @RequirePermission('alunos:ver')
  @ApiOperation({
    operationId: 'baixarPdfDoAcompanhamento',
    summary: 'Nova URL assinada de uma geração.',
  })
  @ApiOkResponse({ type: PdfProntoDto })
  @ApiNotFoundResponse({ description: 'Geração não encontrada.' })
  async baixar(@Param('id', uuid) id: string): Promise<PdfProntoDto> {
    return prontoDto(await this.acompanhamento.baixar(id));
  }

  @Post('pdfs/:id/enviar')
  @HttpCode(200)
  @RequirePermission('alunos:ver')
  @ApiOperation({
    operationId: 'enviarPdfDoAcompanhamento',
    summary: '"Enviar ao aluno": aviso no app (e push) que abre o PDF.',
  })
  @ApiOkResponse({ type: GeracaoDoPdfDto })
  @ApiNotFoundResponse({ description: 'Geração não encontrada.' })
  async enviar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<GeracaoDoPdfDto> {
    return geracaoDto(await this.acompanhamento.enviarAoAluno(executor(sessao), id));
  }
}

/** O PDF que o professor enviou, no app do aluno (link do aviso). */
@ApiTags('app')
@UseFilters(ErrosDoAcompanhamentoFilter)
@Controller('app/acompanhamento')
export class AcompanhamentoDoAppController {
  constructor(private readonly acompanhamento: AcompanhamentoDoAluno) {}

  @Get('pdfs/:id')
  @Autenticado('aluno')
  @ApiOperation({
    operationId: 'pdfDoAcompanhamentoNoApp',
    summary: 'URL assinada do PDF enviado ao aluno da sessão.',
  })
  @ApiOkResponse({ type: UrlDoPdfDto })
  @ApiNotFoundResponse({ description: 'Não existe ou não foi enviado a este aluno.' })
  async pdf(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('id', uuid) id: string,
  ): Promise<UrlDoPdfDto> {
    const { url, expiraEm } = await this.acompanhamento.pdfDoAluno(sessao.sujeitoId, id);
    return { url, expiraEm: expiraEm.toISOString() };
  }
}
