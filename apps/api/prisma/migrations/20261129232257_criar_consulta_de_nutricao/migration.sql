-- CreateTable
CREATE TABLE "consulta_de_nutricao" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consulta_de_nutricao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "consulta_de_nutricao_tenant_id_idx" ON "consulta_de_nutricao"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "consulta_de_nutricao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consulta_de_nutricao" FORCE ROW LEVEL SECURITY;
CREATE POLICY "consulta_de_nutricao_isolamento_por_tenant" ON "consulta_de_nutricao"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "consulta_de_nutricao" TO gymos_app;
