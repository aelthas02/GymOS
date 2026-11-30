// Catálogo dos Relatórios: tipos, os 9 blocos de gráfico e as tabelas, com o módulo extra e a
// permissão do dono de cada dado. Módulo desligado ou falta de permissão tiram o item da tela.
import type { ModuloExtra, Permissao } from '../../autenticacao/domain/permissoes';

export interface Exigencia {
  modulo?: ModuloExtra;
  /** Permissão do dono do dado, além de `relatorios:ver`: relatório não amplia o que a pessoa vê. */
  permissao: Permissao;
}

export interface QuemPede {
  permissoes: readonly Permissao[];
  modulos: readonly ModuloExtra[];
}

export const podeVer = (item: Exigencia, quem: QuemPede): boolean =>
  quem.permissoes.includes(item.permissao) && (!item.modulo || quem.modulos.includes(item.modulo));

export const CHAVES_DE_BLOCO = [
  'receita-liquida',
  'frequencia-por-dia',
  'alunos-por-plano',
  'adesoes-e-cancelamentos',
  'taxa-de-renovacao',
  'inadimplencia',
  'ocupacao-das-aulas',
  'mapa-de-calor',
  'receita-por-origem',
] as const;
export type ChaveDeBloco = (typeof CHAVES_DE_BLOCO)[number];

/** Na ordem da tela. */
export const BLOCOS: Readonly<Record<ChaveDeBloco, Exigencia & { titulo: string }>> = {
  'receita-liquida': { titulo: 'Receita líquida por mês', permissao: 'financeiro:ver' },
  'frequencia-por-dia': { titulo: 'Frequência por dia da semana', permissao: 'acesso:ver' },
  'alunos-por-plano': { titulo: 'Alunos por plano', permissao: 'alunos:ver' },
  'adesoes-e-cancelamentos': { titulo: 'Adesões e cancelamentos', permissao: 'alunos:ver' },
  'taxa-de-renovacao': { titulo: 'Taxa de renovação', permissao: 'alunos:ver' },
  inadimplencia: { titulo: 'Inadimplência', permissao: 'financeiro:ver' },
  'ocupacao-das-aulas': { titulo: 'Ocupação das aulas', permissao: 'aulas:ver', modulo: 'aulas' },
  'mapa-de-calor': { titulo: 'Mapa de calor de frequência', permissao: 'acesso:ver' },
  'receita-por-origem': { titulo: 'Receita por origem', permissao: 'financeiro:ver' },
};

export const CHAVES_DE_TABELA = [
  // principal e detalhe do relatório financeiro
  'financeiro-por-mes',
  'lancamentos',
  // "Relatórios prontos"
  'receita-e-despesas',
  'fluxo-de-caixa',
  'inadimplencia',
  'comissoes',
  'adesoes-e-cancelamentos',
  'retencao-e-renovacao',
  'alunos-em-risco',
  'aniversariantes',
  'checkins-por-horario',
  'mapa-de-calor',
  'ausencias',
  'uso-da-catraca',
  'aulas-por-professor',
  'ocupacao-por-aula',
  'lista-de-espera',
  'avaliacoes',
  'funil-de-leads',
  'aulas-experimentais',
  'vendas-da-loja',
  'receita-por-origem',
] as const;
export type ChaveDeTabela = (typeof CHAVES_DE_TABELA)[number];

const financeiro = { permissao: 'financeiro:ver' } as const;
const alunos = { permissao: 'alunos:ver' } as const;
const acesso = { permissao: 'acesso:ver' } as const;
const aulas = { permissao: 'aulas:ver', modulo: 'aulas' } as const;
const crm = { permissao: 'crm:ver' } as const;

export const TABELAS: Readonly<Record<ChaveDeTabela, Exigencia & { titulo: string }>> = {
  'financeiro-por-mes': { titulo: 'Relatório financeiro por mês', ...financeiro },
  lancamentos: { titulo: 'Lançamentos do período', ...financeiro },
  'receita-e-despesas': { titulo: 'Receita e despesas', ...financeiro },
  'fluxo-de-caixa': { titulo: 'Fluxo de caixa', ...financeiro },
  inadimplencia: { titulo: 'Inadimplência', ...financeiro },
  comissoes: { titulo: 'Comissões', ...financeiro },
  'adesoes-e-cancelamentos': { titulo: 'Adesões e cancelamentos', ...alunos },
  'retencao-e-renovacao': { titulo: 'Retenção e renovação', ...alunos },
  'alunos-em-risco': { titulo: 'Alunos em risco', ...alunos },
  aniversariantes: { titulo: 'Aniversariantes', ...alunos },
  'checkins-por-horario': { titulo: 'Check-ins por horário', ...acesso },
  'mapa-de-calor': { titulo: 'Mapa de calor', ...acesso },
  ausencias: { titulo: 'Ausências', ...acesso },
  'uso-da-catraca': { titulo: 'Uso da catraca', ...acesso },
  'aulas-por-professor': { titulo: 'Aulas por professor', ...aulas },
  'ocupacao-por-aula': { titulo: 'Ocupação por aula', ...aulas },
  'lista-de-espera': { titulo: 'Lista de espera', ...aulas },
  avaliacoes: { titulo: 'Avaliações', permissao: 'saude:ver', modulo: 'saude' },
  'funil-de-leads': { titulo: 'Funil de leads', ...crm },
  'aulas-experimentais': { titulo: 'Aulas experimentais', ...crm },
  'vendas-da-loja': { titulo: 'Vendas da loja', permissao: 'loja:ver', modulo: 'loja' },
  'receita-por-origem': { titulo: 'Receita por origem', ...financeiro },
};

/** "Relatórios prontos", nos grupos e na ordem da tela. */
export const GRUPOS_DE_PRONTOS: ReadonlyArray<{
  titulo: string;
  itens: readonly ChaveDeTabela[];
}> = [
  {
    titulo: 'Financeiro',
    itens: ['receita-e-despesas', 'fluxo-de-caixa', 'inadimplencia', 'comissoes'],
  },
  {
    titulo: 'Alunos',
    itens: [
      'adesoes-e-cancelamentos',
      'retencao-e-renovacao',
      'alunos-em-risco',
      'aniversariantes',
    ],
  },
  {
    titulo: 'Frequência',
    itens: ['checkins-por-horario', 'mapa-de-calor', 'ausencias', 'uso-da-catraca'],
  },
  {
    titulo: 'Professores e aulas',
    itens: ['aulas-por-professor', 'ocupacao-por-aula', 'lista-de-espera', 'avaliacoes'],
  },
  {
    titulo: 'Vendas',
    itens: ['funil-de-leads', 'aulas-experimentais', 'vendas-da-loja', 'receita-por-origem'],
  },
];

export const CHAVES_DE_TIPO = [
  'financeiro',
  'alunos',
  'frequencia',
  'professores',
  'aulas',
  'vendas',
  'inadimplencia',
  'retencao',
  'loja',
  'comissoes',
] as const;
export type TipoDeRelatorio = (typeof CHAVES_DE_TIPO)[number];

/** O "Tipo de relatório" escolhe a tabela detalhada do fim da tela; os gráficos ficam. */
export const TIPOS: Readonly<Record<TipoDeRelatorio, { rotulo: string; tabela: ChaveDeTabela }>> = {
  financeiro: { rotulo: 'Financeiro', tabela: 'financeiro-por-mes' },
  alunos: { rotulo: 'Alunos', tabela: 'adesoes-e-cancelamentos' },
  frequencia: { rotulo: 'Frequência', tabela: 'checkins-por-horario' },
  professores: { rotulo: 'Professores', tabela: 'aulas-por-professor' },
  aulas: { rotulo: 'Aulas', tabela: 'ocupacao-por-aula' },
  vendas: { rotulo: 'Vendas', tabela: 'receita-por-origem' },
  inadimplencia: { rotulo: 'Inadimplência', tabela: 'inadimplencia' },
  retencao: { rotulo: 'Retenção', tabela: 'retencao-e-renovacao' },
  loja: { rotulo: 'Loja', tabela: 'vendas-da-loja' },
  comissoes: { rotulo: 'Comissões', tabela: 'comissoes' },
};
