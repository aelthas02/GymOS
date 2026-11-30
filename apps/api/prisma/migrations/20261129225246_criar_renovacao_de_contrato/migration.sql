-- CreateTable
CREATE TABLE "renovacao_de_contrato" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "renovacao_de_contrato_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "renovacao_de_contrato_tenant_id_idx" ON "renovacao_de_contrato"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "renovacao_de_contrato" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "renovacao_de_contrato" FORCE ROW LEVEL SECURITY;
CREATE POLICY "renovacao_de_contrato_isolamento_por_tenant" ON "renovacao_de_contrato"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "renovacao_de_contrato" TO gymos_app;
