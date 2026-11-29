import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Mais',
    loadComponent: () => import('./pages/mais.page').then((m) => m.MaisPage),
  },
] satisfies Routes;
