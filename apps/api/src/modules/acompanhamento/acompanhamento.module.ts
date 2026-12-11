import { Module, type OnModuleInit } from '@nestjs/common';
import { AcessoModule } from '../acesso/acesso.module';
import { RegistroDeAtividade } from '../alunos/application/autoria';
import { AlunosModule } from '../alunos/alunos.module';
import { AvisosModule } from '../avisos/avisos.module';
import { CobrancaModule } from '../cobranca/cobranca.module';
import { FuncionariosModule } from '../funcionarios/funcionarios.module';
import { IntegracoesModule } from '../integracoes/integracoes.module';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { SaudeModule } from '../saude/saude.module';
import { TreinosModule } from '../treinos/treinos.module';
import { AcompanhamentoDoAluno } from './application/acompanhamento';
import { LinhaDoTempoDoAluno } from './application/linha-do-tempo';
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
import { LinhaDoTempoController } from './interface/http/linha-do-tempo.controller';

/**
 * Acompanhamento do aluno: a meta mensurável (tipo, valor inicial, alvo e prazo) e o PDF de uma
 * página para o professor imprimir ou enviar ao aluno. Lê os Treinos (desempenho e cargas) e a
 * Saúde (avaliação física, com consentimento e log de acesso; nutrição) pelos donos dos dados.
 * Também monta a linha do tempo da ficha do aluno, lendo cada domínio pelo próprio repositório.
 */
@Module({
  imports: [
    AcessoModule,
    AlunosModule,
    AvisosModule,
    CobrancaModule,
    FuncionariosModule,
    IntegracoesModule,
    SaudeModule,
    TreinosModule,
  ],
  controllers: [AcompanhamentoController, AcompanhamentoDoAppController, LinhaDoTempoController],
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
    LinhaDoTempoDoAluno,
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
