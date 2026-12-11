import { Module, type OnModuleInit } from '@nestjs/common';
import { AcessoModule } from '../acesso/acesso.module';
import { AlunosModule } from '../alunos/alunos.module';
import { FuncionariosModule } from '../funcionarios/funcionarios.module';
import { IntegracoesModule } from '../integracoes/integracoes.module';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { AutoriaDosTreinos } from './application/autoria';
import {
  EntradasDoAluno,
  RepositorioDeCargas,
  RepositorioDeExecucoes,
  RepositorioDeExercicios,
  RepositorioDeFichas,
  RepositorioDeModelos,
} from './application/portas';
import { Treinos } from './application/treinos';
import { DadosDoTitularDosTreinos, EntradasDoAlunoDoAcesso } from './infra/adapters';
import { FichasParaAprovarNoInicio } from './infra/inicio';
import { RegistroDoInicio } from '../platform/application/inicio';
import {
  RepositorioDeCargasPrisma,
  RepositorioDeExecucoesPrisma,
  RepositorioDeExerciciosPrisma,
  RepositorioDeFichasPrisma,
  RepositorioDeModelosPrisma,
} from './infra/repositorios.prisma';
import { TreinoDoAppController, TreinosController } from './interface/http/treinos.controller';

/**
 * Treinos (T25): biblioteca de exercícios, modelos, fichas dos alunos (com a geração pela porta
 * `GeradorIA` e a aprovação do professor) e o registro de execução do aluno.
 */
@Module({
  imports: [AcessoModule, AlunosModule, FuncionariosModule, IntegracoesModule],
  controllers: [TreinosController, TreinoDoAppController],
  providers: [
    { provide: RepositorioDeExercicios, useClass: RepositorioDeExerciciosPrisma },
    { provide: RepositorioDeModelos, useClass: RepositorioDeModelosPrisma },
    { provide: RepositorioDeFichas, useClass: RepositorioDeFichasPrisma },
    { provide: RepositorioDeExecucoes, useClass: RepositorioDeExecucoesPrisma },
    { provide: RepositorioDeCargas, useClass: RepositorioDeCargasPrisma },
    { provide: EntradasDoAluno, useClass: EntradasDoAlunoDoAcesso },
    AutoriaDosTreinos,
    DadosDoTitularDosTreinos,
    Treinos,
    FichasParaAprovarNoInicio,
  ],
  exports: [
    Treinos,
    RepositorioDeFichas,
    RepositorioDeExercicios,
    RepositorioDeModelos,
    RepositorioDeExecucoes,
  ],
})
export class TreinosModule implements OnModuleInit {
  constructor(
    private readonly titular: RegistroDeProvedoresDoTitular,
    private readonly dadosDoTitular: DadosDoTitularDosTreinos,
    private readonly inicio: RegistroDoInicio,
    private readonly fichasParaAprovar: FichasParaAprovarNoInicio,
  ) {}

  onModuleInit(): void {
    this.titular.registrar(this.dadosDoTitular);
    this.inicio.registrarPendencias(this.fichasParaAprovar);
  }
}
