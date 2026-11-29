-- CreateTable
CREATE TABLE "aula" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aula_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "aula_tenant_id_idx" ON "aula"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "aula" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "aula" FORCE ROW LEVEL SECURITY;
CREATE POLICY "aula_isolamento_por_tenant" ON "aula"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "aula" TO gymos_app;
