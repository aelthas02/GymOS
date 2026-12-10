-- CreateTable
CREATE TABLE "contatos_da_academia" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "telefone" TEXT,
    "whatsapp" TEXT,
    "email" TEXT,
    "endereco" TEXT,
    "horario" TEXT,
    "site" TEXT,
    "instagram" TEXT,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contatos_da_academia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "contatos_da_academia_tenant_id_key" ON "contatos_da_academia"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "contatos_da_academia" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contatos_da_academia" FORCE ROW LEVEL SECURITY;
CREATE POLICY "contatos_da_academia_isolamento_por_tenant" ON "contatos_da_academia"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "contatos_da_academia" TO gymos_app;
