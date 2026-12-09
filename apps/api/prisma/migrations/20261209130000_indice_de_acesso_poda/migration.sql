-- Backfill do índice global de acesso (`gymos indexar-acessos`): apaga as linhas de sujeitos que não
-- existem mais no tenant do contexto (cadastro removido fora dos repositórios). Só no app.tenant_id.
CREATE FUNCTION gymos_indice_de_acesso_podar(p_publico TEXT, p_sujeitos UUID[])
RETURNS INTEGER
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_tenant UUID := NULLIF(current_setting('app.tenant_id', true), '')::uuid;
    v_apagadas INTEGER;
BEGIN
    IF v_tenant IS NULL THEN
        RAISE EXCEPTION 'app.tenant_id não definido' USING ERRCODE = '42501';
    END IF;
    DELETE FROM indice_de_acesso
    WHERE tenant_id = v_tenant AND publico = p_publico AND NOT (sujeito_id = ANY(p_sujeitos));
    GET DIAGNOSTICS v_apagadas = ROW_COUNT;
    RETURN v_apagadas;
END
$$;

REVOKE ALL ON FUNCTION gymos_indice_de_acesso_podar(TEXT, UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gymos_indice_de_acesso_podar(TEXT, UUID[]) TO gymos_app;
