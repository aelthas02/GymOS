import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela, RespostaDeApi } from '../../../../../../e2e/src/fixture-de-tela';
import { SESSAO_DA_GERENTE } from '../../financeiro/testing/sessao-da-gerente.fixture';

// Os nomes e números de Relatorios.html. Nos gráficos de proporção (adesões, renovação,
// inadimplência e mapa de calor) os valores são os que desenham as mesmas alturas da tela.

type Bloco = Schemas['BlocoDoRelatorioDto'];
type Chave = Bloco['chave'];
type ChaveDeTabela = Schemas['TabelaDoRelatorioDto']['chave'];

const id = (n: number): string => `00000000-0000-4000-8000-0000000022${String(n).padStart(2, '0')}`;

const MESES = ['Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov'];
const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const bloco = (
  chave: Chave,
  titulo: string,
  subtitulo: string,
  grafico: Bloco['grafico'],
  formato: Bloco['formato'],
  categorias: string[],
  series: Bloco['series'],
  destaque: number | null = null,
  destaqueTexto: string | null = null,
): Bloco => ({
  chave,
  titulo,
  subtitulo,
  grafico,
  formato,
  categorias,
  series,
  destaque,
  destaqueTexto,
  vazio: false,
});

const serie = (nome: string, valores: number[]): Bloco['series'][number] => ({ nome, valores });

const BLOCOS: readonly Bloco[] = [
  bloco(
    'receita-liquida',
    'Receita líquida por mês',
    'R$ 263.420 no período',
    'barras',
    'brl',
    MESES,
    [serie('Receita líquida', [3_980_000, 4_120_000, 4_310_000, 4_490_000, 4_610_000, 4_832_000])],
    5,
    '48320',
  ),
  bloco(
    'frequencia-por-dia',
    'Frequência por dia da semana',
    'Média de check-ins por dia',
    'barras',
    'inteiro',
    DIAS,
    [serie('Média de check-ins', [211, 230, 226, 240, 204, 120, 60])],
    3,
    '240',
  ),
  bloco(
    'alunos-por-plano',
    'Alunos por plano',
    '312 alunos ativos',
    'rosca',
    'inteiro',
    ['Mensal', 'Trimestral', 'Semestral', 'Anual', 'Casal'],
    [serie('Alunos', [142, 78, 46, 38, 8])],
  ),
  bloco(
    'adesoes-e-cancelamentos',
    'Adesões e cancelamentos',
    'Saldo de +8 alunos por mês',
    'barras-duplas',
    'inteiro',
    MESES,
    [
      serie('Adesões', [95, 90, 100, 95, 100, 95]),
      serie('Cancelamentos', [57, 52, 62, 57, 62, 57]),
    ],
  ),
  bloco(
    'taxa-de-renovacao',
    'Taxa de renovação',
    '88% em novembro',
    'linha',
    'pontos-base',
    MESES,
    [serie('Taxa de renovação', [8200, 8400, 8300, 8600, 8700, 8800])],
  ),
  bloco(
    'inadimplencia',
    'Inadimplência',
    '3,8% em novembro, 12 alunos',
    'linha',
    'pontos-base',
    MESES,
    [serie('Inadimplência', [510, 480, 440, 420, 400, 380])],
  ),
  bloco(
    'ocupacao-das-aulas',
    'Ocupação das aulas',
    'Média da semana, módulo Aulas',
    'barras-horizontais',
    'porcento',
    ['CrossFit', 'Spinning', 'Pilates', 'Zumba', 'Jiu-Jitsu'],
    [serie('Ocupação', [82, 78, 71, 64, 58])],
  ),
  bloco(
    'mapa-de-calor',
    'Mapa de calor de frequência',
    'Mais escuro, mais movimento',
    'mapa-de-calor',
    'inteiro',
    DIAS,
    [
      serie('Manhã', [3, 3, 3, 3, 2, 1, 1]),
      serie('Tarde', [2, 2, 2, 2, 2, 1, 0]),
      serie('Noite', [4, 4, 4, 4, 3, 2, 1]),
    ],
  ),
  bloco(
    'receita-por-origem',
    'Receita por origem',
    'Novembro 2026',
    'rosca',
    'porcento',
    ['Planos', 'Loja', 'Personal', 'Nutrição', 'Aulas avulsas'],
    [serie('Participação', [71, 12, 9, 5, 3])],
  ),
];

const TIPOS: Schemas['OpcoesDosRelatoriosDto']['tipos'] = (
  [
    ['financeiro', 'Financeiro', 'financeiro-por-mes'],
    ['alunos', 'Alunos', 'adesoes-e-cancelamentos'],
    ['frequencia', 'Frequência', 'checkins-por-horario'],
    ['professores', 'Professores', 'aulas-por-professor'],
    ['aulas', 'Aulas', 'ocupacao-por-aula'],
    ['vendas', 'Vendas', 'receita-por-origem'],
    ['inadimplencia', 'Inadimplência', 'inadimplencia'],
    ['retencao', 'Retenção', 'retencao-e-renovacao'],
    ['loja', 'Loja', 'vendas-da-loja'],
    ['comissoes', 'Comissões', 'comissoes'],
  ] as const
).map(([chave, rotulo, tabela]) => ({ chave, rotulo, tabela }));

const grupo = (
  titulo: string,
  itens: [ChaveDeTabela, string][],
): Schemas['OpcoesDosRelatoriosDto']['prontos'][number] => ({
  titulo,
  itens: itens.map(([chave, nome]) => ({ chave, titulo: nome })),
});

const opcoes: Schemas['OpcoesDosRelatoriosDto'] = {
  periodo: { de: '2026-06-01', ate: '2026-11-30' },
  unidades: [{ id: id(1), nome: 'Centro' }],
  planos: [{ id: id(2), nome: 'Mensal' }],
  formas: [{ chave: 'pix', rotulo: 'PIX' }],
  agrupamentos: [
    { chave: 'mes', rotulo: 'Mês' },
    { chave: 'trimestre', rotulo: 'Trimestre' },
    { chave: 'ano', rotulo: 'Ano' },
  ],
  tipos: TIPOS,
  blocos: BLOCOS.map(({ chave, titulo }) => ({ chave, titulo })),
  prontos: [
    grupo('Financeiro', [
      ['receita-e-despesas', 'Receita e despesas'],
      ['fluxo-de-caixa', 'Fluxo de caixa'],
      ['inadimplencia', 'Inadimplência'],
      ['comissoes', 'Comissões'],
    ]),
    grupo('Alunos', [
      ['adesoes-e-cancelamentos', 'Adesões e cancelamentos'],
      ['retencao-e-renovacao', 'Retenção e renovação'],
      ['alunos-em-risco', 'Alunos em risco'],
      ['aniversariantes', 'Aniversariantes'],
    ]),
    grupo('Frequência', [
      ['checkins-por-horario', 'Check-ins por horário'],
      ['mapa-de-calor', 'Mapa de calor'],
      ['ausencias', 'Ausências'],
      ['uso-da-catraca', 'Uso da catraca'],
    ]),
    grupo('Professores e aulas', [
      ['aulas-por-professor', 'Aulas por professor'],
      ['ocupacao-por-aula', 'Ocupação por aula'],
      ['lista-de-espera', 'Lista de espera'],
      ['avaliacoes', 'Avaliações'],
    ]),
    grupo('Vendas', [
      ['funil-de-leads', 'Funil de leads'],
      ['aulas-experimentais', 'Aulas experimentais'],
      ['vendas-da-loja', 'Vendas da loja'],
      ['receita-por-origem', 'Receita por origem'],
    ]),
  ],
};

const LINHAS: readonly [string, number, number, number, number][] = [
  ['Jun', 44_000, 1_600, 2_600, 39_800],
  ['Jul', 46_500, 1_700, 3_600, 41_200],
  ['Ago', 48_200, 1_750, 3_350, 43_100],
  ['Set', 50_100, 1_820, 3_380, 44_900],
  ['Out', 51_800, 1_900, 3_800, 46_100],
  ['Nov', 54_900, 1_980, 4_600, 48_320],
];

const valores = (
  periodo: string,
  bruta: number,
  taxas: number,
  despesas: number,
  liquida: number,
): Record<string, string | number> => ({
  periodo,
  bruta: bruta * 100,
  taxas: taxas * 100,
  despesas: despesas * 100,
  liquida: liquida * 100,
});

const tabela: Schemas['TabelaDoRelatorioDto'] = {
  chave: 'financeiro-por-mes',
  titulo: 'Relatório financeiro por mês',
  subtitulo: 'Clique em Detalhar para ver cada lançamento.',
  colunas: [
    { chave: 'periodo', rotulo: 'Mês', tipo: 'texto' },
    { chave: 'bruta', rotulo: 'Bruta (R$)', tipo: 'reais' },
    { chave: 'taxas', rotulo: 'Taxas (R$)', tipo: 'reais' },
    { chave: 'despesas', rotulo: 'Despesas (R$)', tipo: 'reais' },
    { chave: 'liquida', rotulo: 'Líquida (R$)', tipo: 'reais' },
  ],
  linhas: LINHAS.map((linha, i) => ({
    id: `2026-${String(i + 6).padStart(2, '0')}`,
    celulas: valores(...linha) as never,
    detalhe: { de: `2026-${String(i + 6).padStart(2, '0')}-01`, ate: '2026-11-30' },
  })),
  total: valores('Total', 295_500, 10_750, 21_330, 263_420) as never,
  aviso: null,
};

/** A gerente da referência também salva relatórios. */
const sessao: readonly RespostaDeApi[] = SESSAO_DA_GERENTE.map((resposta) => {
  if (resposta.caminho !== '/me') {
    return resposta;
  }
  const perfil = resposta.corpo as Schemas['PerfilDto'];
  return {
    ...resposta,
    corpo: { ...perfil, permissoes: [...perfil.permissoes, 'relatorios:criar'] },
  };
});

const fixture: FixtureDeTela = {
  respostas: [
    ...sessao,
    { caminho: '/relatorios/opcoes', corpo: opcoes },
    { caminho: '/relatorios/salvos', corpo: [] },
    ...BLOCOS.map((item) => ({
      caminho: new RegExp(`^/relatorios/blocos/${item.chave}\\?`),
      corpo: item,
    })),
    { caminho: /^\/relatorios\/tabelas\/financeiro-por-mes\?/, corpo: tabela },
  ],
};

export default fixture;
