import { NotFoundException, StreamableFile } from '@nestjs/common';
import type { Readable } from 'node:stream';
import type { ArquivoDoAgente } from '../../application/pacotes-do-agente';

export function comoArquivo(arquivo: ArquivoDoAgente | null, nome: string): StreamableFile {
  if (!arquivo) {
    throw new NotFoundException('O agente da catraca ainda não foi publicado.');
  }
  return new StreamableFile(arquivo.fluxo as Readable, {
    type: 'application/octet-stream',
    disposition: `attachment; filename="${nome}"`,
    length: arquivo.tamanho,
  });
}
