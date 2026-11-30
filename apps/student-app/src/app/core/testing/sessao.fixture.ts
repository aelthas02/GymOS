import type { Schemas } from '@gymos/api-contracts';
import type { RespostaDeApi } from '../../../../../e2e/src/fixture-de-tela';

/** O aluno das telas `Aluno*.html`. */
export const ID_DO_ALUNO = '7d0c1b6e-5b5f-4a3e-9d2a-0f4c1e2b3a45';

const tenant: Schemas['IdentidadeDoTenantDto'] = {
  nome: 'Academia Ritmo',
  corDestaque: '#22C98A',
  logotipoUrl: null,
};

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

const perfil: Schemas['PerfilDto'] = {
  tipo: 'aluno',
  id: ID_DO_ALUNO,
  nome: 'Pedro Almeida',
  email: 'pedro@email.com',
  tipoDeAcesso: null,
  permissoes: [],
  // As referências mostram as abas Aulas e Loja e os links de Saúde.
  modulos: ['aulas', 'loja', 'saude'],
};

/** O que toda tela logada do app pede ao abrir: identidade, sessão (pelo refresh) e perfil. */
export function respostasDaSessao(modulos = perfil.modulos): RespostaDeApi[] {
  return [
    { caminho: '/public/tenant', corpo: tenant },
    { caminho: '/public/tenant/manifest.webmanifest', corpo: manifesto },
    { caminho: '/auth/aluno/refresh', metodo: 'POST', corpo: { accessToken: 'token-de-teste' } },
    { caminho: '/me', corpo: { ...perfil, modulos } },
  ];
}
