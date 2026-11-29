import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EmptyState, PageHeader } from '@gymos/ui';

/** Lugar das telas que ainda não existem; o dono troca pela rota da própria feature (T33 e T34). */
@Component({
  selector: 'app-em-construcao-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EmptyState],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding: 28px 20px;
    }
  `,
  template: `
    <ui-page-header [heading]="titulo" [help]="false" />
    <ui-empty-state heading="Em construção" description="Esta tela chega em breve." />
  `,
})
export class EmConstrucaoPage {
  protected readonly titulo =
    (inject(ActivatedRoute).snapshot.data['titulo'] as string | undefined) ?? '';
}
