-- Campos dos domínios leads e relatórios e do histórico de renovações (T22), gerados por prisma migrate diff.
-- AlterTable
ALTER TABLE "exportacao_de_relatorio" ADD COLUMN     "chave" TEXT,
ADD COLUMN     "concluida_em" TIMESTAMPTZ(3),
ADD COLUMN     "formato" TEXT NOT NULL,
ADD COLUMN     "nome_do_arquivo" TEXT NOT NULL,
ADD COLUMN     "pedido" JSONB NOT NULL,
ADD COLUMN     "situacao" TEXT NOT NULL,
ADD COLUMN     "usuario_id" UUID NOT NULL;

-- AlterTable
ALTER TABLE "lead" ADD COLUMN     "aluno_id" UUID,
ADD COLUMN     "convertido_em" TIMESTAMPTZ(3),
ADD COLUMN     "interesse" TEXT,
ADD COLUMN     "nome" TEXT NOT NULL,
ADD COLUMN     "origem" TEXT NOT NULL,
ADD COLUMN     "perdido_em" TIMESTAMPTZ(3),
ADD COLUMN     "respondido_em" TIMESTAMPTZ(3),
ADD COLUMN     "situacao" TEXT NOT NULL,
ADD COLUMN     "telefone" TEXT NOT NULL,
ADD COLUMN     "telefone_hash" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "relatorio_salvo" ADD COLUMN     "filtros" JSONB NOT NULL,
ADD COLUMN     "nome" TEXT NOT NULL,
ADD COLUMN     "usuario_id" UUID NOT NULL;

-- AlterTable
ALTER TABLE "renovacao_de_contrato" ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "contrato_id" UUID NOT NULL,
ADD COLUMN     "fim_anterior" DATE NOT NULL,
ADD COLUMN     "novo_fim" DATE NOT NULL,
ADD COLUMN     "renovado_em" DATE NOT NULL;

-- CreateIndex
CREATE INDEX "exportacao_de_relatorio_tenant_id_usuario_id_criado_em_idx" ON "exportacao_de_relatorio"("tenant_id", "usuario_id", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "exportacao_de_relatorio_tenant_id_id_key" ON "exportacao_de_relatorio"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "lead_tenant_id_situacao_criado_em_idx" ON "lead"("tenant_id", "situacao", "criado_em");

-- CreateIndex
CREATE INDEX "lead_tenant_id_telefone_hash_idx" ON "lead"("tenant_id", "telefone_hash");

-- CreateIndex
CREATE INDEX "lead_tenant_id_aluno_id_idx" ON "lead"("tenant_id", "aluno_id");

-- CreateIndex
CREATE UNIQUE INDEX "lead_tenant_id_id_key" ON "lead"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "relatorio_salvo_tenant_id_id_key" ON "relatorio_salvo"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "relatorio_salvo_tenant_id_usuario_id_nome_key" ON "relatorio_salvo"("tenant_id", "usuario_id", "nome");

-- CreateIndex
CREATE INDEX "renovacao_de_contrato_tenant_id_fim_anterior_idx" ON "renovacao_de_contrato"("tenant_id", "fim_anterior");

-- CreateIndex
CREATE UNIQUE INDEX "renovacao_de_contrato_tenant_id_contrato_id_fim_anterior_key" ON "renovacao_de_contrato"("tenant_id", "contrato_id", "fim_anterior");

