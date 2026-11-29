import { Module } from '@nestjs/common';
import { PainelDoInicio } from './application/painel';
import { AcademiaDoInicio } from './application/portas';
import { AcademiaDoInicioPrisma } from './infra/adapters';
import { InicioController } from './interface/http/inicio.controller';

/**
 * Início (T18): `GET /inicio/pendencias` e `GET /inicio/hoje`. Não importa domínio nenhum: cada um
 * registra os seus provedores no `RegistroDoInicio` da plataforma.
 */
@Module({
  controllers: [InicioController],
  providers: [PainelDoInicio, { provide: AcademiaDoInicio, useClass: AcademiaDoInicioPrisma }],
})
export class InicioModule {}
