import { RepositorioDeTenants } from '../modules/platform/application/portas';
import { ContextoDoTenant } from '../modules/platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../modules/platform/infra/contexto/executor-de-tenant';
import type { ModuloDeSeed } from './modulo-de-seed';

export type { ModuloDeSeed };

export const ACADEMIA_RITMO = {
  slug: 'ritmo',
  nome: 'Academia Ritmo',
  corDestaque: '#22C98A',
  unidade: 'Unidade Centro',
} as const;

/**
 * Tenant Ritmo e a Unidade Centro das telas, já configurada (o login vai para o Início, não para os
 * Primeiros passos). Idempotente: rodar de novo não duplica.
 */
export const seedDaPlataforma: ModuloDeSeed = {
  nome: 'plataforma',
  dependeDe: [],
  async executar(app) {
    const tenants = app.get(RepositorioDeTenants);
    const existente = await tenants.porSlug(ACADEMIA_RITMO.slug);
    const { id } =
      existente ??
      (
        await tenants.criarComUnidade({
          slug: ACADEMIA_RITMO.slug,
          nome: ACADEMIA_RITMO.nome,
          corDestaque: ACADEMIA_RITMO.corDestaque,
          nomeDaUnidade: ACADEMIA_RITMO.unidade,
        })
      ).tenant;
    const contexto = app.get(ContextoDoTenant);
    await app.get(ExecutorDeTenant).runAsTenant(id, async () => {
      await tenants.marcarConfigurada();
      const unidades = contexto.cliente().unidade;
      if (!(await unidades.findFirst({ where: { nome: ACADEMIA_RITMO.unidade } }))) {
        await unidades.create({ data: { tenantId: id, nome: ACADEMIA_RITMO.unidade } });
      }
    });
  },
};
