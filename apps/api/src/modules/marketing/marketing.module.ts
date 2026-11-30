import { Module, type OnModuleInit } from '@nestjs/common';
import type { Env } from '../../config/env';
import { ENV } from '../../config/env.module';
import { AcessoModule } from '../acesso/acesso.module';
import { RegistroDeAtividade } from '../alunos/application/autoria';
import { AlunosModule } from '../alunos/alunos.module';
import { AulasModule } from '../aulas/aulas.module';
import { FuncionariosModule } from '../funcionarios/funcionarios.module';
import { IntegracoesModule } from '../integracoes/integracoes.module';
import { LeadsModule } from '../leads/leads.module';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { Artes } from './application/artes';
import { ConfiguracoesDoMarketing } from './application/configuracoes';
import { DespachoDeEnvios, EnviosDeMarketing } from './application/envios';
import { GruposDeMarketing } from './application/grupos';
import { ModelosDeMensagem } from './application/modelos';
import {
  AcademiaDoMarketing,
  AlunosDoMarketing,
  EquipeDoMarketing,
  ModuloDoMarketing,
  RedesSociais,
  RenderizadorDeArte,
  RepositorioDeConfiguracaoDoMarketing,
  RepositorioDeContatosDoMarketing,
  RepositorioDeEnvios,
  RepositorioDeGrupos,
  RepositorioDeModelos,
  RepositorioDePublicacoes,
  TurmasDoMarketing,
} from './application/portas';
import { Publicacoes } from './application/publicacoes';
import { PublicosDoMarketing } from './application/publicos';
import { ResultadosDoMarketing } from './application/resultados';
import {
  AcademiaDoMarketingAdapter,
  AlunosDoMarketingAdapter,
  DadosDoTitularDoMarketing,
  EquipeDoMarketingAdapter,
  ModuloDoMarketingDoTenant,
  RotinaDoMarketing,
  TurmasDoMarketingAdapter,
} from './infra/adapters';
import { RedesSociaisFake } from './infra/redes-sociais.fake';
import { RedesSociaisMeta } from './infra/redes-sociais.meta';
import { RenderizadorDeArteResvg } from './infra/renderizador.resvg';
import {
  RepositorioDeConfiguracaoDoMarketingPrisma,
  RepositorioDeContatosDoMarketingPrisma,
  RepositorioDeEnviosPrisma,
  RepositorioDeGruposPrisma,
  RepositorioDeModelosPrisma,
  RepositorioDePublicacoesPrisma,
} from './infra/repositorios.prisma';
import { GruposDoMarketingController } from './interface/http/grupos.controller';
import { MarketingController } from './interface/http/marketing.controller';
import { MensagensDoMarketingController } from './interface/http/mensagens.controller';

/**
 * Marketing (T31a), módulo extra atrás da flag `marketing`: publicações com arte renderizada no
 * servidor, modelos de mensagem, públicos, grupos, campanhas e resultados. As contas da Meta, o envio
 * e a IA são da plataforma (`ConexoesMeta`, `Mensageria`, `GeradorIA`); os leads, do T22.
 */
@Module({
  imports: [
    AlunosModule,
    AcessoModule,
    AulasModule,
    FuncionariosModule,
    IntegracoesModule,
    LeadsModule,
  ],
  controllers: [MarketingController, MensagensDoMarketingController, GruposDoMarketingController],
  providers: [
    { provide: RepositorioDePublicacoes, useClass: RepositorioDePublicacoesPrisma },
    { provide: RepositorioDeModelos, useClass: RepositorioDeModelosPrisma },
    { provide: RepositorioDeEnvios, useClass: RepositorioDeEnviosPrisma },
    { provide: RepositorioDeGrupos, useClass: RepositorioDeGruposPrisma },
    { provide: RepositorioDeContatosDoMarketing, useClass: RepositorioDeContatosDoMarketingPrisma },
    {
      provide: RepositorioDeConfiguracaoDoMarketing,
      useClass: RepositorioDeConfiguracaoDoMarketingPrisma,
    },
    RedesSociaisFake,
    {
      // A Graph API só com `REDES_SOCIAIS_PROVEDOR=meta`; sem a flag, o fake.
      provide: RedesSociais,
      useFactory: (fake: RedesSociaisFake, env?: Env): RedesSociais =>
        env?.REDES_SOCIAIS_PROVEDOR === 'meta' ? new RedesSociaisMeta(env.META_GRAPH_URL) : fake,
      inject: [RedesSociaisFake, { token: ENV, optional: true }],
    },
    { provide: RenderizadorDeArte, useClass: RenderizadorDeArteResvg },
    { provide: AcademiaDoMarketing, useClass: AcademiaDoMarketingAdapter },
    { provide: AlunosDoMarketing, useClass: AlunosDoMarketingAdapter },
    { provide: TurmasDoMarketing, useClass: TurmasDoMarketingAdapter },
    { provide: EquipeDoMarketing, useClass: EquipeDoMarketingAdapter },
    { provide: ModuloDoMarketing, useClass: ModuloDoMarketingDoTenant },
    RegistroDeAtividade,
    ConfiguracoesDoMarketing,
    Artes,
    Publicacoes,
    PublicosDoMarketing,
    ModelosDeMensagem,
    EnviosDeMarketing,
    DespachoDeEnvios,
    GruposDeMarketing,
    ResultadosDoMarketing,
    DadosDoTitularDoMarketing,
    RotinaDoMarketing,
  ],
  exports: [
    Publicacoes,
    ModelosDeMensagem,
    PublicosDoMarketing,
    EnviosDeMarketing,
    GruposDeMarketing,
    ResultadosDoMarketing,
    ConfiguracoesDoMarketing,
    RotinaDoMarketing,
    RedesSociaisFake,
    RepositorioDePublicacoes,
    RepositorioDeModelos,
    RepositorioDeEnvios,
    RepositorioDeGrupos,
    RepositorioDeContatosDoMarketing,
    RepositorioDeConfiguracaoDoMarketing,
    Artes,
  ],
})
export class MarketingModule implements OnModuleInit {
  constructor(
    private readonly titular: RegistroDeProvedoresDoTitular,
    private readonly dadosDoTitular: DadosDoTitularDoMarketing,
  ) {}

  onModuleInit(): void {
    this.titular.registrar(this.dadosDoTitular);
  }
}
