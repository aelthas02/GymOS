import { diasEntre, somarDias } from '../../alunos/domain/datas';
import { type DataCivil, dataCivilEm, FUSO_PADRAO } from '../../platform/domain/relogio';
import type { ExercicioDaFicha, TreinoDaFicha } from './ficha';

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

/**
 * Um ponto de carga por exercício e dia; a carga guardada do dia vale mais que a das execuções.
 */
export function cargasPorExercicio(
  execucoes: readonly { exercicio: string; cargaKg: number | null; realizadoEm: Date }[],
  cargasDoDia: readonly { exercicio: string; dia: DataCivil; cargaKg: number }[],
): Map<string, Map<DataCivil, number>> {
  const porExercicio = new Map<string, Map<DataCivil, number>>();
  const anotar = (exercicio: string, dia: DataCivil, cargaKg: number) => {
    const dias = porExercicio.get(exercicio) ?? new Map<DataCivil, number>();
    porExercicio.set(exercicio, dias.set(dia, cargaKg));
  };
  for (const { exercicio, cargaKg, realizadoEm } of execucoes) {
    if (cargaKg !== null) {
      anotar(exercicio, dataCivilEm(realizadoEm, FUSO_PADRAO), cargaKg);
    }
  }
  for (const { exercicio, dia, cargaKg } of cargasDoDia) {
    anotar(exercicio, dia, cargaKg);
  }
  return porExercicio;
}

/**
 * Séries e repetições do exercício feito: na primeira das fichas que o tiver, de preferência no
 * mesmo treino.
 */
export function exercicioPrescrito(
  fichas: readonly ({ treinos: readonly TreinoDaFicha[] } | null | undefined)[],
  feito: { treino: string | null; exercicio: string },
): ExercicioDaFicha | null {
  for (const ficha of fichas) {
    const treinos = [...(ficha?.treinos ?? [])].sort(
      (a, b) => Number(b.nome === feito.treino) - Number(a.nome === feito.treino),
    );
    const achado = treinos
      .flatMap((treino) => treino.exercicios)
      .find((exercicio) => exercicio.nome === feito.exercicio);
    if (achado) {
      return achado;
    }
  }
  return null;
}

const SEMANAS_NO_HISTORICO = 8;

/** A segunda-feira de cada uma das 8 semanas até a de `hoje`, da mais antiga à em curso. */
export function semanasDoHistorico(hoje: DataCivil): DataCivil[] {
  const atual = segundaDaSemana(hoje);
  return Array.from({ length: SEMANAS_NO_HISTORICO }, (_, i) =>
    somarDias(atual, -7 * (SEMANAS_NO_HISTORICO - 1 - i)),
  );
}

/** Um exercício concluído num dia, com o que ele moveu; sem carga (peso do corpo) o volume é zero. */
export interface ExercicioFeito {
  dia: DataCivil;
  exercicio: string;
  volumeKg: number;
}

/**
 * Por semana: o volume levantado (cada exercício conta uma vez por dia) e quantos dias tiveram
 * exercício concluído.
 */
export function historicoPorSemana(
  feitos: readonly ExercicioFeito[],
  hoje: DataCivil,
): { inicio: DataCivil; volumeKg: number; treinos: number }[] {
  const unicos = new Map(feitos.map((feito) => [`${feito.dia}|${feito.exercicio}`, feito]));
  return semanasDoHistorico(hoje).map((inicio) => {
    const daSemana = [...unicos.values()].filter((feito) => segundaDaSemana(feito.dia) === inicio);
    return {
      inicio,
      volumeKg: Math.round(daSemana.reduce((soma, feito) => soma + feito.volumeKg, 0)),
      treinos: new Set(daSemana.map((feito) => feito.dia)).size,
    };
  });
}

/**
 * Quanto o volume da semana em curso mudou, em %, sobre o mesmo período da anterior (de segunda ao
 * mesmo dia da semana): semana pela metade não se compara com semana inteira. Nulo enquanto um dos
 * dois períodos não tem volume.
 */
export function variacaoDoVolume(
  feitos: readonly ExercicioFeito[],
  hoje: DataCivil,
): number | null {
  const limite = somarDias(hoje, -7);
  const atual = historicoPorSemana(feitos, hoje).at(-1)?.volumeKg ?? 0;
  const ateOMesmoDia = feitos.filter((feito) => feito.dia <= limite);
  const anterior = historicoPorSemana(ateOMesmoDia, hoje).at(-2)?.volumeKg ?? 0;
  return atual > 0 && anterior > 0 ? Math.round(((atual - anterior) / anterior) * 100) : null;
}
