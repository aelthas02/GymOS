import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Meu plano',
    loadComponent: () => import('./pages/plano.page').then((m) => m.PlanoPage),
  },
] satisfies Routes;
