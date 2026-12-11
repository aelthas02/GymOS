import { inject } from '@angular/core';
import { Router, type Routes } from '@angular/router';

const visao = (
  path: string,
  titulo: string,
  visao: string,
  subtitulo: string,
  semReferencia = false,
): Routes[number] => ({
  path,
  title: titulo,
  data: { visao, subtitulo, ...(semReferencia ? { semReferencia: true } : {}) },
  loadComponent: () => import('./pages/visao-financeira.page').then((m) => m.VisaoFinanceiraPage),
});

/**
 * URL antiga (antes dos grupos) → URL nova. O `redirectTo` em texto descartaria a query string
 * (`?alunoId=` do Emitir nota, `?periodo=`), por isso a árvore é montada com ela e o fragmento.
 */
const redirect = (path: string, destino: string): Routes[number] => ({
  path,
  pathMatch: 'full',
  redirectTo: ({ queryParams, fragment }) =>
    inject(Router).createUrlTree(['/financeiro', ...destino.split('/')], {
      queryParams,
      fragment: fragment ?? undefined,
    }),
});

/**
 * Rotas do Financeiro em quatro grupos: Receber, Pagar, Caixa e Análises (`GRUPOS_DO_FINANCEIRO`).
 * As URLs de antes dos grupos continuam valendo como redirect, para não quebrar links salvos.
 */
export default [
  redirect('', 'caixa'),

  // Receber: o que os alunos pagam, por aluno e por plano, e as notas fiscais.
  redirect('receber', 'receber/alunos'),
  visao(
    'receber/alunos',
    'Financeiro · Alunos',
    'alunos',
    'Quanto cada aluno paga e quem está em atraso.',
  ),
  // Sem tela no protótipo: o layout de FinAlunos.html (rota com `semReferencia`).
  visao('receber/planos', 'Financeiro · Planos', 'planos', 'Receita e alunos de cada plano.', true),
  {
    path: 'receber/notas-fiscais',
    title: 'Notas fiscais',
    loadComponent: () => import('./pages/notas-fiscais.page').then((m) => m.NotasFiscaisPage),
  },
  {
    path: 'receber/notas-fiscais/emitir',
    title: 'Emitir nota fiscal',
    loadComponent: () => import('./pages/emitir-nota.page').then((m) => m.EmitirNotaPage),
  },

  // Pagar: despesas lançadas e o custo da equipe.
  redirect('pagar', 'pagar/despesas'),
  {
    path: 'pagar/despesas',
    title: 'Financeiro · Despesas',
    data: { semReferencia: true },
    loadComponent: () => import('./pages/despesas.page').then((m) => m.DespesasPage),
  },
  visao(
    'pagar/funcionarios',
    'Financeiro · Funcionários',
    'funcionarios',
    'Custo da equipe e receita gerada por funcionário.',
  ),

  // Caixa: o saldo do período e por onde o dinheiro entra.
  {
    path: 'caixa',
    pathMatch: 'full',
    title: 'Financeiro',
    loadComponent: () => import('./pages/financeiro-geral.page').then((m) => m.FinanceiroGeralPage),
  },
  visao(
    'caixa/formas-de-pagamento',
    'Financeiro · Forma de pagamento',
    'formas-de-pagamento',
    'Receita, taxas e pagamentos de cada forma de pagamento.',
    true,
  ),

  // Análises: os números recortados por setor e por aula.
  redirect('analises', 'analises/setores'),
  visao(
    'analises/setores',
    'Financeiro · Setores',
    'setores',
    'Receita e despesas separadas por setor da academia.',
  ),
  visao(
    'analises/aulas',
    'Financeiro · Aulas',
    'aulas',
    'Receita e ocupação das aulas coletivas e lutas.',
  ),

  // URLs antigas.
  redirect('alunos', 'receber/alunos'),
  redirect('planos', 'receber/planos'),
  redirect('notas-fiscais', 'receber/notas-fiscais'),
  redirect('notas-fiscais/emitir', 'receber/notas-fiscais/emitir'),
  redirect('funcionarios', 'pagar/funcionarios'),
  redirect('formas-de-pagamento', 'caixa/formas-de-pagamento'),
  redirect('setores', 'analises/setores'),
  redirect('aulas', 'analises/aulas'),
] satisfies Routes;
