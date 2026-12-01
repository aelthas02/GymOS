import {
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { ContextoDoTenant } from '../../../platform/infra/contexto/contexto-do-tenant';
import { Publica } from '../../../platform/interface/http/acesso-publico';
import { AppDoAluno } from '../../application/app-do-aluno';
import { tamanhoDoIcone } from '../../domain/pwa';
import {
  CONFIGURACAO_DAS_INTEGRACOES,
  type ConfiguracaoDasIntegracoes,
} from '../../infra/configuracao';
import { ManifestoDoAppDto } from './dto';

/** O que o navegador busca para instalar o app do aluno, antes de qualquer login (T32). */
@ApiTags('tenant')
@Controller('public/tenant')
export class AppDoAlunoController {
  constructor(
    private readonly contexto: ContextoDoTenant,
    private readonly app: AppDoAluno,
    @Inject(CONFIGURACAO_DAS_INTEGRACOES) private readonly config: ConfiguracaoDasIntegracoes,
  ) {}

  @Get('manifest.webmanifest')
  @Publica()
  @Header('content-type', 'application/manifest+json; charset=utf-8')
  @Header('cache-control', 'no-cache')
  @ApiOperation({
    operationId: 'obterManifestoDoApp',
    summary: 'Manifesto do PWA da academia do subdomínio (nome, cor e ícones).',
  })
  @ApiProduces('application/manifest+json')
  @ApiOkResponse({ type: ManifestoDoAppDto })
  manifesto(): ManifestoDoAppDto {
    return this.app.manifesto(this.contexto.tenant(), this.config.caminhoDoApp);
  }

  @Get('icone/:arquivo')
  @Publica()
  @Header('cache-control', 'public, max-age=86400')
  @Header('x-content-type-options', 'nosniff')
  @ApiOperation({
    operationId: 'baixarIconeDoApp',
    summary: 'Ícone PNG do app (180, 192 ou 512), desenhado a partir do logotipo da academia.',
  })
  @ApiProduces('image/png')
  @ApiOkResponse({ description: 'Imagem PNG.' })
  @ApiNotFoundResponse({ description: 'Tamanho que não existe.' })
  async icone(@Param('arquivo') arquivo: string): Promise<StreamableFile> {
    const lado = tamanhoDoIcone(arquivo);
    if (!lado) {
      throw new NotFoundException('Ícone não encontrado.');
    }
    return new StreamableFile(await this.app.icone(this.contexto.tenant(), lado), {
      type: 'image/png',
    });
  }
}
