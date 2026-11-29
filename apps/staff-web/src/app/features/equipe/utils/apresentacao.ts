import type { ChipOption, SelectOption } from '@gymos/ui';
import type { ChaveDoCargo, ContadoresDaEquipe, FiltroDaEquipe } from '../models/equipe';

/** Cargos que a API aceita (o catálogo mora no domínio da API; aqui só os rótulos do seletor). */
export const CARGOS: readonly (SelectOption & { value: ChaveDoCargo })[] = [
  { value: 'professor', label: 'Professor' },
  { value: 'recepcao', label: 'Recepção' },
  { value: 'nutricionista', label: 'Nutricionista' },
  { value: 'limpeza', label: 'Limpeza' },
  { value: 'manutencao', label: 'Manutenção' },
  { value: 'administrativo', label: 'Administrativo' },
  { value: 'gerente', label: 'Gerente' },
  { value: 'outro', label: 'Outro' },
];

/** Chips de `Equipe.html`, na ordem da tela. */
const CHIPS: readonly { readonly value: FiltroDaEquipe; readonly rotulo: string }[] = [
  { value: 'todos', rotulo: 'Todos' },
  { value: 'professor', rotulo: 'Professores' },
  { value: 'recepcao', rotulo: 'Recepção' },
  { value: 'nutricao', rotulo: 'Nutrição' },
  { value: 'limpeza', rotulo: 'Limpeza' },
  { value: 'manutencao', rotulo: 'Manutenção' },
  { value: 'administrativo', rotulo: 'Administrativo' },
];

export function opcoesDosChips(contadores: ContadoresDaEquipe | null): readonly ChipOption[] {
  return CHIPS.map((chip) => ({
    value: chip.value,
    label: chip.rotulo,
    count: contadores?.[chip.value] ?? 0,
  }));
}
