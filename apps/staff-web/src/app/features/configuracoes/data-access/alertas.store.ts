import { inject, Injectable } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { Recurso } from './recurso';

export type ConfiguracaoDosAlertas = Schemas['ConfiguracaoDosAlertasDto'];
export type PreviaDosAlertas = Schemas['PreviaDosAlertasDto'];

/** Bloco "Alertas de frequência" (T23a). A prévia é calculada pela API e vale para a regra salva. */
@Injectable()
export class AlertasStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly configuracao = new Recurso<ConfiguracaoDosAlertas>(() =>
    this.api.get('/api/configuracoes/alertas'),
  );
  readonly previa = new Recurso<PreviaDosAlertas>(() =>
    this.api.get('/api/configuracoes/alertas/previa'),
  );

  carregar(): void {
    this.configuracao.carregar();
    this.previa.carregar();
  }

  salvar(dados: ConfiguracaoDosAlertas, aoSalvar: () => void): void {
    this.configuracao.salvar(
      this.api.put('/api/configuracoes/alertas', dados),
      'Não foi possível salvar os alertas de frequência.',
      () => {
        this.previa.carregar();
        aoSalvar();
      },
    );
  }
}
