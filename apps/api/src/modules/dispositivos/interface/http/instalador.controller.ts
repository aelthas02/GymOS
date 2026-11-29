import { Controller, Get, Header, Req, StreamableFile } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Publica } from '../../../platform/interface/http/acesso-publico';
import { SemTransacao } from '../../../platform/interface/http/sem-transacao';
import { PacotesDoAgente } from '../../application/pacotes-do-agente';
import { comoArquivo } from './arquivo-do-agente';
import { InstaladorDoAgenteDto } from './dto';

/**
 * O endereço da academia vai no nome do arquivo e o instalador o preenche sozinho. Só um domínio de
 * verdade (com ponto, não local); o resto baixa com o nome simples.
 */
function nomeDoInstalador(host: string): string {
  const doDominio =
    /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && !/(^|\.)localhost$|^[\d.]+$/.test(host);
  return `GymOS-Agente-Instalador${doDominio ? `_${host}` : ''}.exe`;
}

/**
 * "Baixar agente" (T24b), no domínio de cada academia. Público como a identidade: um link comum não
 * leva a sessão, e o instalador não tem segredo (sem o código de pareamento ele não faz nada).
 */
@ApiTags('tenant')
@Publica()
@Controller('public/tenant/agente-catraca')
export class InstaladorDoAgenteController {
  constructor(private readonly pacotes: PacotesDoAgente) {}

  @Get()
  @ApiOperation({
    operationId: 'consultarInstaladorDoAgente',
    summary: 'Se há instalador do agente da catraca publicado, e de que versão.',
  })
  @ApiOkResponse({ type: InstaladorDoAgenteDto })
  async consultar(): Promise<InstaladorDoAgenteDto> {
    const versao = await this.pacotes.versaoDoInstalador();
    return { disponivel: versao !== null, versao };
  }

  @Get('instalador')
  @SemTransacao()
  @Header('x-content-type-options', 'nosniff')
  @ApiOperation({
    operationId: 'baixarInstaladorDoAgente',
    summary: 'Instalador do agente da catraca para Windows.',
  })
  @ApiOkResponse({ description: 'Instalador (.exe).' })
  @ApiNotFoundResponse({ description: 'Nenhum instalador publicado.' })
  async baixar(@Req() requisicao: Request): Promise<StreamableFile> {
    return comoArquivo(
      await this.pacotes.instalador(),
      nomeDoInstalador((requisicao.hostname ?? '').toLowerCase()),
    );
  }
}
