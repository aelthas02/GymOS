import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UnauthorizedException,
  UseFilters,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ObterPerfil } from '../../../autenticacao/application/perfil';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import { RequirePermission, SessaoAtual } from '../../../autenticacao/interface/http/decoradores';
import { ContextoDoTenant } from '../../../platform/infra/contexto/contexto-do-tenant';
import { LinhaDoTempoDoAluno, type TipoDeEvento } from '../../application/linha-do-tempo';
import { ErrosDoAcompanhamentoFilter } from './acompanhamento.controller';
import { ConsultaDaLinhaDoTempoDto, LinhaDoTempoDto } from './linha-do-tempo.dto';

/** Ficha do aluno › Linha do tempo: o que aconteceu com o aluno, do mais novo ao mais antigo. */
@ApiTags('alunos')
@UseFilters(ErrosDoAcompanhamentoFilter)
@Controller('alunos')
export class LinhaDoTempoController {
  constructor(
    private readonly linhaDoTempo: LinhaDoTempoDoAluno,
    private readonly perfil: ObterPerfil,
    private readonly contexto: ContextoDoTenant,
  ) {}

  @Get(':alunoId/linha-do-tempo')
  @RequirePermission('alunos:ver')
  @ApiOperation({
    operationId: 'linhaDoTempoDoAluno',
    summary:
      'Linha do tempo da ficha: pagamentos, entradas, treinos finalizados, avaliações (só com `saude:avaliacoes:ver`), avisos, mensagens enviadas e mudanças de contrato, do mais novo ao mais antigo, com filtro por tipo e paginação.',
  })
  @ApiOkResponse({ type: LinhaDoTempoDto })
  @ApiBadRequestResponse({ description: 'Tipo, página ou limite inválido.' })
  @ApiNotFoundResponse({ description: 'O aluno não existe.' })
  async listar(
    @SessaoAtual() sessao: ReivindicacoesDoAcesso,
    @Param('alunoId', new ParseUUIDPipe({ version: '4' })) alunoId: string,
    @Query() consulta: ConsultaDaLinhaDoTempoDto,
  ): Promise<LinhaDoTempoDto> {
    const perfil = await this.perfil.executar(this.contexto.tenant(), sessao);
    if (!perfil) {
      throw new UnauthorizedException();
    }
    const pagina = await this.linhaDoTempo.listar(
      alunoId,
      {
        usuarioId: sessao.sujeitoId,
        veSaude: perfil.permissoes.includes('saude:avaliacoes:ver'),
      },
      {
        tipos: (consulta.tipos?.split(',') ?? []) as TipoDeEvento[],
        pagina: consulta.pagina ?? 1,
        limite: consulta.limite ?? 20,
      },
    );
    return {
      ...pagina,
      itens: pagina.itens.map((evento) => ({ ...evento, quando: evento.quando.toISOString() })),
    };
  }
}
