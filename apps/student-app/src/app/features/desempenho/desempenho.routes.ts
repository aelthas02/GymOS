import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Desempenho',
    loadComponent: () => import('./pages/desempenho.page').then((m) => m.DesempenhoPage),
  },
] satisfies Routes;
