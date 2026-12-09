import type { AppEnvironment } from '@gymos/shared-ambiente';

export const environment: AppEnvironment = {
  name: 'development',
  production: false,
  // DSN pública do projeto student-app no Sentry; vazia desliga o Sentry.
  sentryDsn: '',
  // TEMPORÁRIO: botão "Aluno em 2 academias" no login (docs/acesso-de-teste.md).
  acessoDeTeste: true,
};
