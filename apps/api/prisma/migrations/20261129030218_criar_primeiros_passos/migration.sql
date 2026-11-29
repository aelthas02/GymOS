-- CreateTable
CREATE TABLE "primeiros_passos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "primeiros_passos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "primeiros_passos_tenant_id_idx" ON "primeiros_passos"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "primeiros_passos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "primeiros_passos" FORCE ROW LEVEL SECURITY;
CREATE POLICY "primeiros_passos_isolamento_por_tenant" ON "primeiros_passos"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "primeiros_passos" TO gymos_app;
