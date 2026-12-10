import { Module, type OnModuleInit } from '@nestjs/common';
import { RegistroDeAtividade } from '../alunos/application/autoria';
import { AlunosModule } from '../alunos/alunos.module';
import { FuncionariosModule } from '../funcionarios/funcionarios.module';
import { IntegracoesModule } from '../integracoes/integracoes.module';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { SaudeModule } from '../saude/saude.module';
import { TreinosModule } from '../treinos/treinos.module';
import { AcompanhamentoDoAluno } from './application/acompanhamento';
import { MeusAlunos } from './application/meus-alunos';
import {
  ArquivosDoAcompanhamento,
  GeradorDoPdfDoAcompanhamento,
  IdentidadeDaAcademia,
  RepositorioDeMetas,
  RepositorioDePdfs,
  SaudeDoAcompanhamento,
} from './application/portas';
import {
  ArquivosDoAcompanhamentoNoArmazenamento,
  DadosDoTitularDoAcompanhamento,
  GeradorDoPdfDoAcompanhamentoLocal,
  IdentidadeDaAcademiaDoTenant,
  SaudeDoAcompanhamentoAdapter,
} from './infra/adapters';
import { RepositorioDeMetasPrisma, RepositorioDePdfsPrisma } from './infra/repositorios.prisma';
import {
  AcompanhamentoController,
  AcompanhamentoDoAppController,
} from './interface/http/acompanhamento.controller';

/**
 * Acompanhamento do aluno: a meta mensurável (tipo, valor inicial, alvo e prazo) e o PDF de uma
 * página para o professor imprimir ou enviar ao aluno. Lê os Treinos (desempenho e cargas) e a
 * Saúde (avaliação física, com consentimento e log de acesso; nutrição) pelos donos dos dados.
 */
@Module({
  imports: [AlunosModule, FuncionariosModule, IntegracoesModule, SaudeModule, TreinosModule],
  controllers: [AcompanhamentoController, AcompanhamentoDoAppController],
  providers: [
    RepositorioDeMetasPrisma,
    RepositorioDePdfsPrisma,
    { provide: RepositorioDeMetas, useExisting: RepositorioDeMetasPrisma },
    { provide: RepositorioDePdfs, useExisting: RepositorioDePdfsPrisma },
    { provide: ArquivosDoAcompanhamento, useClass: ArquivosDoAcompanhamentoNoArmazenamento },
    { provide: GeradorDoPdfDoAcompanhamento, useClass: GeradorDoPdfDoAcompanhamentoLocal },
    { provide: IdentidadeDaAcademia, useClass: IdentidadeDaAcademiaDoTenant },
    { provide: SaudeDoAcompanhamento, useClass: SaudeDoAcompanhamentoAdapter },
    RegistroDeAtividade,
    AcompanhamentoDoAluno,
    MeusAlunos,
    DadosDoTitularDoAcompanhamento,
  ],
})
export class AcompanhamentoModule implements OnModuleInit {
  constructor(
    private readonly titular: RegistroDeProvedoresDoTitular,
    private readonly dadosDoTitular: DadosDoTitularDoAcompanhamento,
  ) {}

  onModuleInit(): void {
    this.titular.registrar(this.dadosDoTitular);
  }
}
