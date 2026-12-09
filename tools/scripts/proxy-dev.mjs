// Proxy do dev server dos dois apps (`/api` → API local). Só vale no `nx serve`.
// O tenant vem do subdomínio do Host (ADR-004), que o proxy preserva: ritmo.localhost abre a Ritmo.
// No `localhost` puro não há subdomínio: vale o login único (a API acha a academia pelo e-mail ou
// CPF e, depois de entrar, os apps mandam o cabeçalho x-gymos-academia), como no domínio da demo.
export default {
  '/api': {
    target: `http://localhost:${process.env['API_PORT'] || 3000}`,
    secure: false,
  },
};
