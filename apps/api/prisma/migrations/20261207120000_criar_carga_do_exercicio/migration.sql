-- CreateTable
CREATE TABLE "carga_do_exercicio" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aluno_id" UUID NOT NULL,
    "exercicio" TEXT NOT NULL,
    "dia" DATE NOT NULL,
    "carga_kg" DOUBLE PRECISION NOT NULL,
    "registrado_em" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "carga_do_exercicio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "carga_do_exercicio_tenant_id_idx" ON "carga_do_exercicio"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "carga_do_exercicio_tenant_id_aluno_id_exercicio_dia_key" ON "carga_do_exercicio"("tenant_id", "aluno_id", "exercicio", "dia");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "carga_do_exercicio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "carga_do_exercicio" FORCE ROW LEVEL SECURITY;
CREATE POLICY "carga_do_exercicio_isolamento_por_tenant" ON "carga_do_exercicio"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "carga_do_exercicio" TO gymos_app;
