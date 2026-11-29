-- CreateTable
CREATE TABLE "movimento_de_estoque" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimento_de_estoque_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "movimento_de_estoque_tenant_id_idx" ON "movimento_de_estoque"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "movimento_de_estoque" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "movimento_de_estoque" FORCE ROW LEVEL SECURITY;
CREATE POLICY "movimento_de_estoque_isolamento_por_tenant" ON "movimento_de_estoque"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "movimento_de_estoque" TO gymos_app;
