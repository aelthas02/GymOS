// O que vai no PDF do acompanhamento, já em texto: o gerador só diagrama (A4 retrato, uma página).

export type Tom = 'bom' | 'ruim' | null;

/** Pixels RGB (3 bytes por pixel, linha a linha), já sobre fundo branco. */
export interface ImagemRgb {
  largura: number;
  altura: number;
  rgb: Buffer;
}

export interface KpiDoDocumento {
  valor: string;
  rotulo: string;
  tom: Tom;
}

export interface LinhaDaTabela {
  rotulo: string;
  valor: string;
  variacao: string;
  tom: Tom;
}

export interface TabelaDoDocumento {
  colunas: [string, string, string];
  linhas: LinhaDaTabela[];
  /** No lugar das linhas (sem dados, sem autorização). */
  aviso: string | null;
}

export interface MetaNoDocumento {
  frase: string;
  inicio: string;
  alvo: string;
  /** "Hoje 18,2%"; nulo sem medida. */
  hoje: string | null;
  /** De 0 a 1; nula sem medida. */
  fracao: number | null;
  /** "Ritmo atual: ... · necessário: ..."; pode ser vazio. */
  ritmo: string;
  situacao: string;
  tom: Tom;
}

export interface DocumentoDoAcompanhamento {
  academia: { nome: string; cor: string; logotipo: ImagemRgb | null };
  alunoNome: string;
  geradoEm: string;
  /** "Plano Mensal · aluno desde mar/2025". */
  plano: string | null;
  professorNome: string | null;
  kpis: KpiDoDocumento[];
  cargas: TabelaDoDocumento;
  avaliacao: TabelaDoDocumento;
  /** O objetivo informado na geração (por padrão, os objetivos do cadastro do aluno). */
  objetivoDoAluno: string | null;
  objetivoDaFicha: string | null;
  meta: MetaNoDocumento | null;
  /** A meta é de composição corporal e quem gera não vê dado de saúde. */
  metaRestrita: boolean;
  passos: string[];
}
