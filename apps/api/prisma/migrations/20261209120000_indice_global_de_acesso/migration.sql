-- Login único sem subdomínio (multi-academia). Índice global de acesso fora do RLS: só hashes
-- (HMAC com a chave global de login, não a do tenant) → (tenant, público, sujeito, ativo). Como a
-- tabela tenant, o gymos_app não tem acesso direto: lê e escreve só pelas funções abaixo.

-- CreateTable
CREATE TABLE "chave_global" (
    "nome" TEXT NOT NULL,
    "envelope" TEXT NOT NULL,
    "id_da_chave_mestra" TEXT NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chave_global_pkey" PRIMARY KEY ("nome")
);

-- CreateTable
CREATE TABLE "indice_de_acesso" (
    "hash" TEXT NOT NULL,
    "tenant_id" UUID NOT NULL,
    "publico" TEXT NOT NULL,
    "sujeito_id" UUID NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "indice_de_acesso_pkey" PRIMARY KEY ("hash","tenant_id","publico","sujeito_id"),
    CONSTRAINT "indice_de_acesso_publico_check" CHECK ("publico" IN ('staff', 'aluno'))
);

-- CreateIndex
CREATE INDEX "indice_de_acesso_tenant_id_publico_sujeito_id_idx" ON "indice_de_acesso"("tenant_id", "publico", "sujeito_id");

-- AddForeignKey
ALTER TABLE "indice_de_acesso" ADD CONSTRAINT "indice_de_acesso_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

REVOKE ALL ON "chave_global" FROM PUBLIC;
REVOKE ALL ON "indice_de_acesso" FROM PUBLIC;

-- Chave global (envelopada pela chave mestra). Criar não sobrescreve: dois processos ao mesmo tempo
-- ficam com a primeira.
CREATE FUNCTION gymos_chave_global(p_nome TEXT)
RETURNS TABLE (envelope TEXT, id_da_chave_mestra TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT c.envelope, c.id_da_chave_mestra FROM chave_global c WHERE c.nome = p_nome
$$;

CREATE FUNCTION gymos_criar_chave_global(p_nome TEXT, p_envelope TEXT, p_id_da_chave_mestra TEXT)
RETURNS VOID
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    INSERT INTO chave_global (nome, envelope, id_da_chave_mestra)
    VALUES (p_nome, p_envelope, p_id_da_chave_mestra)
    ON CONFLICT (nome) DO NOTHING
$$;

-- Busca: só por hash (sem listar o índice), só linhas ativas, nunca da academia demo.
CREATE FUNCTION gymos_indice_de_acesso_buscar(p_hashes TEXT[], p_publico TEXT)
RETURNS TABLE (tenant_id UUID, sujeito_id UUID)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT DISTINCT i.tenant_id, i.sujeito_id
    FROM indice_de_acesso i JOIN tenant t ON t.id = i.tenant_id
    WHERE i.hash = ANY(p_hashes) AND i.publico = p_publico AND i.ativo AND t.slug <> 'demo'
    ORDER BY i.tenant_id, i.sujeito_id
    LIMIT 20
$$;

-- As outras academias da mesma pessoa: quem divide ao menos um hash com o sujeito informado.
CREATE FUNCTION gymos_indice_de_acesso_da_pessoa(p_tenant UUID, p_publico TEXT, p_sujeito UUID)
RETURNS TABLE (tenant_id UUID, sujeito_id UUID)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT DISTINCT o.tenant_id, o.sujeito_id
    FROM indice_de_acesso p
    JOIN indice_de_acesso o ON o.hash = p.hash AND o.publico = p.publico
    JOIN tenant t ON t.id = o.tenant_id
    WHERE p.tenant_id = p_tenant AND p.publico = p_publico AND p.sujeito_id = p_sujeito
      AND o.ativo AND t.slug <> 'demo'
    ORDER BY o.tenant_id, o.sujeito_id
    LIMIT 20
$$;

-- Escrita: só para o tenant do contexto (app.tenant_id), na transação do caso de uso. A academia
-- demo nunca entra no índice.
CREATE FUNCTION gymos_indice_de_acesso_definir(p_publico TEXT, p_sujeito UUID, p_hashes TEXT[], p_ativo BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_tenant UUID := NULLIF(current_setting('app.tenant_id', true), '')::uuid;
BEGIN
    IF v_tenant IS NULL THEN
        RAISE EXCEPTION 'app.tenant_id não definido' USING ERRCODE = '42501';
    END IF;
    DELETE FROM indice_de_acesso
    WHERE tenant_id = v_tenant AND publico = p_publico AND sujeito_id = p_sujeito;
    IF (SELECT slug FROM tenant WHERE id = v_tenant) = 'demo' THEN
        RETURN;
    END IF;
    INSERT INTO indice_de_acesso (hash, tenant_id, publico, sujeito_id, ativo)
    SELECT DISTINCT h, v_tenant, p_publico, p_sujeito, p_ativo
    FROM unnest(p_hashes) AS h WHERE h IS NOT NULL;
END
$$;

CREATE FUNCTION gymos_indice_de_acesso_ativo(p_publico TEXT, p_sujeito UUID, p_ativo BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_tenant UUID := NULLIF(current_setting('app.tenant_id', true), '')::uuid;
BEGIN
    IF v_tenant IS NULL THEN
        RAISE EXCEPTION 'app.tenant_id não definido' USING ERRCODE = '42501';
    END IF;
    UPDATE indice_de_acesso SET ativo = p_ativo, atualizado_em = CURRENT_TIMESTAMP
    WHERE tenant_id = v_tenant AND publico = p_publico AND sujeito_id = p_sujeito;
END
$$;

REVOKE ALL ON FUNCTION gymos_chave_global(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION gymos_criar_chave_global(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION gymos_indice_de_acesso_buscar(TEXT[], TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION gymos_indice_de_acesso_da_pessoa(UUID, TEXT, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION gymos_indice_de_acesso_definir(TEXT, UUID, TEXT[], BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION gymos_indice_de_acesso_ativo(TEXT, UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gymos_chave_global(TEXT) TO gymos_app;
GRANT EXECUTE ON FUNCTION gymos_criar_chave_global(TEXT, TEXT, TEXT) TO gymos_app;
GRANT EXECUTE ON FUNCTION gymos_indice_de_acesso_buscar(TEXT[], TEXT) TO gymos_app;
GRANT EXECUTE ON FUNCTION gymos_indice_de_acesso_da_pessoa(UUID, TEXT, UUID) TO gymos_app;
GRANT EXECUTE ON FUNCTION gymos_indice_de_acesso_definir(TEXT, UUID, TEXT[], BOOLEAN) TO gymos_app;
GRANT EXECUTE ON FUNCTION gymos_indice_de_acesso_ativo(TEXT, UUID, BOOLEAN) TO gymos_app;
