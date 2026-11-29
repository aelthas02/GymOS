-- Campos do domínio aulas (T28), gerados por prisma migrate diff.
-- AlterTable
ALTER TABLE "aula" ADD COLUMN     "cor" TEXT NOT NULL,
ADD COLUMN     "dias" INTEGER[],
ADD COLUMN     "duracao_minutos" INTEGER NOT NULL,
ADD COLUMN     "excluida_em" TIMESTAMPTZ(3),
ADD COLUMN     "exigir_reserva" BOOLEAN NOT NULL,
ADD COLUMN     "horario" TEXT NOT NULL,
ADD COLUMN     "lista_de_espera" BOOLEAN NOT NULL,
ADD COLUMN     "modalidade" TEXT NOT NULL,
ADD COLUMN     "nome" TEXT NOT NULL,
ADD COLUMN     "notificar" BOOLEAN NOT NULL,
ADD COLUMN     "notificar_minutos_antes" INTEGER NOT NULL,
ADD COLUMN     "professor_id" UUID,
ADD COLUMN     "vagas" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "configuracao_de_aulas" ADD COLUMN     "regras" JSONB,
ADD COLUMN     "resumo_enviado_em" DATE;

-- AlterTable
ALTER TABLE "ocorrencia_de_aula" ADD COLUMN     "aula_id" UUID NOT NULL,
ADD COLUMN     "data" DATE NOT NULL,
ADD COLUMN     "inicio" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "presenca_fechada_em" TIMESTAMPTZ(3),
ADD COLUMN     "professor_substituto_id" UUID,
ADD COLUMN     "sem_professor" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "penalidade_de_aula" ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "ate" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "inicio" TIMESTAMPTZ(3) NOT NULL;

-- AlterTable
ALTER TABLE "reserva_de_aula" ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "cancelada_em" TIMESTAMPTZ(3),
ADD COLUMN     "confirmar_ate" TIMESTAMPTZ(3),
ADD COLUMN     "entrou_em" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "falta_em" TIMESTAMPTZ(3),
ADD COLUMN     "motivo_do_cancelamento" TEXT,
ADD COLUMN     "ocorrencia_id" UUID NOT NULL,
ADD COLUMN     "origem" TEXT NOT NULL,
ADD COLUMN     "penalidade_id" UUID,
ADD COLUMN     "presenca_em" TIMESTAMPTZ(3),
ADD COLUMN     "presenca_origem" TEXT,
ADD COLUMN     "professor_id" UUID,
ADD COLUMN     "situacao" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "aula_tenant_id_professor_id_idx" ON "aula"("tenant_id", "professor_id");

-- CreateIndex
CREATE UNIQUE INDEX "configuracao_de_aulas_tenant_id_key" ON "configuracao_de_aulas"("tenant_id");

-- CreateIndex
CREATE INDEX "ocorrencia_de_aula_tenant_id_data_idx" ON "ocorrencia_de_aula"("tenant_id", "data");

-- CreateIndex
CREATE INDEX "ocorrencia_de_aula_tenant_id_inicio_idx" ON "ocorrencia_de_aula"("tenant_id", "inicio");

-- CreateIndex
CREATE UNIQUE INDEX "ocorrencia_de_aula_tenant_id_aula_id_data_key" ON "ocorrencia_de_aula"("tenant_id", "aula_id", "data");

-- CreateIndex
CREATE INDEX "penalidade_de_aula_tenant_id_aluno_id_ate_idx" ON "penalidade_de_aula"("tenant_id", "aluno_id", "ate");

-- CreateIndex
CREATE INDEX "reserva_de_aula_tenant_id_ocorrencia_id_idx" ON "reserva_de_aula"("tenant_id", "ocorrencia_id");

-- CreateIndex
CREATE INDEX "reserva_de_aula_tenant_id_aluno_id_idx" ON "reserva_de_aula"("tenant_id", "aluno_id");

-- CreateIndex
CREATE INDEX "reserva_de_aula_tenant_id_situacao_confirmar_ate_idx" ON "reserva_de_aula"("tenant_id", "situacao", "confirmar_ate");

