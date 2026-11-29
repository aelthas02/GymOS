-- CreateTable
CREATE TABLE "avaliacao_fisica" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avaliacao_fisica_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "avaliacao_fisica_tenant_id_idx" ON "avaliacao_fisica"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "avaliacao_fisica" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "avaliacao_fisica" FORCE ROW LEVEL SECURITY;
CREATE POLICY "avaliacao_fisica_isolamento_por_tenant" ON "avaliacao_fisica"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "avaliacao_fisica" TO gymos_app;
