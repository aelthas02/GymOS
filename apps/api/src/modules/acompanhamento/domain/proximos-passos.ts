import { diasEntre, somarDias } from '../../alunos/domain/datas';
import type { DataCivil } from '../../platform/domain/relogio';
import type { DadosDaMeta, ProgressoDaMeta } from './meta';
import { dataBr, mesEAno, numero, ritmoPorMes } from './textos';

// Os "Próximos passos" sugeridos por regras para o PDF do acompanhamento. O professor edita, remove
// ou acrescenta antes de gerar. TypeScript puro.

export const LIMITE_DE_PASSOS = 8;
export const TAMANHO_MAXIMO_DO_PASSO = 180;
/** Sem subir a carga há tantas semanas, o exercício está parado. */
export const SEMANAS_DE_CARGA_PARADA = 4;
/** Sem consulta realizada há mais que isso (e nenhuma marcada), sugere o retorno. */
export const DIAS_SEM_NUTRICIONISTA = 60;
/** A reavaliação entra quando vence em até tantos dias. */
const JANELA_DA_REAVALIACAO = 30;
/** O exercício parado só conta se o aluno ainda o faz. */
const DIAS_DE_EXERCICIO_EM_USO = 14;
const CARGAS_PARADAS_NO_MAXIMO = 2;

export interface PontoDaCarga {
  dia: DataCivil;
  cargaKg: number;
  rotulo: string;
}

export interface FatosDoAluno {
  hoje: DataCivil;
  /** Média de dias com treino por semana nas últimas 4 semanas fechadas. */
  mediaSemanal: number;
  /** A frequência da ficha (ou da meta de frequência); nula sem ficha. */
  frequenciaEsperada: number | null;
  /** Os exercícios da ficha com os pontos de carga (do mais antigo ao mais recente). */
  cargas: readonly { exercicio: string; pontos: readonly PontoDaCarga[] }[];
  /** Nulo com o módulo Saúde desligado. */
  avaliacao: { ultima: DataCivil | null; periodicidadeDias: number } | null;
  /** Nulo com o módulo Saúde desligado. */
  nutricao: { ultimaRealizada: DataCivil | null; temMarcada: boolean } | null;
  meta: { dados: DadosDaMeta; progresso: ProgressoDaMeta } | null;
  /** Há meta, mas de composição corporal e oculta para quem pede. */
  metaRestrita?: boolean;
}

/** Semanas desde a última vez que a carga subiu; nulo quando subiu nas últimas 4 semanas. */
export function semanasSemProgresso(
  pontos: readonly PontoDaCarga[],
  hoje: DataCivil,
): number | null {
  const ultimo = pontos.at(-1);
  if (!ultimo || diasEntre(ultimo.dia, hoje) > DIAS_DE_EXERCICIO_EM_USO) {
    return null;
  }
  let desde = pontos[0]?.dia ?? ultimo.dia;
  for (let i = 1; i < pontos.length; i += 1) {
    const atual = pontos[i];
    const anterior = pontos[i - 1];
    if (atual && anterior && atual.cargaKg > anterior.cargaKg) {
      desde = atual.dia;
    }
  }
  const semanas = Math.floor(diasEntre(desde, hoje) / 7);
  return semanas >= SEMANAS_DE_CARGA_PARADA ? semanas : null;
}

export function proximosPassos(fatos: FatosDoAluno): string[] {
  const passos: string[] = [];
  const { hoje } = fatos;

  if (fatos.frequenciaEsperada && fatos.mediaSemanal < fatos.frequenciaEsperada) {
    passos.push(
      `Frequência média de ${numero(fatos.mediaSemanal)} ${fatos.mediaSemanal === 1 ? 'treino' : 'treinos'} por semana nas últimas 4 semanas, ` +
        `abaixo da meta de ${numero(fatos.frequenciaEsperada)}: combinar dias fixos de treino.`,
    );
  }

  const paradas = fatos.cargas
    .map(({ exercicio, pontos }) => ({
      exercicio,
      semanas: semanasSemProgresso(pontos, hoje),
      rotulo: pontos.at(-1)?.rotulo ?? '',
    }))
    .filter((carga) => carga.semanas !== null)
    .sort((a, b) => (b.semanas ?? 0) - (a.semanas ?? 0))
    .slice(0, CARGAS_PARADAS_NO_MAXIMO);
  for (const { exercicio, semanas, rotulo } of paradas) {
    passos.push(
      `${exercicio} sem progresso há ${semanas} semanas (${rotulo}): subir a carga ou trocar por ` +
        'uma alternativa por 3 semanas.',
    );
  }

  if (fatos.avaliacao) {
    const { ultima, periodicidadeDias } = fatos.avaliacao;
    if (!ultima) {
      passos.push('Fazer a primeira avaliação física.');
    } else {
      const vence = somarDias(ultima, periodicidadeDias);
      if (vence < hoje) {
        passos.push(`Reavaliação física vencida desde ${dataBr(vence)}: agendar.`);
      } else if (diasEntre(hoje, vence) <= JANELA_DA_REAVALIACAO) {
        passos.push(`Reavaliação física até ${dataBr(vence)}.`);
      }
    }
  }

  const nutricao = fatos.nutricao;
  if (
    nutricao?.ultimaRealizada &&
    !nutricao.temMarcada &&
    diasEntre(nutricao.ultimaRealizada, hoje) > DIAS_SEM_NUTRICIONISTA
  ) {
    passos.push(
      `Retorno com a nutricionista: a última consulta foi em ${mesEAno(nutricao.ultimaRealizada)}.`,
    );
  }

  const meta = fatos.meta;
  if (fatos.metaRestrita) {
    // A meta existe; quem pede não vê o progresso dela.
  } else if (!meta) {
    passos.push('Definir com o aluno uma meta mensurável, com valor e prazo.');
  } else if (meta.progresso.situacao === 'prazo_vencido') {
    passos.push('O prazo da meta venceu: redefinir a meta com o aluno.');
  } else if (meta.progresso.situacao === 'atencao') {
    const { ritmoAtual, ritmoNecessario } = meta.progresso;
    const ritmos =
      ritmoAtual !== null && ritmoNecessario !== null
        ? ` (${ritmoPorMes(meta.dados.tipo, ritmoAtual)}; o necessário é ${ritmoPorMes(meta.dados.tipo, ritmoNecessario)})`
        : '';
    passos.push(`Ritmo abaixo do necessário para a meta${ritmos}: revisar treino e rotina.`);
  }

  return passos.slice(0, LIMITE_DE_PASSOS);
}

export class PassosInvalidosError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = 'PassosInvalidosError';
  }
}

/** Os passos que o professor mandou: sem vazios, até 8 e até 180 caracteres cada. */
export function validarPassos(passos: readonly string[]): string[] {
  const limpos = passos.map((passo) => passo.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (limpos.length > LIMITE_DE_PASSOS) {
    throw new PassosInvalidosError(`No máximo ${LIMITE_DE_PASSOS} próximos passos.`);
  }
  if (limpos.some((passo) => passo.length > TAMANHO_MAXIMO_DO_PASSO)) {
    throw new PassosInvalidosError(
      `Cada passo tem no máximo ${TAMANHO_MAXIMO_DO_PASSO} caracteres.`,
    );
  }
  return limpos;
}
