import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Configurações',
    loadComponent: () => import('./pages/configuracoes.page').then((m) => m.ConfiguracoesPage),
  },
] satisfies Routes;
