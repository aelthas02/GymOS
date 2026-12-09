import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TenantStore } from '../tenant/tenant.store';

/**
 * O logotipo da academia (inteiro, sobre branco) ou, sem ele, as iniciais sobre a cor dela. É
 * decorativo: o nome sempre aparece escrito ao lado. O tamanho vem de `--marca-tamanho`.
 */
@Component({
  selector: 'app-marca',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: var(--marca-tamanho, 44px);
      height: var(--marca-tamanho, 44px);
      overflow: hidden;
      border-radius: var(--radius-control);
      background: var(--accent);
      color: var(--accent-contrast);
      font-size: calc(var(--marca-tamanho, 44px) * 0.34);
      font-weight: var(--font-weight-bold);
    }
    img {
      width: 100%;
      height: 100%;
      box-sizing: border-box;
      padding: 4px;
      border: 1px solid var(--border);
      border-radius: inherit;
      background: var(--surface);
      object-fit: contain;
    }
  `,
  template: `
    @if (logotipo(); as url) {
      <img [src]="url" alt="" />
    } @else {
      {{ iniciais() }}
    }
  `,
})
export class MarcaDaAcademia {
  private readonly tenant = inject(TenantStore);

  protected readonly logotipo = computed(() => this.tenant.identidade()?.logotipoUrl ?? null);
  /** "Academia Ritmo" vira "AR"; sem academia (login único, antes de entrar), "G" do GymOS. */
  protected readonly iniciais = computed(() =>
    (this.tenant.identidade()?.nome ?? 'G')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((palavra) => palavra.charAt(0))
      .join('')
      .toLocaleUpperCase('pt-BR'),
  );
}
