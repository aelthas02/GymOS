import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Loja',
    loadComponent: () => import('./pages/loja.page').then((m) => m.LojaPage),
  },
  {
    path: 'carrinho',
    title: 'Carrinho',
    data: { semReferencia: true },
    loadComponent: () => import('./pages/carrinho.page').then((m) => m.CarrinhoPage),
  },
  {
    path: 'pedidos',
    title: 'Meus pedidos',
    data: { semReferencia: true },
    loadComponent: () => import('./pages/pedidos.page').then((m) => m.PedidosPage),
  },
  {
    path: 'pedidos/:id',
    title: 'Pedido',
    data: { semReferencia: true },
    loadComponent: () => import('./pages/pedido.page').then((m) => m.PedidoPage),
  },
] satisfies Routes;
