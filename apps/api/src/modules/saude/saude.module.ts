import { Module, type OnModuleInit } from '@nestjs/common';
import { RegistroDeAtividade } from '../alunos/application/autoria';
import { AlunosModule } from '../alunos/alunos.module';
import { CobrancaModule } from '../cobranca/cobranca.module';
import { ModulosDoTenant } from '../autenticacao/application/perfil';
import { CondicoesDeEnvioAgendado } from '../avisos/application/condicoes-de-envio';
import { RegistroDeVinculos } from '../funcionarios/application/portas';
import { FuncionariosModule } from '../funcionarios/funcionarios.module';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { RegistroDeConsumidores } from '../platform/infra/eventos/registro-de-consumidores';
import { ContextoDoTenant } from '../platform/infra/contexto/contexto-do-tenant';
import { AgendaDaNutricao } from './application/agenda-da-nutricao';
import { Avaliacoes } from './application/avaliacoes';
import { ConfiguracaoDasAvaliacoes } from './application/configuracao';
import { Consultas } from './application/consultas';
import { LembretesDeAvaliacao } from './application/lembretes';
import { LembretesDeConsulta } from './application/lembretes-de-consulta';
import { PainelDaNutricao } from './application/painel-da-nutricao';
import { PlanosAlimentares } from './application/planos-alimentares';
import {
  ReceitaDeNutricao,
  RepositorioDeConsultas,
  RepositorioDePlanosAlimentares,
} from './application/portas-da-nutricao';
import { RepositorioDeAvaliacoes, RepositorioDeConfiguracaoDaSaude } from './application/portas';
import { DadosDoTitularDasAvaliacoes, VinculoComAvaliacoes } from './infra/adapters';
import {
  DadosDoTitularDaNutricao,
  RotinaDaSaude,
  VinculoComNutricao,
} from './infra/adapters-da-nutricao';
import {
  RepositorioDeAvaliacoesPrisma,
  RepositorioDeConfiguracaoDaSaudePrisma,
} from './infra/repositorios.prisma';
import {
  ReceitaDeNutricaoPrisma,
  RepositorioDeConsultasPrisma,
  RepositorioDePlanosAlimentaresPrisma,
} from './infra/repositorios-da-nutricao.prisma';
import { AvaliacoesController, SaudeDoAppController } from './interface/http/avaliacoes.controller';
import { ConfiguracoesDaSaudeController } from './interface/http/configuracoes.controller';
import { NutricaoDoAppController } from './interface/http/nutricao-do-app.controller';
import {
  NutricaoController,
  PlanosAlimentaresController,
} from './interface/http/nutricao.controller';
import { ConfiguracaoDoPersonal } from './application/configuracao-do-personal';
import { LembretesDeSessao } from './application/lembretes-de-sessao';
import { PacotesDePersonal } from './application/pacotes';
import { PainelDoPersonal } from './application/painel-do-personal';
import {
  ReceitaDePersonal,
  RepositorioDePacotes,
  RepositorioDeSessoes,
} from './application/portas-do-personal';
import { SessoesDePersonal } from './application/sessoes';
import { DadosDoTitularDoPersonal, VinculoComPersonal } from './infra/adapters-do-personal';
import {
  ReceitaDePersonalPrisma,
  RepositorioDePacotesPrisma,
  RepositorioDeSessoesPrisma,
} from './infra/repositorios-do-personal.prisma';
import { PersonalDoAppController } from './interface/http/personal-do-app.controller';
import { PersonalController } from './interface/http/personal.controller';

/**
 * Saúde, módulo extra atrás da flag `saude`: avaliações físicas e privacidade (T30a), nutrição
 * (T30b) e personal trainer (T30c). Avaliações e planos alimentares são dado de saúde (LGPD): cifrados, só com o consentimento
 * `dados_de_saude` e com cada leitura no log de acesso. Os avisos saem pelo `Notificador` global
 * (T13e); a consulta paga e os pacotes de personal, pela Cobrança (T19).
 */
@Module({
  imports: [AlunosModule, FuncionariosModule, CobrancaModule],
  controllers: [
    AvaliacoesController,
    SaudeDoAppController,
    ConfiguracoesDaSaudeController,
    NutricaoController,
    PlanosAlimentaresController,
    NutricaoDoAppController,
    PersonalController,
    PersonalDoAppController,
  ],
  providers: [
    { provide: RepositorioDeAvaliacoes, useClass: RepositorioDeAvaliacoesPrisma },
    { provide: RepositorioDeConfiguracaoDaSaude, useClass: RepositorioDeConfiguracaoDaSaudePrisma },
    RegistroDeAtividade,
    LembretesDeAvaliacao,
    Avaliacoes,
    ConfiguracaoDasAvaliacoes,
    VinculoComAvaliacoes,
    DadosDoTitularDasAvaliacoes,
    { provide: RepositorioDeConsultas, useClass: RepositorioDeConsultasPrisma },
    { provide: RepositorioDePlanosAlimentares, useClass: RepositorioDePlanosAlimentaresPrisma },
    { provide: ReceitaDeNutricao, useClass: ReceitaDeNutricaoPrisma },
    AgendaDaNutricao,
    LembretesDeConsulta,
    Consultas,
    PlanosAlimentares,
    PainelDaNutricao,
    VinculoComNutricao,
    DadosDoTitularDaNutricao,
    RotinaDaSaude,
    { provide: RepositorioDePacotes, useClass: RepositorioDePacotesPrisma },
    { provide: RepositorioDeSessoes, useClass: RepositorioDeSessoesPrisma },
    { provide: ReceitaDePersonal, useClass: ReceitaDePersonalPrisma },
    LembretesDeSessao,
    SessoesDePersonal,
    PacotesDePersonal,
    PainelDoPersonal,
    ConfiguracaoDoPersonal,
    VinculoComPersonal,
    DadosDoTitularDoPersonal,
  ],
  exports: [
    SessoesDePersonal,
    PacotesDePersonal,
    PainelDoPersonal,
    RepositorioDePacotes,
    RepositorioDeSessoes,
    Avaliacoes,
    ConfiguracaoDasAvaliacoes,
    AgendaDaNutricao,
    Consultas,
    PlanosAlimentares,
    RotinaDaSaude,
    RepositorioDeAvaliacoes,
    RepositorioDeConfiguracaoDaSaude,
    RepositorioDeConsultas,
    RepositorioDePlanosAlimentares,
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
    private readonly dadosDaNutricao: DadosDoTitularDaNutricao,
    private readonly vinculoComNutricao: VinculoComNutricao,
    private readonly consumidores: RegistroDeConsumidores,
    private readonly pacotes: PacotesDePersonal,
    private readonly dadosDoPersonal: DadosDoTitularDoPersonal,
    private readonly vinculoComPersonal: VinculoComPersonal,
  ) {}

  onModuleInit(): void {
    this.titular.registrar(this.dadosDoTitular);
    this.vinculos.registrar(this.vinculo);
    this.titular.registrar(this.dadosDaNutricao);
    this.vinculos.registrar(this.vinculoComNutricao);
    this.titular.registrar(this.dadosDoPersonal);
    this.vinculos.registrar(this.vinculoComPersonal);
    // Dinheiro que entrou ou saiu é tratado mesmo com o módulo desligado depois da venda.
    this.consumidores.registrar({
      nome: 'saude.personal-pagamento-confirmado',
      evento: 'PagamentoConfirmado',
      tratar: async ({ payload }) => {
        await this.pacotes.aoConfirmarPagamento(payload);
      },
    });
    this.consumidores.registrar({
      nome: 'saude.personal-pagamento-estornado',
      evento: 'PagamentoEstornado',
      tratar: async ({ payload }) => {
        await this.pacotes.aoEstornar(payload);
      },
    });
    // Lembrete já agendado não sai com o módulo desligado (vale para os avisos `saude` do módulo).
    this.condicoes.registrar('saude', () => this.modulos.ativo(this.contexto.tenant(), 'saude'));
  }
}
