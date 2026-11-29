import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Desempenho',
    data: { titulo: 'Desempenho' },
    loadComponent: () =>
      import('../../core/paginas/em-construcao.page').then((m) => m.EmConstrucaoPage),
  },
] satisfies Routes;
