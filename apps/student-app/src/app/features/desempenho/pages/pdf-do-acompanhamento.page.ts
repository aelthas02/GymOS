import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CLIENTE_DA_API } from '@gymos/api-contracts';
import { Tela } from '../../../core/componentes/tela';
import { criarRecurso } from '../../../core/recurso';

/**
 * O PDF do acompanhamento que o professor enviou (link do aviso `/acompanhamento/:id`). A URL é
 * assinada e de curta duração: a tela busca uma nova a cada abertura.
 */
@Component({
  selector: 'app-pdf-do-acompanhamento-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tela, DatePipe],
  styles: `
    h2 {
      margin: 0 0 8px;
      font-size: 16px;
      line-height: 24px;
    }
    .recado {
      margin: 0 0 14px;
    }
  `,
  template: `
    <app-tela
      titulo="Seu acompanhamento"
      voltar="/desempenho"
      [ajuda]="false"
      [estado]="recurso.estado()"
      (tentar)="recurso.carregar()"
    >
      @if (recurso.dados(); as pdf) {
        <section class="cartao">
          <h2>PDF do acompanhamento</h2>
          <p class="recado apagado">
            Seu professor montou um resumo do seu momento: desempenho, objetivo e próximos passos. O
            link vale até {{ pdf.expiraEm | date: 'HH:mm' }}; depois, abra este aviso de novo.
          </p>
          <a
            class="botao botao--acento botao--largo"
            [href]="pdf.url"
            target="_blank"
            rel="noopener"
          >
            Abrir PDF
          </a>
        </section>
      }
    </app-tela>
  `,
})
export class PdfDoAcompanhamentoPage {
  private readonly api = inject(CLIENTE_DA_API);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly recurso = criarRecurso(() =>
    this.api.get('/api/app/acompanhamento/pdfs/{id}', { caminho: { id: this.id } }),
  );

  constructor() {
    void this.recurso.carregar();
  }
}
