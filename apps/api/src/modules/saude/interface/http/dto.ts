import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
  ValidateIf,
} from 'class-validator';
import {
  CAMPOS_DE_MEDIDA,
  type CampoDeMedida,
  LIMITES,
  type SituacaoDaAvaliacao,
  SITUACOES_DA_AVALIACAO,
  TAMANHO_MAXIMO_DAS_RESTRICOES,
} from '../../domain/avaliacao';

const inteiroNulo = () => ApiProperty({ type: 'integer', nullable: true });
const textoNulo = () => ApiProperty({ type: String, nullable: true });
const data = () => ApiProperty({ type: String, format: 'date', example: '2026-11-12' });

/** Medida opcional: ausente ou nula é "não medida"; o domínio confere o obrigatório e a faixa. */
const medidaOpcional = (campo: CampoDeMedida, description: string): PropertyDecorator => {
  const { minimo, maximo } = LIMITES[campo];
  const decoradores = [
    ApiPropertyOptional({
      type: 'integer',
      nullable: true,
      minimum: minimo,
      maximum: maximo,
      description,
    }),
    ValidateIf((_dto, valor) => valor !== null && valor !== undefined),
    IsInt(),
    Min(minimo),
    Max(maximo),
  ];
  return (alvo, chave) => {
    for (const decorar of decoradores) {
      decorar(alvo, chave);
    }
  };
};

export class NovaAvaliacaoDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  alunoId!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Professor ou nutricionista (T26a). Sem valor, o funcionário do usuário.',
  })
  @IsOptional()
  @IsUUID('4')
  avaliadorId?: string;

  @ApiPropertyOptional({ type: String, format: 'date', description: 'Sem valor, hoje.' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  data?: string;

  @medidaOpcional('peso', 'Peso em décimos de kg (824 = 82,4 kg).')
  pesoDecimos?: number | null;

  @medidaOpcional('altura', 'Altura em cm.')
  alturaCm?: number | null;

  @medidaOpcional('gordura', 'Gordura em décimos de % (182 = 18,2%).')
  gorduraDecimos?: number | null;

  @medidaOpcional('massaMagra', 'Massa magra em décimos de kg.')
  massaMagraDecimos?: number | null;

  @medidaOpcional('cintura', 'Cintura em décimos de cm.')
  cinturaDecimos?: number | null;

  @medidaOpcional('quadril', 'Quadril em décimos de cm.')
  quadrilDecimos?: number | null;

  @medidaOpcional('braco', 'Braço em décimos de cm.')
  bracoDecimos?: number | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: TAMANHO_MAXIMO_DAS_RESTRICOES,
    description: 'Lesões ou restrições.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(TAMANHO_MAXIMO_DAS_RESTRICOES)
  restricoes?: string | null;

  @ApiProperty({ description: 'Autorização do aluno (consentimento `dados_de_saude`).' })
  @IsBoolean()
  alunoAutorizou!: boolean;

  @ApiPropertyOptional({ description: 'Sem valor, o padrão da configuração.' })
  @IsOptional()
  @IsBoolean()
  mostrarNoApp?: boolean;
}

export class AvaliacaoCriadaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
}

export class PedidoDeImcDto {
  @ApiProperty({ type: 'integer', example: 824 })
  @IsInt()
  @Min(LIMITES.peso.minimo)
  @Max(LIMITES.peso.maximo)
  pesoDecimos!: number;

  @ApiProperty({ type: 'integer', example: 178 })
  @IsInt()
  @Min(LIMITES.altura.minimo)
  @Max(LIMITES.altura.maximo)
  alturaCm!: number;
}

export class ImcDto {
  @ApiProperty({ type: 'integer', example: 260, description: 'IMC em décimos (260 = 26,0).' })
  imcDecimos!: number;
}

export class AutorizacaoDoAlunoDto {
  @ApiProperty({ description: 'O aluno já autorizou o tratamento de dados de saúde.' })
  autorizado!: boolean;
}

export class ResumoDasAvaliacoesDto {
  @ApiProperty({ type: 'integer' }) avaliacoesNoMes!: number;
  @ApiProperty({ type: 'integer' }) metaMensal!: number;
  @ApiProperty({ type: 'integer', description: 'Alunos com a última avaliação vencida.' })
  aRefazer!: number;
  @ApiProperty({ type: 'integer' }) comRestricao!: number;
  @ApiProperty({ type: 'integer' }) semAvaliacao!: number;
  @ApiProperty({ type: 'integer' }) periodicidadeDias!: number;
}

export class ConsultaDeAvaliacoesDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  cursor?: string;

  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number;
}

export class AvaliacaoNaListaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) alunoId!: string;
  @ApiProperty() alunoNome!: string;
  @data() data!: string;
  @inteiroNulo() pesoDecimos!: number | null;
  @inteiroNulo() gorduraDecimos!: number | null;
  @ApiProperty({ enum: SITUACOES_DA_AVALIACAO }) situacao!: SituacaoDaAvaliacao;
  @inteiroNulo() venceEmDias!: number | null;
}

export class PaginaDeAvaliacoesDto {
  @ApiProperty({ type: [AvaliacaoNaListaDto] }) itens!: AvaliacaoNaListaDto[];
  @textoNulo() proximoCursor!: string | null;
}

class MedidasDto {
  @ApiProperty({ type: 'integer' }) pesoDecimos!: number;
  @ApiProperty({ type: 'integer' }) alturaCm!: number;
  @ApiProperty({ type: 'integer' }) imcDecimos!: number;
  @inteiroNulo() gorduraDecimos!: number | null;
  @inteiroNulo() massaMagraDecimos!: number | null;
  @inteiroNulo() cinturaDecimos!: number | null;
  @inteiroNulo() quadrilDecimos!: number | null;
  @inteiroNulo() bracoDecimos!: number | null;
}

export class AvaliacaoAbertaDto extends MedidasDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) alunoId!: string;
  @ApiProperty() alunoNome!: string;
  @ApiProperty() avaliadorNome!: string;
  @data() data!: string;
  @textoNulo() restricoes!: string | null;
  @ApiProperty() mostrarNoApp!: boolean;
  @ApiProperty({ enum: SITUACOES_DA_AVALIACAO }) situacao!: SituacaoDaAvaliacao;
  @inteiroNulo() venceEmDias!: number | null;
}

export class VariacoesDto {
  @inteiroNulo() pesoDecimos!: number | null;
  @inteiroNulo() gorduraDecimos!: number | null;
  @inteiroNulo() massaMagraDecimos!: number | null;
}

export class AvaliacaoNoAppDto extends MedidasDto {
  @data() data!: string;
  @ApiProperty() avaliadorNome!: string;
  @textoNulo() restricoes!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'Bioimpedância' })
  tipo?: string | null;
  @ApiProperty({
    type: VariacoesDto,
    description: 'Mudança em relação à avaliação anterior visível no app.',
  })
  variacoes!: VariacoesDto;
}

export class UltimaAvaliacaoDto {
  @ApiProperty({ type: AvaliacaoNoAppDto, nullable: true })
  avaliacao!: AvaliacaoNoAppDto | null;
}

// ---------- Configuração ----------

export class ConfiguracaoDeAvaliacoesDto {
  @ApiProperty({ type: 'integer', example: 90 })
  @IsInt()
  periodicidadeDias!: number;

  @ApiProperty({ type: 'integer', example: 10 })
  @IsInt()
  avisoAntesDias!: number;

  @ApiProperty({ enum: CAMPOS_DE_MEDIDA, enumName: 'CampoDeMedida', isArray: true })
  @IsArray()
  @ArrayMaxSize(CAMPOS_DE_MEDIDA.length)
  @IsIn(CAMPOS_DE_MEDIDA, { each: true })
  camposObrigatorios!: CampoDeMedida[];

  @ApiProperty()
  @IsBoolean()
  mostrarNoAppPorPadrao!: boolean;

  @ApiProperty({ type: 'integer', example: 40 })
  @IsInt()
  metaMensal!: number;
}

export class OpcoesDaAvaliacaoDto extends ConfiguracaoDeAvaliacoesDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'O funcionário do usuário, se ele avalia; senão, a tela pede o avaliador.',
  })
  avaliadorPadraoId!: string | null;
}

export class TipoQueVeAvaliacoesDto {
  @ApiProperty({ format: 'uuid' }) tipoDeAcessoId!: string;
  @ApiProperty() nome!: string;
  @textoNulo() chave!: string | null;
  @ApiProperty() pode!: boolean;
}

export class QuemPodeVerDto {
  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  tipoDeAcessoIds!: string[];
}
