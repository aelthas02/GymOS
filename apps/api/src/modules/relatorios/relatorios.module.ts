import { Module, type OnModuleInit } from '@nestjs/common';
import { AcessoModule } from '../acesso/acesso.module';
import { RegistroDeAtividade } from '../alunos/application/autoria';
import { AlunosModule } from '../alunos/alunos.module';
import { AulasModule } from '../aulas/aulas.module';
import { CobrancaModule } from '../cobranca/cobranca.module';
import { FinanceiroModule } from '../financeiro/financeiro.module';
import { FuncionariosModule } from '../funcionarios/funcionarios.module';
import { IntegracoesModule } from '../integracoes/integracoes.module';
import { LeadsModule } from '../leads/leads.module';
import { LojaModule } from '../loja/loja.module';
import { CacheComTenant } from '../platform/application/eventos';
import { ProcessadorDeFilas } from '../platform/infra/filas/processador-de-filas';
import { SaudeModule } from '../saude/saude.module';
import { BlocosDosRelatorios } from './application/blocos';
import { ExportacoesDeRelatorios } from './application/exportacoes';
import { FontesDosRelatorios } from './application/fontes';
import {
  ArquivosDosRelatorios,
  FilaDasExportacoes,
  GeradorDeArquivo,
  RepositorioDeExportacoes,
  RepositorioDeRelatoriosSalvos,
} from './application/portas';
import { Relatorios } from './application/relatorios';
import { RelatoriosSalvos } from './application/salvos';
import { TabelasDosRelatorios } from './application/tabelas';
import {
  ArquivosDosRelatoriosNoArmazenamento,
  FilaDasExportacoesBullMQ,
  JOB_DE_EXPORTACAO,
} from './infra/adapters';
import { GeradorDeArquivoLocal } from './infra/gerador-de-arquivo';
import {
  RepositorioDeExportacoesPrisma,
  RepositorioDeRelatoriosSalvosPrisma,
} from './infra/repositorios.prisma';
import { RelatoriosController } from './interface/http/relatorios.controller';

/**
 * Relatórios (T22): blocos de gráfico, tabelas, relatórios prontos, filtros salvos e exportação em
 * fila. Não guarda dado de outro domínio: lê pelos casos de uso dos donos (Financeiro, Alunos,
 * Cobrança, Acesso, Aulas, Loja, Leads, Equipe e Saúde). Sem dado de aluno próprio, não há provedor do titular.
 */
@Module({
  imports: [
    AcessoModule,
    AlunosModule,
    AulasModule,
    CobrancaModule,
    FinanceiroModule,
    FuncionariosModule,
    IntegracoesModule,
    LeadsModule,
    LojaModule,
    SaudeModule,
  ],
  controllers: [RelatoriosController],
  providers: [
    { provide: RepositorioDeRelatoriosSalvos, useClass: RepositorioDeRelatoriosSalvosPrisma },
    { provide: RepositorioDeExportacoes, useClass: RepositorioDeExportacoesPrisma },
    { provide: FilaDasExportacoes, useClass: FilaDasExportacoesBullMQ },
    { provide: ArquivosDosRelatorios, useClass: ArquivosDosRelatoriosNoArmazenamento },
    { provide: GeradorDeArquivo, useClass: GeradorDeArquivoLocal },
    RegistroDeAtividade,
    FontesDosRelatorios,
    BlocosDosRelatorios,
    TabelasDosRelatorios,
    Relatorios,
    RelatoriosSalvos,
    ExportacoesDeRelatorios,
  ],
  exports: [Relatorios, RelatoriosSalvos, ExportacoesDeRelatorios],
})
export class RelatoriosModule implements OnModuleInit {
  constructor(
    private readonly cache: CacheComTenant,
    private readonly processador: ProcessadorDeFilas,
    private readonly exportacoes: ExportacoesDeRelatorios,
  ) {}

  onModuleInit(): void {
    // Cada evento troca a geração do cache do tenant; as chaves antigas expiram sozinhas.
    for (const evento of [
      'PagamentoConfirmado',
      'PagamentoEstornado',
      'AcessoRegistrado',
      'AlunoCadastrado',
      'ContratoCriado',
      'ContratoRenovado',
      'ContratoEncerrado',
    ] as const) {
      this.cache.invalidarAoReceber(evento, `relatorios.cache-${evento.toLowerCase()}`, () => [
        ['relatorios-geracao'],
      ]);
    }
    this.processador.registrarTrabalho<{ tenantId: string; exportacaoId: string }>(
      'relatorios',
      JOB_DE_EXPORTACAO,
      (dados) => this.exportacoes.processar(dados.exportacaoId),
    );
  }
}
