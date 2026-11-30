import { ChangeDetectionStrategy, Component } from '@angular/core';
import { type TabItem, Tabs } from '@gymos/ui';

const ABAS: readonly TabItem[] = [
  { label: 'Publicar', link: '/marketing/publicar' },
  { label: 'Mensagens', link: '/marketing/mensagens' },
  { label: 'Grupos de WhatsApp', link: '/marketing/grupos' },
  { label: 'Calendário e resultados', link: '/marketing/resultados' },
  { label: 'Configurações', link: '/marketing/configuracoes' },
];

/** As cinco abas que as telas de `/marketing` repetem, na cor do módulo. */
@Component({
  selector: 'app-abas-do-marketing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tabs],
  styles: `
    :host {
      display: block;
    }
  `,
  template: `<ui-tabs label="Seções do marketing" [items]="abas" />`,
})
export class AbasDoMarketing {
  protected readonly abas = ABAS;
}
