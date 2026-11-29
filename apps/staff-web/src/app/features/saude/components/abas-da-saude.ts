import { ChangeDetectionStrategy, Component } from '@angular/core';
import { type TabItem, Tabs } from '@gymos/ui';

const ABAS: readonly TabItem[] = [
  { label: 'Nutrição', link: '/saude/nutricao' },
  { label: 'Avaliações físicas', link: '/saude/avaliacoes' },
  { label: 'Personal trainer', link: '/saude/personal' },
  { label: 'Configurações', link: '/saude/configuracoes' },
];

/** As quatro abas do módulo Saúde (T30a, T30b e T30c), sublinhadas na cor do módulo. */
@Component({
  selector: 'app-abas-da-saude',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tabs],
  styles: `
    :host {
      display: block;
      --accent: var(--mod-saude);
    }
  `,
  template: `<ui-tabs label="Seções da saúde" [items]="abas" />`,
})
export class AbasDaSaude {
  protected readonly abas = ABAS;
}
