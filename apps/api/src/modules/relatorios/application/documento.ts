// Monta o documento exportado a partir dos mesmos blocos e tabelas da tela.
import type { ChaveDeBloco } from '../domain/catalogo';
import type { SecaoDoDocumento } from './portas';
import type { Bloco, CelulaDoRelatorio, Tabela, TipoDeColunaDoRelatorio } from './resultados';

const PRIMEIRA_COLUNA: Readonly<Record<ChaveDeBloco, string>> = {
  'receita-liquida': 'Período',
  'frequencia-por-dia': 'Dia',
  'alunos-por-plano': 'Plano',
  'adesoes-e-cancelamentos': 'Período',
  'taxa-de-renovacao': 'Período',
  inadimplencia: 'Período',
  'ocupacao-das-aulas': 'Aula',
  'mapa-de-calor': 'Turno',
  'receita-por-origem': 'Origem',
};

const TIPO_DO_FORMATO = {
  brl: 'brl',
  inteiro: 'inteiro',
  'pontos-base': 'pontos-base',
  porcento: 'pontos-base',
} as const satisfies Record<Bloco['formato'], TipoDeColunaDoRelatorio>;

/** No mapa de calor as linhas são os turnos; nos demais, as categorias. */
export function secaoDoBloco(bloco: Bloco): SecaoDoDocumento {
  const tipo = TIPO_DO_FORMATO[bloco.formato];
  // `porcento` é inteiro de 0 a 100; a exportação trabalha com pontos-base.
  const valor = (numero: number): number => (bloco.formato === 'porcento' ? numero * 100 : numero);
  const matriz = bloco.chave === 'mapa-de-calor';
  const colunas = matriz ? bloco.categorias : bloco.series.map((serie) => serie.nome);
  const linhas: CelulaDoRelatorio[][] = matriz
    ? bloco.series.map((serie) => [serie.nome, ...serie.valores.map(valor)])
    : bloco.categorias.map((categoria, i) => [
        categoria,
        ...bloco.series.map((serie) => valor(serie.valores[i] ?? 0)),
      ]);
  return {
    titulo: bloco.titulo,
    subtitulo: bloco.subtitulo,
    colunas: [
      { rotulo: PRIMEIRA_COLUNA[bloco.chave], tipo: 'texto' },
      ...colunas.map((rotulo) => ({ rotulo, tipo })),
    ],
    linhas,
    total: null,
    aviso: bloco.vazio ? 'Sem dados no período.' : null,
  };
}

export function secaoDaTabela(tabela: Tabela): SecaoDoDocumento {
  const celulas = (registro: Record<string, CelulaDoRelatorio>): CelulaDoRelatorio[] =>
    tabela.colunas.map((coluna) => registro[coluna.chave] ?? null);
  return {
    titulo: tabela.titulo,
    subtitulo: tabela.subtitulo,
    colunas: tabela.colunas.map(({ rotulo, tipo }) => ({ rotulo, tipo })),
    linhas: tabela.linhas.map((linha) => celulas(linha.celulas)),
    total: tabela.total ? celulas(tabela.total) : null,
    aviso: tabela.aviso ?? (tabela.linhas.length === 0 ? 'Sem dados no período.' : null),
  };
}
