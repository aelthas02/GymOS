import type { INestApplicationContext } from '@nestjs/common';
import { paraColunaDeData } from '../modules/alunos/domain/datas';
import type { DadosDaMeta } from '../modules/acompanhamento/domain/meta';
import { ContextoDoTenant } from '../modules/platform/infra/contexto/contexto-do-tenant';

/**
 * A meta de exemplo do aluno no acompanhamento, se ele ainda não tem uma. Grava pelo cliente do
 * tenant (como o "aluno desde" da demo): os specs que rodam o seed não carregam o módulo do
 * acompanhamento. Chame dentro do tenant.
 */
export async function semearMetaDoAluno(
  app: Pick<INestApplicationContext, 'get'>,
  alunoId: string,
  definidaPorId: string,
  meta: DadosDaMeta,
  agora: Date,
): Promise<void> {
  const contexto = app.get(ContextoDoTenant);
  const metas = contexto.cliente().metaDoAluno;
  if (await metas.findFirst({ where: { alunoId } })) {
    return;
  }
  await metas.create({
    data: {
      tenantId: contexto.tenant().id,
      alunoId,
      tipo: meta.tipo,
      exercicio: meta.exercicio,
      valorInicial: meta.valorInicial,
      valorAlvo: meta.valorAlvo,
      inicio: paraColunaDeData(meta.inicio),
      prazo: paraColunaDeData(meta.prazo),
      definidaPorId,
      atualizadaEm: agora,
    },
  });
}
