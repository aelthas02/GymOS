import { inject, Injectable } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { Recurso } from './recurso';

export type ConfiguracaoDeContrato = Schemas['ConfiguracaoDeContratoDto'];

/** Bloco "Contratos e atraso" (T15a); a API grava a auditoria sensível da mudança. */
@Injectable()
export class ContratosStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly configuracao = new Recurso<ConfiguracaoDeContrato>(() =>
    this.api.get('/api/configuracoes/contratos'),
  );

  salvar(dados: ConfiguracaoDeContrato, aoSalvar: () => void): void {
    this.configuracao.salvar(
      this.api.put('/api/configuracoes/contratos', dados),
      'Não foi possível salvar os contratos e atraso.',
      aoSalvar,
    );
  }
}
