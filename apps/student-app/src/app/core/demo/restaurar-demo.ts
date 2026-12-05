import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { firstValueFrom } from 'rxjs';
import { armazenamento } from '../armazenamento';
import { mensagemDaRecusa } from '../mensagem-da-api';
import { limparDadosDoAluno } from '../offline/dados-locais';
import { CHAVE_DA_FILA } from '../offline/fila-de-execucoes';

/** "Restaurar dados de demonstração" (D3): só aparece no modo demo, no aviso e em Mais. */
@Component({
  selector: 'app-restaurar-demo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    button {
      width: 100%;
    }
    p {
      margin: 8px 0 0;
    }
  `,
  template: `
    <button type="button" class="botao" [disabled]="restaurando()" (click)="restaurar()">
      {{ restaurando() ? 'Restaurando…' : 'Restaurar dados de demonstração' }}
    </button>
    @if (erro(); as texto) {
      <p class="recado recado--erro" role="alert">{{ texto }}</p>
    }
  `,
})
export class RestaurarDemo {
  private readonly api = inject(CLIENTE_DA_API);
  protected readonly restaurando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected async restaurar(): Promise<void> {
    this.restaurando.set(true);
    this.erro.set(null);
    try {
      await firstValueFrom(this.api.post('/api/app/demo/restaurar', undefined as never));
    } catch (erro) {
      this.erro.set(mensagemDaRecusa(erro));
      this.restaurando.set(false);
      return;
    }
    // O que o aparelho guardou é da versão antiga: apaga e reabre (a sessão volta pelo cookie).
    armazenamento.apagar(CHAVE_DA_FILA);
    await limparDadosDoAluno();
    location.reload();
  }
}
