import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseFilePipe,
  Post,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermission } from '../../../autenticacao/interface/http/decoradores';
import { ARQUIVO_DO_LOGOTIPO } from '../../../platform/domain/tenant';
import { Publica } from '../../../platform/interface/http/acesso-publico';
import { Logotipo } from '../../application/logotipo';
import { LIMITE_MAXIMO_DO_UPLOAD } from '../../domain/armazenamento';
import { LogotipoEnviadoDto } from './dto';
import { ErrosDasIntegracoesFilter } from './erros.filter';

@ApiTags('tenant')
@UseFilters(ErrosDasIntegracoesFilter)
@Controller()
export class LogotipoController {
  constructor(private readonly logotipo: Logotipo) {}

  @Post('tenant/logotipo')
  @RequirePermission('configuracoes.identidade:editar')
  @UseInterceptors(
    FileInterceptor('arquivo', { limits: { fileSize: LIMITE_MAXIMO_DO_UPLOAD + 1 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['arquivo'],
      properties: { arquivo: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({
    operationId: 'enviarLogotipo',
    summary:
      'Envia o logotipo (PNG ou SVG). Devolve o endereço para salvar em `PUT /tenant/identidade`.',
  })
  @ApiCreatedResponse({ type: LogotipoEnviadoDto })
  async enviar(
    @UploadedFile(new ParseFilePipe({ fileIsRequired: true }))
    arquivo: {
      originalname: string;
      mimetype: string;
      buffer: Buffer;
    },
  ): Promise<LogotipoEnviadoDto> {
    return {
      logotipoUrl: await this.logotipo.enviar({
        nome: arquivo.originalname,
        tipo: arquivo.mimetype,
        conteudo: arquivo.buffer,
      }),
    };
  }

  @Get('public/tenant/logotipo/:arquivo')
  @Publica()
  @Header('cache-control', 'public, max-age=86400, immutable')
  @Header('x-content-type-options', 'nosniff')
  // Aberto direto no navegador, um SVG não roda script nem busca nada na origem da academia.
  @Header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")
  @ApiOperation({
    operationId: 'baixarLogotipo',
    summary: 'Logotipo da academia do subdomínio (público, como a identidade).',
  })
  @ApiOkResponse({ description: 'Imagem PNG ou SVG.' })
  @ApiNotFoundResponse({ description: 'Logotipo não encontrado.' })
  async baixar(@Param('arquivo') arquivo: string): Promise<StreamableFile> {
    const conteudo = ARQUIVO_DO_LOGOTIPO.test(arquivo) ? await this.logotipo.ler(arquivo) : null;
    if (!conteudo) {
      throw new NotFoundException('Logotipo não encontrado.');
    }
    return new StreamableFile(conteudo, {
      type: arquivo.endsWith('.svg') ? 'image/svg+xml' : 'image/png',
    });
  }
}
