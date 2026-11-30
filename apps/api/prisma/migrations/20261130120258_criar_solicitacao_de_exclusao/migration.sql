-- CreateTable
CREATE TABLE "solicitacao_de_exclusao" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "solicitacao_de_exclusao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "solicitacao_de_exclusao_tenant_id_idx" ON "solicitacao_de_exclusao"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "solicitacao_de_exclusao" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "solicitacao_de_exclusao" FORCE ROW LEVEL SECURITY;
CREATE POLICY "solicitacao_de_exclusao_isolamento_por_tenant" ON "solicitacao_de_exclusao"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "solicitacao_de_exclusao" TO gymos_app;
