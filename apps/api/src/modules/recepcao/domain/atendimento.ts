// Regras de exibição da Recepção (T18): a situação de cada conversa, a ordem da lista e a linha de
// prévia. Os fatos (atraso, vencimento, alerta de frequência) vêm dos domínios donos.

export const SITUACOES_NO_ATENDIMENTO = ['em_atraso', 'a_vencer', 'sem_treinar', 'em_dia'] as const;
export type SituacaoNoAtendimento = (typeof SITUACOES_NO_ATENDIMENTO)[number];

export const FILTROS_DE_CONVERSA = ['todos', 'em_atraso', 'a_vencer', 'sem_treinar'] as const;
export type FiltroDeConversa = (typeof FILTROS_DE_CONVERSA)[number];

export interface FatosDosAlunos {
  /** `alunoId → dias de atraso` (Cobrança). */
  atrasados: ReadonlyMap<string, number>;
  /** `alunoId → dias até vencer` (Contratos). */
  aVencer: ReadonlyMap<string, number>;
  /** `alunoId → dias sem treinar`, de quem tem alerta de frequência aberto. */
  semTreinar: ReadonlyMap<string, number | null>;
}

/** Cobrança vem antes de frequência: quem deve e sumiu aparece como "Em atraso". */
export function situacaoDe(alunoId: string, fatos: FatosDosAlunos): SituacaoNoAtendimento {
  if (fatos.atrasados.has(alunoId)) {
    return 'em_atraso';
  }
  if (fatos.aVencer.has(alunoId)) {
    return 'a_vencer';
  }
  return fatos.semTreinar.has(alunoId) ? 'sem_treinar' : 'em_dia';
}

export function passaNoFiltro(
  alunoId: string,
  filtro: FiltroDeConversa,
  fatos: FatosDosAlunos,
): boolean {
  switch (filtro) {
    case 'todos':
      return true;
    case 'em_atraso':
      return fatos.atrasados.has(alunoId);
    case 'a_vencer':
      return situacaoDe(alunoId, fatos) === 'a_vencer';
    case 'sem_treinar':
      return fatos.semTreinar.has(alunoId);
  }
}

export interface PosicaoDaConversa {
  alunoId: string;
  ultimaEm: Date | null;
}

/** Atraso mais antigo primeiro; vencimento mais próximo primeiro; depois quem sumiu há mais tempo. */
function urgencia(alunoId: string, fatos: FatosDosAlunos): [number, number] {
  const situacao = situacaoDe(alunoId, fatos);
  const grau = SITUACOES_NO_ATENDIMENTO.indexOf(situacao);
  if (situacao === 'em_atraso') {
    return [grau, -(fatos.atrasados.get(alunoId) ?? 0)];
  }
  if (situacao === 'a_vencer') {
    return [grau, fatos.aVencer.get(alunoId) ?? 0];
  }
  return [grau, -(fatos.semTreinar.get(alunoId) ?? 0)];
}

/** Conversas com mensagem vêm primeiro, da mais recente; depois, quem precisa ser chamado. */
export function ordenarConversas<T extends PosicaoDaConversa>(
  conversas: readonly T[],
  fatos: FatosDosAlunos,
): T[] {
  return [...conversas].sort((a, b) => {
    const porMensagem = (b.ultimaEm?.getTime() ?? 0) - (a.ultimaEm?.getTime() ?? 0);
    if (porMensagem !== 0) {
      return porMensagem;
    }
    const [grauA, pesoA] = urgencia(a.alunoId, fatos);
    const [grauB, pesoB] = urgencia(b.alunoId, fatos);
    return grauA - grauB || pesoA - pesoB || a.alunoId.localeCompare(b.alunoId);
  });
}

const plural = (quantos: number): string => `${quantos} ${quantos === 1 ? 'dia' : 'dias'}`;

export interface DadosDaPrevia {
  situacao: SituacaoNoAtendimento;
  /** Dias da situação: de atraso, até vencer ou sem treinar. */
  dias: number | null;
  /** Resposta do aluno de hoje ou de ontem, se houver. */
  respostaRecente: string | null;
  /** Última mensagem, quando é da academia: há quantos dias saiu e se falhou. */
  enviada: { haDias: number; falhou: boolean } | null;
}

/** Depois de tantos dias sem retorno, a lista avisa que o aluno não respondeu. */
export const DIAS_SEM_RESPOSTA = 2;

/** A linha sob o nome na lista de conversas. */
export function previaDaConversa({
  situacao,
  dias,
  respostaRecente,
  enviada,
}: DadosDaPrevia): string {
  if (respostaRecente !== null) {
    return respostaRecente;
  }
  if (enviada) {
    if (enviada.falhou) {
      return 'Mensagem não enviada';
    }
    if (enviada.haDias >= DIAS_SEM_RESPOSTA) {
      return `Sem resposta há ${plural(enviada.haDias)}`;
    }
    const quando = enviada.haDias === 0 ? 'hoje' : 'ontem';
    if (situacao === 'em_atraso') {
      return `Cobrança enviada ${quando}`;
    }
    return situacao === 'a_vencer'
      ? 'Lembrete de vencimento enviado'
      : `Mensagem enviada ${quando}`;
  }
  switch (situacao) {
    case 'em_atraso':
      return `${plural(dias ?? 0)} de atraso`;
    case 'a_vencer':
      return dias === 0 ? 'Vence hoje' : `Vence em ${plural(dias ?? 0)}`;
    case 'sem_treinar':
      return dias === null ? 'Ainda não treinou' : `Sem treinar há ${plural(dias)}`;
    case 'em_dia':
      return 'Sem mensagens';
  }
}
