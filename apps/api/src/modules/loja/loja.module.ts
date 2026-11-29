import { Module, type OnModuleInit } from '@nestjs/common';
import { RegistroDeAtividade } from '../alunos/application/autoria';
import { AlunosModule } from '../alunos/alunos.module';
import { CobrancaModule } from '../cobranca/cobranca.module';
import { RegistroDeRegrasDeEmissao } from '../fiscal/application/portas';
import { FiscalModule } from '../fiscal/fiscal.module';
import { RegistroDeProvedoresDoTitular } from '../platform/application/direitos-do-titular';
import { RegistroDeConsumidores } from '../platform/infra/eventos/registro-de-consumidores';
import { AvisosDaLoja } from './application/avisos';
import { CatalogoDaLoja } from './application/catalogo';
import { PedidosDaLoja } from './application/pedidos';
import {
  AlunosDaLoja,
  EquipeDaLoja,
  ModuloDaLoja,
  NotasDaLoja,
  RepositorioDeCategorias,
  RepositorioDeConfiguracaoDaLoja,
  RepositorioDeMovimentos,
  RepositorioDePedidos,
  RepositorioDeProdutos,
} from './application/portas';
import { VendasDaLoja } from './application/vendas';
import {
  AlunosDaLojaAdapter,
  DadosDoTitularDaLoja,
  EquipeDaLojaAdapter,
  ModuloDaLojaDoTenant,
  NotasDaLojaAdapter,
  RotinaDaLoja,
} from './infra/adapters';
import {
  RepositorioDeCategoriasPrisma,
  RepositorioDeConfiguracaoDaLojaPrisma,
  RepositorioDeMovimentosPrisma,
  RepositorioDePedidosPrisma,
  RepositorioDeProdutosPrisma,
} from './infra/repositorios.prisma';
import {
  CarrinhoDaLojaController,
  LojaDoAppController,
} from './interface/http/loja-do-app.controller';
import { LojaController } from './interface/http/loja.controller';

/**
 * Loja (T29), módulo extra atrás da flag `loja`: categorias, produtos, estoque e pedidos do app. A
 * cobrança e o estorno são do T19; a NFC-e, do T20, que consome os mesmos eventos de pagamento. Os
 * avisos saem pelo `Notificador` global (T13e).
 */
@Module({
  imports: [AlunosModule, CobrancaModule, FiscalModule],
  controllers: [LojaController, CarrinhoDaLojaController, LojaDoAppController],
  providers: [
    { provide: RepositorioDeCategorias, useClass: RepositorioDeCategoriasPrisma },
    { provide: RepositorioDeProdutos, useClass: RepositorioDeProdutosPrisma },
    { provide: RepositorioDeMovimentos, useClass: RepositorioDeMovimentosPrisma },
    { provide: RepositorioDePedidos, useClass: RepositorioDePedidosPrisma },
    { provide: RepositorioDeConfiguracaoDaLoja, useClass: RepositorioDeConfiguracaoDaLojaPrisma },
    { provide: AlunosDaLoja, useClass: AlunosDaLojaAdapter },
    { provide: NotasDaLoja, useClass: NotasDaLojaAdapter },
    { provide: EquipeDaLoja, useClass: EquipeDaLojaAdapter },
    { provide: ModuloDaLoja, useClass: ModuloDaLojaDoTenant },
    RegistroDeAtividade,
    AvisosDaLoja,
    CatalogoDaLoja,
    VendasDaLoja,
    PedidosDaLoja,
    DadosDoTitularDaLoja,
    RotinaDaLoja,
  ],
  exports: [
    CatalogoDaLoja,
    VendasDaLoja,
    PedidosDaLoja,
    RotinaDaLoja,
    RepositorioDeCategorias,
    RepositorioDeProdutos,
    RepositorioDeMovimentos,
    RepositorioDePedidos,
    RepositorioDeConfiguracaoDaLoja,
  ],
})
export class LojaModule implements OnModuleInit {
  constructor(
    private readonly consumidores: RegistroDeConsumidores,
    private readonly titular: RegistroDeProvedoresDoTitular,
    private readonly dadosDoTitular: DadosDoTitularDaLoja,
    private readonly emissao: RegistroDeRegrasDeEmissao,
    private readonly configuracoes: RepositorioDeConfiguracaoDaLoja,
    private readonly pedidos: PedidosDaLoja,
  ) {}

  onModuleInit(): void {
    this.titular.registrar(this.dadosDoTitular);
    // "Emitir nota fiscal: NFC-e em cada venda" (LojaConfig); desligado, a nota fica pendente.
    this.emissao.registrar('loja', async () => (await this.configuracoes.obter()).emitirNfce);
    // Dinheiro que entrou ou saiu é tratado mesmo com o módulo desligado depois da compra.
    this.consumidores.registrar({
      nome: 'loja.pagamento-confirmado',
      evento: 'PagamentoConfirmado',
      tratar: async ({ payload }) => {
        await this.pedidos.aoConfirmarPagamento(payload);
      },
    });
    this.consumidores.registrar({
      nome: 'loja.pagamento-estornado',
      evento: 'PagamentoEstornado',
      tratar: async ({ payload }) => {
        await this.pedidos.aoEstornar(payload);
      },
    });
  }
}
