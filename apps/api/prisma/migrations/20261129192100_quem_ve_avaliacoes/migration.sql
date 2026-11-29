-- Quem pode ver as avaliações físicas (T30a): as academias que já existem ganham a permissão nos tipos
-- padrão que a tela mostra (Nutricionista, Professor e Gerente). O dono da tabela só passa pela RLS
-- sem o FORCE, que volta no fim (o arquivo roda numa transação só).
ALTER TABLE "tipo_de_acesso" NO FORCE ROW LEVEL SECURITY;

UPDATE "tipo_de_acesso"
   SET "permissoes" = array_append("permissoes", 'saude:avaliacoes:ver')
 WHERE "chave" IN ('gerente', 'professor', 'nutricionista')
   AND NOT ('saude:avaliacoes:ver' = ANY ("permissoes"));

ALTER TABLE "tipo_de_acesso" FORCE ROW LEVEL SECURITY;
