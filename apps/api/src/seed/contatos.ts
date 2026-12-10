import { ContextoDoTenant } from '../modules/platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../modules/platform/infra/contexto/executor-de-tenant';
import { RepositorioDeTenants } from '../modules/platform/application/portas';
import type { ContatosDaAcademia } from '../modules/platform/domain/contatos';
import type { ModuloDeSeed } from './modulo-de-seed';

/** Contatos fictícios (E1) de cada academia de exemplo, pelo slug. */
const CONTATOS: Readonly<Record<string, ContatosDaAcademia>> = {
  ritmo: {
    telefone: '1133334444',
    whatsapp: '11999990001',
    email: 'contato@academiaritmo.com.br',
    endereco: 'Rua das Palmeiras, 120 - Vila Mariana, São Paulo - SP',
    horario: 'Seg a sex: 6h às 23h\nSábado: 8h às 18h\nDomingo e feriados: 8h às 13h',
    site: 'https://academiaritmo.com.br',
    instagram: 'academiaritmo',
  },
  forja: {
    telefone: '1132221100',
    whatsapp: '11988880002',
    email: 'ola@forjafitness.com.br',
    endereco: 'Av. Industrial, 455 - Santo André - SP',
    horario: 'Seg a sex: 5h30 às 22h30\nSábado: 9h às 15h',
    site: 'https://forjafitness.com.br',
    instagram: 'forjafitness',
  },
  demo: {
    telefone: '1130000000',
    whatsapp: '11990000000',
    email: 'recepcao@ritmo.demo.gymos.app',
    endereco: 'Rua Exemplo, 100 - Centro, São Paulo - SP',
    horario: 'Seg a sex: 6h às 22h\nSábado: 8h às 14h',
    site: 'https://gymos.app',
    instagram: 'gymos.demo',
  },
};

/**
 * Contatos da Ritmo, da Forja e da demo (tela Ajuda do app). Idempotente: academia que já tem
 * contatos fica como está. Grava pelo cliente do tenant, sem depender do módulo Nest de outro domínio.
 */
export const seedDosContatos: ModuloDeSeed = {
  nome: 'contatos',
  dependeDe: ['plataforma', 'forja', 'demo'],
  async executar(app) {
    const tenants = app.get(RepositorioDeTenants);
    const contexto = app.get(ContextoDoTenant);
    for (const [slug, contatos] of Object.entries(CONTATOS)) {
      const tenant = await tenants.porSlug(slug);
      if (!tenant) {
        continue;
      }
      await app.get(ExecutorDeTenant).runAsTenant(tenant.id, async () => {
        const tabela = contexto.cliente().contatosDaAcademia;
        if (!(await tabela.findFirst())) {
          await tabela.create({ data: { ...contatos, tenantId: tenant.id } });
        }
      });
    }
  },
};
