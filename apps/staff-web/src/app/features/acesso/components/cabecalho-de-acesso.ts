import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { Permission } from '@gymos/shared-forms';
import { Button, Modal, PageHeader } from '@gymos/ui';
import { FormularioDeLiberacao } from './formulario-de-liberacao';

/** Cabeçalho das três abas, com "Liberar acesso manual" (a API exige `acesso:criar`). */
@Component({
  selector: 'app-cabecalho-de-acesso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Button, Modal, Permission, FormularioDeLiberacao],
  styles: `
    :host {
      display: block;
    }
    ui-modal {
      display: contents;
    }
    :host ::ng-deep ui-page-header ui-button button {
      min-height: 44px;
      padding: 0 15px;
    }
  `,
  template: `
    <ui-page-header
      heading="Acesso e frequência"
      [subtitle]="subtitulo()"
      (helpClick)="ajuda.emit()"
    >
      <ui-button *appPermission="'acesso:criar'" actions size="lg" (click)="aberta.set(true)">
        Liberar acesso manual
      </ui-button>
    </ui-page-header>
    <ui-modal heading="Liberar acesso manual" [(open)]="aberta">
      @if (aberta()) {
        <app-formulario-de-liberacao (concluido)="aberta.set(false)" />
      }
    </ui-modal>
  `,
})
export class CabecalhoDeAcesso {
  readonly subtitulo = input.required<string>();
  readonly ajuda = output<void>();
  protected readonly aberta = signal(false);
}
