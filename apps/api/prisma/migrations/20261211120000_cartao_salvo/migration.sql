-- Cartões salvos do aluno (E5): só o token do provedor, a bandeira, o final e a validade.
-- CreateTable
CREATE TABLE "cartao_salvo" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aluno_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "bandeira" TEXT NOT NULL,
    "final" TEXT NOT NULL,
    "validade_mes" INTEGER NOT NULL,
    "validade_ano" INTEGER NOT NULL,

    CONSTRAINT "cartao_salvo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cartao_salvo_tenant_id_idx" ON "cartao_salvo"("tenant_id");

-- CreateIndex
CREATE INDEX "cartao_salvo_tenant_id_aluno_id_idx" ON "cartao_salvo"("tenant_id", "aluno_id");

-- CreateIndex
CREATE UNIQUE INDEX "cartao_salvo_tenant_id_id_key" ON "cartao_salvo"("tenant_id", "id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "cartao_salvo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cartao_salvo" FORCE ROW LEVEL SECURITY;
CREATE POLICY "cartao_salvo_isolamento_por_tenant" ON "cartao_salvo"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "cartao_salvo" TO gymos_app;
