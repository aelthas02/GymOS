-- Cor livre na categoria da loja: os cinco nomes de antes viram o hex deles e a academia guarda as
-- cores que adicionar como opção.
UPDATE "categoria_da_loja" SET "cor" = CASE "cor"
    WHEN 'verde' THEN '#D7F5E8'
    WHEN 'azul' THEN '#E6F1FB'
    WHEN 'laranja' THEN '#FFE3CC'
    WHEN 'roxo' THEN '#EEEDFE'
    WHEN 'amarelo' THEN '#FFF3D6'
    ELSE "cor"
END;

-- AlterTable
ALTER TABLE "configuracao_da_loja" ADD COLUMN "cores_das_categorias" TEXT[] DEFAULT ARRAY[]::TEXT[];
