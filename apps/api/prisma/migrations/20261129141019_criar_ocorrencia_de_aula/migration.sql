-- CreateTable
CREATE TABLE "ocorrencia_de_aula" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ocorrencia_de_aula_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ocorrencia_de_aula_tenant_id_idx" ON "ocorrencia_de_aula"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "ocorrencia_de_aula" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ocorrencia_de_aula" FORCE ROW LEVEL SECURITY;
CREATE POLICY "ocorrencia_de_aula_isolamento_por_tenant" ON "ocorrencia_de_aula"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "ocorrencia_de_aula" TO gymos_app;
