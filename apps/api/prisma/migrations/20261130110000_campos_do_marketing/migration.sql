-- AlterTable
ALTER TABLE "configuracao_do_marketing" ADD COLUMN     "identidade" JSONB NOT NULL,
ADD COLUMN     "regras" JSONB NOT NULL;

-- AlterTable
ALTER TABLE "contato_do_marketing" ADD COLUMN     "canal" TEXT,
ADD COLUMN     "lead_id" UUID NOT NULL,
ADD COLUMN     "publicacao_id" UUID,
ADD COLUMN     "registrado_em" TIMESTAMPTZ(3) NOT NULL;

-- AlterTable
ALTER TABLE "destinatario_de_envio" ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "enviada_em" TIMESTAMPTZ(3),
ADD COLUMN     "envio_id" UUID NOT NULL,
ADD COLUMN     "mensagem_id" UUID,
ADD COLUMN     "motivo" TEXT,
ADD COLUMN     "situacao" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "envio_de_marketing" ADD COLUMN     "agendado_para" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "alvo" JSONB NOT NULL,
ADD COLUMN     "canal" TEXT NOT NULL,
ADD COLUMN     "concluido_em" TIMESTAMPTZ(3),
ADD COLUMN     "criado_por" UUID,
ADD COLUMN     "grupo_id" UUID,
ADD COLUMN     "modelo_id" UUID,
ADD COLUMN     "nome" TEXT NOT NULL,
ADD COLUMN     "origem" TEXT NOT NULL,
ADD COLUMN     "preparado_em" TIMESTAMPTZ(3),
ADD COLUMN     "sem_consentimento" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "situacao" TEXT NOT NULL,
ADD COLUMN     "texto" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "grupo_de_marketing" ADD COLUMN     "convidar_novos" BOOLEAN NOT NULL,
ADD COLUMN     "excluido_em" TIMESTAMPTZ(3),
ADD COLUMN     "nome" TEXT NOT NULL,
ADD COLUMN     "origem" TEXT NOT NULL,
ADD COLUMN     "origem_id" UUID,
ADD COLUMN     "sincronizado_em" TIMESTAMPTZ(3),
ADD COLUMN     "so_administradores" BOOLEAN NOT NULL,
ADD COLUMN     "tipo" TEXT NOT NULL,
ADD COLUMN     "ultima_mensagem_em" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "membro_de_grupo" ADD COLUMN     "adicionado_em" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "aluno_id" UUID NOT NULL,
ADD COLUMN     "grupo_id" UUID NOT NULL,
ADD COLUMN     "situacao" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "modelo_de_mensagem" ADD COLUMN     "nome" TEXT NOT NULL,
ADD COLUMN     "publico" JSONB NOT NULL,
ADD COLUMN     "texto" TEXT NOT NULL,
ADD COLUMN     "tipo" TEXT NOT NULL,
ADD COLUMN     "usos" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "publicacao_do_marketing" ADD COLUMN     "agendada_para" TIMESTAMPTZ(3),
ADD COLUMN     "aprovada_em" TIMESTAMPTZ(3),
ADD COLUMN     "aprovada_por" UUID,
ADD COLUMN     "arte_feed_chave" TEXT NOT NULL,
ADD COLUMN     "arte_stories_chave" TEXT NOT NULL,
ADD COLUMN     "canais" TEXT[],
ADD COLUMN     "criada_por" UUID,
ADD COLUMN     "entregas" JSONB NOT NULL,
ADD COLUMN     "enviada_para_aprovacao_em" TIMESTAMPTZ(3),
ADD COLUMN     "imagem_chave" TEXT,
ADD COLUMN     "legenda" TEXT NOT NULL,
ADD COLUMN     "legendas" JSONB NOT NULL,
ADD COLUMN     "modelo_de_arte" TEXT NOT NULL,
ADD COLUMN     "publicada_em" TIMESTAMPTZ(3),
ADD COLUMN     "situacao" TEXT NOT NULL,
ADD COLUMN     "texto" TEXT NOT NULL,
ADD COLUMN     "titulo" TEXT NOT NULL,
ADD COLUMN     "usar_identidade" BOOLEAN NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "configuracao_do_marketing_tenant_id_key" ON "configuracao_do_marketing"("tenant_id");

-- CreateIndex
CREATE INDEX "contato_do_marketing_tenant_id_publicacao_id_idx" ON "contato_do_marketing"("tenant_id", "publicacao_id");

-- CreateIndex
CREATE UNIQUE INDEX "contato_do_marketing_tenant_id_lead_id_key" ON "contato_do_marketing"("tenant_id", "lead_id");

-- CreateIndex
CREATE INDEX "destinatario_de_envio_tenant_id_aluno_id_enviada_em_idx" ON "destinatario_de_envio"("tenant_id", "aluno_id", "enviada_em");

-- CreateIndex
CREATE INDEX "destinatario_de_envio_tenant_id_enviada_em_idx" ON "destinatario_de_envio"("tenant_id", "enviada_em");

-- CreateIndex
CREATE UNIQUE INDEX "destinatario_de_envio_tenant_id_envio_id_aluno_id_key" ON "destinatario_de_envio"("tenant_id", "envio_id", "aluno_id");

-- CreateIndex
CREATE INDEX "envio_de_marketing_tenant_id_situacao_agendado_para_idx" ON "envio_de_marketing"("tenant_id", "situacao", "agendado_para");

-- CreateIndex
CREATE INDEX "membro_de_grupo_tenant_id_aluno_id_idx" ON "membro_de_grupo"("tenant_id", "aluno_id");

-- CreateIndex
CREATE UNIQUE INDEX "membro_de_grupo_tenant_id_grupo_id_aluno_id_key" ON "membro_de_grupo"("tenant_id", "grupo_id", "aluno_id");

-- CreateIndex
CREATE UNIQUE INDEX "modelo_de_mensagem_tenant_id_nome_key" ON "modelo_de_mensagem"("tenant_id", "nome");

-- CreateIndex
CREATE INDEX "publicacao_do_marketing_tenant_id_situacao_agendada_para_idx" ON "publicacao_do_marketing"("tenant_id", "situacao", "agendada_para");

-- CreateIndex
CREATE INDEX "publicacao_do_marketing_tenant_id_publicada_em_idx" ON "publicacao_do_marketing"("tenant_id", "publicada_em");

