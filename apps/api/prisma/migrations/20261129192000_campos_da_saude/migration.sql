-- AlterTable
ALTER TABLE "avaliacao_fisica" ADD COLUMN     "altura" TEXT NOT NULL,
ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "avaliador_id" UUID NOT NULL,
ADD COLUMN     "braco" TEXT,
ADD COLUMN     "cintura" TEXT,
ADD COLUMN     "data" DATE NOT NULL,
ADD COLUMN     "gordura" TEXT,
ADD COLUMN     "massa_magra" TEXT,
ADD COLUMN     "mostrar_no_app" BOOLEAN NOT NULL,
ADD COLUMN     "peso" TEXT NOT NULL,
ADD COLUMN     "quadril" TEXT,
ADD COLUMN     "registrada_por_id" UUID,
ADD COLUMN     "restricoes" TEXT;

-- AlterTable
ALTER TABLE "configuracao_da_saude" ADD COLUMN     "avaliacoes" JSONB;

-- CreateIndex
CREATE INDEX "avaliacao_fisica_tenant_id_aluno_id_data_idx" ON "avaliacao_fisica"("tenant_id", "aluno_id", "data");

-- CreateIndex
CREATE INDEX "avaliacao_fisica_tenant_id_data_idx" ON "avaliacao_fisica"("tenant_id", "data");

-- CreateIndex
CREATE INDEX "avaliacao_fisica_tenant_id_avaliador_id_idx" ON "avaliacao_fisica"("tenant_id", "avaliador_id");

-- CreateIndex
CREATE UNIQUE INDEX "configuracao_da_saude_tenant_id_key" ON "configuracao_da_saude"("tenant_id");

