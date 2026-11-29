-- AlterTable
ALTER TABLE "primeiros_passos" ADD COLUMN     "passo_atual" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "dados" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "concluido_em" TIMESTAMPTZ(3);

-- CreateIndex
CREATE UNIQUE INDEX "primeiros_passos_tenant_id_key" ON "primeiros_passos"("tenant_id");

-- A tabela tenant fica fora da RLS: só a função, no tenant do contexto, marca a academia configurada.
CREATE FUNCTION gymos_marcar_tenant_configurado()
RETURNS VOID
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
    v_tenant UUID := NULLIF(current_setting('app.tenant_id', true), '')::uuid;
BEGIN
    IF v_tenant IS NULL THEN
        RAISE EXCEPTION 'app.tenant_id não definido' USING ERRCODE = '42501';
    END IF;
    UPDATE tenant SET configurada = true WHERE id = v_tenant;
END
$$;

REVOKE ALL ON FUNCTION gymos_marcar_tenant_configurado() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gymos_marcar_tenant_configurado() TO gymos_app;
