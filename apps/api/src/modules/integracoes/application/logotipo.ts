import { Injectable } from '@nestjs/common';
import { CAMINHO_DO_LOGOTIPO } from '../../platform/domain/tenant';
import {
  ArquivoRecusadoError,
  chaveDoObjeto,
  ehSvgSemConteudoAtivo,
  SVG_DE_LOGOTIPO,
  TIPOS_PERMITIDOS,
} from '../domain/armazenamento';
import { LOGOTIPOS_DE_EXEMPLO } from '../domain/logotipos-de-exemplo';
import { Armazenamento } from './armazenamento';
import { TenantDoContexto } from './portas';

const PASTA = 'identidade';
const somente = <T>(mapa: Readonly<Record<string, T>>, chave: string): Record<string, T> =>
  Object.fromEntries(Object.entries(mapa).filter(([tipo]) => tipo === chave));
const TIPOS_DO_LOGOTIPO = { ...somente(TIPOS_PERMITIDOS, 'image/png'), ...SVG_DE_LOGOTIPO };

/** Logotipo da academia (T17): PNG ou SVG no Armazenamento, servido num endereço permanente. */
@Injectable()
export class Logotipo {
  constructor(
    private readonly armazenamento: Armazenamento,
    private readonly tenant: TenantDoContexto,
  ) {}

  async enviar(arquivo: { nome: string; tipo: string; conteudo: Buffer }): Promise<string> {
    if (arquivo.tipo === 'image/svg+xml' && !ehSvgSemConteudoAtivo(arquivo.conteudo)) {
      throw new ArquivoRecusadoError(
        'conteudo_diferente_do_tipo',
        'Este SVG não é aceito. Envie um SVG sem scripts ou um PNG.',
      );
    }
    const { chave } = await this.armazenamento.enviar(
      { ...arquivo, pasta: PASTA },
      TIPOS_DO_LOGOTIPO,
    );
    return `${CAMINHO_DO_LOGOTIPO}/${chave.slice(chave.lastIndexOf('/') + 1)}`;
  }

  /** Só abre a pasta do logotipo do próprio tenant; `arquivo` já vem validado pela rota. */
  async ler(arquivo: string): Promise<Buffer | null> {
    const [id = '', extensao = ''] = arquivo.split('.');
    const enviado = await this.armazenamento.ler(
      chaveDoObjeto(this.tenant.id(), PASTA, id, extensao),
    );
    return enviado ?? LOGOTIPOS_DE_EXEMPLO[arquivo] ?? null;
  }
}
