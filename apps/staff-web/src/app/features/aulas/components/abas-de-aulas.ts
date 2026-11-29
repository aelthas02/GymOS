import { ChangeDetectionStrategy, Component } from '@angular/core';
import { type TabItem, Tabs } from '@gymos/ui';

const ABAS: readonly TabItem[] = [
  { label: 'Grade semanal', link: '/aulas/grade' },
  { label: 'Aulas cadastradas', link: '/aulas/cadastradas' },
  { label: 'Reservas e presença', link: '/aulas/reservas' },
  { label: 'Configurações', link: '/aulas/configuracoes' },
];

/** As quatro abas que as telas de `/aulas` repetem. */
@Component({
  selector: 'app-abas-de-aulas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tabs],
  styles: `
    :host {
      display: block;
    }
  `,
  template: `<ui-tabs label="Seções de aulas" [items]="abas" />`,
})
export class AbasDeAulas {
  protected readonly abas = ABAS;
}
