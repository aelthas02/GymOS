-- CreateTable
CREATE TABLE "configuracao_da_loja" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuracao_da_loja_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "configuracao_da_loja_tenant_id_idx" ON "configuracao_da_loja"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "configuracao_da_loja" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "configuracao_da_loja" FORCE ROW LEVEL SECURITY;
CREATE POLICY "configuracao_da_loja_isolamento_por_tenant" ON "configuracao_da_loja"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "configuracao_da_loja" TO gymos_app;
