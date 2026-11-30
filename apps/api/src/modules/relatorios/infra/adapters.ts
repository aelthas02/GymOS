import { Injectable } from '@nestjs/common';
import { Armazenamento } from '../../integracoes/application/armazenamento';
import { MB, type RegraDeTipo } from '../../integracoes/domain/armazenamento';
import { Filas } from '../../platform/application/eventos';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import {
  ArquivosDosRelatorios,
  FilaDasExportacoes,
  type FormatoDeExportacao,
} from '../application/portas';

export const JOB_DE_EXPORTACAO = 'gerar-exportacao';
/** O job nunca corre antes do commit que o pediu. */
const ESPERA_MINIMA_MS = 1_000;

@Injectable()
export class FilaDasExportacoesBullMQ extends FilaDasExportacoes {
  constructor(
    private readonly filas: Filas,
    private readonly contexto: ContextoDoTenant,
  ) {
    super();
  }

  async gerar(exportacaoId: string): Promise<void> {
    await this.filas.enfileirar(
      'relatorios',
      JOB_DE_EXPORTACAO,
      { tenantId: this.contexto.tenant().id, exportacaoId },
      { id: `exportar-${exportacaoId}`, atrasoMs: ESPERA_MINIMA_MS },
    );
  }
}

const TIPO_DO_FORMATO: Readonly<Record<FormatoDeExportacao, string>> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** Só o que os Relatórios geram: o XLSX não entra na lista dos uploads do usuário. */
const TIPOS_DOS_RELATORIOS: Readonly<Record<string, RegraDeTipo>> = {
  'application/pdf': {
    extensoes: ['pdf'],
    limiteEmBytes: 20 * MB,
    assinatura: (b) => b.subarray(0, 4).toString('latin1') === '%PDF',
  },
  [TIPO_DO_FORMATO.xlsx]: {
    extensoes: ['xlsx'],
    limiteEmBytes: 20 * MB,
    assinatura: (b) => b.subarray(0, 2).toString('latin1') === 'PK',
  },
};

@Injectable()
export class ArquivosDosRelatoriosNoArmazenamento extends ArquivosDosRelatorios {
  constructor(private readonly armazenamento: Armazenamento) {
    super();
  }

  async guardar(nome: string, formato: FormatoDeExportacao, conteudo: Buffer): Promise<string> {
    const { chave } = await this.armazenamento.enviar(
      { pasta: 'relatorios', nome, tipo: TIPO_DO_FORMATO[formato], conteudo },
      TIPOS_DOS_RELATORIOS,
    );
    return chave;
  }

  url(chave: string): Promise<{ url: string; expiraEm: Date }> {
    return this.armazenamento.urlAssinada(chave);
  }
}
