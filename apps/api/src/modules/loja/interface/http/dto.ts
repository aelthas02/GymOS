import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { FORMAS_DO_BALCAO, type FormaDoBalcao } from '../../../cobranca/domain/pagamento';
import { SITUACOES_DA_NOTA_DO_PEDIDO, type SituacaoDaNotaDoPedido } from '../../application/portas';
import {
  CORES_SUGERIDAS_DE_CATEGORIA,
  type CorDeCategoria,
  LIMITE_DE_CORES_PERSONALIZADAS,
  ESTOQUE_MAXIMO,
  LIMITE_DA_DESCRICAO,
  LIMITE_DO_NOME_DA_CATEGORIA,
  LIMITE_DO_NOME_DO_PRODUTO,
  LIMITE_DO_SKU,
  PRECO_MAXIMO_CENTAVOS,
  SITUACOES_DO_PRODUTO,
  type SituacaoDoProduto,
} from '../../domain/catalogo';
import {
  LIMITES_DA_CONFIGURACAO_DA_LOJA,
  ORDENACOES_DA_VITRINE,
  type OrdenacaoDaVitrine,
} from '../../domain/configuracao';
import {
  MAXIMO_DE_ITENS,
  QUANTIDADE_MAXIMA,
  type TipoDeDesconto,
  TIPOS_DE_DESCONTO,
} from '../../domain/cotacao';
import {
  type Entrega,
  ENTREGAS,
  type FormaDoPedido,
  FORMAS_DO_PEDIDO,
  type MotivoDoCancelamento,
  MOTIVOS_DE_CANCELAMENTO,
  type SituacaoDoPedido,
  SITUACOES_DO_PEDIDO,
} from '../../domain/pedido';

const instante = () => ApiProperty({ type: String, format: 'date-time' });
const instanteNulo = () => ApiProperty({ type: String, format: 'date-time', nullable: true });
const textoNulo = () => ApiProperty({ type: String, nullable: true });

// ---------- Categorias ----------

export class DadosDaCategoriaDto {
  @ApiProperty({ example: 'Suplementos', maxLength: LIMITE_DO_NOME_DA_CATEGORIA })
  @IsString()
  @MaxLength(LIMITE_DO_NOME_DA_CATEGORIA)
  nome!: string;

  @ApiProperty({
    type: String,
    example: CORES_SUGERIDAS_DE_CATEGORIA.verde,
    description: 'Hex #RRGGBB ou #RRGGBBAA. Os nomes antigos (verde, azul, ...) viram o hex deles.',
  })
  @IsString()
  @MaxLength(9)
  cor!: CorDeCategoria;

  @ApiProperty({ example: 1, minimum: 1, description: 'Posição na vitrine.' })
  @IsInt()
  @Min(1)
  @Max(1000)
  posicao!: number;

  @ApiProperty()
  @IsBoolean()
  ativa!: boolean;
}

export class CategoriaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ type: String, example: CORES_SUGERIDAS_DE_CATEGORIA.verde, description: 'Hex.' })
  cor!: CorDeCategoria;
  @ApiProperty() posicao!: number;
  @ApiProperty() ativa!: boolean;
}

export class CoresDasCategoriasDto {
  @ApiProperty({ type: [String], description: 'As cinco cores de antes, em hex.' })
  sugeridas!: string[];

  @ApiProperty({ type: [String], description: 'As que a academia adicionou, em hex.' })
  personalizadas!: string[];
}

export class SalvarCoresDasCategoriasDto {
  @ApiProperty({ type: [String], maxItems: LIMITE_DE_CORES_PERSONALIZADAS, example: ['#22C98A'] })
  @IsArray()
  @ArrayMaxSize(LIMITE_DE_CORES_PERSONALIZADAS)
  @IsString({ each: true })
  @MaxLength(9, { each: true })
  personalizadas!: string[];
}

export class CategoriaComContagemDto extends CategoriaDto {
  @ApiProperty() produtos!: number;
}

export class ExclusaoDeCategoriaDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Obrigatória quando a categoria tem produtos: para onde eles vão.',
  })
  @IsOptional()
  @IsUUID()
  destinoId?: string;
}

// ---------- Produtos ----------

class CamposDoProdutoDto {
  @ApiProperty({ example: 'Whey protein 900 g', maxLength: LIMITE_DO_NOME_DO_PRODUTO })
  @IsString()
  @MaxLength(LIMITE_DO_NOME_DO_PRODUTO)
  nome!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  categoriaId!: string;

  @ApiProperty({ example: 'WH-900', maxLength: LIMITE_DO_SKU })
  @IsString()
  @MaxLength(LIMITE_DO_SKU)
  sku!: string;

  @ApiProperty({ example: 12900 })
  @IsInt()
  @Min(1)
  @Max(PRECO_MAXIMO_CENTAVOS)
  precoCentavos!: number;

  @ApiProperty({ example: 8200 })
  @IsInt()
  @Min(0)
  @Max(PRECO_MAXIMO_CENTAVOS)
  custoCentavos!: number;

  @ApiProperty({ example: 24, minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(ESTOQUE_MAXIMO)
  estoque!: number;

  @ApiProperty({ maxLength: LIMITE_DA_DESCRICAO })
  @IsString()
  @MaxLength(LIMITE_DA_DESCRICAO)
  descricao!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Chave do upload na pasta `loja`.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  fotoChave!: string | null;

  @ApiProperty() @IsBoolean() apareceNoApp!: boolean;
  @ApiProperty() @IsBoolean() avisarEstoqueBaixo!: boolean;
  @ApiProperty() @IsBoolean() ativo!: boolean;
}

export class NovoProdutoDto extends CamposDoProdutoDto {
  @ApiPropertyOptional({ description: 'Sem valor, o padrão da loja.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(ESTOQUE_MAXIMO)
  estoqueMinimo?: number;
}

export class EdicaoDoProdutoDto extends CamposDoProdutoDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(ESTOQUE_MAXIMO)
  estoqueMinimo!: number;

  @ApiProperty({
    description:
      'O estoque que a tela mostrava. Se `estoque` for diferente, o ajuste só vale se ele não mudou (senão 409).',
  })
  @IsInt()
  estoqueAnterior!: number;
}

export class ProdutoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ format: 'uuid' }) categoriaId!: string;
  @ApiProperty() categoriaNome!: string;
  @ApiProperty({
    type: String,
    example: CORES_SUGERIDAS_DE_CATEGORIA.verde,
    description: 'Cor da categoria (hex).',
  })
  cor!: CorDeCategoria;
  @ApiProperty() sku!: string;
  @ApiProperty() precoCentavos!: number;
  @ApiProperty() custoCentavos!: number;
  @ApiProperty() estoque!: number;
  @ApiProperty() reservado!: number;
  @ApiProperty() estoqueMinimo!: number;
  @ApiProperty() descricao!: string;
  @textoNulo() fotoChave!: string | null;
  @textoNulo() fotoUrl!: string | null;
  @ApiProperty() apareceNoApp!: boolean;
  @ApiProperty() avisarEstoqueBaixo!: boolean;
  @ApiProperty() ativo!: boolean;
  @ApiProperty({ enum: SITUACOES_DO_PRODUTO }) situacao!: SituacaoDoProduto;
}

const inteiroDaConsulta = Transform(({ value }) =>
  value === undefined || value === '' ? undefined : Number(value),
);

export class PaginacaoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100 })
  @IsOptional()
  @inteiroDaConsulta
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number;
}

export class ConsultaDeProdutosDto extends PaginacaoDto {
  @ApiPropertyOptional({ description: 'Parte do nome ou do código.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  busca?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoriaId?: string;
}

export class PaginaDeProdutosDto {
  @ApiProperty({ type: [ProdutoDto] }) itens!: ProdutoDto[];
  @textoNulo() proximoCursor!: string | null;
  @ApiProperty({ description: 'Produtos cadastrados na loja, sem o filtro.' }) total!: number;
}

// ---------- Pedidos ----------

export class ItemDoPedidoDto {
  @ApiProperty({ format: 'uuid' }) produtoId!: string;
  @ApiProperty() nome!: string;
  @ApiProperty() quantidade!: number;
  @ApiProperty() precoUnitarioCentavos!: number;
  @ApiProperty() precoComDescontoCentavos!: number;
  @ApiProperty() totalCentavos!: number;
}

export class PedidoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 1042 }) numero!: number;
  @ApiProperty({ type: [ItemDoPedidoDto] }) itens!: ItemDoPedidoDto[];
  @ApiProperty() subtotalCentavos!: number;
  @ApiProperty() descontoCentavos!: number;
  @ApiProperty() totalCentavos!: number;
  @ApiProperty({ enum: TIPOS_DE_DESCONTO, nullable: true }) desconto!: TipoDeDesconto | null;
  @ApiProperty({ enum: ENTREGAS }) entrega!: Entrega;
  @ApiProperty({ enum: FORMAS_DO_PEDIDO }) forma!: FormaDoPedido;
  @ApiProperty({ enum: SITUACOES_DO_PEDIDO }) situacao!: SituacaoDoPedido;
  @ApiProperty({ enum: MOTIVOS_DE_CANCELAMENTO, nullable: true })
  motivoDoCancelamento!: MotivoDoCancelamento | null;
  @instante() criadoEm!: string;
  @instanteNulo() pagoEm!: string | null;
  @instanteNulo() retirarAte!: string | null;
  @instanteNulo() entregueEm!: string | null;
  @instanteNulo() canceladoEm!: string | null;
}

export class PedidoDoPainelDto extends PedidoDto {
  @ApiProperty() alunoNome!: string;
  @ApiProperty({ description: '"Creatina 300 g + Coqueteleira".' }) resumo!: string;
  @ApiProperty({ description: 'Já foi pago (pelo PIX ou no balcão).' }) pago!: boolean;
  @ApiProperty({ enum: SITUACOES_DA_NOTA_DO_PEDIDO }) nota!: SituacaoDaNotaDoPedido;
}

export class PaginaDePedidosDto {
  @ApiProperty({ type: [PedidoDoPainelDto] }) itens!: PedidoDoPainelDto[];
  @textoNulo() proximoCursor!: string | null;
}

class EstoqueBaixoDto {
  @ApiProperty() quantidade!: number;
  @ApiProperty({ type: [String] }) produtos!: string[];
}

class KpisDaLojaDto {
  @ApiProperty() vendasNoMesCentavos!: number;
  @ApiProperty() pedidosNoMes!: number;
  @ApiProperty() aguardandoRetirada!: number;
  @ApiProperty() ticketMedioCentavos!: number;
  @ApiProperty({ type: EstoqueBaixoDto }) estoqueBaixo!: EstoqueBaixoDto;
}

class EstoqueDoProdutoDto {
  @ApiProperty({ format: 'uuid' }) produtoId!: string;
  @ApiProperty() nome!: string;
  @ApiProperty() estoque!: number;
  @ApiProperty({ description: 'Largura da barra, de 0 a 100.' }) percentual!: number;
}

export class ResumoDaLojaDto {
  @ApiProperty({ type: KpisDaLojaDto }) kpis!: KpisDaLojaDto;
  @ApiProperty({ type: [EstoqueDoProdutoDto] }) estoque!: EstoqueDoProdutoDto[];
}

export class ConsultaDaExportacaoDto {
  @ApiPropertyOptional({ example: '2026-11', description: 'Sem valor, o mês atual.' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  mes?: string;
}

export class EntregaDoPedidoDto {
  @ApiPropertyOptional({
    enum: FORMAS_DO_BALCAO,
    description: 'Obrigatória no pedido pago no balcão.',
  })
  @IsOptional()
  @IsIn(FORMAS_DO_BALCAO)
  formaDoPagamento?: FormaDoBalcao;
}

// ---------- Configuração ----------

const faixa = (campo: keyof typeof LIMITES_DA_CONFIGURACAO_DA_LOJA) => {
  const [minimum, maximum] = LIMITES_DA_CONFIGURACAO_DA_LOJA[campo];
  return { minimum, maximum };
};

export class ConfiguracaoDaLojaDto {
  @ApiProperty() @IsBoolean() pix!: boolean;
  @ApiProperty() @IsBoolean() cartao!: boolean;
  @ApiProperty(faixa('cartaoParcelasMax')) @IsInt() cartaoParcelasMax!: number;
  @ApiProperty() @IsBoolean() pagarNoBalcao!: boolean;

  @ApiProperty({ ...faixa('descontoPlanoAnualPontosBase'), description: '1000 são 10%.' })
  @IsInt()
  descontoPlanoAnualPontosBase!: number;

  @ApiProperty() @IsBoolean() cupomPrimeiraCompra!: boolean;

  @ApiProperty(faixa('cupomPrimeiraCompraPontosBase'))
  @IsInt()
  cupomPrimeiraCompraPontosBase!: number;

  @ApiProperty(faixa('estoqueMinimoPadrao')) @IsInt() estoqueMinimoPadrao!: number;
  @ApiProperty() @IsBoolean() avisarEstoqueBaixo!: boolean;
  @ApiProperty() @IsBoolean() bloquearVendaSemEstoque!: boolean;
  @ApiProperty() @IsBoolean() retiradaNoBalcao!: boolean;
  @ApiProperty() @IsBoolean() entregaNaAcademia!: boolean;
  @ApiProperty(faixa('prazoDeRetiradaDias')) @IsInt() prazoDeRetiradaDias!: number;

  @ApiProperty({ enum: ORDENACOES_DA_VITRINE })
  @IsIn(ORDENACOES_DA_VITRINE)
  ordenacaoDaVitrine!: OrdenacaoDaVitrine;

  @ApiProperty() @IsBoolean() mostrarSemEstoque!: boolean;
  @ApiProperty() @IsBoolean() emitirNfce!: boolean;
}

// ---------- App do aluno ----------

export class ItemDoCarrinhoDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  produtoId!: string;

  @ApiProperty({ minimum: 1, maximum: QUANTIDADE_MAXIMA })
  @IsInt()
  @Min(1)
  @Max(QUANTIDADE_MAXIMA)
  quantidade!: number;
}

export class CarrinhoDto {
  @ApiProperty({ type: [ItemDoCarrinhoDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAXIMO_DE_ITENS)
  @ValidateNested({ each: true })
  @Type(() => ItemDoCarrinhoDto)
  itens!: ItemDoCarrinhoDto[];
}

export class CompraDto extends CarrinhoDto {
  @ApiProperty({ enum: ENTREGAS })
  @IsIn(ENTREGAS)
  entrega!: Entrega;

  @ApiProperty({ enum: FORMAS_DO_PEDIDO })
  @IsIn(FORMAS_DO_PEDIDO)
  forma!: FormaDoPedido;

  @ApiPropertyOptional({ format: 'uuid', description: 'Só no cartão: um dos cartões salvos.' })
  @IsOptional()
  @IsUUID()
  cartaoId?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 12,
    description:
      'Só no cartão: parcelas (sem valor, à vista), até o máximo da loja; cada uma de R$ 10,00 ou mais.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  parcelas?: number;
}

export class FormasAceitasDto {
  @ApiProperty() pix!: boolean;
  @ApiProperty() cartao!: boolean;
  @ApiProperty() cartaoParcelasMax!: number;
  @ApiProperty() pagarNoBalcao!: boolean;
  @ApiProperty() retiradaNoBalcao!: boolean;
  @ApiProperty() entregaNaAcademia!: boolean;
  @ApiProperty() prazoDeRetiradaDias!: number;
}

export class DescontoDto {
  @ApiProperty({ enum: TIPOS_DE_DESCONTO }) tipo!: TipoDeDesconto;
  @ApiProperty() pontosBase!: number;
}

export class ItemCotadoDto extends ItemDoPedidoDto {
  @ApiProperty() temEstoque!: boolean;
}

export class CotacaoDto {
  @ApiProperty({ type: [ItemCotadoDto] }) itens!: ItemCotadoDto[];
  @ApiProperty() subtotalCentavos!: number;
  @ApiProperty() descontoCentavos!: number;
  @ApiProperty() totalCentavos!: number;
  @ApiProperty({ type: DescontoDto, nullable: true }) desconto!: DescontoDto | null;
  @ApiProperty({ type: FormasAceitasDto }) formas!: FormasAceitasDto;
  @ApiProperty() podeFinalizar!: boolean;
}

export class ProdutoDaVitrineDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) categoriaId!: string;
  @ApiProperty() nome!: string;
  @ApiProperty() descricao!: string;
  @ApiProperty() precoCentavos!: number;
  @ApiProperty() precoComDescontoCentavos!: number;
  @ApiProperty() disponivel!: boolean;
  @textoNulo() fotoUrl!: string | null;
}

export class CategoriaDaVitrineDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ type: String, example: CORES_SUGERIDAS_DE_CATEGORIA.verde, description: 'Hex.' })
  cor!: CorDeCategoria;
  @ApiProperty({ type: [ProdutoDaVitrineDto] }) produtos!: ProdutoDaVitrineDto[];
}

export class VitrineDto {
  @ApiProperty({ type: [CategoriaDaVitrineDto] }) categorias!: CategoriaDaVitrineDto[];
  @ApiProperty({ type: DescontoDto, nullable: true }) desconto!: DescontoDto | null;
  @ApiProperty({ type: FormasAceitasDto }) formas!: FormasAceitasDto;
}

export class ConsultaDaVitrineDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoriaId?: string;
}

export class PixDoPedidoDto {
  @ApiProperty() copiaECola!: string;
  @ApiProperty() qrCode!: string;
  @instante() expiraEm!: string;
}

export class PedidoNoAppDto extends PedidoDto {
  @ApiProperty({ type: PixDoPedidoDto, nullable: true, description: 'Só enquanto dá para pagar.' })
  pix!: PixDoPedidoDto | null;
}
