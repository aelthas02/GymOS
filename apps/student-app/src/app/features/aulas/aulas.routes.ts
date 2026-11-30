import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Aulas',
    loadComponent: () => import('./pages/aulas.page').then((m) => m.AulasPage),
  },
] satisfies Routes;
