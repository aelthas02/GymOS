import { Controller, HttpCode, HttpStatus, NotFoundException, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ReivindicacoesDoAcesso } from '../../../autenticacao/application/portas';
import { Autenticado, SessaoAtual } from '../../../autenticacao/interface/http/decoradores';
import { EntradaNaDemo } from '../../application/entrada-na-demo';
import { RestauracaoDaDemo } from '../../infra/restauracao';
import { DEMO_INDISPONIVEL } from './demo.controller';

@ApiTags('demo')
@Controller()
export class RestauracaoDaDemoController {
  constructor(
    private readonly restauracao: RestauracaoDaDemo,
    private readonly entrada: EntradaNaDemo,
  ) {}

  @Post('app/demo/restaurar')
  @Autenticado('aluno')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'restaurarDadosDaDemo',
    summary: 'Apaga as escritas da academia demo e volta aos dados originais.',
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: DEMO_INDISPONIVEL })
  async restaurar(@SessaoAtual() sessao: ReivindicacoesDoAcesso): Promise<void> {
    // Sessão `demo` fora da academia demo o guard já recusa; sessão comum não restaura nada.
    if (!sessao.demo || !this.entrada.disponivel()) {
      throw new NotFoundException(DEMO_INDISPONIVEL);
    }
    await this.restauracao.executar();
  }
}
