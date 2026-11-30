-- CreateTable
CREATE TABLE "relatorio_salvo" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "relatorio_salvo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "relatorio_salvo_tenant_id_idx" ON "relatorio_salvo"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "relatorio_salvo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "relatorio_salvo" FORCE ROW LEVEL SECURITY;
CREATE POLICY "relatorio_salvo_isolamento_por_tenant" ON "relatorio_salvo"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "relatorio_salvo" TO gymos_app;
