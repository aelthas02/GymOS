import { inject, Injectable } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { Recurso } from './recurso';

export type DadosFiscais = Schemas['DadosFiscaisDto'];
export type DadosParaSalvar = Schemas['SalvarDadosFiscaisDto'];

/** Bloco "Dados fiscais e notas" (T20). */
@Injectable()
export class FiscalStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly fiscais = new Recurso<DadosFiscais>(() => this.api.get('/api/configuracoes/fiscal'));

  salvar(dados: DadosParaSalvar, aoSalvar: () => void): void {
    this.fiscais.salvar(
      this.api.put('/api/configuracoes/fiscal', dados),
      'Não foi possível salvar os dados fiscais.',
      aoSalvar,
    );
  }

  enviarCertificado(arquivoBase64: string, senha: string, aoSalvar: () => void): void {
    this.fiscais.salvar(
      this.api.put('/api/configuracoes/fiscal/certificado', { arquivoBase64, senha }),
      'Não foi possível enviar o certificado.',
      aoSalvar,
    );
  }
}
