-- Textos que o app do aluno mostra e a demonstração preenche.
ALTER TABLE "aula" ADD COLUMN     "descricao" TEXT;
ALTER TABLE "reserva_de_aula" ADD COLUMN     "posto" TEXT;
ALTER TABLE "consulta_de_nutricao" ADD COLUMN     "sala" TEXT;
ALTER TABLE "avaliacao_fisica" ADD COLUMN     "tipo" TEXT;

-- A academia de demonstração nasce com o id configurado em DEMO_TENANT_ID.
CREATE FUNCTION gymos_criar_tenant_com_id(p_id UUID, p_slug TEXT, p_nome TEXT, p_cor_destaque TEXT)
RETURNS UUID
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    INSERT INTO tenant (id, slug, nome, cor_destaque, plano)
    VALUES (p_id, p_slug, p_nome, p_cor_destaque, 'base')
    RETURNING id
$$;

REVOKE ALL ON FUNCTION gymos_criar_tenant_com_id(UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gymos_criar_tenant_com_id(UUID, TEXT, TEXT, TEXT) TO gymos_app;
