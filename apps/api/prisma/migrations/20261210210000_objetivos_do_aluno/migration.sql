-- A "meta" livre do cadastro (ex.: "Hipertrofia") passa a ser os objetivos do aluno; a meta
-- mensurável continua na tabela do acompanhamento. Os valores existentes são mantidos.
ALTER TABLE "aluno" RENAME COLUMN "meta" TO "objetivos";
