import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Loja',
    data: { titulo: 'Loja' },
    loadComponent: () =>
      import('../../core/paginas/em-construcao.page').then((m) => m.EmConstrucaoPage),
  },
] satisfies Routes;
