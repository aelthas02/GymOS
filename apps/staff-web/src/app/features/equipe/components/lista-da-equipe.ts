import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Permission } from '@gymos/shared-forms';
import { Avatar, Badge, Button, Table, TableCell, type TableColumn } from '@gymos/ui';
import type { Funcionario } from '../models/equipe';

/** Colunas de `Equipe.html` (as larguras são as da grade do protótipo). */
const COLUNAS: readonly TableColumn[] = [
  { key: 'funcionario', label: 'Funcionário', width: 'minmax(180px, 1.4fr)' },
  { key: 'cargo', label: 'Cargo', width: 'minmax(120px, 1fr)' },
  { key: 'tipo', label: 'Tipo de acesso', width: 'minmax(130px, 1fr)' },
  { key: 'status', label: 'Status', width: '90px' },
  { key: 'acoes', label: 'Ações', width: 'minmax(170px, 1fr)' },
];

/** Tabela da equipe: só mostra o que a API entregou e avisa qual funcionário se quer editar ou excluir. */
@Component({
  selector: 'app-lista-da-equipe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Table, TableCell, Avatar, Badge, Button, Permission],
  styles: `
    :host {
      display: block;
      --ui-table-gap: 10px;
    }
    ui-table {
      /* A tabela mora dentro do cartão da lista, abaixo dos chips: sem borda própria. */
      border: 0;
      border-top: 1px solid var(--divider);
      border-radius: 0;
    }
    .funcionario {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .acoes {
      display: flex;
      gap: 6px;
    }
  `,
  template: `
    <ui-table
      label="Funcionários da academia"
      minWidth="740px"
      unit="funcionários"
      [columns]="colunas"
      [rows]="linhas()"
      [total]="total()"
      [page]="pagina()"
      [pageSize]="porPagina()"
      (pageChange)="paginaMudou.emit($event)"
    >
      <ng-template uiTableCell="funcionario" let-linha>
        <div class="funcionario">
          <ui-avatar [name]="linha.nome" [decorative]="true" />
          <b>{{ linha.nome }}</b>
        </div>
      </ng-template>
      <ng-template uiTableCell="tipo" let-linha>
        <ui-badge [variant]="linha.temAcesso ? 'ok' : 'off'">{{ linha.tipo }}</ui-badge>
      </ng-template>
      <ng-template uiTableCell="status" let-linha>
        <ui-badge [variant]="linha.ativo ? 'ok' : 'off'">{{
          linha.ativo ? 'Ativo' : 'Inativo'
        }}</ui-badge>
      </ng-template>
      <ng-template uiTableCell="acoes" let-linha>
        <div class="acoes">
          <ui-button
            *appPermission="'equipe:editar'"
            variant="outline"
            size="sm"
            (click)="editar.emit(linha.funcionario)"
          >
            Editar
          </ui-button>
          <ui-button
            *appPermission="'equipe:excluir'"
            variant="danger"
            size="sm"
            (click)="excluir.emit(linha.funcionario)"
          >
            Excluir
          </ui-button>
        </div>
      </ng-template>
    </ui-table>
  `,
})
export class ListaDaEquipe {
  readonly funcionarios = input.required<readonly Funcionario[]>();
  readonly total = input.required<number>();
  readonly pagina = input(1);
  readonly porPagina = input(20);

  readonly editar = output<Funcionario>();
  readonly excluir = output<Funcionario>();
  readonly paginaMudou = output<number>();

  protected readonly colunas = COLUNAS;
  protected readonly linhas = computed(() =>
    this.funcionarios().map((funcionario) => ({
      nome: funcionario.nome,
      cargo: funcionario.cargoNome,
      tipo: funcionario.tipoDeAcesso?.nome ?? 'Sem acesso',
      temAcesso: funcionario.tipoDeAcesso !== null,
      ativo: funcionario.ativo,
      funcionario,
    })),
  );
}
