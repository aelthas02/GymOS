import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ehCaminhoDoLogotipo, type Tenant } from '../../platform/domain/tenant';
import {
  desenharIcone,
  type LogotipoDoIcone,
  logotipoPodeSerDesenhado,
  type ManifestoDoApp,
  montarManifesto,
  type TamanhoDoIcone,
} from '../domain/pwa';
import { Logotipo } from './logotipo';
import { RasterizadorDeSvg } from './portas';

const LIMITE_DE_ICONES_EM_MEMORIA = 200;

/** Muda quando muda o que o ícone desenha. */
const versaoDaIdentidade = (tenant: Tenant): string =>
  createHash('sha256')
    .update(`${tenant.corDestaque}|${tenant.logotipoUrl ?? ''}`)
    .digest('hex')
    .slice(0, 12);

/** Manifesto e ícones do app do aluno de cada academia (T32). */
@Injectable()
export class AppDoAluno {
  /** Desenhar custa CPU e a rota é pública: cada ícone é feito uma vez por versão. */
  private readonly icones = new Map<string, Buffer>();

  constructor(
    private readonly logotipo: Logotipo,
    private readonly rasterizador: RasterizadorDeSvg,
  ) {}

  manifesto(tenant: Tenant, caminhoDoApp?: string): ManifestoDoApp {
    return montarManifesto(tenant, versaoDaIdentidade(tenant), caminhoDoApp);
  }

  async icone(tenant: Tenant, lado: TamanhoDoIcone): Promise<Buffer> {
    const chave = `${tenant.id}:${versaoDaIdentidade(tenant)}:${lado}`;
    const pronto = this.icones.get(chave);
    if (pronto) {
      return pronto;
    }
    const logotipo = await this.lerLogotipo(tenant);
    let png: Buffer;
    try {
      png = this.rasterizador.paraPng(desenharIcone(tenant.corDestaque, logotipo), lado);
    } catch {
      // Logotipo que o desenhista não abre: o app continua instalável, com o ícone da cor.
      png = this.rasterizador.paraPng(desenharIcone(tenant.corDestaque, null), lado);
    }
    // Guardar o ícone sem logotipo quando havia um (falha de leitura) o prenderia até reiniciar.
    if (logotipo || !tenant.logotipoUrl) {
      if (this.icones.size >= LIMITE_DE_ICONES_EM_MEMORIA) {
        this.icones.clear();
      }
      this.icones.set(chave, png);
    }
    return png;
  }

  private async lerLogotipo(tenant: Tenant): Promise<LogotipoDoIcone | null> {
    const url = tenant.logotipoUrl;
    if (!url || !ehCaminhoDoLogotipo(url)) {
      return null;
    }
    const arquivo = url.slice(url.lastIndexOf('/') + 1);
    const conteudo = await this.logotipo.ler(arquivo);
    if (!conteudo) {
      return null;
    }
    const logotipo: LogotipoDoIcone = {
      tipo: arquivo.endsWith('.svg') ? 'image/svg+xml' : 'image/png',
      conteudo,
    };
    return logotipoPodeSerDesenhado(logotipo) ? logotipo : null;
  }
}
