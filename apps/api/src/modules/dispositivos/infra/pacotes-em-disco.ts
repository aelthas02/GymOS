import { Inject, Injectable, Optional } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Env } from '../../../config/env';
import { ENV } from '../../../config/env.module';
import {
  type ArquivoDoAgente,
  type PacoteAssinadoPublicado,
  PacotesDoAgente,
} from '../application/pacotes-do-agente';

/** Os arquivos de `AGENTE_PACOTES_DIR`; os nomes são fixos, nada vem da requisição. */
@Injectable()
export class PacotesDoAgenteEmDisco extends PacotesDoAgente {
  // Sem `ENV` (módulos de teste que não carregam o ambiente), não há pacote publicado.
  constructor(@Optional() @Inject(ENV) private readonly env?: Env) {
    super();
  }

  async versaoDoInstalador(): Promise<string | null> {
    if (!(await this.tamanho('GymOS-Agente-Instalador.exe'))) {
      return null;
    }
    return (await this.json<{ versao?: string }>('versao.json'))?.versao ?? null;
  }

  instalador(): Promise<ArquivoDoAgente | null> {
    return this.arquivo('GymOS-Agente-Instalador.exe');
  }

  async atualizacao(): Promise<PacoteAssinadoPublicado | null> {
    const lido = await this.json<PacoteAssinadoPublicado>('atualizacao.json');
    return lido ? { manifesto: lido.manifesto, assinatura: lido.assinatura } : null;
  }

  executavel(): Promise<ArquivoDoAgente | null> {
    return this.arquivo('gymos-agente.exe');
  }

  private caminho(nome: string): string | null {
    return this.env?.AGENTE_PACOTES_DIR ? join(this.env.AGENTE_PACOTES_DIR, nome) : null;
  }

  private async tamanho(nome: string): Promise<number | null> {
    const caminho = this.caminho(nome);
    return caminho
      ? stat(caminho).then(
          (info) => (info.isFile() ? info.size : null),
          () => null,
        )
      : null;
  }

  private async arquivo(nome: string): Promise<ArquivoDoAgente | null> {
    const tamanho = await this.tamanho(nome);
    return tamanho ? { fluxo: createReadStream(this.caminho(nome)!), tamanho } : null;
  }

  private async json<T>(nome: string): Promise<T | null> {
    const caminho = this.caminho(nome);
    if (!caminho) {
      return null;
    }
    try {
      return JSON.parse(await readFile(caminho, 'utf8')) as T;
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw erro;
    }
  }
}
