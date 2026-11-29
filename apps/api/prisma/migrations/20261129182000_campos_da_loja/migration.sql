-- Campos do domínio loja (T29), gerados por prisma migrate diff. Inclui a origem da cobrança, para o
-- webhook confirmar o PIX da loja com a origem certa (as cobranças antigas são de mensalidade).
-- AlterTable
ALTER TABLE "categoria_da_loja" ADD COLUMN     "ativa" BOOLEAN NOT NULL,
ADD COLUMN     "cor" TEXT NOT NULL,
ADD COLUMN     "nome" TEXT NOT NULL,
ADD COLUMN     "posicao" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "cobranca" ADD COLUMN     "origem" TEXT NOT NULL DEFAULT 'mensalidade';

-- AlterTable
ALTER TABLE "configuracao_da_loja" ADD COLUMN     "regras" JSONB,
ADD COLUMN     "ultimo_numero" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "movimento_de_estoque" ADD COLUMN     "estoque_depois" INTEGER NOT NULL,
ADD COLUMN     "ocorrido_em" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "pedido_id" UUID,
ADD COLUMN     "produto_id" UUID NOT NULL,
ADD COLUMN     "quantidade" INTEGER NOT NULL,
ADD COLUMN     "tipo" TEXT NOT NULL,
ADD COLUMN     "usuario_id" UUID;

-- AlterTable
ALTER TABLE "pedido_da_loja" ADD COLUMN     "aluno_id" UUID,
ADD COLUMN     "cancelado_em" TIMESTAMPTZ(3),
ADD COLUMN     "cobranca_id" UUID,
ADD COLUMN     "desconto" TEXT,
ADD COLUMN     "desconto_centavos" INTEGER NOT NULL,
ADD COLUMN     "entrega" TEXT NOT NULL,
ADD COLUMN     "entregue_em" TIMESTAMPTZ(3),
ADD COLUMN     "forma" TEXT NOT NULL,
ADD COLUMN     "itens" JSONB NOT NULL,
ADD COLUMN     "motivo_do_cancelamento" TEXT,
ADD COLUMN     "numero" INTEGER NOT NULL,
ADD COLUMN     "pagamento_id" UUID,
ADD COLUMN     "pago_em" TIMESTAMPTZ(3),
ADD COLUMN     "reserva_ativa" BOOLEAN NOT NULL,
ADD COLUMN     "reserva_expira_em" TIMESTAMPTZ(3),
ADD COLUMN     "retirar_ate" TIMESTAMPTZ(3),
ADD COLUMN     "situacao" TEXT NOT NULL,
ADD COLUMN     "subtotal_centavos" INTEGER NOT NULL,
ADD COLUMN     "total_centavos" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "produto_da_loja" ADD COLUMN     "aparece_no_app" BOOLEAN NOT NULL,
ADD COLUMN     "ativo" BOOLEAN NOT NULL,
ADD COLUMN     "avisar_estoque_baixo" BOOLEAN NOT NULL,
ADD COLUMN     "categoria_id" UUID NOT NULL,
ADD COLUMN     "custo_centavos" INTEGER NOT NULL,
ADD COLUMN     "descricao" TEXT NOT NULL,
ADD COLUMN     "estoque" INTEGER NOT NULL,
ADD COLUMN     "estoque_minimo" INTEGER NOT NULL,
ADD COLUMN     "foto_chave" TEXT,
ADD COLUMN     "nome" TEXT NOT NULL,
ADD COLUMN     "preco_centavos" INTEGER NOT NULL,
ADD COLUMN     "reservado" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sku" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "categoria_da_loja_tenant_id_nome_key" ON "categoria_da_loja"("tenant_id", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "configuracao_da_loja_tenant_id_key" ON "configuracao_da_loja"("tenant_id");

-- CreateIndex
CREATE INDEX "movimento_de_estoque_tenant_id_produto_id_ocorrido_em_idx" ON "movimento_de_estoque"("tenant_id", "produto_id", "ocorrido_em");

-- CreateIndex
CREATE INDEX "pedido_da_loja_tenant_id_aluno_id_idx" ON "pedido_da_loja"("tenant_id", "aluno_id");

-- CreateIndex
CREATE INDEX "pedido_da_loja_tenant_id_situacao_idx" ON "pedido_da_loja"("tenant_id", "situacao");

-- CreateIndex
CREATE INDEX "pedido_da_loja_tenant_id_criado_em_idx" ON "pedido_da_loja"("tenant_id", "criado_em");

-- CreateIndex
CREATE INDEX "pedido_da_loja_tenant_id_pago_em_idx" ON "pedido_da_loja"("tenant_id", "pago_em");

-- CreateIndex
CREATE UNIQUE INDEX "pedido_da_loja_tenant_id_numero_key" ON "pedido_da_loja"("tenant_id", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "pedido_da_loja_tenant_id_cobranca_id_key" ON "pedido_da_loja"("tenant_id", "cobranca_id");

-- CreateIndex
CREATE UNIQUE INDEX "pedido_da_loja_tenant_id_pagamento_id_key" ON "pedido_da_loja"("tenant_id", "pagamento_id");

-- CreateIndex
CREATE INDEX "produto_da_loja_tenant_id_categoria_id_idx" ON "produto_da_loja"("tenant_id", "categoria_id");

-- CreateIndex
CREATE UNIQUE INDEX "produto_da_loja_tenant_id_sku_key" ON "produto_da_loja"("tenant_id", "sku");

