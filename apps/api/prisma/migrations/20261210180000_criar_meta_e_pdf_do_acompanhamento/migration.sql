-- CreateTable
CREATE TABLE "meta_do_aluno" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aluno_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "exercicio" TEXT,
    "valor_inicial" DOUBLE PRECISION NOT NULL,
    "valor_alvo" DOUBLE PRECISION NOT NULL,
    "inicio" DATE NOT NULL,
    "prazo" DATE NOT NULL,
    "definida_por_id" UUID NOT NULL,
    "atualizada_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "meta_do_aluno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pdf_do_acompanhamento" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aluno_id" UUID NOT NULL,
    "gerado_por_id" UUID NOT NULL,
    "gerado_em" TIMESTAMPTZ(3) NOT NULL,
    "chave" TEXT NOT NULL,
    "nome_do_arquivo" TEXT NOT NULL,
    "passos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "enviado_em" TIMESTAMPTZ(3),

    CONSTRAINT "pdf_do_acompanhamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "meta_do_aluno_tenant_id_idx" ON "meta_do_aluno"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "meta_do_aluno_tenant_id_aluno_id_key" ON "meta_do_aluno"("tenant_id", "aluno_id");

-- CreateIndex
CREATE INDEX "pdf_do_acompanhamento_tenant_id_idx" ON "pdf_do_acompanhamento"("tenant_id");

-- CreateIndex
CREATE INDEX "pdf_do_acompanhamento_tenant_id_aluno_id_idx" ON "pdf_do_acompanhamento"("tenant_id", "aluno_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "meta_do_aluno" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "meta_do_aluno" FORCE ROW LEVEL SECURITY;
CREATE POLICY "meta_do_aluno_isolamento_por_tenant" ON "meta_do_aluno"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "meta_do_aluno" TO gymos_app;

ALTER TABLE "pdf_do_acompanhamento" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pdf_do_acompanhamento" FORCE ROW LEVEL SECURITY;
CREATE POLICY "pdf_do_acompanhamento_isolamento_por_tenant" ON "pdf_do_acompanhamento"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "pdf_do_acompanhamento" TO gymos_app;
