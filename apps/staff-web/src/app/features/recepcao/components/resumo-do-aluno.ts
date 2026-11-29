import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Permission } from '@gymos/shared-forms';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { Button } from '@gymos/ui';
import type { DetalheDaConversa } from '../models/recepcao';
import { diaEMes, reais } from '../utils/apresentacao';

/** A coluna "Resumo": o financeiro do aluno, o aviso de encerramento e as ações do balcão. */
@Component({
  selector: 'app-resumo-do-aluno',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Permission],
  styles: `
    :host {
      display: block;
      padding: 18px;
      border: 1px solid var(--border);
      border-radius: var(--radius-card);
      background: var(--surface);
    }
    h2 {
      margin: 0 0 8px;
      font-size: 16px;
      font-weight: var(--font-weight-bold);
    }
    dl {
      margin: 0;
    }
    dl div {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 0;
      border-top: 1px solid var(--divider);
      font-size: 14px;
    }
    dt {
      color: var(--muted);
    }
    dd {
      margin: 0;
      font-weight: var(--font-weight-bold);
      text-align: right;
    }
    .aviso {
      margin-top: 12px;
      padding: 12px;
      border-radius: 12px;
      background: var(--badge-soon-bg);
      color: var(--state-warn-fg);
      font-size: 13px;
      line-height: 1.45;
    }
    /* Na coluna de 250 px o texto do botão quebra, como em RecepcaoFalar.html. */
    .acoes ::ng-deep ui-button button {
      white-space: normal;
    }
    .acoes {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 12px;
    }
  `,
  template: `
    <h2>Resumo</h2>
    <dl>
      @for (linha of linhas(); track linha.rotulo) {
        <div>
          <dt>{{ linha.rotulo }}</dt>
          <dd>{{ linha.valor }}</dd>
        </div>
      }
    </dl>
    @if (aviso(); as texto) {
      <div class="aviso">
        <b>{{ texto.destaque }}</b> {{ texto.resto }}
      </div>
    }
    <div class="acoes">
      @if (conversa().parcela) {
        <ui-button
          *appPermission="'financeiro:criar'"
          [block]="true"
          (click)="registrarPagamento.emit()"
        >
          Registrar pagamento no balcão
        </ui-button>
      }
      <ui-button
        *appPermission="'alunos:ver'"
        variant="outline"
        [block]="true"
        (click)="abrirFicha.emit()"
      >
        Abrir ficha do aluno
      </ui-button>
    </div>
  `,
})
export class ResumoDoAluno {
  readonly conversa = input.required<DetalheDaConversa>();
  readonly registrarPagamento = output<void>();
  readonly abrirFicha = output<void>();

  protected readonly linhas = computed(() => {
    const { aluno, resumo, diasDeAtraso } = this.conversa();
    const [dia, mes, ano] = formatarDataBr(new Date()).split('/');
    const venceu = diasDeAtraso > 0 || (resumo.vencimento ?? '9999') < `${ano}-${mes}-${dia}`;
    return [
      { rotulo: 'Plano', valor: aluno.planoNome ?? 'Sem plano' },
      { rotulo: 'Valor', valor: reais(resumo.valorCentavos) },
      { rotulo: venceu ? 'Venceu em' : 'Vence em', valor: diaEMes(resumo.vencimento) },
      { rotulo: 'Em aberto', valor: reais(resumo.emAbertoCentavos) },
      { rotulo: 'Última presença', valor: diaEMes(resumo.ultimaPresenca) },
    ];
  });

  protected readonly aviso = computed(() => {
    const aviso = this.conversa().avisoDeEncerramento;
    if (!aviso) {
      return null;
    }
    const { encerraEmDias, toleranciaDias } = aviso;
    const prazo =
      encerraEmDias <= 0 ? 'hoje' : `em ${encerraEmDias} ${encerraEmDias === 1 ? 'dia' : 'dias'}`;
    return {
      destaque: `Contrato encerra ${prazo}`,
      resto: `se o pagamento não entrar. Tolerância de ${toleranciaDias} dias, definida em Configurações.`,
    };
  });
}
