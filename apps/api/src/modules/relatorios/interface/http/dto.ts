import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CHAVES_DE_PERIODO, type ChaveDePeriodo } from '../../../financeiro/domain/financeiro';
import {
  type FormatoDeExportacao,
  FORMATOS_DE_EXPORTACAO,
  SITUACOES_DA_EXPORTACAO,
  type SituacaoDaExportacao,
} from '../../application/portas';
import {
  type FormatoDoValor,
  FORMATOS_DO_VALOR,
  type TipoDeColunaDoRelatorio,
  TIPOS_DE_COLUNA_DO_RELATORIO,
  type TipoDeGrafico,
  TIPOS_DE_GRAFICO,
} from '../../application/resultados';
import {
  CHAVES_DE_BLOCO,
  CHAVES_DE_TABELA,
  CHAVES_DE_TIPO,
  type ChaveDeBloco,
  type ChaveDeTabela,
  type TipoDeRelatorio,
} from '../../domain/catalogo';
import { type Agrupamento, AGRUPAMENTOS } from '../../domain/periodos';

const DIA = /^\d{4}-\d{2}-\d{2}$/;

// --- consultas -------------------------------------------------------------------------------

export class ConsultaDasOpcoesDto {
  @ApiPropertyOptional({ enum: CHAVES_DE_PERIODO, description: 'Atalho de período do Financeiro.' })
  @IsOptional()
  @IsIn(CHAVES_DE_PERIODO)
  periodo?: ChaveDePeriodo;

  @ApiPropertyOptional({ example: '2026-06-01' })
  @IsOptional()
  @Matches(DIA)
  de?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @Matches(DIA)
  ate?: string;
}

export class FiltrosDoRelatorioDto {
  @ApiProperty({ example: '2026-06-01' })
  @Matches(DIA)
  de!: string;

  @ApiProperty({ example: '2026-11-30' })
  @Matches(DIA)
  ate!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  unidadeId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  planoId?: string;

  @ApiPropertyOptional({ example: 'pix', description: 'pix, cartao, boleto, dinheiro ou link.' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  forma?: string;

  @ApiProperty({ enum: AGRUPAMENTOS })
  @IsIn(AGRUPAMENTOS)
  agrupar!: Agrupamento;
}

export class FiltrosSalvosDto extends FiltrosDoRelatorioDto {
  @ApiProperty({ enum: CHAVES_DE_TIPO })
  @IsIn(CHAVES_DE_TIPO)
  tipo!: TipoDeRelatorio;
}

export class NovoRelatorioSalvoDto {
  @ApiProperty({ example: 'Semestre no Centro', maxLength: 60 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  nome!: string;

  @ApiProperty({ type: () => FiltrosSalvosDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => FiltrosSalvosDto)
  filtros!: FiltrosSalvosDto;
}

export class NovaExportacaoDto {
  @ApiProperty({ enum: FORMATOS_DE_EXPORTACAO })
  @IsIn(FORMATOS_DE_EXPORTACAO)
  formato!: FormatoDeExportacao;

  @ApiProperty({ type: () => FiltrosSalvosDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => FiltrosSalvosDto)
  filtros!: FiltrosSalvosDto;

  @ApiPropertyOptional({
    enum: CHAVES_DE_TABELA,
    description:
      'Só esta tabela. Sem ela, o relatório inteiro: um bloco por aba e a tabela do tipo.',
  })
  @IsOptional()
  @IsIn(CHAVES_DE_TABELA)
  tabela?: ChaveDeTabela;
}

// --- respostas -------------------------------------------------------------------------------

class ItemComIdDoRelatorioDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  nome!: string;
}

class FormaDoFiltroDoRelatorioDto {
  @ApiProperty({ type: String })
  chave!: string;

  @ApiProperty({ type: String })
  rotulo!: string;
}

class AgrupamentoDoRelatorioDto {
  @ApiProperty({ enum: AGRUPAMENTOS })
  chave!: Agrupamento;

  @ApiProperty({ type: String })
  rotulo!: string;
}

class PeriodoDoRelatorioDto {
  @ApiProperty({ type: String })
  de!: string;

  @ApiProperty({ type: String })
  ate!: string;
}

class TipoDeRelatorioDto {
  @ApiProperty({ enum: CHAVES_DE_TIPO })
  chave!: TipoDeRelatorio;

  @ApiProperty({ type: String })
  rotulo!: string;

  @ApiProperty({ enum: CHAVES_DE_TABELA, description: 'Tabela detalhada do tipo.' })
  tabela!: ChaveDeTabela;
}

class BlocoDisponivelDto {
  @ApiProperty({ enum: CHAVES_DE_BLOCO })
  chave!: ChaveDeBloco;

  @ApiProperty({ type: String })
  titulo!: string;
}

class RelatorioProntoDto {
  @ApiProperty({ enum: CHAVES_DE_TABELA })
  chave!: ChaveDeTabela;

  @ApiProperty({ type: String })
  titulo!: string;
}

class GrupoDeProntosDto {
  @ApiProperty({ type: String })
  titulo!: string;

  @ApiProperty({ type: () => [RelatorioProntoDto] })
  itens!: RelatorioProntoDto[];
}

export class OpcoesDosRelatoriosDto {
  @ApiProperty({ type: () => PeriodoDoRelatorioDto })
  periodo!: PeriodoDoRelatorioDto;

  @ApiProperty({ type: () => [ItemComIdDoRelatorioDto] })
  unidades!: ItemComIdDoRelatorioDto[];

  @ApiProperty({ type: () => [ItemComIdDoRelatorioDto] })
  planos!: ItemComIdDoRelatorioDto[];

  @ApiProperty({ type: () => [FormaDoFiltroDoRelatorioDto] })
  formas!: FormaDoFiltroDoRelatorioDto[];

  @ApiProperty({ type: () => [AgrupamentoDoRelatorioDto] })
  agrupamentos!: AgrupamentoDoRelatorioDto[];

  @ApiProperty({ type: () => [TipoDeRelatorioDto] })
  tipos!: TipoDeRelatorioDto[];

  @ApiProperty({
    type: () => [BlocoDisponivelDto],
    description: 'Sem os de módulo desligado nem os sem permissão do dono do dado.',
  })
  blocos!: BlocoDisponivelDto[];

  @ApiProperty({ type: () => [GrupoDeProntosDto] })
  prontos!: GrupoDeProntosDto[];
}

class SerieDoBlocoDto {
  @ApiProperty({ type: String })
  nome!: string;

  @ApiProperty({ type: [Number] })
  valores!: number[];
}

export class BlocoDoRelatorioDto {
  @ApiProperty({ enum: CHAVES_DE_BLOCO })
  chave!: ChaveDeBloco;

  @ApiProperty({ type: String })
  titulo!: string;

  @ApiProperty({ type: String })
  subtitulo!: string;

  @ApiProperty({ enum: TIPOS_DE_GRAFICO })
  grafico!: TipoDeGrafico;

  @ApiProperty({ enum: FORMATOS_DO_VALOR })
  formato!: FormatoDoValor;

  @ApiProperty({ type: [String] })
  categorias!: string[];

  @ApiProperty({ type: () => [SerieDoBlocoDto] })
  series!: SerieDoBlocoDto[];

  @ApiProperty({ type: Number, nullable: true })
  destaque!: number | null;

  @ApiProperty({ type: String, nullable: true })
  destaqueTexto!: string | null;

  @ApiProperty({ type: Boolean })
  vazio!: boolean;
}

class ColunaDoRelatorioDto {
  @ApiProperty({ type: String })
  chave!: string;

  @ApiProperty({ type: String })
  rotulo!: string;

  @ApiProperty({ enum: TIPOS_DE_COLUNA_DO_RELATORIO })
  tipo!: TipoDeColunaDoRelatorio;
}

class LinhaDaTabelaDeRelatorioDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: { oneOf: [{ type: 'string' }, { type: 'number' }], nullable: true },
    description: 'Valor por `chave` de coluna.',
  })
  celulas!: Record<string, string | number | null>;

  @ApiProperty({
    type: () => PeriodoDoRelatorioDto,
    nullable: true,
    description: 'Intervalo do "Detalhar" (tabela lancamentos).',
  })
  detalhe!: PeriodoDoRelatorioDto | null;
}

export class TabelaDoRelatorioDto {
  @ApiProperty({ enum: CHAVES_DE_TABELA })
  chave!: ChaveDeTabela;

  @ApiProperty({ type: String })
  titulo!: string;

  @ApiProperty({ type: String })
  subtitulo!: string;

  @ApiProperty({ type: () => [ColunaDoRelatorioDto] })
  colunas!: ColunaDoRelatorioDto[];

  @ApiProperty({ type: () => [LinhaDaTabelaDeRelatorioDto] })
  linhas!: LinhaDaTabelaDeRelatorioDto[];

  @ApiProperty({
    type: 'object',
    additionalProperties: { oneOf: [{ type: 'string' }, { type: 'number' }], nullable: true },
    nullable: true,
  })
  total!: Record<string, string | number | null> | null;

  @ApiProperty({ type: String, nullable: true })
  aviso!: string | null;
}

export class RelatorioSalvoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String })
  nome!: string;

  @ApiProperty({ type: () => FiltrosSalvosDto })
  filtros!: FiltrosSalvosDto;

  @ApiProperty({ type: String, format: 'date-time' })
  criadoEm!: string;
}

export class ExportacaoDoRelatorioDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: FORMATOS_DE_EXPORTACAO })
  formato!: FormatoDeExportacao;

  @ApiProperty({ enum: SITUACOES_DA_EXPORTACAO })
  situacao!: SituacaoDaExportacao;

  @ApiProperty({ type: String })
  nomeDoArquivo!: string;

  @ApiProperty({ type: String, nullable: true, description: 'URL assinada, quando pronta.' })
  url!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiraEm!: string | null;
}
