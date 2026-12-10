// Exercício alternativo: o que fazer quando a máquina está ocupada. Regras puras sobre a biblioteca
// da academia (T25): primeiro as que o professor escolheu, depois as parecidas, do mesmo padrão de
// movimento (ou do mesmo grupo, sem padrão) e de preferência com outro equipamento.

/** Padrões de movimento da biblioteca: o que faz dois exercícios trocáveis entre si. */
export const PADROES_DE_MOVIMENTO = [
  'Empurrar horizontal',
  'Empurrar vertical',
  'Puxar horizontal',
  'Puxar vertical',
  'Agachar',
  'Dobrar o quadril',
  'Flexão de joelho',
  'Extensão de joelho',
  'Flexão de cotovelo',
  'Extensão de cotovelo',
  'Elevação de ombro',
  'Panturrilha',
  'Core',
] as const;

/** O que basta saber de um exercício da biblioteca para sugerir alternativas. */
export interface ExercicioDoCatalogo {
  nome: string;
  grupoMuscular: string;
  equipamento: string;
  padrao: string | null;
  alternativas: readonly string[];
  videoUrl: string | null;
}

export interface Alternativa {
  nome: string;
  /** Nulos quando a alternativa não está na biblioteca (só o nome que o professor digitou). */
  grupoMuscular: string | null;
  equipamento: string | null;
  videoUrl: string | null;
  /** Escolhida pelo professor (na ficha ou na biblioteca); senão, sugerida por semelhança. */
  sugeridaPeloProfessor: boolean;
}

/** Quantas aparecem no total quando o professor escolheu menos que isso. */
export const ALTERNATIVAS_NA_LISTA = 6;

const chave = (nome: string): string => nome.trim().toLocaleLowerCase('pt-BR');

/**
 * As parecidas com `original`, da mais à menos indicada: do mesmo padrão de movimento (sem padrão,
 * do mesmo grupo muscular); outro equipamento vem antes, e o mesmo grupo desempata.
 */
export function similares(
  original: ExercicioDoCatalogo,
  catalogo: readonly ExercicioDoCatalogo[],
): ExercicioDoCatalogo[] {
  const pontos = (outro: ExercicioDoCatalogo): number =>
    (chave(outro.equipamento) !== chave(original.equipamento) ? 2 : 0) +
    (outro.grupoMuscular === original.grupoMuscular ? 1 : 0);
  return catalogo
    .filter(
      (outro) =>
        chave(outro.nome) !== chave(original.nome) &&
        (original.padrao
          ? outro.padrao === original.padrao
          : outro.grupoMuscular === original.grupoMuscular),
    )
    .sort((a, b) => pontos(b) - pontos(a) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * As alternativas de um exercício: as da ficha (se o professor escolheu nela) ou as da biblioteca,
 * todas, e depois as sugeridas por semelhança até completar a lista.
 */
export function alternativasDe(
  nome: string,
  catalogo: readonly ExercicioDoCatalogo[],
  daFicha?: readonly string[],
): Alternativa[] {
  const porNome = new Map(catalogo.map((item) => [chave(item.nome), item]));
  const original = porNome.get(chave(nome));
  const vistas = new Set([chave(nome)]);
  const lista: Alternativa[] = [];
  const incluir = (nomeDaAlternativa: string, peloProfessor: boolean) => {
    const item = porNome.get(chave(nomeDaAlternativa));
    if (!nomeDaAlternativa.trim() || vistas.has(chave(nomeDaAlternativa))) {
      return;
    }
    vistas.add(chave(nomeDaAlternativa));
    lista.push({
      nome: item?.nome ?? nomeDaAlternativa.trim(),
      grupoMuscular: item?.grupoMuscular ?? null,
      equipamento: item?.equipamento ?? null,
      videoUrl: item?.videoUrl ?? null,
      sugeridaPeloProfessor: peloProfessor,
    });
  };
  const escolhidas = daFicha?.length ? daFicha : (original?.alternativas ?? []);
  escolhidas.forEach((item) => incluir(item, true));
  const limite = Math.max(ALTERNATIVAS_NA_LISTA, lista.length);
  if (original) {
    for (const item of similares(original, catalogo)) {
      if (lista.length >= limite) {
        break;
      }
      incluir(item.nome, false);
    }
  }
  return lista;
}
