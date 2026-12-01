import type { AppEnvironment } from '@gymos/shared-ambiente';

// Demonstração pública (deploy/demo): dados fictícios do seed.
export const environment: AppEnvironment = {
  name: 'demo',
  production: false,
  // DSN pública do projeto student-app no Sentry; vazia desliga o Sentry.
  sentryDsn: '',
  // TEMPORÁRIO: só para teste (docs/acesso-de-teste.md).
  acessoDeTeste: true,
};
