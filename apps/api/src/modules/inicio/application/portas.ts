/** O que o Início precisa da academia além dos provedores. */
export abstract class AcademiaDoInicio {
  /** Nome da primeira unidade ("Unidade Centro" no cabeçalho); `null` sem unidade cadastrada. */
  abstract nomeDaUnidade(): Promise<string | null>;
}
