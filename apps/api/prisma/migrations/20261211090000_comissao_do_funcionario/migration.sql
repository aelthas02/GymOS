-- Regra mínima de comissão (E7): pontos-base sobre a receita atribuída ao funcionário no
-- Financeiro (aulas rateadas, personal e nutrição). 0 = sem comissão.
ALTER TABLE "funcionario" ADD COLUMN "comissao_pontos_base" INTEGER NOT NULL DEFAULT 0;
