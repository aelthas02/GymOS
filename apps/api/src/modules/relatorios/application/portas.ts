import type { QuemPede, ChaveDeTabela, TipoDeRelatorio } from '../domain/catalogo';
import type { CelulaDoRelatorio, FiltrosDoRelatorio, TipoDeColunaDoRelatorio } from './resultados';

// Portas dos Relatórios. Os dados vêm dos casos de uso dos donos; aqui só o que é do relatório.

export interface FiltrosSalvos extends FiltrosDoRelatorio {
  tipo: TipoDeRelatorio;
}

export interface RelatorioSalvo {
  id: string;
  nome: string;
  filtros: FiltrosSalvos;
  criadoEm: Date;
}

export abstract class RepositorioDeRelatoriosSalvos {
  /** Do usuário, por nome. */
  abstract doUsuario(usuarioId: string): Promise<RelatorioSalvo[]>;
  /** Salvar de novo o mesmo nome substitui os filtros. */
  abstract salvar(
    usuarioId: string,
    nome: string,
    filtros: FiltrosSalvos,
    quando: Date,
  ): Promise<RelatorioSalvo>;
  /** O excluído, ou `null` se não é do usuário. */
  abstract excluir(usuarioId: string, id: string): Promise<RelatorioSalvo | null>;
}

export const FORMATOS_DE_EXPORTACAO = ['pdf', 'xlsx'] as const;
export type FormatoDeExportacao = (typeof FORMATOS_DE_EXPORTACAO)[number];

export const SITUACOES_DA_EXPORTACAO = ['na_fila', 'pronta', 'falhou'] as const;
export type SituacaoDaExportacao = (typeof SITUACOES_DA_EXPORTACAO)[number];

export interface PedidoDeExportacao {
  filtros: FiltrosSalvos;
  /** Só uma tabela (drawer); nulo é o relatório inteiro: um bloco por aba e a tabela do tipo. */
  tabela: ChaveDeTabela | null;
  /** O que a pessoa podia ver ao pedir: o job não tem sessão. */
  quem: QuemPede;
}

export interface Exportacao {
  id: string;
  usuarioId: string;
  formato: FormatoDeExportacao;
  pedido: PedidoDeExportacao;
  situacao: SituacaoDaExportacao;
  nomeDoArquivo: string;
  chave: string | null;
  criadoEm: Date;
}

export abstract class RepositorioDeExportacoes {
  abstract criar(
    dados: Pick<Exportacao, 'usuarioId' | 'formato' | 'pedido' | 'nomeDoArquivo' | 'criadoEm'>,
  ): Promise<Exportacao>;
  abstract porId(id: string): Promise<Exportacao | null>;
  abstract concluir(
    id: string,
    resultado: { situacao: 'pronta' | 'falhou'; chave: string | null; concluidaEm: Date },
  ): Promise<void>;
}

export abstract class FilaDasExportacoes {
  abstract gerar(exportacaoId: string): Promise<void>;
}

/** Uma aba do Excel ou um trecho do PDF. */
export interface SecaoDoDocumento {
  titulo: string;
  subtitulo: string;
  colunas: { rotulo: string; tipo: TipoDeColunaDoRelatorio }[];
  linhas: CelulaDoRelatorio[][];
  total: CelulaDoRelatorio[] | null;
  aviso: string | null;
}

export interface Documento {
  titulo: string;
  subtitulo: string;
  secoes: SecaoDoDocumento[];
}

export abstract class GeradorDeArquivo {
  abstract gerar(formato: FormatoDeExportacao, documento: Documento): Promise<Buffer>;
}

/** O arquivo pronto fica no armazenamento da academia e só sai por URL assinada. */
export abstract class ArquivosDosRelatorios {
  abstract guardar(nome: string, formato: FormatoDeExportacao, conteudo: Buffer): Promise<string>;
  abstract url(chave: string): Promise<{ url: string; expiraEm: Date }>;
}
