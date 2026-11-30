-- CreateTable
CREATE TABLE "publicacao_do_marketing" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "publicacao_do_marketing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "publicacao_do_marketing_tenant_id_idx" ON "publicacao_do_marketing"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "publicacao_do_marketing" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "publicacao_do_marketing" FORCE ROW LEVEL SECURITY;
CREATE POLICY "publicacao_do_marketing_isolamento_por_tenant" ON "publicacao_do_marketing"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "publicacao_do_marketing" TO gymos_app;
