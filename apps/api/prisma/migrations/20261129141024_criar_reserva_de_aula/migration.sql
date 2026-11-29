-- CreateTable
CREATE TABLE "reserva_de_aula" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reserva_de_aula_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reserva_de_aula_tenant_id_idx" ON "reserva_de_aula"("tenant_id");

-- Convenção de tabela (ADR-003): RLS forçado, isolamento por app.tenant_id e DML do gymos_app.
ALTER TABLE "reserva_de_aula" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reserva_de_aula" FORCE ROW LEVEL SECURITY;
CREATE POLICY "reserva_de_aula_isolamento_por_tenant" ON "reserva_de_aula"
    USING ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK ("tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON "reserva_de_aula" TO gymos_app;
