-- AlterTable
ALTER TABLE "configuracao_da_saude" ADD COLUMN     "nutricao" JSONB;

-- AlterTable
ALTER TABLE "consulta_de_nutricao" ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "cancelada_em" TIMESTAMPTZ(3),
ADD COLUMN     "cancelada_por" TEXT,
ADD COLUMN     "check_in_em" TIMESTAMPTZ(3),
ADD COLUMN     "falta_no_cancelamento" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "fim" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "inicio" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "origem" TEXT NOT NULL,
ADD COLUMN     "pagamento_id" UUID,
ADD COLUMN     "profissional_id" UUID NOT NULL,
ADD COLUMN     "situacao" TEXT NOT NULL,
ADD COLUMN     "tipo" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "pagamento" ADD COLUMN     "profissional_id" UUID;

-- AlterTable
ALTER TABLE "plano_alimentar" ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "enviado_em" TIMESTAMPTZ(3),
ADD COLUMN     "kcal" TEXT NOT NULL,
ADD COLUMN     "objetivo" TEXT NOT NULL,
ADD COLUMN     "orientacoes" TEXT,
ADD COLUMN     "profissional_id" UUID NOT NULL,
ADD COLUMN     "registrado_por_id" UUID,
ADD COLUMN     "situacao" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "consulta_de_nutricao_tenant_id_inicio_idx" ON "consulta_de_nutricao"("tenant_id", "inicio");

-- CreateIndex
CREATE INDEX "consulta_de_nutricao_tenant_id_aluno_id_inicio_idx" ON "consulta_de_nutricao"("tenant_id", "aluno_id", "inicio");

-- CreateIndex
CREATE INDEX "consulta_de_nutricao_tenant_id_profissional_id_inicio_idx" ON "consulta_de_nutricao"("tenant_id", "profissional_id", "inicio");

-- CreateIndex
CREATE INDEX "plano_alimentar_tenant_id_aluno_id_criado_em_idx" ON "plano_alimentar"("tenant_id", "aluno_id", "criado_em");

-- CreateIndex
CREATE INDEX "plano_alimentar_tenant_id_profissional_id_idx" ON "plano_alimentar"("tenant_id", "profissional_id");


