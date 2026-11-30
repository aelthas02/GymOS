import { Module, type OnModuleInit } from '@nestjs/common';
import { RegistroDeAtividade } from '../alunos/application/autoria';
import { AlunosModule } from '../alunos/alunos.module';
import { IntegracoesModule } from '../integracoes/integracoes.module';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { RegistroDoInicio } from '../platform/application/inicio';
import { RegistroDeConsumidores } from '../platform/infra/eventos/registro-de-consumidores';
import { Leads } from './application/leads';
import { AlunoDoLead, RepositorioDeLeads } from './application/portas';
import {
  AlunoDoLeadAdapter,
  DadosDoTitularDosLeads,
  LeadsAguardandoNoInicio,
} from './infra/adapters';
import { RepositorioDeLeadsPrisma } from './infra/repositorios.prisma';
import { LeadsController } from './interface/http/leads.controller';

/**
 * Leads (T22): o contato que ainda não é aluno. Converte pelo evento AlunoCadastrado (vínculo
 * `?lead=` ou o mesmo telefone), leva "Lead aguardando retorno" ao Início e responde pelo WhatsApp.
 * O Marketing (T31a) cria leads pelo caso de uso `Leads`.
 */
@Module({
  imports: [AlunosModule, IntegracoesModule],
  controllers: [LeadsController],
  providers: [
    { provide: RepositorioDeLeads, useClass: RepositorioDeLeadsPrisma },
    { provide: AlunoDoLead, useClass: AlunoDoLeadAdapter },
    RegistroDeAtividade,
    Leads,
    LeadsAguardandoNoInicio,
    DadosDoTitularDosLeads,
  ],
  exports: [Leads, RepositorioDeLeads],
})
export class LeadsModule implements OnModuleInit {
  constructor(
    private readonly consumidores: RegistroDeConsumidores,
    private readonly titular: RegistroDeProvedoresDoTitular,
    private readonly dadosDoTitular: DadosDoTitularDosLeads,
    private readonly inicio: RegistroDoInicio,
    private readonly aguardando: LeadsAguardandoNoInicio,
    private readonly leads: Leads,
  ) {}

  onModuleInit(): void {
    this.titular.registrar(this.dadosDoTitular);
    this.inicio.registrarPendencias(this.aguardando);
    this.consumidores.registrar({
      nome: 'leads.converter-ao-cadastrar',
      evento: 'AlunoCadastrado',
      tratar: async ({ payload }) => {
        await this.leads.aoCadastrarAluno(payload.alunoId);
      },
    });
  }
}
