import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Tela } from '../../../core/componentes/tela';
import { TenantStore } from '../../../core/tenant/tenant.store';

const PERGUNTAS = [
  {
    pergunta: 'Como entro na academia?',
    resposta:
      'No Início, toque em Check-in e aproxime o código do leitor. Ele muda sozinho e precisa de internet.',
  },
  {
    pergunta: 'O treino funciona sem internet?',
    resposta:
      'Sim. Abra o Treino uma vez com internet; depois, o que você marcar fica no aparelho e é enviado quando a conexão voltar.',
  },
  {
    pergunta: 'Como renovo, tranco ou pago o plano?',
    resposta: 'Em Mais, Meu plano. Lá também ficam os pagamentos e a segunda via.',
  },
  {
    pergunta: 'Como peço os meus dados ou a exclusão deles?',
    resposta: 'Em Mais, Meus dados.',
  },
];

/** Ajuda (sem tela de referência). Não há tutorial no celular. */
@Component({
  selector: 'app-ajuda-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Tela],
  styles: `
    h2 {
      margin: 0 0 4px;
      font-size: 15px;
    }
  `,
  template: `
    <app-tela titulo="Ajuda" [ajuda]="false">
      @for (item of perguntas; track item.pergunta) {
        <section class="cartao">
          <h2>{{ item.pergunta }}</h2>
          <p class="recado apagado">{{ item.resposta }}</p>
        </section>
      }
      <section class="cartao">
        <h2>Fale com a academia</h2>
        <p class="recado apagado">
          Para o que o app não resolve, procure a recepção da
          {{ tenant.identidade()?.nome ?? 'sua academia' }}.
        </p>
      </section>
      <a class="botao" routerLink="/mais">Voltar</a>
    </app-tela>
  `,
})
export class AjudaPage {
  protected readonly tenant = inject(TenantStore);
  protected readonly perguntas = PERGUNTAS;
}
