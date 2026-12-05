-- CreateTable
CREATE TABLE "link_de_demonstracao" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expira_em" TIMESTAMPTZ(3) NOT NULL,
    "revogado_em" TIMESTAMPTZ(3),
    "usos" INTEGER NOT NULL DEFAULT 0,
    "ultimo_uso_em" TIMESTAMPTZ(3),
    "criado_por" TEXT NOT NULL,

    CONSTRAINT "link_de_demonstracao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "link_de_demonstracao_tenant_id_idx" ON "link_de_demonstracao"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "link_de_demonstracao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "link_de_demonstracao" FORCE ROW LEVEL SECURITY;
CREATE POLICY "link_de_demonstracao_isolamento_por_tenant" ON "link_de_demonstracao"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "link_de_demonstracao" TO gymos_app;
