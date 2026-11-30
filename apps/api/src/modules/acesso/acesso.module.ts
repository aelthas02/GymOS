import { Module, type OnModuleInit } from '@nestjs/common';
import { AlunosModule } from '../alunos/alunos.module';
import { IntegracoesModule } from '../integracoes/integracoes.module';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { Acessos } from './application/acessos';
import { AlertasDeFrequencia } from './application/alertas';
import { AutoriaDoAcesso } from './application/autoria';
import { ConfiguracoesDoAcesso, ConfiguracoesDosAlertas } from './application/configuracoes';
import { ContatoDeFrequencia } from './application/contato';
import { Frequencia } from './application/frequencia';
import { PainelDeAcessos } from './application/painel';
import {
  AcademiaAtual,
  AlunosParaAcesso,
  RegistroDeQrUsado,
  RepositorioDeAcessos,
  RepositorioDeAlertas,
  RepositorioDeChavesDeQr,
  RepositorioDeConfiguracaoDeAcesso,
  RepositorioDeConfiguracaoDeAlertas,
} from './application/portas';
import { QrDeCheckin } from './application/qr';
import {
  AcademiaDoContexto,
  AlunosParaAcessoDosAlunos,
  DadosDoTitularDoAcesso,
  RotinaDosAlertas,
} from './infra/adapters';
import { FrequenciaNoInicio } from './infra/inicio';
import { RegistroDoInicio } from '../platform/application/inicio';
import {
  RegistroDeQrUsadoPrisma,
  RepositorioDeAcessosPrisma,
  RepositorioDeAlertasPrisma,
  RepositorioDeChavesDeQrPrisma,
  RepositorioDeConfiguracaoDeAcessoPrisma,
  RepositorioDeConfiguracaoDeAlertasPrisma,
} from './infra/repositorios.prisma';
import {
  AcessoController,
  AcessoDoAppController,
  ConfiguracoesDoAcessoController,
} from './interface/http/acesso.controller';
import { PainelDeAcessoController } from './interface/http/painel.controller';

/**
 * Acesso e frequência (T23a, ADR-018): check-in e check-out, regras de acesso (o pacote
 * `@gymos/shared-acesso`, o mesmo do agente da catraca), QR de check-in do app, liberação manual da
 * Recepção, sincronização dos acessos offline e alertas de frequência. Exporta `Frequencia` (check-ins
 * de hoje e frequência por horário para o Início, presenças do mês para o rateio do T21) e `Acessos`.
 * Dispositivos, pareamento e tempo real são do T23b (`DispositivosModule`).
 */
@Module({
  imports: [AlunosModule, IntegracoesModule],
  controllers: [
    AcessoController,
    AcessoDoAppController,
    ConfiguracoesDoAcessoController,
    PainelDeAcessoController,
  ],
  providers: [
    { provide: RepositorioDeAcessos, useClass: RepositorioDeAcessosPrisma },
    {
      provide: RepositorioDeConfiguracaoDeAcesso,
      useClass: RepositorioDeConfiguracaoDeAcessoPrisma,
    },
    {
      provide: RepositorioDeConfiguracaoDeAlertas,
      useClass: RepositorioDeConfiguracaoDeAlertasPrisma,
    },
    { provide: RepositorioDeChavesDeQr, useClass: RepositorioDeChavesDeQrPrisma },
    { provide: RegistroDeQrUsado, useClass: RegistroDeQrUsadoPrisma },
    { provide: RepositorioDeAlertas, useClass: RepositorioDeAlertasPrisma },
    { provide: AlunosParaAcesso, useClass: AlunosParaAcessoDosAlunos },
    { provide: AcademiaAtual, useClass: AcademiaDoContexto },
    AutoriaDoAcesso,
    QrDeCheckin,
    Acessos,
    Frequencia,
    PainelDeAcessos,
    ContatoDeFrequencia,
    AlertasDeFrequencia,
    ConfiguracoesDoAcesso,
    ConfiguracoesDosAlertas,
    DadosDoTitularDoAcesso,
    RotinaDosAlertas,
    FrequenciaNoInicio,
  ],
  exports: [
    Acessos,
    Frequencia,
    AlertasDeFrequencia,
    ConfiguracoesDoAcesso,
    QrDeCheckin,
    AlunosParaAcesso,
    AutoriaDoAcesso,
    RepositorioDeAcessos,
  ],
})
export class AcessoModule implements OnModuleInit {
  constructor(
    private readonly titular: RegistroDeProvedoresDoTitular,
    private readonly dadosDoTitular: DadosDoTitularDoAcesso,
    private readonly inicio: RegistroDoInicio,
    private readonly frequenciaNoInicio: FrequenciaNoInicio,
  ) {}

  onModuleInit(): void {
    this.titular.registrar(this.dadosDoTitular);
    this.inicio.registrarResumo(this.frequenciaNoInicio);
  }
}
