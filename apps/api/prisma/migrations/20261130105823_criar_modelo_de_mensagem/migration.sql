-- CreateTable
CREATE TABLE "modelo_de_mensagem" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "modelo_de_mensagem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "modelo_de_mensagem_tenant_id_idx" ON "modelo_de_mensagem"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "modelo_de_mensagem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "modelo_de_mensagem" FORCE ROW LEVEL SECURITY;
CREATE POLICY "modelo_de_mensagem_isolamento_por_tenant" ON "modelo_de_mensagem"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "modelo_de_mensagem" TO gymos_app;
