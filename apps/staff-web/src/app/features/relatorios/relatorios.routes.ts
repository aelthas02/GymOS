import type { Routes } from '@angular/router';

/** Relatórios (T22). */
export default [
  {
    path: '',
    title: 'Relatórios',
    loadComponent: () => import('./pages/relatorios.page').then((m) => m.RelatoriosPage),
  },
] satisfies Routes;
