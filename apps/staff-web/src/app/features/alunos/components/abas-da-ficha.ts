import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { PERMISSION_CHECKER } from '@gymos/shared-forms';
import { type TabItem, Tabs } from '@gymos/ui';

/**
 * Abas da ficha do aluno: Linha do tempo (primeira), Acompanhamento, Ficha de treino e Dados do
 * aluno. Cada aba é uma rota de `/alunos/:id/...`; as que pedem permissão própria só aparecem com
 * ela (ficha de treino com `treinos:ver`, dados com `alunos:editar`).
 */
@Component({
  selector: 'app-abas-da-ficha',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Tabs],
  template: `<ui-tabs [items]="abas()" label="Ficha do aluno" />`,
})
export class AbasDaFicha {
  readonly alunoId = input.required<string>();

  private readonly permissoes = inject(PERMISSION_CHECKER);

  protected readonly abas = computed<readonly TabItem[]>(() => {
    const base = `/alunos/${this.alunoId()}`;
    return [
      { label: 'Linha do tempo', link: `${base}/linha-do-tempo` },
      { label: 'Acompanhamento', link: `${base}/acompanhamento` },
      ...(this.permissoes.pode('treinos:ver')
        ? [{ label: 'Ficha de treino', link: `${base}/ficha-de-treino` }]
        : []),
      ...(this.permissoes.pode('alunos:editar') ? [{ label: 'Dados do aluno', link: base }] : []),
    ];
  });
}
