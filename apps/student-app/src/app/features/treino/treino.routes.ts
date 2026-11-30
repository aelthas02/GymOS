import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Treino',
    loadComponent: () => import('./pages/treino.page').then((m) => m.TreinoPage),
  },
] satisfies Routes;
