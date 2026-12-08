import { diasEntre, somarDias } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';
import type { TreinoDaFicha } from './ficha';

// O treino e o desempenho no app do aluno (T33). Regras puras: quem chama traz o "hoje".

const SEMANAS_NO_MES = 4;
const AQUECIMENTO_EM_MINUTOS = 10;
const MINUTOS_POR_SERIE = 2.4;

/** "Cerca de 55 min": aquecimento mais o tempo das séries, arredondado de 5 em 5 minutos. */
export function duracaoEstimadaEmMinutos(exercicios: readonly { series: number }[]): number {
  const series = exercicios.reduce((soma, exercicio) => soma + exercicio.series, 0);
  return Math.round((AQUECIMENTO_EM_MINUTOS + series * MINUTOS_POR_SERIE) / 5) * 5;
}

/**
 * O treino de hoje: o que o aluno já começou hoje; senão o seguinte, na ordem da ficha, ao último
 * feito; sem histórico, o primeiro. `feitos` vem do mais antigo ao mais recente.
 */
export function treinoDoDia(
  nomes: readonly string[],
  feitos: readonly { treino: string | null; dia: DataCivil }[],
  hoje: DataCivil,
): string | null {
  const ultimo = feitos.filter((f) => f.treino !== null && nomes.includes(f.treino)).at(-1);
  if (!ultimo?.treino) {
    return nomes[0] ?? null;
  }
  if (ultimo.dia === hoje) {
    return ultimo.treino;
  }
  return nomes[(nomes.indexOf(ultimo.treino) + 1) % nomes.length] ?? null;
}

/** Todos os exercícios do treino da ficha estão entre os marcados. */
export function treinoCompleto(
  ficha: { treinos: readonly TreinoDaFicha[] } | null,
  nome: string | null,
  marcados: readonly string[],
): boolean {
  const exercicios = ficha?.treinos.find((treino) => treino.nome === nome)?.exercicios ?? [];
  const feitos = new Set(marcados);
  return exercicios.length > 0 && exercicios.every((exercicio) => feitos.has(exercicio.nome));
}

/**
 * Os treinos da ficha com as cargas do aluno por cima. A carga dele vale enquanto for mais nova que a
 * ficha: quando o professor salva a ficha de novo, volta a valer a prescrita. `cargas` vem do dia
 * mais antigo ao mais recente.
 */
export function comCargasDoAluno(
  treinos: readonly TreinoDaFicha[],
  cargas: readonly { exercicio: string; cargaKg: number; registradoEm: Date }[],
  fichaAtualizadaEm: Date,
): TreinoDaFicha[] {
  const doAluno = new Map(
    cargas
      .filter((carga) => carga.registradoEm >= fichaAtualizadaEm)
      .map((carga) => [carga.exercicio, carga.cargaKg]),
  );
  return treinos.map((treino) => ({
    ...treino,
    exercicios: treino.exercicios.map((exercicio) => ({
      ...exercicio,
      cargaKg: doAluno.get(exercicio.nome) ?? exercicio.cargaKg,
    })),
  }));
}

/** Segunda-feira da semana do dia. */
export function segundaDaSemana(dia: DataCivil): DataCivil {
  const diaDaSemana = (new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7;
  return somarDias(dia, -diaDaSemana);
}

/** Os sete dias (segunda a domingo) da semana de `hoje`, com o que teve treino. */
export function semanaDeTreinos(
  dias: ReadonlySet<DataCivil>,
  hoje: DataCivil,
): { dia: DataCivil; treinou: boolean }[] {
  const segunda = segundaDaSemana(hoje);
  return Array.from({ length: 7 }, (_, i) => {
    const dia = somarDias(segunda, i);
    return { dia, treinou: dias.has(dia) };
  });
}

/**
 * Semanas seguidas com ao menos um treino. A semana em curso só quebra a sequência depois de
 * terminar.
 */
export function sequenciaDeSemanas(dias: ReadonlySet<DataCivil>, hoje: DataCivil): number {
  const semanas = new Set([...dias].map(segundaDaSemana));
  let semana = segundaDaSemana(hoje);
  if (!semanas.has(semana)) {
    semana = somarDias(semana, -7);
  }
  let total = 0;
  while (semanas.has(semana)) {
    total += 1;
    semana = somarDias(semana, -7);
  }
  return total;
}

/** Treinos do mês contra a meta: a frequência semanal da ficha vezes quatro semanas. */
export function treinosNoMes(
  dias: ReadonlySet<DataCivil>,
  hoje: DataCivil,
  frequenciaSemanal: number | null,
): { feitos: number; meta: number | null; percentual: number } {
  const mes = hoje.slice(0, 7);
  const feitos = [...dias].filter((dia) => dia.startsWith(mes) && diasEntre(dia, hoje) >= 0).length;
  const meta = frequenciaSemanal ? frequenciaSemanal * SEMANAS_NO_MES : null;
  return { feitos, meta, percentual: meta ? Math.min(100, Math.round((feitos / meta) * 100)) : 0 };
}
