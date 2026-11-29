import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { Button } from '@gymos/ui';

const COLUNAS = [
  { titulo: 'Nome completo', obrigatoria: true },
  { titulo: 'CPF', obrigatoria: true },
  { titulo: 'Telefone', obrigatoria: false },
  { titulo: 'Plano', obrigatoria: true },
  { titulo: 'Vencimento', obrigatoria: true },
  { titulo: 'E-mail', obrigatoria: false },
] as const;

/** Linhas ilustrativas de `Passo5.html` (o exemplo para baixar tem CPFs válidos). */
const EXEMPLO = [
  ['Rafael Souza', '123.456.789-00', '(11) 99999-0000', 'Mensal', '10/12/2026', 'rafael@email.com'],
  [
    'Juliana Prado',
    '987.654.321-00',
    '(11) 98888-0000',
    'Trimestral',
    '05/12/2026',
    'juliana@email.com',
  ],
] as const;

const REGRAS = [
  'A primeira linha é o cabeçalho. Uma linha por aluno.',
  'Colunas com * são obrigatórias: nome, CPF, plano e vencimento.',
  'Datas no formato dia/mês/ano, por exemplo 10/12/2026.',
  'O plano deve ter o mesmo nome cadastrado em Planos.',
  'CPF com ou sem pontos. Telefone com DDD.',
] as const;

const ERROS = [
  { errado: '10-12-26', certo: '10/12/2026' },
  { errado: 'Mensal 2x', certo: 'Mensal' },
  { errado: 'CPF em branco', certo: 'Preencha ou apague a linha' },
  { errado: '(11)9999', certo: '(11) 99999-0000' },
] as const;

/** "Como deve ser a planilha": tabela de exemplo, regras, erros comuns e os dois downloads. */
@Component({
  selector: 'app-guia-da-planilha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 18px;
      border: 1px solid var(--border);
      border-radius: 14px;
      background: var(--surface);
    }
    .guia__titulo {
      font-size: 15px;
    }
    .guia__subtitulo {
      margin-top: 2px;
      color: var(--muted);
      font-size: 13px;
    }
    .guia__rolagem {
      overflow-x: auto;
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
    }
    .guia__tabela {
      display: grid;
      grid-template-columns: 1.4fr 1.2fr 1.2fr 1fr 1fr 1.6fr;
      min-width: 620px;
    }
    .guia__linha {
      display: contents;
    }
    .guia__linha span[role] {
      padding: 8px 10px;
      border-right: 1px solid var(--border);
      border-bottom: 1px solid var(--border);
      font-size: 12px;
      white-space: nowrap;
    }
    .guia__linha span[role='columnheader'] {
      background: var(--badge-off-bg);
      font-weight: var(--font-weight-bold);
    }
    .guia__obrigatorio {
      color: var(--badge-late-fg);
    }
    .guia__colunas {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
    }
    .guia__colunas > div {
      flex: 1 1 280px;
    }
    h3 {
      margin: 0 0 6px;
      color: var(--muted);
      font-size: 12px;
      font-weight: var(--font-weight-bold);
      letter-spacing: 1px;
      text-transform: uppercase;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      gap: 10px;
      padding: 4px 0;
      font-size: 13px;
      line-height: 1.5;
    }
    .guia__marca {
      display: flex;
      flex: none;
      justify-content: center;
      align-items: center;
      width: 18px;
      height: 18px;
      margin-top: 2px;
      border-radius: 50%;
      background: var(--accent);
      color: var(--accent-contrast);
      font-size: 11px;
      font-weight: var(--font-weight-bold);
    }
    .guia__erro {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      padding: 6px 0;
      border-top: 1px solid var(--divider);
      font-size: 13px;
    }
    .guia__errado,
    .guia__certo {
      padding: 3px 8px;
      border-radius: 8px;
    }
    .guia__errado {
      background: var(--badge-late-bg);
      color: var(--badge-late-fg);
    }
    .guia__certo {
      background: var(--badge-ok-bg);
      color: var(--badge-ok-fg);
    }
    .guia__downloads {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    :host ::ng-deep ui-button .ui-button--primary {
      border-width: 0;
    }
  `,
  template: `
    <div>
      <b class="guia__titulo">Como deve ser a planilha</b>
      <div class="guia__subtitulo">
        Siga este exemplo para evitar erros na importação. Os campos com * são obrigatórios.
      </div>
    </div>
    <div class="guia__rolagem" tabindex="0" role="region" aria-label="Exemplo de planilha">
      <div class="guia__tabela" role="table">
        <div class="guia__linha" role="row">
          @for (coluna of colunas; track coluna.titulo) {
            <span role="columnheader"
              >{{ coluna.titulo }}
              @if (coluna.obrigatoria) {
                <span class="guia__obrigatorio"> *</span>
              }
            </span>
          }
        </div>
        @for (linha of exemplo; track linha[0]) {
          <div class="guia__linha" role="row">
            @for (celula of linha; track $index) {
              <span role="cell">{{ celula }}</span>
            }
          </div>
        }
      </div>
    </div>
    <div class="guia__colunas">
      <div>
        <h3>Regras</h3>
        <ul>
          @for (regra of regras; track regra) {
            <li>
              <span class="guia__marca" aria-hidden="true">&#10003;</span>
              <span>{{ regra }}</span>
            </li>
          }
        </ul>
      </div>
      <div>
        <h3>Erros comuns e como corrigir</h3>
        @for (erro of erros; track erro.errado) {
          <div class="guia__erro">
            <span class="guia__errado">{{ erro.errado }}</span>
            <span aria-label="corrija para">&#8594;</span>
            <span class="guia__certo">{{ erro.certo }}</span>
          </div>
        }
      </div>
    </div>
    <div class="guia__downloads">
      <ui-button (click)="baixarModelo.emit()">Baixar modelo (.xlsx)</ui-button>
      <ui-button variant="outline" (click)="baixarExemplo.emit()">
        Baixar exemplo preenchido
      </ui-button>
    </div>
  `,
})
export class GuiaDaPlanilha {
  readonly baixarModelo = output<void>();
  readonly baixarExemplo = output<void>();

  protected readonly colunas = COLUNAS;
  protected readonly exemplo = EXEMPLO;
  protected readonly regras = REGRAS;
  protected readonly erros = ERROS;
}
