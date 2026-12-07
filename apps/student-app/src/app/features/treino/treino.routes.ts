import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Treino',
    loadComponent: () => import('./pages/treino.page').then((m) => m.TreinoPage),
  },
  {
    path: 'evolucao/:exercicio',
    title: 'Evolução do exercício',
    data: { semReferencia: true },
    loadComponent: () => import('./pages/evolucao.page').then((m) => m.EvolucaoPage),
  },
] satisfies Routes;
