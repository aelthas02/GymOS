import type { Schemas } from '@gymos/api-contracts';
import type { FixtureDeTela } from '../../../../../../e2e/src/fixture-de-tela';

/** Identidade que `AlunoLogin.html` mostra: "Academia Ritmo" com o destaque padrão. */
const tenant: Schemas['IdentidadeDoTenantDto'] = {
  nome: 'Academia Ritmo',
  corDestaque: '#22C98A',
  logotipoUrl: null,
};

/** O navegador (o WebKit, ao menos) pede o manifesto ao abrir a página. */
const manifesto: Schemas['ManifestoDoAppDto'] = {
  id: '/',
  name: 'Academia Ritmo',
  short_name: 'Ritmo',
  description: 'App do aluno da Academia Ritmo: treino, aulas e plano.',
  lang: 'pt-BR',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  theme_color: '#22C98A',
  background_color: '#F3F5F2',
  icons: [],
};

/** Campos preenchidos em `AlunoLogin.html` (o `value` dos dois inputs). */
export const credencialDoAlunoLogin = {
  identificador: 'pedro@email.com',
  senha: '••••••••',
} as const;

/**
 * Fixture de `/entrar` (ADR-019): a regressão visual roda com a API interceptada. Os acessos da tela
 * são a identidade e o manifesto da academia. Relógio padrão (19/11/2026 09:00).
 */
export default {
  respostas: [
    { caminho: '/public/tenant', corpo: tenant },
    { caminho: '/public/tenant/manifest.webmanifest', corpo: manifesto },
  ],
} satisfies FixtureDeTela;
