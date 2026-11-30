-- CreateTable
CREATE TABLE "exportacao_de_relatorio" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exportacao_de_relatorio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exportacao_de_relatorio_tenant_id_idx" ON "exportacao_de_relatorio"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "exportacao_de_relatorio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "exportacao_de_relatorio" FORCE ROW LEVEL SECURITY;
CREATE POLICY "exportacao_de_relatorio_isolamento_por_tenant" ON "exportacao_de_relatorio"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "exportacao_de_relatorio" TO gymos_app;
