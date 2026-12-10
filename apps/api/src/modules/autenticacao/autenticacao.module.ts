import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import type { Env } from '../../config/env';
import { ENV } from '../../config/env.module';
import { ConviteDoAdministrador } from '../platform/application/portas';
import { AceitarConvite, ConvidarParaEquipe } from './application/convites';
import {
  CredencialPeloIdentificador,
  EntrarComoAluno,
  EntrarComoEquipe,
  PortaoDeEntrada,
  PrimeiroAcessoDoAluno,
} from './application/entrada';
import { AutorizarPermissao, ModulosDoTenant, ObterPerfil } from './application/perfil';
import {
  CifraDeSenha,
  ContagemDeFuncionariosPorTipo,
  DescricaoDosAcessos,
  EmissorDeTokens,
  EnderecosDosApps,
  EnvioDeEmail,
  GeradorDeSegredos,
  LimiteDeTentativas,
  LocalizadorDeAlunoPorCpf,
  RepositorioDeConvites,
  RepositorioDeCredenciaisDeAluno,
  RepositorioDeModulos,
  RepositorioDeRedefinicoes,
  RepositorioDeRefresh,
  RepositorioDeTiposDeAcesso,
  RepositorioDeUsuarios,
} from './application/portas';
import {
  GerarCodigoDePrimeiroAcesso,
  RedefinirSenha,
  SolicitarRedefinicaoDeSenha,
  TrocarSenha,
} from './application/senhas';
import { Sessoes } from './application/sessoes';
import { ConviteDoAdministradorPorEmail, EnderecosDaConfiguracao } from './infra/adapters';
import {
  CONFIGURACAO_DA_AUTENTICACAO,
  type ConfiguracaoDaAutenticacao,
  configuracaoDaAutenticacao,
} from './infra/configuracao';
import { EnvioDeEmailFake } from './infra/email/envio-de-email.fake';
import { EnvioDeEmailSmtp } from './infra/email/envio-de-email.smtp';
import { LimiteDeTentativasRedis } from './infra/limite-de-tentativas.redis';
import { DescricaoDosAcessosPrisma } from './infra/login-unico';
import { LocalizadorDeAlunoPeloIndiceCego } from '../alunos/infra/localizador-de-aluno';
import { ContagemDeFuncionariosPorTipoPrisma } from '../funcionarios/infra/contagem-por-tipo.prisma';
import { TiposDeAcesso } from './application/tipos-de-acesso';
import { ConcessaoDeAcesso } from './application/concessao-de-acesso';
import {
  RepositorioDeConvitesPrisma,
  RepositorioDeCredenciaisDeAlunoPrisma,
  RepositorioDeModulosPrisma,
  RepositorioDeRedefinicoesPrisma,
  RepositorioDeRefreshPrisma,
  RepositorioDeTiposDeAcessoPrisma,
  RepositorioDeUsuariosPrisma,
} from './infra/repositorios.prisma';
import { CifraDeSenhaArgon2, EmissorDeTokensJwt, GeradorDeSegredosCripto } from './infra/seguranca';
import { AcessoGuard } from './interface/http/acesso.guard';
import {
  AutenticacaoDaEquipeController,
  AutenticacaoDoAlunoController,
} from './interface/http/autenticacao.controller';
import {
  ConvitesController,
  ModulosInternoController,
  PerfilController,
} from './interface/http/perfil.controller';
import { SenhaDaEquipeController, SenhaDoAlunoController } from './interface/http/senha.controller';
import {
  TiposDeAcessoController,
  UsuariosDoPainelController,
} from './interface/http/tipos-de-acesso.controller';
import { ContextoDoTenant } from '../platform/infra/contexto/contexto-do-tenant';
import { simuladoNaDemo } from '../platform/infra/simulado-na-demo';
import { EnvioDeEmailPorTenant } from './infra/email/envio-de-email.por-tenant';

/**
 * Autenticação da equipe e do aluno, RBAC por permissão e módulos extras por plano (T12, ADR-006).
 * Global porque a plataforma usa o convite do administrador e os outros domínios, o EnvioDeEmail.
 */
@Global()
@Module({
  controllers: [
    AutenticacaoDaEquipeController,
    AutenticacaoDoAlunoController,
    PerfilController,
    ConvitesController,
    ModulosInternoController,
    TiposDeAcessoController,
    UsuariosDoPainelController,
    SenhaDaEquipeController,
    SenhaDoAlunoController,
  ],
  providers: [
    {
      provide: CONFIGURACAO_DA_AUTENTICACAO,
      useFactory: (env: Env): ConfiguracaoDaAutenticacao => configuracaoDaAutenticacao(env),
      inject: [ENV],
    },
    { provide: RepositorioDeUsuarios, useClass: RepositorioDeUsuariosPrisma },
    { provide: RepositorioDeCredenciaisDeAluno, useClass: RepositorioDeCredenciaisDeAlunoPrisma },
    { provide: RepositorioDeTiposDeAcesso, useClass: RepositorioDeTiposDeAcessoPrisma },
    { provide: RepositorioDeConvites, useClass: RepositorioDeConvitesPrisma },
    { provide: RepositorioDeRefresh, useClass: RepositorioDeRefreshPrisma },
    { provide: RepositorioDeRedefinicoes, useClass: RepositorioDeRedefinicoesPrisma },
    { provide: RepositorioDeModulos, useClass: RepositorioDeModulosPrisma },
    { provide: LocalizadorDeAlunoPorCpf, useClass: LocalizadorDeAlunoPeloIndiceCego },
    { provide: ContagemDeFuncionariosPorTipo, useClass: ContagemDeFuncionariosPorTipoPrisma },
    // Nome e papel de quem entra (login único) ou troca a própria senha (auditoria).
    { provide: DescricaoDosAcessos, useClass: DescricaoDosAcessosPrisma },
    ConcessaoDeAcesso,
    TiposDeAcesso,
    { provide: CifraDeSenha, useClass: CifraDeSenhaArgon2 },
    { provide: GeradorDeSegredos, useClass: GeradorDeSegredosCripto },
    { provide: EmissorDeTokens, useClass: EmissorDeTokensJwt },
    { provide: LimiteDeTentativas, useClass: LimiteDeTentativasRedis },
    { provide: EnderecosDosApps, useClass: EnderecosDaConfiguracao },
    {
      provide: EnvioDeEmail,
      useFactory: (config: ConfiguracaoDaAutenticacao, contexto: ContextoDoTenant): EnvioDeEmail =>
        config.transporteDeEmail === 'fake'
          ? new EnvioDeEmailFake()
          : new EnvioDeEmailPorTenant(
              simuladoNaDemo<EnvioDeEmail>(
                'e-mail',
                new EnvioDeEmailSmtp(config),
                new EnvioDeEmailFake(),
                contexto,
                config.tenantDemoId,
              ),
            ),
      inject: [CONFIGURACAO_DA_AUTENTICACAO, ContextoDoTenant],
    },
    { provide: ConviteDoAdministrador, useClass: ConviteDoAdministradorPorEmail },
    Sessoes,
    PortaoDeEntrada,
    CredencialPeloIdentificador,
    EntrarComoEquipe,
    EntrarComoAluno,
    PrimeiroAcessoDoAluno,
    ConvidarParaEquipe,
    AceitarConvite,
    SolicitarRedefinicaoDeSenha,
    RedefinirSenha,
    TrocarSenha,
    GerarCodigoDePrimeiroAcesso,
    ModulosDoTenant,
    ObterPerfil,
    AutorizarPermissao,
    { provide: APP_GUARD, useClass: AcessoGuard },
  ],
  exports: [
    // O login único (LoginUnicoModule) assina o token de escolha com o mesmo segredo.
    CONFIGURACAO_DA_AUTENTICACAO,
    ConcessaoDeAcesso,
    ConviteDoAdministrador,
    ConvidarParaEquipe,
    CredencialPeloIdentificador,
    DescricaoDosAcessos,
    EnderecosDosApps,
    EnvioDeEmail,
    GerarCodigoDePrimeiroAcesso,
    LimiteDeTentativas,
    ModulosDoTenant,
    ObterPerfil,
    PortaoDeEntrada,
    PrimeiroAcessoDoAluno,
    RepositorioDeCredenciaisDeAluno,
    RepositorioDeRefresh,
    RepositorioDeTiposDeAcesso,
    RepositorioDeUsuarios,
    Sessoes,
    SolicitarRedefinicaoDeSenha,
    TiposDeAcesso,
  ],
})
export class AutenticacaoModule {}
