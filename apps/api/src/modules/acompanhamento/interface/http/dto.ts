import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { LIMITE_DE_PASSOS, TAMANHO_MAXIMO_DO_PASSO } from '../../domain/proximos-passos';
import {
  SITUACOES_DA_META,
  type SituacaoDaMeta,
  TIPOS_DE_META,
  type TipoDeMeta,
} from '../../domain/meta';

/** O mesmo limite dos objetivos no cadastro do aluno. */
const TAMANHO_MAXIMO_DO_OBJETIVO = 500;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export class DefinirMetaDto {
  @ApiProperty({ enum: TIPOS_DE_META, example: 'gordura' })
  @IsIn(TIPOS_DE_META)
  tipo!: TipoDeMeta;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 120,
    description: 'Só no tipo `carga`: o exercício.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  exercicio?: string | null;

  @ApiProperty({
    example: 19,
    description: 'Na unidade do tipo: %, kg ou treinos por semana. Uma casa decimal.',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  valorInicial!: number;

  @ApiProperty({ example: 17.5 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  valorAlvo!: number;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'O dia do valor inicial (sem valor, hoje).',
  })
  @IsOptional()
  @Matches(DATA)
  inicio?: string | null;

  @ApiProperty({ type: String, format: 'date', example: '2027-04-30' })
  @Matches(DATA)
  prazo!: string;
}

export class MetaDoAlunoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: TIPOS_DE_META })
  tipo!: TipoDeMeta;

  @ApiProperty({ type: String, nullable: true })
  exercicio!: string | null;

  @ApiProperty()
  valorInicial!: number;

  @ApiProperty()
  valorAlvo!: number;

  @ApiProperty({ type: String, format: 'date' })
  inicio!: string;

  @ApiProperty({ type: String, format: 'date' })
  prazo!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  atualizadaEm!: string;
}

export class MedidaAtualDto {
  @ApiProperty()
  valor!: number;

  @ApiProperty({ type: String, format: 'date' })
  dia!: string;
}

export class ProgressoDaMetaDto {
  @ApiProperty({ type: MedidaAtualDto, nullable: true })
  atual!: MedidaAtualDto | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Do início à meta, de 0 a 1.' })
  fracao!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: 'Por mês, no sentido da meta.' })
  ritmoAtual!: number | null;

  @ApiProperty({ type: Number, nullable: true })
  ritmoNecessario!: number | null;

  @ApiProperty({ enum: SITUACOES_DA_META })
  situacao!: SituacaoDaMeta;

  @ApiProperty({ example: 'dentro do prazo' })
  situacaoTexto!: string;
}

export class MetaComProgressoDto {
  @ApiProperty({ type: MetaDoAlunoDto })
  meta!: MetaDoAlunoDto;

  @ApiProperty({ type: ProgressoDaMetaDto })
  progresso!: ProgressoDaMetaDto;

  @ApiProperty({ example: 'Reduzir gordura para 17,5% até 30/04/2027' })
  frase!: string;
}

export class MetaDoAcompanhamentoDto {
  @ApiProperty({ type: MetaComProgressoDto, nullable: true })
  meta!: MetaComProgressoDto | null;

  @ApiProperty({
    description:
      'Há meta de composição corporal (gordura, peso ou massa magra), oculta para quem não tem `saude:avaliacoes:ver`.',
  })
  restrita!: boolean;

  @ApiProperty({
    type: [String],
    description: 'Exercícios da ficha ativa e com carga registrada (meta de carga).',
  })
  exercicios!: string[];
}

export class ConsultaDoValorInicialDto {
  @ApiProperty({ enum: TIPOS_DE_META })
  @IsIn(TIPOS_DE_META)
  tipo!: TipoDeMeta;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  exercicio?: string;
}

export class ValorInicialDto {
  @ApiProperty({
    type: MedidaAtualDto,
    nullable: true,
    description: 'A última avaliação, a última carga ou a média semanal; nulo sem dado.',
  })
  medida!: MedidaAtualDto | null;
}

export class GeracaoDoPdfDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  geradoEm!: string;

  @ApiProperty({ example: 'Diego Martins' })
  geradoPorNome!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  enviadoEm!: string | null;
}

export class PreviaDoPdfDto {
  @ApiProperty({ type: [String], description: 'Próximos passos sugeridos pelas regras.' })
  passos!: string[];

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Objetivos do cadastro do aluno: o valor inicial do campo "Objetivo" do PDF.',
  })
  objetivo!: string | null;

  @ApiProperty()
  temMeta!: boolean;

  @ApiProperty({ type: [GeracaoDoPdfDto] })
  geracoes!: GeracaoDoPdfDto[];
}

export class GerarPdfDto {
  @ApiProperty({
    type: [String],
    maxItems: LIMITE_DE_PASSOS,
    description: `Os próximos passos, como o professor deixou (até ${TAMANHO_MAXIMO_DO_PASSO} caracteres cada).`,
  })
  @IsArray()
  @ArrayMaxSize(LIMITE_DE_PASSOS)
  @IsString({ each: true })
  @MaxLength(TAMANHO_MAXIMO_DO_PASSO, { each: true })
  passos!: string[];

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: TAMANHO_MAXIMO_DO_OBJETIVO,
    description:
      'Objetivo impresso no PDF. Ausente: os objetivos do cadastro do aluno; vazio: sem objetivo.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(TAMANHO_MAXIMO_DO_OBJETIVO)
  objetivo?: string | null;
}

export class PdfProntoDto extends GeracaoDoPdfDto {
  @ApiProperty({ example: 'acompanhamento-pedro-almeida-2026-12-10.pdf' })
  nomeDoArquivo!: string;

  @ApiProperty({ description: 'URL assinada, de curta duração.' })
  url!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  expiraEm!: string;
}

export class UrlDoPdfDto {
  @ApiProperty({ description: 'URL assinada, de curta duração.' })
  url!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  expiraEm!: string;
}
