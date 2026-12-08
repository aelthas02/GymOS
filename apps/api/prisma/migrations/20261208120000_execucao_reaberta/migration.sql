-- Treino concluído e depois desmarcado pelo aluno: as marcas que sobram não contam o dia.
ALTER TABLE "execucao_de_treino" ADD COLUMN "reaberta" BOOLEAN NOT NULL DEFAULT false;
