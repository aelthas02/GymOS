-- CreateTable
CREATE TABLE "categoria_da_loja" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "categoria_da_loja_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "categoria_da_loja_tenant_id_idx" ON "categoria_da_loja"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "categoria_da_loja" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "categoria_da_loja" FORCE ROW LEVEL SECURITY;
CREATE POLICY "categoria_da_loja_isolamento_por_tenant" ON "categoria_da_loja"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "categoria_da_loja" TO gymos_app;
