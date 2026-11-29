import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Avisos',
    data: { titulo: 'Avisos' },
    loadComponent: () =>
      import('../../core/paginas/em-construcao.page').then((m) => m.EmConstrucaoPage),
  },
] satisfies Routes;
