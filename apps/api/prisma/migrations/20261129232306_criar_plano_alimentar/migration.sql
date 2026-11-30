-- CreateTable
CREATE TABLE "plano_alimentar" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plano_alimentar_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plano_alimentar_tenant_id_idx" ON "plano_alimentar"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "plano_alimentar" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "plano_alimentar" FORCE ROW LEVEL SECURITY;
CREATE POLICY "plano_alimentar_isolamento_por_tenant" ON "plano_alimentar"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "plano_alimentar" TO gymos_app;
