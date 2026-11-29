import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  LINHAS_GUARDADAS_DA_IMPORTACAO,
  PASSO_FINAL,
  SITUACOES_DO_PASSO,
  type SituacaoDoPasso,
  TOTAL_DE_PASSOS,
} from '../../../domain/primeiros-passos';

const SITUACOES_DA_LINHA = ['pulada', 'para_corrigir'] as const;

export class PassoRegistradoDto {
  @ApiProperty({ minimum: 1, maximum: TOTAL_DE_PASSOS })
  @IsInt()
  @Min(1)
  @Max(TOTAL_DE_PASSOS)
  passo!: number;

  @ApiProperty({ enum: SITUACOES_DO_PASSO })
  @IsIn(SITUACOES_DO_PASSO)
  situacao!: SituacaoDoPasso;
}

export class PlanoDoAssistenteDto {
  @ApiProperty({ example: 'mensal', maxLength: 40 })
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  chave!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  planoId!: string;
}

export class LinhaParaCorrigirDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  linha!: number;

  @ApiProperty({ enum: SITUACOES_DA_LINHA })
  @IsIn(SITUACOES_DA_LINHA)
  situacao!: 'pulada' | 'para_corrigir';

  @ApiProperty({ maxLength: 200, description: 'Sem nome nem CPF do aluno.' })
  @IsString()
  @MaxLength(200)
  motivo!: string;
}

export class ImportacaoDoAssistenteDto {
  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  criados!: number;

  @ApiProperty({ minimum: 0, description: 'Total, mesmo que a lista de linhas venha cortada.' })
  @IsInt()
  @Min(0)
  linhasComProblema!: number;

  @ApiProperty({ type: [LinhaParaCorrigirDto], maxItems: LINHAS_GUARDADAS_DA_IMPORTACAO })
  @IsArray()
  @ArrayMaxSize(LINHAS_GUARDADAS_DA_IMPORTACAO)
  @ValidateNested({ each: true })
  @Type(() => LinhaParaCorrigirDto)
  linhas!: LinhaParaCorrigirDto[];
}

export class ProgressoDosPrimeirosPassosDto {
  @ApiProperty({ minimum: 1, maximum: PASSO_FINAL, description: '6 é "Tudo pronto".' })
  @IsInt()
  @Min(1)
  @Max(PASSO_FINAL)
  passoAtual!: number;

  @ApiProperty({ type: [PassoRegistradoDto] })
  @IsArray()
  @ArrayMaxSize(TOTAL_DE_PASSOS)
  @ValidateNested({ each: true })
  @Type(() => PassoRegistradoDto)
  situacoes!: PassoRegistradoDto[];

  @ApiProperty({ type: [PlanoDoAssistenteDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => PlanoDoAssistenteDto)
  planos!: PlanoDoAssistenteDto[];

  @ApiProperty({ type: [String], description: 'Funcionários cadastrados no passo 3.' })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  funcionarioIds!: string[];

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  @ValidateIf((_dto, valor) => valor !== null)
  @IsUUID()
  dispositivoId!: string | null;

  @ApiProperty({ type: ImportacaoDoAssistenteDto, nullable: true })
  @ValidateIf((_dto, valor) => valor !== null)
  @ValidateNested()
  @Type(() => ImportacaoDoAssistenteDto)
  importacao!: ImportacaoDoAssistenteDto | null;
}

export class EstadoDosPrimeirosPassosDto extends ProgressoDosPrimeirosPassosDto {
  @ApiProperty({ description: 'A academia está configurada.' })
  concluido!: boolean;
}
