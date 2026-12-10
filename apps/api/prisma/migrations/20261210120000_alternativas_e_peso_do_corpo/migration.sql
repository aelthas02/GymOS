-- Exercício alternativo (máquina ocupada) e carga com peso do corpo.
ALTER TABLE "exercicio_de_treino" ADD COLUMN "padrao" TEXT,
ADD COLUMN "alternativas" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "execucao_de_treino" ADD COLUMN "no_lugar_de" TEXT;

ALTER TABLE "carga_do_exercicio" ADD COLUMN "tipo" TEXT NOT NULL DEFAULT 'kg';
