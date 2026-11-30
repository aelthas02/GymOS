-- CreateTable
CREATE TABLE "destinatario_de_envio" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "destinatario_de_envio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "destinatario_de_envio_tenant_id_idx" ON "destinatario_de_envio"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "destinatario_de_envio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "destinatario_de_envio" FORCE ROW LEVEL SECURITY;
CREATE POLICY "destinatario_de_envio_isolamento_por_tenant" ON "destinatario_de_envio"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "destinatario_de_envio" TO gymos_app;
