import { Global, Module } from '@nestjs/common';
import { LoginUnico } from './infra/entrada-unica';
import { AssinaturaDaEscolha, DescricaoDosAcessos } from './application/portas';
import {
  AssinaturaDaEscolhaJwt,
  DescricaoDosAcessosPrisma,
  ReindexacaoDeAcessos,
} from './infra/login-unico';
import {
  LoginUnicoDaEquipeController,
  LoginUnicoDoAlunoController,
} from './interface/http/login-unico.controller';

/**
 * Login único sem subdomínio (multi-academia): o índice global de acesso, a escolha da academia e a
 * troca sem sair. Separado do AutenticacaoModule porque depende da proteção de dados e da auditoria,
 * que os módulos de teste da plataforma não sobem; os controllers de login o recebem como opcional.
 */
@Global()
@Module({
  controllers: [LoginUnicoDaEquipeController, LoginUnicoDoAlunoController],
  providers: [
    LoginUnico,
    ReindexacaoDeAcessos,
    { provide: AssinaturaDaEscolha, useClass: AssinaturaDaEscolhaJwt },
    { provide: DescricaoDosAcessos, useClass: DescricaoDosAcessosPrisma },
  ],
  exports: [LoginUnico, ReindexacaoDeAcessos],
})
export class LoginUnicoModule {}
