import { inject, Injectable } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { TenantStore } from '../../../core/tenant/tenant.store';
import { Recurso } from './recurso';

export type Identidade = Schemas['IdentidadeDoTenantDto'];

/** Bloco "Identidade visual do app" (T11). Salvar troca o tema do painel na hora. */
@Injectable()
export class IdentidadeStore {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly tenant = inject(TenantStore);

  readonly identidade = new Recurso<Identidade>(() => this.api.get('/api/public/tenant'));

  salvar(dados: Identidade, aoSalvar: () => void): void {
    this.identidade.salvar(
      this.api.put('/api/tenant/identidade', dados),
      'Não foi possível salvar a identidade visual.',
      (salva) => {
        this.tenant.aplicar(salva);
        aoSalvar();
      },
    );
  }
}
