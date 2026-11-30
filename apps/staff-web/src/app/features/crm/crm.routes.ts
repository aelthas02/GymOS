import type { Routes } from '@angular/router';

/**
 * CRM e vendas: por ora só os leads (T22), numa tela simples sem referência visual. O funil e a tela
 * de CRM esperam o desenho.
 */
export default [
  {
    path: '',
    title: 'Leads',
    data: { semReferencia: true },
    loadComponent: () => import('./pages/leads.page').then((m) => m.LeadsPage),
  },
] satisfies Routes;
