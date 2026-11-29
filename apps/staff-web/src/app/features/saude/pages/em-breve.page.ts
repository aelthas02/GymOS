import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EmptyState, PageHeader } from '@gymos/ui';
import { AbasDaSaude } from '../components/abas-da-saude';

/** Aba do shell ainda sem tela: Nutrição (T30b) e Personal trainer (T30c). */
@Component({
  selector: 'app-saude-em-breve-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EmptyState, AbasDaSaude],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
  `,
  template: `
    <ui-page-header heading="Saúde" [help]="false" />
    <app-abas-da-saude />
    <ui-empty-state [heading]="aba" description="Esta aba está em construção." [icon]="true" />
  `,
})
export class SaudeEmBrevePage {
  protected readonly aba = String(inject(ActivatedRoute).snapshot.data['aba'] ?? 'Saúde');
}
