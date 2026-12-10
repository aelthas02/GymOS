import { inject, Injectable } from '@angular/core';
import { CLIENTE_DA_API, type Schemas } from '@gymos/api-contracts';
import { Recurso } from './recurso';

export type Contatos = Schemas['ContatosDaAcademiaDto'];

/** Bloco "Dados da academia" (E1): os contatos que a tela Ajuda do app mostra. */
@Injectable()
export class ContatosStore {
  private readonly api = inject(CLIENTE_DA_API);

  readonly contatos = new Recurso<Contatos>(() => this.api.get('/api/tenant/contatos'));

  salvar(dados: Contatos, aoSalvar: () => void): void {
    this.contatos.salvar(
      this.api.put('/api/tenant/contatos', dados),
      'Não foi possível salvar os dados da academia.',
      () => aoSalvar(),
    );
  }
}
