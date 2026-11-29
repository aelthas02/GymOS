import {
  PRIORIDADES_DA_PENDENCIA,
  type PendenciaDoInicio,
  type ResumoDoDia,
} from '../../platform/application/inicio';

/** Urgentes primeiro; na mesma prioridade, a data mais antiga vem antes (o `id` desempata). */
export function ordenarPendencias<T extends PendenciaDoInicio>(pendencias: readonly T[]): T[] {
  return [...pendencias].sort(
    (a, b) =>
      PRIORIDADES_DA_PENDENCIA.indexOf(a.prioridade) -
        PRIORIDADES_DA_PENDENCIA.indexOf(b.prioridade) ||
      a.data.localeCompare(b.data) ||
      a.id.localeCompare(b.id),
  );
}

const porOrdem = <T extends { ordem: number }>(itens: T[]): T[] =>
  itens.sort((a, b) => a.ordem - b.ordem);

/** Junta o que cada provedor trouxe; o que ninguém trouxe fica vazio (o bloco não aparece). */
export function juntarResumos(resumos: readonly ResumoDoDia[]): Required<
  Omit<ResumoDoDia, 'frequenciaPorHorario'>
> & {
  frequenciaPorHorario: ResumoDoDia['frequenciaPorHorario'] | null;
} {
  return {
    indicadores: porOrdem(resumos.flatMap((resumo) => resumo.indicadores ?? [])),
    listas: porOrdem(resumos.flatMap((resumo) => resumo.listas ?? [])),
    etiquetas: porOrdem(resumos.flatMap((resumo) => resumo.etiquetas ?? [])),
    frequenciaPorHorario:
      resumos.find((resumo) => resumo.frequenciaPorHorario)?.frequenciaPorHorario ?? null,
  };
}
