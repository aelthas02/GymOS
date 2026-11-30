-- CreateTable
CREATE TABLE "pacote_de_personal" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pacote_de_personal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pacote_de_personal_tenant_id_idx" ON "pacote_de_personal"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "pacote_de_personal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pacote_de_personal" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pacote_de_personal_isolamento_por_tenant" ON "pacote_de_personal"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "pacote_de_personal" TO gymos_app;
