import type { Schemas } from '@gymos/api-contracts';

export type OpcoesDosRelatorios = Schemas['OpcoesDosRelatoriosDto'];
export type Bloco = Schemas['BlocoDoRelatorioDto'];
export type ChaveDeBloco = Bloco['chave'];
export type Tabela = Schemas['TabelaDoRelatorioDto'];
export type ChaveDeTabela = Tabela['chave'];
export type LinhaDaTabela = Tabela['linhas'][number];
export type ColunaDaTabela = Tabela['colunas'][number];
export type RelatorioSalvo = Schemas['RelatorioSalvoDto'];
/** Os filtros da tela, como são salvos e exportados. */
export type FiltrosDaTela = Schemas['FiltrosSalvosDto'];
export type TipoDeRelatorio = FiltrosDaTela['tipo'];
export type Agrupamento = FiltrosDaTela['agrupar'];
export type Exportacao = Schemas['ExportacaoDoRelatorioDto'];
export type FormatoDeExportacao = Exportacao['formato'];

export type EstadoDaTela = 'carregando' | 'pronto' | 'erro' | 'sem-permissao';
export type EstadoDoItem<T> =
  { estado: 'carregando' } | { estado: 'erro' } | { estado: 'pronto'; dados: T };

export interface Gaveta {
  chave: ChaveDeTabela;
  filtros: FiltrosDaTela;
  tabela: EstadoDoItem<Tabela>;
}
