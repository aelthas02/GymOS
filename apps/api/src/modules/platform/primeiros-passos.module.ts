import { Module } from '@nestjs/common';
import {
  PrimeirosPassosDaAcademia,
  RepositorioDosPrimeirosPassos,
} from './application/primeiros-passos';
import { RepositorioDosPrimeirosPassosPrisma } from './infra/primeiros-passos/primeiros-passos.prisma';
import { PrimeirosPassosController } from './interface/http/primeiros-passos.controller';

/** Progresso dos primeiros passos (T17). Usa a auditoria e a plataforma, que são globais. */
@Module({
  controllers: [PrimeirosPassosController],
  providers: [
    { provide: RepositorioDosPrimeirosPassos, useClass: RepositorioDosPrimeirosPassosPrisma },
    PrimeirosPassosDaAcademia,
  ],
})
export class PrimeirosPassosModule {}
