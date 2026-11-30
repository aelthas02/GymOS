import { Module, type OnModuleInit } from '@nestjs/common';
import { AcessoModule } from '../acesso/acesso.module';
import { FuncionariosModule } from '../funcionarios/funcionarios.module';
import { RegistroDeVinculos } from '../funcionarios/application/portas';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { RegistroDoInicio } from '../platform/application/inicio';
import { RegistroDeConsumidores } from '../platform/infra/eventos/registro-de-consumidores';
import { AgendaDasAulas } from './application/agenda';
import { AulasDoAluno } from './application/app-do-aluno';
import { Aulas } from './application/aulas';
import { AutoriaDasAulas } from './application/autoria';
import { AvisosDasAulas } from './application/avisos';
import { OcupacaoDasAulasNoPeriodo, PresencasEmAulas } from './application/leituras';
import {
  AlunosDasAulas,
  ModuloDasAulas,
  ProfessoresDasAulas,
  RepositorioDeAulas,
  RepositorioDeConfiguracaoDeAulas,
  RepositorioDeOcorrencias,
  RepositorioDePenalidades,
  RepositorioDeReservas,
} from './application/portas';
import { Reservas } from './application/reservas';
import { ManutencaoDasAulas } from './application/rotina';
import {
  AlunosDasAulasAdapter,
  DadosDoTitularDasAulas,
  ModuloDasAulasDoTenant,
  ProfessoresDasAulasAdapter,
  RotinaDasAulas,
  VinculoComAulas,
} from './infra/adapters';
import { AulasDoDiaNoInicio, AulasSemProfessorNoInicio } from './infra/inicio';
import {
  RepositorioDeAulasPrisma,
  RepositorioDeConfiguracaoDeAulasPrisma,
  RepositorioDeOcorrenciasPrisma,
  RepositorioDePenalidadesPrisma,
  RepositorioDeReservasPrisma,
} from './infra/repositorios.prisma';
import { AulasDoAppController } from './interface/http/aulas-do-app.controller';
import { AulasController } from './interface/http/aulas.controller';

/**
 * Aulas (T28), módulo extra atrás da flag `aulas`: grade, reservas, lista de espera, presença (pela
 * equipe e pela catraca), faltas e avisos. Exporta a ocupação e as presenças para o rateio do
 * Financeiro (T21) e os Relatórios (T22). Os avisos saem pelo `Notificador` global (T13e).
 */
@Module({
  imports: [AcessoModule, FuncionariosModule],
  controllers: [AulasController, AulasDoAppController],
  providers: [
    { provide: RepositorioDeAulas, useClass: RepositorioDeAulasPrisma },
    { provide: RepositorioDeOcorrencias, useClass: RepositorioDeOcorrenciasPrisma },
    { provide: RepositorioDeReservas, useClass: RepositorioDeReservasPrisma },
    { provide: RepositorioDePenalidades, useClass: RepositorioDePenalidadesPrisma },
    {
      provide: RepositorioDeConfiguracaoDeAulas,
      useClass: RepositorioDeConfiguracaoDeAulasPrisma,
    },
    { provide: AlunosDasAulas, useClass: AlunosDasAulasAdapter },
    { provide: ProfessoresDasAulas, useClass: ProfessoresDasAulasAdapter },
    { provide: ModuloDasAulas, useClass: ModuloDasAulasDoTenant },
    AutoriaDasAulas,
    AvisosDasAulas,
    AgendaDasAulas,
    OcupacaoDasAulasNoPeriodo,
    PresencasEmAulas,
    Reservas,
    Aulas,
    AulasDoAluno,
    ManutencaoDasAulas,
    RotinaDasAulas,
    VinculoComAulas,
    DadosDoTitularDasAulas,
    AulasSemProfessorNoInicio,
    AulasDoDiaNoInicio,
  ],
  exports: [
    Aulas,
    AgendaDasAulas,
    Reservas,
    ManutencaoDasAulas,
    OcupacaoDasAulasNoPeriodo,
    PresencasEmAulas,
    RepositorioDeAulas,
    RepositorioDeOcorrencias,
    RepositorioDeReservas,
  ],
})
export class AulasModule implements OnModuleInit {
  constructor(
    private readonly titular: RegistroDeProvedoresDoTitular,
    private readonly dadosDoTitular: DadosDoTitularDasAulas,
    private readonly vinculos: RegistroDeVinculos,
    private readonly vinculoComAulas: VinculoComAulas,
    private readonly inicio: RegistroDoInicio,
    private readonly semProfessor: AulasSemProfessorNoInicio,
    private readonly doDia: AulasDoDiaNoInicio,
    private readonly consumidores: RegistroDeConsumidores,
    private readonly modulo: ModuloDasAulas,
    private readonly reservas: Reservas,
  ) {}

  onModuleInit(): void {
    this.titular.registrar(this.dadosDoTitular);
    this.vinculos.registrar(this.vinculoComAulas);
    this.inicio.registrarPendencias(this.semProfessor);
    this.inicio.registrarResumo(this.doDia);
    // Presença pela catraca (T23a).
    this.consumidores.registrar({
      nome: 'aulas.presenca-pela-catraca',
      evento: 'AcessoRegistrado',
      tratar: async ({ payload }) => {
        if (
          payload.alunoId &&
          payload.liberado &&
          payload.direcao === 'entrada' &&
          (await this.modulo.ligado())
        ) {
          await this.reservas.presencaPelaCatraca(payload.alunoId, new Date(payload.registradoEm));
        }
      },
    });
  }
}
