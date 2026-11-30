import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Avisos',
    loadComponent: () => import('./pages/avisos.page').then((m) => m.AvisosPage),
  },
] satisfies Routes;
