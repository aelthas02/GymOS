-- Link de demonstração no painel (D5): o Gerente das academias que já existem ganha as permissões. O
-- dono da tabela só passa pela RLS sem o FORCE, que volta no fim (o arquivo roda numa transação só).
ALTER TABLE "tipo_de_acesso" NO FORCE ROW LEVEL SECURITY;

UPDATE "tipo_de_acesso"
   SET "permissoes" = "permissoes" || ARRAY['configuracoes.demo:ver', 'configuracoes.demo:editar']
 WHERE "chave" = 'gerente'
   AND NOT ('configuracoes.demo:ver' = ANY ("permissoes"));

ALTER TABLE "tipo_de_acesso" FORCE ROW LEVEL SECURITY;
