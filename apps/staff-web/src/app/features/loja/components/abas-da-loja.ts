import { ChangeDetectionStrategy, Component } from '@angular/core';
import { type TabItem, Tabs } from '@gymos/ui';

const ABAS: readonly TabItem[] = [
  { label: 'Produtos', link: '/loja/produtos' },
  { label: 'Categorias', link: '/loja/categorias' },
  { label: 'Pedidos e estoque', link: '/loja/pedidos' },
  { label: 'Configurações', link: '/loja/configuracoes' },
];

/** As quatro abas que as telas de `/loja` repetem. */
@Component({
  selector: 'app-abas-da-loja',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tabs],
  styles: `
    :host {
      display: block;
    }
  `,
  template: `<ui-tabs label="Seções da loja" [items]="abas" />`,
})
export class AbasDaLoja {
  protected readonly abas = ABAS;
}
