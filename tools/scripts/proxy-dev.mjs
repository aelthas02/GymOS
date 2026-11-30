// Proxy do dev server dos dois apps (`/api` → API local). Só vale no `nx serve`.
// O tenant vem do subdomínio do Host (ADR-004), que o proxy preserva: em ritmo.localhost não há
// nada a fazer. No `localhost` puro não há subdomínio, então entra a academia do seed (a API só
// aceita o x-tenant fora de produção).
const SEM_SUBDOMINIO = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export default {
  '/api': {
    target: `http://localhost:${process.env['API_PORT'] || 3000}`,
    secure: false,
    configure(proxy) {
      proxy.on('proxyReq', (envio, pedido) => {
        if (!pedido.headers['x-tenant'] && SEM_SUBDOMINIO.test(pedido.headers.host ?? '')) {
          envio.setHeader('x-tenant', 'ritmo');
        }
      });
    },
  },
};
