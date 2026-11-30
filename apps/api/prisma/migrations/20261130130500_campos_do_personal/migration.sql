-- AlterTable
ALTER TABLE "cobranca" ADD COLUMN     "profissional_id" UUID;

-- AlterTable
ALTER TABLE "configuracao_da_saude" ADD COLUMN     "personal" JSONB;

-- AlterTable
ALTER TABLE "pacote_de_personal" ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "cobranca_id" UUID,
ADD COLUMN     "comprado_em" DATE NOT NULL,
ADD COLUMN     "pagamento_id" UUID,
ADD COLUMN     "professor_id" UUID NOT NULL,
ADD COLUMN     "restantes" INTEGER NOT NULL,
ADD COLUMN     "sessoes" INTEGER NOT NULL,
ADD COLUMN     "situacao" TEXT NOT NULL,
ADD COLUMN     "valor_centavos" INTEGER NOT NULL,
ADD COLUMN     "vence_em" DATE NOT NULL;

-- AlterTable
ALTER TABLE "sessao_de_personal" ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "cancelada_em" TIMESTAMPTZ(3),
ADD COLUMN     "cancelada_por" TEXT,
ADD COLUMN     "check_in_em" TIMESTAMPTZ(3),
ADD COLUMN     "consumida_no_cancelamento" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "fim" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "inicio" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "origem" TEXT NOT NULL,
ADD COLUMN     "pacote_id" UUID NOT NULL,
ADD COLUMN     "professor_id" UUID NOT NULL,
ADD COLUMN     "situacao" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "pacote_de_personal_tenant_id_aluno_id_vence_em_idx" ON "pacote_de_personal"("tenant_id", "aluno_id", "vence_em");

-- CreateIndex
CREATE INDEX "pacote_de_personal_tenant_id_vence_em_idx" ON "pacote_de_personal"("tenant_id", "vence_em");

-- CreateIndex
CREATE INDEX "pacote_de_personal_tenant_id_professor_id_idx" ON "pacote_de_personal"("tenant_id", "professor_id");

-- CreateIndex
CREATE INDEX "pacote_de_personal_tenant_id_cobranca_id_idx" ON "pacote_de_personal"("tenant_id", "cobranca_id");

-- CreateIndex
CREATE INDEX "pacote_de_personal_tenant_id_pagamento_id_idx" ON "pacote_de_personal"("tenant_id", "pagamento_id");

-- CreateIndex
CREATE INDEX "sessao_de_personal_tenant_id_inicio_idx" ON "sessao_de_personal"("tenant_id", "inicio");

-- CreateIndex
CREATE INDEX "sessao_de_personal_tenant_id_aluno_id_inicio_idx" ON "sessao_de_personal"("tenant_id", "aluno_id", "inicio");

-- CreateIndex
CREATE INDEX "sessao_de_personal_tenant_id_professor_id_inicio_idx" ON "sessao_de_personal"("tenant_id", "professor_id", "inicio");

