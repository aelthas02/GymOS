import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Conexao } from '../offline/conexao';

/** Faixa no topo enquanto o aparelho está sem rede, em qualquer tela. */
@Component({
  selector: 'app-aviso-sem-conexao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    div {
      padding: calc(var(--safe-top) + 12px) 16px 12px;
      border-bottom: 1px solid var(--state-warn-border);
      background: var(--badge-soon-bg);
      color: var(--state-warn-fg);
      font-size: 13px;
      line-height: 1.4;
      text-align: center;
    }
  `,
  template: `
    <!-- A região existe sempre: o leitor de tela só anuncia o que muda dentro dela. -->
    <section role="status">
      @if (!conexao.online()) {
        <div><b>Sem conexão.</b> Mostrando o que já está neste aparelho.</div>
      }
    </section>
  `,
})
export class AvisoSemConexao {
  protected readonly conexao = inject(Conexao);
}
