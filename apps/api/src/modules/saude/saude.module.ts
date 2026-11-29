import { Module, type OnModuleInit } from '@nestjs/common';
import { RegistroDeAtividade } from '../alunos/application/autoria';
import { AlunosModule } from '../alunos/alunos.module';
import { ModulosDoTenant } from '../autenticacao/application/perfil';
import { CondicoesDeEnvioAgendado } from '../avisos/application/condicoes-de-envio';
import { RegistroDeVinculos } from '../funcionarios/application/portas';
import { FuncionariosModule } from '../funcionarios/funcionarios.module';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { ContextoDoTenant } from '../platform/infra/contexto/contexto-do-tenant';
import { Avaliacoes } from './application/avaliacoes';
import { ConfiguracaoDasAvaliacoes } from './application/configuracao';
import { LembretesDeAvaliacao } from './application/lembretes';
import { RepositorioDeAvaliacoes, RepositorioDeConfiguracaoDaSaude } from './application/portas';
import { DadosDoTitularDasAvaliacoes, VinculoComAvaliacoes } from './infra/adapters';
import {
  RepositorioDeAvaliacoesPrisma,
  RepositorioDeConfiguracaoDaSaudePrisma,
} from './infra/repositorios.prisma';
import { AvaliacoesController, SaudeDoAppController } from './interface/http/avaliacoes.controller';
import { ConfiguracoesDaSaudeController } from './interface/http/configuracoes.controller';

/**
 * Saúde (T30a), módulo extra atrás da flag `saude`: avaliações físicas e privacidade. É dado de
 * saúde (LGPD): cifrado, só com o consentimento `dados_de_saude` e com cada leitura no log de acesso.
 * Os avisos saem pelo `Notificador` global (T13e). Nutrição (T30b) e Personal (T30c) entram aqui.
 */
@Module({
  imports: [AlunosModule, FuncionariosModule],
  controllers: [AvaliacoesController, SaudeDoAppController, ConfiguracoesDaSaudeController],
  providers: [
    { provide: RepositorioDeAvaliacoes, useClass: RepositorioDeAvaliacoesPrisma },
    { provide: RepositorioDeConfiguracaoDaSaude, useClass: RepositorioDeConfiguracaoDaSaudePrisma },
    RegistroDeAtividade,
    LembretesDeAvaliacao,
    Avaliacoes,
    ConfiguracaoDasAvaliacoes,
    VinculoComAvaliacoes,
    DadosDoTitularDasAvaliacoes,
  ],
  exports: [
    Avaliacoes,
    ConfiguracaoDasAvaliacoes,
    RepositorioDeAvaliacoes,
    RepositorioDeConfiguracaoDaSaude,
  ],
})
export class SaudeModule implements OnModuleInit {
  constructor(
    private readonly titular: RegistroDeProvedoresDoTitular,
    private readonly dadosDoTitular: DadosDoTitularDasAvaliacoes,
    private readonly vinculos: RegistroDeVinculos,
    private readonly vinculo: VinculoComAvaliacoes,
    private readonly condicoes: CondicoesDeEnvioAgendado,
    private readonly modulos: ModulosDoTenant,
    private readonly contexto: ContextoDoTenant,
  ) {}

  onModuleInit(): void {
    this.titular.registrar(this.dadosDoTitular);
    this.vinculos.registrar(this.vinculo);
    // Lembrete já agendado não sai com o módulo desligado (vale para os avisos `saude` do módulo).
    this.condicoes.registrar('saude', () => this.modulos.ativo(this.contexto.tenant(), 'saude'));
  }
}
