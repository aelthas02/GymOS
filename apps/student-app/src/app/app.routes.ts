import type { Route } from '@angular/router';
import { authGuard, featureFlagGuard } from './core/sessao/guards';

/**
 * Raiz do app do aluno. Cada aba e página interna é uma rota lazy que carrega
 * `features/<feature>/<feature>.routes.ts`; o dono da tela só mexe nesse arquivo. Aulas, Loja e
 * Saúde são módulos que a academia pode não ter.
 */
export const appRoutes: Route[] = [
  {
    path: 'entrar',
    title: 'Entrar no app',
    loadComponent: () => import('./features/entrada/pages/entrar.page').then((m) => m.EntrarPage),
  },
  {
    // Login único: o e-mail ou CPF tem cadastro em 2+ academias.
    path: 'escolher-academia',
    title: 'Escolha a academia',
    data: { semReferencia: true },
    loadComponent: () =>
      import('./features/entrada/pages/escolher-academia.page').then((m) => m.EscolherAcademiaPage),
  },
  {
    // Link mágico da demonstração: `/app/demo?token=...` (D2).
    path: 'demo',
    title: 'Demonstração',
    data: { semReferencia: true },
    loadComponent: () => import('./features/entrada/pages/demo.page').then((m) => m.DemoPage),
  },
  {
    path: 'primeiro-acesso',
    title: 'Primeiro acesso',
    data: { semReferencia: true },
    loadComponent: () =>
      import('./features/entrada/pages/primeiro-acesso.page').then((m) => m.PrimeiroAcessoPage),
  },
  {
    path: 'esqueci-senha',
    title: 'Esqueci minha senha',
    data: { semReferencia: true },
    loadComponent: () =>
      import('./features/entrada/pages/esqueci-senha.page').then((m) => m.EsqueciSenhaPage),
  },
  {
    // O link do e-mail é `/redefinir-senha?token=...` (T12).
    path: 'redefinir-senha',
    title: 'Criar nova senha',
    data: { semReferencia: true },
    loadComponent: () =>
      import('./features/entrada/pages/redefinir-senha.page').then((m) => m.RedefinirSenhaPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./core/shell/shell.page').then((m) => m.ShellPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      { path: 'inicio', loadChildren: () => import('./features/inicio/inicio.routes') },
      {
        path: 'trocar-academia',
        title: 'Trocar de academia',
        data: { semReferencia: true },
        loadComponent: () =>
          import('./features/mais/pages/trocar-academia.page').then((m) => m.TrocarAcademiaPage),
      },
      {
        path: 'meus-dados',
        title: 'Meus dados',
        data: { semReferencia: true },
        loadComponent: () =>
          import('./features/mais/pages/meus-dados.page').then((m) => m.MeusDadosPage),
      },
      {
        path: 'ajuda',
        title: 'Ajuda',
        data: { semReferencia: true },
        loadComponent: () => import('./features/mais/pages/ajuda.page').then((m) => m.AjudaPage),
      },
      { path: 'treino', loadChildren: () => import('./features/treino/treino.routes') },
      {
        path: 'aulas',
        canActivate: [featureFlagGuard('aulas')],
        loadChildren: () => import('./features/aulas/aulas.routes'),
      },
      {
        path: 'loja',
        canActivate: [featureFlagGuard('loja')],
        loadChildren: () => import('./features/loja/loja.routes'),
      },
      { path: 'mais', loadChildren: () => import('./features/mais/mais.routes') },
      { path: 'avisos', loadChildren: () => import('./features/avisos/avisos.routes') },
      { path: 'plano', loadChildren: () => import('./features/plano/plano.routes') },
      {
        path: 'desempenho',
        loadChildren: () => import('./features/desempenho/desempenho.routes'),
      },
      {
        // Link do aviso "Seu acompanhamento": o PDF que o professor enviou.
        path: 'acompanhamento/:id',
        title: 'Seu acompanhamento',
        data: { semReferencia: true },
        loadComponent: () =>
          import('./features/desempenho/pages/pdf-do-acompanhamento.page').then(
            (m) => m.PdfDoAcompanhamentoPage,
          ),
      },
      {
        path: 'saude',
        canActivate: [featureFlagGuard('saude')],
        loadChildren: () => import('./features/saude/saude.routes'),
      },
      {
        path: 'personal',
        title: 'Personal trainer',
        canActivate: [featureFlagGuard('saude')],
        data: { semReferencia: true },
        loadComponent: () =>
          import('./features/saude/pages/personal.page').then((m) => m.PersonalPage),
      },
      { path: '**', redirectTo: 'inicio' },
    ],
  },
];
