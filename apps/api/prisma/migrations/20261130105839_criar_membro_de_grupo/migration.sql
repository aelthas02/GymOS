-- CreateTable
CREATE TABLE "membro_de_grupo" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membro_de_grupo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "membro_de_grupo_tenant_id_idx" ON "membro_de_grupo"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "membro_de_grupo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "membro_de_grupo" FORCE ROW LEVEL SECURITY;
CREATE POLICY "membro_de_grupo_isolamento_por_tenant" ON "membro_de_grupo"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "membro_de_grupo" TO gymos_app;
