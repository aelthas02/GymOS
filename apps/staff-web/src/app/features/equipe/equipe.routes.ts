import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Equipe',
    loadComponent: () => import('./pages/equipe.page').then((m) => m.EquipePage),
  },
] satisfies Routes;
