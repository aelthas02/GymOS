import type { DataCivil } from '../../platform/domain/relogio';
import type { DadosDaMeta, MetaDoAluno } from '../domain/meta';
import type { DocumentoDoAcompanhamento, ImagemRgb } from './documento';

export abstract class RepositorioDeMetas {
  abstract doAluno(alunoId: string): Promise<MetaDoAluno | null>;
  /** Cria ou substitui a meta do aluno (uma por aluno). */
  abstract salvar(
    alunoId: string,
    dados: DadosDaMeta & { definidaPorId: string; atualizadaEm: Date },
  ): Promise<MetaDoAluno>;
  abstract remover(alunoId: string): Promise<boolean>;
}

export interface PdfGerado {
  id: string;
  alunoId: string;
  geradoPorId: string;
  geradoEm: Date;
  chave: string;
  nomeDoArquivo: string;
  passos: string[];
  enviadoEm: Date | null;
}

export abstract class RepositorioDePdfs {
  abstract criar(dados: Omit<PdfGerado, 'id' | 'enviadoEm'>): Promise<PdfGerado>;
  abstract porId(id: string): Promise<PdfGerado | null>;
  /** Os mais recentes primeiro. */
  abstract doAluno(alunoId: string, limite: number): Promise<PdfGerado[]>;
  abstract marcarEnviado(id: string, quando: Date): Promise<PdfGerado>;
}

/** Onde o PDF fica guardado; a leitura é por URL assinada de curta duração. */
export abstract class ArquivosDoAcompanhamento {
  abstract guardar(nome: string, conteudo: Buffer): Promise<string>;
  abstract url(chave: string): Promise<{ url: string; expiraEm: Date }>;
}

export abstract class GeradorDoPdfDoAcompanhamento {
  abstract gerar(documento: DocumentoDoAcompanhamento): Buffer;
}

/** Nome, cor de destaque e logotipo (já em pixels) da academia da sessão. */
export abstract class IdentidadeDaAcademia {
  abstract atual(): Promise<{ nome: string; cor: string; logotipo: ImagemRgb | null }>;
}

export interface MedidasDaAvaliacao {
  data: DataCivil;
  pesoDecimos: number;
  gorduraDecimos: number | null;
  massaMagraDecimos: number | null;
}

export type AvaliacoesLidas =
  | { situacao: 'desligada' }
  /** Quem pede não tem `saude:avaliacoes:ver`: nada foi lido. */
  | { situacao: 'restrita' }
  | { situacao: 'sem_consentimento' }
  | { situacao: 'nenhuma' }
  | { situacao: 'lida'; atual: MedidasDaAvaliacao; anterior: MedidasDaAvaliacao | null };

/**
 * O que o acompanhamento lê da Saúde. As medidas são dado de saúde: só com o consentimento
 * `dados_de_saude`, e cada leitura vai para o log de acesso em nome de `quem`.
 */
export abstract class SaudeDoAcompanhamento {
  abstract ligada(): Promise<boolean>;
  abstract avaliacoes(alunoId: string, quem: string): Promise<AvaliacoesLidas>;
  /** Sem decifrar: só o dia da última avaliação e a periodicidade da academia. */
  abstract prazoDaAvaliacao(
    alunoId: string,
  ): Promise<{ ultima: DataCivil | null; periodicidadeDias: number }>;
  abstract nutricao(
    alunoId: string,
    agora: Date,
  ): Promise<{ ultimaRealizada: DataCivil | null; temMarcada: boolean }>;
}
