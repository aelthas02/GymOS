// Primeiros passos da academia nova (T17): só o progresso do assistente. As regras de cada passo
// são dos domínios donos (identidade, planos, funcionários, dispositivos e importação).

export const TOTAL_DE_PASSOS = 5;
/** Depois do passo 5 vem "Tudo pronto". */
export const PASSO_FINAL = TOTAL_DE_PASSOS + 1;
/** Linhas com problema guardadas para "Ver linhas para corrigir"; o total é guardado à parte. */
export const LINHAS_GUARDADAS_DA_IMPORTACAO = 500;

export const SITUACOES_DO_PASSO = ['concluido', 'pulado'] as const;
export type SituacaoDoPasso = (typeof SITUACOES_DO_PASSO)[number];

export interface PassoRegistrado {
  passo: number;
  situacao: SituacaoDoPasso;
}

/** Liga a linha do passo 2 ao plano criado, para continuar de novo sem duplicar. */
export interface PlanoDoAssistente {
  chave: string;
  planoId: string;
}

export interface LinhaParaCorrigir {
  /** Número da linha na planilha. Nome e CPF não são guardados. */
  linha: number;
  situacao: 'pulada' | 'para_corrigir';
  motivo: string;
}

export interface ImportacaoDoAssistente {
  criados: number;
  linhasComProblema: number;
  linhas: LinhaParaCorrigir[];
}

export interface DadosDoAssistente {
  situacoes: PassoRegistrado[];
  planos: PlanoDoAssistente[];
  funcionarioIds: string[];
  dispositivoId: string | null;
  importacao: ImportacaoDoAssistente | null;
}

export interface ProgressoDosPrimeirosPassos extends DadosDoAssistente {
  passoAtual: number;
  concluidoEm: Date | null;
}

export const PROGRESSO_INICIAL: ProgressoDosPrimeirosPassos = {
  passoAtual: 1,
  situacoes: [],
  planos: [],
  funcionarioIds: [],
  dispositivoId: null,
  importacao: null,
  concluidoEm: null,
};
