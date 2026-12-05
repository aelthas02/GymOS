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
import { FORMAS_DO_BALCAO, type FormaDoBalcao } from '../../../cobranca/domain/pagamento';
import type { DiaRelativo } from '../../application/consultas';
import type { EstadoDaCelula } from '../../application/painel-da-nutricao';
import { FORMATO_DE_HORARIO } from '../../domain/agenda';
import {
  SITUACOES_DA_CONSULTA,
  type SituacaoDaConsulta,
  TIPOS_DE_CONSULTA,
  type TipoDeConsulta,
} from '../../domain/consulta';
import {
  LIMITES_DO_PLANO,
  SITUACOES_DO_PLANO,
  SITUACOES_ESCOLHIDAS,
  type SituacaoDoPlano,
  type SituacaoEscolhida,
} from '../../domain/plano-alimentar';

const FORMATO_DE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const DIAS_RELATIVOS: readonly DiaRelativo[] = ['hoje', 'amanha', 'outro'];
const ESTADOS_DA_CELULA: readonly EstadoDaCelula[] = ['livre', 'almoco', ...SITUACOES_DA_CONSULTA];

const data = () => ApiProperty({ type: String, format: 'date', example: '2026-11-19' });
const horario = () => ApiProperty({ type: String, example: '09:00' });
const inteiro = () => ApiProperty({ type: 'integer' });
const textoNulo = () => ApiProperty({ type: String, nullable: true });
const uuidNulo = () => ApiProperty({ type: String, format: 'uuid', nullable: true });
const instanteNulo = () => ApiProperty({ type: String, format: 'date-time', nullable: true });
const situacaoDaConsulta = () =>
  ApiProperty({ enum: SITUACOES_DA_CONSULTA, enumName: 'SituacaoDaConsulta' });
const tipoDeConsulta = () => ApiProperty({ enum: TIPOS_DE_CONSULTA, enumName: 'TipoDeConsulta' });
const situacaoDoPlano = () =>
  ApiProperty({ enum: SITUACOES_DO_PLANO, enumName: 'SituacaoDoPlano' });

export class CriadoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
}

// ---------- Painel ----------

export class ResumoDaNutricaoDto {
  @ApiProperty({ type: 'integer', description: 'Realizadas e a realizar nesta semana.' })
  consultasNaSemana!: number;
  @inteiro() canceladasOuFaltas!: number;
  @inteiro() planosAtivos!: number;
  @inteiro() receitaNoMesCentavos!: number;
  @data() mes!: string;
  @inteiro() retornosPendentes!: number;
  @inteiro() diasParaORetorno!: number;
}

export class ConsultaDaGradeDeNutricaoDto {
  @ApiProperty({ enum: ESTADOS_DA_CELULA, enumName: 'EstadoDaCelulaDaAgenda' })
  estado!: EstadoDaCelula;
  @uuidNulo() consultaId!: string | null;
  @textoNulo() nome!: string | null;
  @ApiProperty({ type: 'integer', description: 'Outras consultas na mesma hora.' })
  outras!: number;
}

export class LinhaDaGradeDeNutricaoDto {
  @inteiro() hora!: number;
  @ApiProperty({ type: [ConsultaDaGradeDeNutricaoDto] })
  celulas!: ConsultaDaGradeDeNutricaoDto[];
}

export class TotaisDaSemanaDeNutricaoDto {
  @inteiro() realizadas!: number;
  @inteiro() aRealizar!: number;
  @inteiro() canceladas!: number;
  @inteiro() naoCompareceu!: number;
}

export class NutricionistaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
}

export class GradeDeNutricaoDto {
  @ApiProperty({ type: NutricionistaDto, nullable: true })
  profissional!: NutricionistaDto | null;
  @ApiProperty({ type: 'array', items: { type: 'integer' }, description: '1 é segunda-feira.' })
  diasDeAtendimento!: number[];
  @horario() inicio!: string;
  @horario() fim!: string;
  @ApiProperty({ type: String, format: 'date', description: 'A segunda-feira da semana.' })
  semana!: string;
  @data() hoje!: string;
  @ApiProperty({ type: [String], format: 'date' }) dias!: string[];
  @ApiProperty({ type: [LinhaDaGradeDeNutricaoDto] }) linhas!: LinhaDaGradeDeNutricaoDto[];
  @ApiProperty({ type: TotaisDaSemanaDeNutricaoDto }) totais!: TotaisDaSemanaDeNutricaoDto;
}

export class ConsultaDaSemanaQueryDto {
  @ApiPropertyOptional({ type: String, format: 'date', description: 'Qualquer dia da semana.' })
  @IsOptional()
  @Matches(FORMATO_DE_DATA)
  semana?: string;
}

export class DiaQueryDto {
  @data()
  @Matches(FORMATO_DE_DATA)
  data!: string;
}

export class HorariosLivresDto {
  @ApiProperty({ type: [String], example: ['08:00', '09:00'] }) horarios!: string[];
}

// ---------- Consultas ----------

export class ConsultaDeNutricaoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) alunoId!: string;
  @ApiProperty() alunoNome!: string;
  @tipoDeConsulta() tipo!: TipoDeConsulta;
  @situacaoDaConsulta() situacao!: SituacaoDaConsulta;
  @data() data!: string;
  @horario() horario!: string;
  @ApiProperty({ enum: DIAS_RELATIVOS, enumName: 'DiaRelativo' }) dia!: DiaRelativo;
}

export class PagamentoDaConsultaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @inteiro() valorCentavos!: number;
  @ApiProperty() forma!: string;
  @ApiProperty() estornado!: boolean;
}

export class ConsultaDeNutricaoAbertaDto extends ConsultaDeNutricaoDto {
  @ApiProperty() profissionalNome!: string;
  @instanteNulo() checkInEm!: string | null;
  @ApiProperty() faltaNoCancelamento!: boolean;
  @ApiProperty({ type: PagamentoDaConsultaDto, nullable: true })
  pagamento!: PagamentoDaConsultaDto | null;
  @ApiProperty() podeConfirmar!: boolean;
  @ApiProperty() podeRegistrarPresenca!: boolean;
  @ApiProperty() podeRemarcar!: boolean;
  @ApiProperty() podeCancelar!: boolean;
  @ApiProperty() podeCobrar!: boolean;
}

export class HorarioDaConsultaDto {
  @data()
  @Matches(FORMATO_DE_DATA)
  data!: string;

  @horario()
  @Matches(FORMATO_DE_HORARIO)
  horario!: string;
}

export class NovaConsultaDto extends HorarioDaConsultaDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  alunoId!: string;

  @ApiPropertyOptional({
    enum: TIPOS_DE_CONSULTA,
    enumName: 'TipoDeConsulta',
    description: 'Sem valor: "primeira" para quem nunca teve consulta realizada.',
  })
  @IsOptional()
  @IsIn(TIPOS_DE_CONSULTA)
  tipo?: TipoDeConsulta;
}

export class PagamentoDeConsultaDto {
  @ApiProperty({ type: 'integer', minimum: 1, example: 15000 })
  @IsInt()
  @Min(1)
  @Max(10_000_000)
  valorCentavos!: number;

  @ApiProperty({ enum: FORMAS_DO_BALCAO })
  @IsIn(FORMAS_DO_BALCAO)
  forma!: FormaDoBalcao;

  @ApiPropertyOptional({ type: 'integer', minimum: 0, description: 'Taxa da maquininha.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  taxaCentavos?: number;
}

export class PagamentoRegistradoDaConsultaDto {
  @ApiProperty({ format: 'uuid' }) pagamentoId!: string;
}

export class CancelamentoDaConsultaDto {
  @ApiProperty({ description: 'O cancelamento fora do prazo conta como falta.' })
  geraFalta!: boolean;
}

// ---------- Planos alimentares ----------

export class ConsultaDePlanosQueryDto {
  @ApiPropertyOptional({ type: 'integer', minimum: 1, maximum: 50, default: 4 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limite?: number;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  cursor?: string;
}

export class PlanoAlimentarNaListaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) alunoId!: string;
  @ApiProperty() alunoNome!: string;
  @situacaoDoPlano() situacao!: SituacaoDoPlano;
  @ApiProperty({ description: 'Já foi enviado ao app.' }) enviado!: boolean;
  @ApiProperty({ type: String, nullable: true, description: 'Nulo sem a autorização do aluno.' })
  objetivo!: string | null;
  @ApiProperty({ type: 'integer', nullable: true }) kcal!: number | null;
}

export class PaginaDePlanosAlimentaresDto {
  @ApiProperty({ type: [PlanoAlimentarNaListaDto] }) itens!: PlanoAlimentarNaListaDto[];
  @uuidNulo() proximoCursor!: string | null;
}

export class PlanoAlimentarAbertoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) alunoId!: string;
  @ApiProperty() alunoNome!: string;
  @ApiProperty() profissionalNome!: string;
  @situacaoDoPlano() situacao!: SituacaoDoPlano;
  @ApiProperty() objetivo!: string;
  @inteiro() kcal!: number;
  @textoNulo() orientacoes!: string | null;
  @ApiProperty({ type: String, format: 'date-time' }) criadoEm!: string;
  @instanteNulo() enviadoEm!: string | null;
}

export class NovoPlanoAlimentarDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  alunoId!: string;

  @ApiProperty({ example: 'Emagrecimento', maxLength: LIMITES_DO_PLANO.objetivo })
  @IsString()
  @MaxLength(LIMITES_DO_PLANO.objetivo)
  objetivo!: string;

  @ApiProperty({
    type: 'integer',
    minimum: LIMITES_DO_PLANO.kcalMinimo,
    maximum: LIMITES_DO_PLANO.kcalMaximo,
  })
  @IsInt()
  @Min(LIMITES_DO_PLANO.kcalMinimo)
  @Max(LIMITES_DO_PLANO.kcalMaximo)
  kcal!: number;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: LIMITES_DO_PLANO.orientacoes })
  @IsOptional()
  @IsString()
  @MaxLength(LIMITES_DO_PLANO.orientacoes)
  orientacoes?: string | null;

  @ApiProperty({ description: 'O aluno autorizou o registro de dado de saúde.' })
  @IsBoolean()
  alunoAutorizou!: boolean;

  @ApiProperty()
  @IsBoolean()
  enviarAoApp!: boolean;
}

export class SituacaoDoPlanoAlimentarDto {
  @ApiProperty({ enum: SITUACOES_ESCOLHIDAS })
  @IsIn(SITUACOES_ESCOLHIDAS)
  situacao!: SituacaoEscolhida;
}

// ---------- Configuração ----------

export class ConfiguracaoDeNutricaoDto {
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  @ValidateIf((_dto, valor) => valor !== null)
  @IsUUID('4')
  profissionalId!: string | null;

  @ApiProperty({
    type: 'array',
    items: { type: 'integer' },
    description: '1 é segunda-feira e 7 é domingo.',
  })
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  diasDeAtendimento!: number[];

  @horario()
  @Matches(FORMATO_DE_HORARIO)
  inicio!: string;

  @ApiProperty({ type: String, description: 'Último horário de início.', example: '17:00' })
  @Matches(FORMATO_DE_HORARIO)
  fim!: string;

  @inteiro()
  @IsInt()
  duracaoMinutos!: number;

  @textoNulo()
  @ValidateIf((_dto, valor) => valor !== null)
  @Matches(FORMATO_DE_HORARIO)
  almocoInicio!: string | null;

  @textoNulo()
  @ValidateIf((_dto, valor) => valor !== null)
  @Matches(FORMATO_DE_HORARIO)
  almocoFim!: string | null;

  @inteiro()
  @IsInt()
  cancelamentoSemPenalidadeHoras!: number;

  @ApiProperty()
  @IsBoolean()
  faltaAutomatica!: boolean;

  @ApiProperty({ type: 'integer', description: '0 desliga o lembrete.' })
  @IsInt()
  lembreteHorasAntes!: number;
}

export class ConfiguracaoDaAgendaDeNutricaoDto extends ConfiguracaoDeNutricaoDto {
  @ApiProperty({ type: NutricionistaDto, nullable: true })
  profissional!: NutricionistaDto | null;

  @ApiProperty({ type: [NutricionistaDto] })
  profissionais!: NutricionistaDto[];
}

// ---------- App do aluno ----------

export class ConsultaNoAppDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @tipoDeConsulta() tipo!: TipoDeConsulta;
  @situacaoDaConsulta() situacao!: SituacaoDaConsulta;
  @data() data!: string;
  @horario() horario!: string;
  @inteiro() duracaoMinutos!: number;
  @ApiProperty() profissionalNome!: string;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'sala 2' }) sala?: string | null;
  @ApiProperty({ description: 'Cancelar agora gera falta.' }) cancelamentoGeraFalta!: boolean;
  @ApiProperty() podeRemarcar!: boolean;
}

export class ProximaConsultaNoAppDto {
  @ApiProperty({ type: ConsultaNoAppDto, nullable: true }) consulta!: ConsultaNoAppDto | null;
  @inteiro() cancelamentoSemPenalidadeHoras!: number;
}

export class PlanoAlimentarNoAppDto {
  @ApiProperty() objetivo!: string;
  @inteiro() kcal!: number;
  @textoNulo() orientacoes!: string | null;
  @ApiProperty() profissionalNome!: string;
  @ApiProperty({ type: String, format: 'date-time' }) enviadoEm!: string;
}

export class UltimoPlanoAlimentarDto {
  @ApiProperty({ type: PlanoAlimentarNoAppDto, nullable: true })
  plano!: PlanoAlimentarNoAppDto | null;
}
