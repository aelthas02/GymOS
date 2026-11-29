import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseFilters,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import { RequirePermission, SessaoAtual } from '../../../autenticacao/interface/http/decoradores';
import { ContatoDeFrequencia } from '../../application/contato';
import { Frequencia } from '../../application/frequencia';
import { type AcessoRecente, PainelDeAcessos } from '../../application/painel';
import {
  AlertasDoDiaDto,
  CapacidadeDto,
  ConsultaDeMesDto,
  ConsultaDeRecentesDto,
  ContatoDeFrequenciaDto,
  FrequenciaPorDiaDaSemanaDto,
  MensagemDeAcessoAoVivoDto,
  OcupacaoAgoraDto,
  PaginaDeAcessosRecentesDto,
} from './dto';
import { ErrosDoAcessoFilter } from './erros.filter';

const RECENTES_POR_PAGINA = 50;

const recenteDto = (acesso: AcessoRecente): MensagemDeAcessoAoVivoDto => ({
  tipo: 'acesso',
  acessoId: acesso.id,
  alunoId: acesso.alunoId,
  nome: acesso.nome,
  planoNome: acesso.planoNome,
  unidadeId: acesso.unidadeId,
  dispositivoId: acesso.dispositivoId,
  metodo: acesso.metodo,
  direcao: acesso.direcao,
  resultado: acesso.resultado,
  motivo: acesso.motivo,
  motivoTexto: acesso.motivoTexto,
  registradoEm: acesso.registradoEm.toISOString(),
});

/** As telas de "Acesso e frequência" (T23c): o que o tempo real não traz. */
@ApiTags('acesso')
@UseFilters(ErrosDoAcessoFilter)
@Controller('acesso')
export class PainelDeAcessoController {
  constructor(
    private readonly painel: PainelDeAcessos,
    private readonly frequencia: Frequencia,
    private readonly contato: ContatoDeFrequencia,
  ) {}

  @Get('recentes')
  @RequirePermission('acesso:ver')
  @ApiOperation({
    operationId: 'listarAcessosRecentes',
    summary:
      'Acessos de hoje, do mais novo ao mais antigo, no formato do SSE: abre "Acessos de agora" e repõe o que o fluxo perdeu.',
  })
  @ApiOkResponse({ type: PaginaDeAcessosRecentesDto })
  @ApiBadRequestResponse({ description: 'Cursor inválido.' })
  async recentes(@Query() consulta: ConsultaDeRecentesDto): Promise<PaginaDeAcessosRecentesDto> {
    const pagina = await this.painel.recentes({
      limite: consulta.limite ?? RECENTES_POR_PAGINA,
      cursor: consulta.cursor,
    });
    return { itens: pagina.itens.map(recenteDto), proximoCursor: pagina.proximoCursor };
  }

  @Get('ocupacao')
  @RequirePermission('acesso:ver')
  @ApiOperation({
    operationId: 'obterOcupacaoAgora',
    summary: 'Quantos alunos estão na academia agora e a capacidade informada.',
  })
  @ApiOkResponse({ type: OcupacaoAgoraDto })
  ocupacao(): Promise<OcupacaoAgoraDto> {
    return this.painel.ocupacao();
  }

  @Put('capacidade')
  @RequirePermission('configuracoes.catraca:editar')
  @ApiOperation({
    operationId: 'salvarCapacidadeDaAcademia',
    summary:
      'Informa quantas pessoas cabem ao mesmo tempo; nulo apaga. Nenhuma regra barra por ela.',
  })
  @ApiOkResponse({ type: OcupacaoAgoraDto })
  @ApiBadRequestResponse({ description: 'Valor fora dos limites.' })
  salvarCapacidade(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Body() corpo: CapacidadeDto,
  ): Promise<OcupacaoAgoraDto> {
    return this.painel.definirCapacidade({ usuarioId: sessao.sujeitoId }, corpo.capacidade ?? null);
  }

  @Get('alertas-do-dia')
  @RequirePermission('acesso:ver')
  @ApiOperation({
    operationId: 'obterAlertasDeAcessoDoDia',
    summary:
      'Quem tentou entrar com mensalidade em atraso (e há quantos dias) e os negados por motivo.',
  })
  @ApiOkResponse({ type: AlertasDoDiaDto })
  async alertasDoDia(): Promise<AlertasDoDiaDto> {
    const alertas = await this.painel.alertasDoDia();
    return {
      ...alertas,
      atrasados: alertas.atrasados.map((item) => ({
        ...item,
        tentativaEm: item.tentativaEm.toISOString(),
      })),
    };
  }

  @Get('frequencia/por-dia-da-semana')
  @RequirePermission('acesso:ver')
  @ApiOperation({
    operationId: 'obterFrequenciaPorDiaDaSemana',
    summary: 'Média de check-ins em cada dia da semana do mês, só com os dias já encerrados.',
  })
  @ApiOkResponse({ type: FrequenciaPorDiaDaSemanaDto })
  @ApiBadRequestResponse({ description: 'Mês inválido.' })
  porDiaDaSemana(@Query() consulta: ConsultaDeMesDto): Promise<FrequenciaPorDiaDaSemanaDto> {
    return this.frequencia.porDiaDaSemana(consulta.mes);
  }

  @Post('frequencia/alunos/:alunoId/whatsapp')
  @HttpCode(200)
  @RequirePermission('acesso:criar')
  @ApiOperation({
    operationId: 'chamarAlunoNoWhatsapp',
    summary:
      'Chama o aluno no WhatsApp (finalidade marketing). Sem consentimento ou sem canal, nada é enviado e a resposta traz o motivo.',
  })
  @ApiOkResponse({ type: ContatoDeFrequenciaDto })
  @ApiNotFoundResponse({ description: 'Aluno não encontrado.' })
  chamarNoWhatsapp(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', ParseUUIDPipe) alunoId: string,
  ): Promise<ContatoDeFrequenciaDto> {
    return this.contato.enviarWhatsapp({ usuarioId: sessao.sujeitoId }, alunoId);
  }
}
