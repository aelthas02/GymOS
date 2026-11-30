-- CreateTable
CREATE TABLE "grupo_de_marketing" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grupo_de_marketing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "grupo_de_marketing_tenant_id_idx" ON "grupo_de_marketing"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "grupo_de_marketing" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "grupo_de_marketing" FORCE ROW LEVEL SECURITY;
CREATE POLICY "grupo_de_marketing_isolamento_por_tenant" ON "grupo_de_marketing"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "grupo_de_marketing" TO gymos_app;
