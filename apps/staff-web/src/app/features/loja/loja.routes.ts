import type { Routes } from '@angular/router';

/** Módulo Loja (T29): chunk próprio, atrás da flag `loja` (guarda na rota raiz). */
export default [
  { path: '', pathMatch: 'full', redirectTo: 'produtos' },
  {
    path: 'produtos',
    title: 'Loja',
    loadComponent: () => import('./pages/produtos.page').then((m) => m.ProdutosPage),
  },
  {
    path: 'categorias',
    title: 'Categorias da loja',
    loadComponent: () => import('./pages/categorias.page').then((m) => m.CategoriasPage),
  },
  {
    path: 'pedidos',
    title: 'Pedidos e estoque',
    loadComponent: () => import('./pages/pedidos.page').then((m) => m.PedidosPage),
  },
  {
    path: 'configuracoes',
    title: 'Configurações da loja',
    loadComponent: () => import('./pages/regras.page').then((m) => m.RegrasDaLojaPage),
  },
] satisfies Routes;
