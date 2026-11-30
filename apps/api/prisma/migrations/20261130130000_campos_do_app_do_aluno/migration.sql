-- AlterTable
ALTER TABLE "execucao_de_treino" ADD COLUMN     "chave" UUID,
ADD COLUMN     "treino" TEXT,
ALTER COLUMN "esforco" DROP NOT NULL;

-- AlterTable
ALTER TABLE "solicitacao_de_exclusao" ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "solicitada_em" TIMESTAMPTZ(3) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "execucao_de_treino_tenant_id_aluno_id_chave_key" ON "execucao_de_treino"("tenant_id", "aluno_id", "chave");

-- CreateIndex
CREATE UNIQUE INDEX "solicitacao_de_exclusao_tenant_id_aluno_id_key" ON "solicitacao_de_exclusao"("tenant_id", "aluno_id");

