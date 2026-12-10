import { Module } from '@nestjs/common';
import { AcessoModule } from '../modules/acesso/acesso.module';
import { AcompanhamentoModule } from '../modules/acompanhamento/acompanhamento.module';
import { IntegracoesModule } from '../modules/integracoes/integracoes.module';
import { DispositivosModule } from '../modules/dispositivos/dispositivos.module';
import { DemoModule } from '../modules/demo/demo.module';
import { AvisosModule } from '../modules/avisos/avisos.module';
import { AlunosModule } from '../modules/alunos/alunos.module';
import { FiscalModule } from '../modules/fiscal/fiscal.module';
import { FinanceiroModule } from '../modules/financeiro/financeiro.module';
import { InicioModule } from '../modules/inicio/inicio.module';
import { RecepcaoModule } from '../modules/recepcao/recepcao.module';
import { LeadsModule } from '../modules/leads/leads.module';
import { RelatoriosModule } from '../modules/relatorios/relatorios.module';
import { FuncionariosModule } from '../modules/funcionarios/funcionarios.module';
import { AulasModule } from '../modules/aulas/aulas.module';
import { LojaModule } from '../modules/loja/loja.module';
import { MarketingModule } from '../modules/marketing/marketing.module';
import { SaudeModule } from '../modules/saude/saude.module';
import { TreinosModule } from '../modules/treinos/treinos.module';
import { AuditoriaModule } from '../modules/platform/auditoria.module';
import { AutenticacaoModule } from '../modules/autenticacao/autenticacao.module';
import { LoginUnicoModule } from '../modules/autenticacao/login-unico.module';
import { PlatformModule } from '../modules/platform/platform.module';
import { TesteModule } from '../modules/platform/teste.module';
import { EventosModule } from '../modules/platform/eventos.module';
import { PrimeirosPassosModule } from '../modules/platform/primeiros-passos.module';
import { ProtecaoDeDadosModule } from '../modules/platform/protecao-de-dados.module';
import { EnvModule } from '../config/env.module';
import { ObservabilidadeModule } from '../observabilidade/observabilidade.module';

@Module({
  imports: [
    EnvModule,
    ObservabilidadeModule,
    PlatformModule,
    AutenticacaoModule,
    EventosModule,
    ProtecaoDeDadosModule,
    AuditoriaModule,
    LoginUnicoModule,
    PrimeirosPassosModule,
    AlunosModule,
    FuncionariosModule,
    TreinosModule,
    IntegracoesModule,
    AvisosModule,
    AcessoModule,
    DispositivosModule,
    AulasModule,
    FiscalModule,
    LojaModule,
    MarketingModule,
    SaudeModule,
    FinanceiroModule,
    InicioModule,
    RecepcaoModule,
    LeadsModule,
    RelatoriosModule,
    AcompanhamentoModule,
    DemoModule,
    // API de teste do E2E (T35): fora de produção só.
    ...(process.env['NODE_ENV'] === 'production' || process.env['APP_ENV'] === 'production'
      ? []
      : [TesteModule]),
  ],
})
export class AppModule {}
