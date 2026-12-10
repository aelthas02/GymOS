import { Injectable } from '@nestjs/common';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { LimpezaDaDemo } from '../application/portas';

/**
 * O que o reset não apaga: a unidade (nasce com o tenant), os contatos da academia (configuração),
 * a chave da cifra, os links mágicos, a auditoria e as sessões abertas, para quem está testando
 * continuar dentro.
 */
const PRESERVADAS = [
  'unidade',
  'contatos_da_academia',
  'chave_do_tenant',
  'link_de_demonstracao',
  'atividade',
  'token_de_refresh',
];

@Injectable()
export class LimpezaDaDemoPrisma extends LimpezaDaDemo {
  constructor(private readonly contexto: ContextoDoTenant) {
    super();
  }

  /** Só as linhas do tenant do contexto: a RLS e o `WHERE tenant_id` valem juntos. */
  async apagar(tenantId: string): Promise<void> {
    const cliente = this.contexto.cliente();
    // Dois resets ao mesmo tempo semeariam em dobro: o segundo espera o primeiro terminar.
    await cliente.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('gymos:restaurar-demo'))`;
    // Quem referencia outra tabela (contrato, convite, usuário) é apagado antes. Só as tabelas do
    // tenant, com RLS: as globais (índice de acesso, chave global) ficam fora, o `gymos_app` não
    // pode apagá-las (42501) e a demo nem entra no índice.
    const tabelas = await cliente.$queryRaw<Array<{ nome: string }>>`
      SELECT c.relname::text AS nome
        FROM pg_class c
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id'
       WHERE c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace
         AND c.relrowsecurity
         AND has_table_privilege(c.oid, 'DELETE')
       ORDER BY EXISTS (
                  SELECT 1 FROM pg_constraint f
                   WHERE f.contype = 'f' AND f.conrelid = c.oid
                     AND f.confrelid <> 'public.tenant'::regclass
                ) DESC, c.relname`;
    for (const { nome } of tabelas) {
      if (!PRESERVADAS.includes(nome)) {
        // O nome vem do catálogo do Postgres, nunca da requisição.
        const sql = `DELETE FROM "${nome}" WHERE tenant_id = $1::uuid`;
        await cliente.$executeRawUnsafe(sql, tenantId);
      }
    }
  }
}
