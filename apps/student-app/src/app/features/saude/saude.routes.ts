import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Saúde',
    loadComponent: () => import('./pages/saude.page').then((m) => m.SaudePage),
  },
] satisfies Routes;
