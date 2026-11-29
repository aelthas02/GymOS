import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Início',
    loadComponent: () => import('./pages/inicio.page').then((m) => m.InicioPage),
  },
] satisfies Routes;
