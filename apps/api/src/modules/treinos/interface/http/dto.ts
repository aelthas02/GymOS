import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  IsISO8601,
} from 'class-validator';
import { PADROES_DE_MOVIMENTO } from '../../domain/alternativas';
import {
  DIVISOES,
  MAXIMO_DE_ALTERNATIVAS,
  type Divisao,
  GRUPOS_MUSCULARES,
  NIVEIS,
  type Nivel,
  type OrigemDaFicha,
  ORIGENS_DA_FICHA,
  type SituacaoDaFicha,
  SITUACOES_GUARDADAS,
} from '../../domain/ficha';
import { LIMITE_MAXIMO_DAS_FICHAS, LIMITE_PADRAO_DAS_FICHAS } from '../../application/treinos';

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const SITUACOES_DA_TELA = [...SITUACOES_GUARDADAS, 'vencida'] as const;

// ---------- Treinos e exercícios da ficha ----------

export class ExercicioDaFichaDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Exercício da biblioteca.',
  })
  @IsOptional()
  @IsUUID()
  exercicioId!: string | null;

  @ApiProperty({ example: 'Supino reto', maxLength: 120 })
  @IsString()
  @MaxLength(120)
  nome!: string;

  @ApiProperty({ example: 4, minimum: 1, maximum: 20 })
  @IsInt()
  @Min(1)
  @Max(20)
  series!: number;

  @ApiProperty({ example: 10, minimum: 1, maximum: 100 })
  @IsInt()
  @Min(1)
  @Max(100)
  repeticoes!: number;

  @ApiProperty({ type: Number, nullable: true, example: 40, description: 'Nulo é peso do corpo.' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  cargaKg!: number | null;

  @ApiProperty({ example: 60, minimum: 0, maximum: 600 })
  @IsInt()
  @Min(0)
  @Max(600)
  descansoSegundos!: number;

  @ApiProperty({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  videoUrl!: string | null;

  @ApiPropertyOptional({
    description: 'Peso do corpo: `cargaKg` passa a ser o adicional (nulo ou 0: sem adicional).',
  })
  @IsOptional()
  @IsBoolean()
  pesoDoCorpo?: boolean;

  @ApiPropertyOptional({
    type: [String],
    maxItems: MAXIMO_DE_ALTERNATIVAS,
    example: ['Supino com halteres', 'Flexão de braço'],
    description:
      'Alternativas sugeridas pelo professor nesta ficha (máquina ocupada), na ordem. Vazia: as da biblioteca.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAXIMO_DE_ALTERNATIVAS)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  alternativas?: string[];
}

export class TreinoDaFichaDto {
  @ApiProperty({ example: 'A', maxLength: 30 })
  @IsString()
  @MaxLength(30)
  nome!: string;

  @ApiProperty({ example: 'Peito e tríceps', maxLength: 80 })
  @IsString()
  @MaxLength(80)
  foco!: string;

  @ApiProperty({ type: [ExercicioDaFichaDto] })
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => ExercicioDaFichaDto)
  exercicios!: ExercicioDaFichaDto[];
}

// ---------- Biblioteca ----------

export class DadosDoExercicioDto {
  @ApiProperty({ example: 'Supino reto', maxLength: 120 })
  @IsString()
  @MaxLength(120)
  nome!: string;

  @ApiProperty({ enum: GRUPOS_MUSCULARES, example: 'Peito' })
  @IsIn(GRUPOS_MUSCULARES)
  grupoMuscular!: string;

  @ApiProperty({ example: 'Barra', maxLength: 60 })
  @IsString()
  @MaxLength(60)
  equipamento!: string;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'Link do YouTube.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  videoUrl?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  instrucoes?: string | null;

  @ApiPropertyOptional({
    enum: PADROES_DE_MOVIMENTO,
    nullable: true,
    description: 'Padrão de movimento: base das alternativas sugeridas. Ausente: fica como está.',
  })
  @IsOptional()
  @IsIn([...PADROES_DE_MOVIMENTO, null])
  padrao?: string | null;

  @ApiPropertyOptional({
    type: [String],
    maxItems: MAXIMO_DE_ALTERNATIVAS,
    description:
      'Alternativas escolhidas pela academia, pelo nome e na ordem. Ausente: ficam como estão.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAXIMO_DE_ALTERNATIVAS)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  alternativas?: string[];
}

export class ExercicioDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty()
  nome!: string;
  @ApiProperty({ enum: GRUPOS_MUSCULARES })
  grupoMuscular!: string;
  @ApiProperty()
  equipamento!: string;
  @ApiProperty({ type: String, nullable: true })
  videoUrl!: string | null;
  @ApiProperty({ type: String, nullable: true })
  instrucoes!: string | null;
  @ApiProperty({ enum: PADROES_DE_MOVIMENTO, nullable: true })
  padrao!: string | null;
  @ApiProperty({ type: [String], description: 'Escolhidas pela academia, na ordem.' })
  alternativas!: string[];
}

export class ConsultaDeAlternativasDto {
  @ApiProperty({ example: 'Supino reto', maxLength: 120 })
  @IsString()
  @MaxLength(120)
  nome!: string;
}

export class AlternativaDto {
  @ApiProperty({ example: 'Supino com halteres' })
  nome!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Peito',
    description: 'Nulo fora da biblioteca.',
  })
  grupoMuscular!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Halteres' })
  equipamento!: string | null;
  @ApiProperty({ type: String, nullable: true })
  videoUrl!: string | null;
  @ApiProperty({
    description: 'Escolhida pelo professor (ficha ou biblioteca); senão, sugerida por semelhança.',
  })
  sugeridaPeloProfessor!: boolean;
}

export class AlternativaDoAlunoDto extends AlternativaDto {
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Última carga do aluno nela (no peso do corpo, o adicional); nula se nunca fez.',
  })
  cargaKg!: number | null;
  @ApiProperty()
  pesoDoCorpo!: boolean;
}

export class ConsultaDeExerciciosDto {
  @ApiPropertyOptional({ enum: GRUPOS_MUSCULARES, description: 'Filtro por grupo muscular.' })
  @IsOptional()
  @IsIn(GRUPOS_MUSCULARES)
  grupo?: string;
}

// ---------- Modelos ----------

export class DadosDoModeloDto {
  @ApiProperty({ example: 'Hipertrofia A/B/C', maxLength: 80 })
  @IsString()
  @MaxLength(80)
  nome!: string;

  @ApiProperty({ enum: DIVISOES })
  @IsIn(DIVISOES)
  divisao!: Divisao;

  @ApiProperty({ example: 5, minimum: 1, maximum: 7 })
  @IsInt()
  @Min(1)
  @Max(7)
  diasPorSemana!: number;

  @ApiProperty({ type: [TreinoDaFichaDto] })
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => TreinoDaFichaDto)
  treinos!: TreinoDaFichaDto[];
}

export class ModeloDto extends DadosDoModeloDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: 18,
    description: 'Total de exercícios dos treinos (calculado pela API).',
  })
  totalDeExercicios!: number;
}

export class UsarModeloDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  alunoId!: string;
}

// ---------- Fichas ----------

export class DadosDaFichaDto {
  @ApiPropertyOptional({
    example: 'Hipertrofia A/B/C',
    maxLength: 80,
    description: 'Vazio: objetivo + divisão.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  nome?: string;

  @ApiProperty({ example: 'Hipertrofia', maxLength: 80 })
  @IsString()
  @MaxLength(80)
  objetivo!: string;

  @ApiProperty({ enum: NIVEIS })
  @IsIn(NIVEIS)
  nivel!: Nivel;

  @ApiProperty({ example: 4, minimum: 1, maximum: 7 })
  @IsInt()
  @Min(1)
  @Max(7)
  frequenciaSemanal!: number;

  @ApiProperty({ enum: DIVISOES })
  @IsIn(DIVISOES)
  divisao!: Divisao;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(DATA)
  validaAte?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  restricoes?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Professor responsável (funcionário).',
  })
  @IsOptional()
  @IsUUID()
  professorId?: string | null;

  @ApiProperty({ type: [TreinoDaFichaDto] })
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => TreinoDaFichaDto)
  treinos!: TreinoDaFichaDto[];
}

export class SalvarFichaDto extends DadosDaFichaDto {
  @ApiProperty({
    description: '`true`: "Salvar e enviar ao aluno" (aprova e ativa). `false`: salva rascunho.',
  })
  @IsBoolean()
  enviar!: boolean;
}

export class GerarFichaDto {
  @ApiProperty({ example: 'Hipertrofia', maxLength: 80 })
  @IsString()
  @MaxLength(80)
  objetivo!: string;

  @ApiProperty({ enum: NIVEIS })
  @IsIn(NIVEIS)
  nivel!: Nivel;

  @ApiProperty({ example: 4, minimum: 1, maximum: 7 })
  @IsInt()
  @Min(1)
  @Max(7)
  frequenciaSemanal!: number;

  @ApiProperty({ enum: DIVISOES })
  @IsIn(DIVISOES)
  divisao!: Divisao;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  restricoes?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(DATA)
  validaAte?: string | null;
}

export class FichaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ format: 'uuid' })
  alunoId!: string;
  @ApiProperty()
  alunoNome!: string;
  @ApiProperty()
  nome!: string;
  @ApiProperty()
  objetivo!: string;
  @ApiProperty({ enum: NIVEIS })
  nivel!: Nivel;
  @ApiProperty()
  frequenciaSemanal!: number;
  @ApiProperty({ enum: DIVISOES })
  divisao!: Divisao;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  validaAte!: string | null;
  @ApiProperty({ type: String, nullable: true })
  restricoes!: string | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  professorId!: string | null;
  @ApiProperty({ type: String, nullable: true })
  professorNome!: string | null;
  @ApiProperty({ enum: SITUACOES_DA_TELA })
  situacao!: SituacaoDaFicha;
  @ApiProperty({ enum: ORIGENS_DA_FICHA })
  origem!: OrigemDaFicha;
  @ApiProperty({ type: String, nullable: true, description: 'Quem aprovou (nome atual).' })
  aprovadaPor!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  aprovadaEm!: string | null;
  @ApiProperty({ type: [TreinoDaFichaDto] })
  treinos!: TreinoDaFichaDto[];
}

export class ConsultaDeFichasDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: LIMITE_MAXIMO_DAS_FICHAS,
    default: LIMITE_PADRAO_DAS_FICHAS,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIMITE_MAXIMO_DAS_FICHAS)
  limite?: number;
}

export class KpisDeFichasDto {
  @ApiProperty({ example: 310 })
  ativas!: number;
  @ApiProperty({ example: 2 })
  aguardandoAprovacao!: number;
  @ApiProperty({ example: 14 })
  vencemEm30Dias!: number;
  @ApiProperty({ example: 2 })
  semFicha!: number;
}

export class LinhaDeFichaDto {
  @ApiProperty({ format: 'uuid' })
  fichaId!: string;
  @ApiProperty({ format: 'uuid' })
  alunoId!: string;
  @ApiProperty()
  alunoNome!: string;
  @ApiProperty({ example: 'Hipertrofia A/B/C' })
  nome!: string;
  @ApiProperty({ type: String, nullable: true })
  professorNome!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  validaAte!: string | null;
  @ApiProperty({ enum: SITUACOES_DA_TELA })
  situacao!: SituacaoDaFicha;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Dias para o chip "Vence em N dias" (até 31); nulo fora da janela.',
  })
  venceEmDias!: number | null;
}

export class FichaSugeridaDto {
  @ApiProperty({ format: 'uuid' })
  fichaId!: string;
  @ApiProperty({ format: 'uuid' })
  alunoId!: string;
  @ApiProperty()
  alunoNome!: string;
  @ApiProperty({ example: 'Força A/B, 4 dias, sem restrição' })
  resumo!: string;
}

export class PainelDeFichasDto {
  @ApiProperty({ type: KpisDeFichasDto })
  kpis!: KpisDeFichasDto;
  @ApiProperty({ type: [LinhaDeFichaDto] })
  itens!: LinhaDeFichaDto[];
  @ApiProperty({ description: 'Fichas que a tabela lista, em todas as páginas.' })
  total!: number;
  @ApiProperty()
  pagina!: number;
  @ApiProperty()
  limite!: number;
  @ApiProperty({ example: 312 })
  alunosComFicha!: number;
  @ApiProperty({ type: [FichaSugeridaDto] })
  sugeridas!: FichaSugeridaDto[];
}

export class AvisoDeVencimentoDto {
  @ApiProperty({ example: 14 })
  avisados!: number;
}

export class PendenciaDeFichaDto {
  @ApiProperty({ example: 'Ficha de treino para aprovar' })
  titulo!: string;
  @ApiProperty({ format: 'uuid' })
  fichaId!: string;
  @ApiProperty({ format: 'uuid' })
  alunoId!: string;
  @ApiProperty()
  alunoNome!: string;
  @ApiProperty()
  resumo!: string;
}

// ---------- Execução, evolução e acompanhamento ----------

export class RegistrarExecucaoDto {
  @ApiProperty({ example: 'Supino reto', maxLength: 120 })
  @IsString()
  @MaxLength(120)
  exercicio!: string;

  @ApiProperty({ type: Number, nullable: true, example: 40, description: 'Nulo é peso do corpo.' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  cargaKg!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: 10,
    example: 7,
    description: 'Nulo até o aluno concluir o treino.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  esforco!: number | null;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Chave de idempotência: o reenvio não duplica, só completa a nota de esforço.',
  })
  @IsOptional()
  @IsUUID()
  chave?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Quando o aluno fez (fila offline). Sem ele, ou fora de 30 dias, vale o envio.',
  })
  @IsOptional()
  @IsISO8601()
  realizadoEm?: string;

  @ApiPropertyOptional({ example: 'A', maxLength: 30, description: 'Treino da ficha.' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  treino?: string;

  @ApiPropertyOptional({
    description: 'Feito no peso do corpo: `cargaKg` é o adicional (nulo ou 0: sem adicional).',
  })
  @IsOptional()
  @IsBoolean()
  pesoDoCorpo?: boolean;

  @ApiPropertyOptional({
    example: 'Supino reto',
    maxLength: 120,
    description: 'Exercício da ficha que este alternativo substitui hoje: conta como ele.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  noLugarDe?: string;
}

export class ExecucaoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty()
  exercicio!: string;
  @ApiProperty({ type: Number, nullable: true })
  cargaKg!: number | null;
  @ApiProperty({ type: Number, nullable: true })
  esforco!: number | null;
  @ApiProperty({ type: String, format: 'date-time' })
  realizadoEm!: string;
}

export class DesmarcarExecucaoDto {
  @ApiProperty({ example: 'Supino reto', maxLength: 120 })
  @IsString()
  @MaxLength(120)
  exercicio!: string;

  @ApiPropertyOptional({ example: 'A', maxLength: 30, description: 'Treino da ficha.' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  treino?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Quando o aluno desmarcou (fila offline): vale o dia dele, e só saem as marcas anteriores.',
  })
  @IsOptional()
  @IsISO8601()
  realizadoEm?: string;
}

export class DesmarcacaoDto {
  @ApiProperty({ example: 1, description: 'Zero quando já estava desmarcado.' })
  removidas!: number;
}

export class PontoDeCargaDto {
  @ApiProperty({ type: String, format: 'date' })
  dia!: string;
  @ApiProperty({ description: 'No peso do corpo, o adicional.' })
  cargaKg!: number;
  @ApiProperty()
  pesoDoCorpo!: boolean;
  @ApiProperty({ example: 'PC + 10 kg', description: '"40 kg", "Peso do corpo" ou "PC + 10 kg".' })
  rotulo!: string;
}

export class EvolucaoDeCargaDto {
  @ApiProperty({ example: 'Supino reto' })
  exercicio!: string;
  @ApiProperty({ type: [PontoDeCargaDto] })
  pontos!: PontoDeCargaDto[];
  @ApiProperty({ example: 8 })
  variacaoKg!: number;
  @ApiProperty({ example: 6 })
  semanas!: number;
  @ApiProperty({ example: '+8 kg em 6 semanas' })
  texto!: string;
}

export class EsforcoDoDiaDto {
  @ApiProperty({ type: String, format: 'date' })
  dia!: string;
  @ApiProperty()
  esforco!: number;
}

export class ResumoDaFichaDto {
  @ApiProperty()
  nome!: string;
  @ApiProperty({ enum: SITUACOES_DA_TELA })
  situacao!: SituacaoDaFicha;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  validaAte!: string | null;
  @ApiProperty()
  exercicios!: number;
}

export class AcompanhamentoDeTreinoDto {
  @ApiProperty({ type: ResumoDaFichaDto, nullable: true })
  ficha!: ResumoDaFichaDto | null;
  @ApiProperty({ type: [EvolucaoDeCargaDto] })
  cargas!: EvolucaoDeCargaDto[];
  @ApiProperty({ type: Number, nullable: true })
  esforcoMedio!: number | null;
  @ApiProperty({ type: [EsforcoDoDiaDto] })
  esforcoPorTreino!: EsforcoDoDiaDto[];
}

export class ExercicioDoAppDto {
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  exercicioId!: string | null;
  @ApiProperty({ example: 'Supino reto' })
  nome!: string;
  @ApiProperty({ example: 4 })
  series!: number;
  @ApiProperty({ example: 10 })
  repeticoes!: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 40,
    description: 'A carga que o aluno está usando; no peso do corpo, o adicional.',
  })
  cargaKg!: number | null;
  @ApiProperty({ description: 'Peso do corpo, com ou sem adicional.' })
  pesoDoCorpo!: boolean;
  @ApiProperty({ example: 60 })
  descansoSegundos!: number;
  @ApiProperty({ type: String, nullable: true })
  videoUrl!: string | null;
  @ApiProperty({
    type: [AlternativaDoAlunoDto],
    description: 'Para quando a máquina estiver ocupada: as do professor e as sugeridas.',
  })
  alternativas!: AlternativaDoAlunoDto[];
}

export class TreinoDoAppDto {
  @ApiProperty({ example: 'A' })
  nome!: string;
  @ApiProperty({ example: 'Peito e tríceps' })
  foco!: string;
  @ApiProperty({ type: [ExercicioDoAppDto] })
  exercicios!: ExercicioDoAppDto[];
  @ApiProperty({ example: 55, description: 'Duração estimada em minutos.' })
  duracaoEstimadaMin!: number;
}

export class FeitoHojeDto {
  @ApiProperty({ type: String, nullable: true, example: 'A' })
  treino!: string | null;
  @ApiProperty({ example: 'Supino reto' })
  exercicio!: string;
  @ApiProperty({ type: Number, nullable: true })
  esforco!: number | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Supino reto',
    description: 'O exercício da ficha que este alternativo substituiu hoje.',
  })
  noLugarDe!: string | null;
}

export class RegistrarCargaDto {
  @ApiProperty({ example: 'Supino reto', maxLength: 120 })
  @IsString()
  @MaxLength(120)
  exercicio!: string;

  @ApiProperty({
    example: 42.5,
    minimum: 0,
    maximum: 1000,
    description: 'Em kg; com `pesoDoCorpo`, o adicional (0: só o peso do corpo).',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  cargaKg!: number;

  @ApiPropertyOptional({ description: '"Peso do corpo" ou "Peso do corpo + X kg".' })
  @IsOptional()
  @IsBoolean()
  pesoDoCorpo?: boolean;

  @ApiPropertyOptional({
    example: 'Supino reto',
    maxLength: 120,
    description: 'Carga de um alternativo: o exercício da ficha que ele substitui hoje.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  noLugarDe?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    description: 'Quando o aluno mudou, no relógio do aparelho.',
  })
  @IsOptional()
  @IsISO8601()
  realizadoEm?: string;
}

export class ConsultaDeCargaDto {
  @ApiProperty({ example: 'Supino reto', maxLength: 120 })
  @IsString()
  @MaxLength(120)
  exercicio!: string;
}

export class CargaDoDiaDto {
  @ApiProperty({ type: String, format: 'date' })
  dia!: string;
  @ApiProperty({ example: 40, description: 'No peso do corpo, o adicional.' })
  cargaKg!: number;
  @ApiProperty()
  pesoDoCorpo!: boolean;
  @ApiProperty({ example: '40 kg', description: '"40 kg", "Peso do corpo" ou "PC + 10 kg".' })
  rotulo!: string;
}

export class HistoricoDeCargaDto {
  @ApiProperty({ example: 'Supino reto' })
  exercicio!: string;
  @ApiProperty({ type: [CargaDoDiaDto], description: 'Do dia mais antigo ao mais recente.' })
  registros!: CargaDoDiaDto[];
}

export class DiaDaSemanaDoAlunoDto {
  @ApiProperty({ type: String, format: 'date' })
  dia!: string;
  @ApiProperty()
  treinou!: boolean;
}

export class TreinosNoMesDto {
  @ApiProperty({ example: 14 })
  feitos!: number;
  @ApiProperty({ type: Number, nullable: true, example: 16, description: 'Nula sem ficha ativa.' })
  meta!: number | null;
  @ApiProperty({ example: 88 })
  percentual!: number;
}

export class SemanaDeDesempenhoDto {
  @ApiProperty({ type: String, format: 'date', description: 'Segunda-feira da semana.' })
  inicio!: string;
  @ApiProperty({
    example: 8400,
    description: 'Séries × repetições × carga dos exercícios concluídos, em kg.',
  })
  volumeKg!: number;
  @ApiProperty({ example: 4, description: 'Dias com exercício concluído.' })
  treinos!: number;
}

export class SemanaDoIndiceDto {
  @ApiProperty({ type: String, format: 'date', description: 'Segunda-feira da semana.' })
  inicio!: string;
  @ApiProperty({ example: 78, description: '0 a 100.' })
  valor!: number;
}

export class ComponentesDoIndiceDto {
  @ApiProperty({ example: 75, description: 'Treinos contra a meta da ficha (peso 40%).' })
  frequencia!: number;
  @ApiProperty({ example: 100, description: 'Volume contra a média das 4 semanas (peso 30%).' })
  volume!: number;
  @ApiProperty({ example: 50, description: 'Exercícios com carga maior que há 4 semanas (20%).' })
  progressao!: number;
  @ApiProperty({ example: 100, description: 'Semanas seguidas com treino, até 4 (peso 10%).' })
  constancia!: number;
}

export class IndiceDeDesempenhoDto {
  @ApiProperty({ example: 78, description: 'O da semana em curso, 0 a 100.' })
  atual!: number;
  @ApiProperty({ type: [SemanaDoIndiceDto], description: '8 semanas; a última é a em curso.' })
  semanas!: SemanaDoIndiceDto[];
  @ApiProperty({ type: ComponentesDoIndiceDto, description: 'Da semana em curso, 0 a 100.' })
  componentes!: ComponentesDoIndiceDto;
}

export class DesempenhoDoAlunoDto {
  @ApiProperty({ type: TreinosNoMesDto })
  mes!: TreinosNoMesDto;
  @ApiProperty({ type: [DiaDaSemanaDoAlunoDto], description: 'Segunda a domingo.' })
  semana!: DiaDaSemanaDoAlunoDto[];
  @ApiProperty({ example: 4 })
  sequenciaDeSemanas!: number;
  @ApiProperty({ type: EvolucaoDeCargaDto, nullable: true })
  carga!: EvolucaoDeCargaDto | null;
  @ApiProperty({ type: [SemanaDeDesempenhoDto], description: '8 semanas; a última é a em curso.' })
  semanas!: SemanaDeDesempenhoDto[];
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 12,
    description:
      'Volume da semana em curso sobre o mesmo período da anterior, em %; nulo sem volume num deles.',
  })
  variacaoDoVolume!: number | null;
  @ApiProperty({ type: Number, nullable: true, example: 4, description: 'Nula sem ficha ativa.' })
  metaSemanal!: number | null;
  @ApiProperty({
    type: [EvolucaoDeCargaDto],
    description: 'Evolução de carga nas 8 semanas, do maior ganho ao menor.',
  })
  evolucoes!: EvolucaoDeCargaDto[];
  @ApiProperty({ type: IndiceDeDesempenhoDto })
  indice!: IndiceDeDesempenhoDto;
}

export class FichaDoAppDto {
  @ApiProperty({ type: String, format: 'date' })
  hoje!: string;
  @ApiProperty({ type: String, nullable: true, example: 'A' })
  treinoDeHoje!: string | null;
  @ApiProperty({ type: [FeitoHojeDto] })
  feitosHoje!: FeitoHojeDto[];
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty()
  nome!: string;
  @ApiProperty()
  objetivo!: string;
  @ApiProperty({ enum: NIVEIS })
  nivel!: Nivel;
  @ApiProperty()
  frequenciaSemanal!: number;
  @ApiProperty({ enum: DIVISOES })
  divisao!: Divisao;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  validaAte!: string | null;
  @ApiProperty({ type: [TreinoDoAppDto] })
  treinos!: TreinoDoAppDto[];
}
