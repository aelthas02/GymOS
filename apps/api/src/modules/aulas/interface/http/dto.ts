import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
} from 'class-validator';
import {
  CORES_DE_AULA,
  type CorDeAula,
  LIMITE_DO_NOME_DA_AULA,
  type ModalidadeDeAula,
  MODALIDADES_DE_AULA,
} from '../../domain/aula';
import {
  LIMITES_DA_CONFIGURACAO,
  MENSAGEM_DE_FALTA_MAXIMO,
  MENSAGEM_DE_FALTA_PADRAO,
  QUEM_MARCA_PRESENCA,
  type QuemMarcaPresenca,
} from '../../domain/configuracao';
import { type SituacaoDaReserva, SITUACOES_DA_RESERVA } from '../../domain/reserva';

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;
const SUBSTITUICOES = ['padrao', 'substituto', 'sem_professor'] as const;

const texto = (exemplo: string) => ApiProperty({ type: String, example: exemplo });
const dia = () => ApiProperty({ type: String, format: 'date', example: '2026-11-19' });
const idNulo = () => ApiProperty({ type: String, format: 'uuid', nullable: true });

// ---------- Aula ----------

export class DadosDaAulaDto {
  @ApiProperty({ example: 'Funcional', maxLength: LIMITE_DO_NOME_DA_AULA })
  @IsString()
  @MaxLength(LIMITE_DO_NOME_DA_AULA)
  nome!: string;

  @ApiProperty({ enum: MODALIDADES_DE_AULA })
  @IsIn(MODALIDADES_DE_AULA)
  modalidade!: ModalidadeDeAula;

  @idNulo()
  @IsOptional()
  @IsUUID()
  professorId!: string | null;

  @ApiProperty({ type: [Number], example: [1, 3, 5], description: '1 é segunda; 7, domingo.' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  dias!: number[];

  @ApiProperty({ example: '19:30' })
  @Matches(HORARIO)
  horario!: string;

  @ApiProperty({ example: 50, minimum: 10, maximum: 240 })
  @IsInt()
  @Min(10)
  @Max(240)
  duracaoMinutos!: number;

  @ApiProperty({ example: 22, minimum: 1, maximum: 500 })
  @IsInt()
  @Min(1)
  @Max(500)
  vagas!: number;

  @ApiProperty()
  @IsBoolean()
  exigirReserva!: boolean;

  @ApiProperty()
  @IsBoolean()
  listaDeEspera!: boolean;

  @ApiProperty()
  @IsBoolean()
  notificar!: boolean;

  @ApiProperty({ example: 15, minimum: 1, maximum: 1440 })
  @IsInt()
  @Min(1)
  @Max(1440)
  notificarMinutosAntes!: number;
}

export class AulaDto extends DadosDaAulaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: CORES_DE_AULA })
  cor!: CorDeAula;
}

export class AulaDaListaDto extends AulaDto {
  @ApiProperty({ type: String, nullable: true })
  professorNome!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Percentual médio das vagas ocupadas nos últimos 30 dias.',
  })
  ocupacao!: number | null;
}

export class KpisDasAulasDto {
  @ApiProperty() ativas!: number;
  @ApiProperty() coletivas!: number;
  @ApiProperty() lutas!: number;
  @ApiProperty({ type: Number, nullable: true }) ocupacaoMedia!: number | null;
  @ApiProperty() semProfessor!: number;
  @texto('Spinning de segunda, 18h30') semProfessorDetalhe!: string;
  @ApiProperty() naFila!: number;
  @texto('CrossFit e Spinning') naFilaDetalhe!: string;
}

export class AulasCadastradasDto {
  @ApiProperty({ type: KpisDasAulasDto })
  kpis!: KpisDasAulasDto;

  @ApiProperty({ type: [AulaDaListaDto] })
  itens!: AulaDaListaDto[];
}

// ---------- Grade e ocorrências ----------

export class AulaDoDiaDto {
  @ApiProperty({ format: 'uuid' }) aulaId!: string;
  @dia() data!: string;
  @texto('18:30') horario!: string;
  @texto('Spinning') nome!: string;
  @ApiProperty({ enum: CORES_DE_AULA }) cor!: CorDeAula;
  @ApiProperty({ type: String, nullable: true, description: 'Nulo é "aula sem professor".' })
  professorNome!: string | null;
  @ApiProperty() ocupadas!: number;
  @ApiProperty() vagas!: number;
}

export class DiaDaGradeDto {
  @dia() data!: string;
  @ApiProperty({ minimum: 1, maximum: 7 }) diaDaSemana!: number;
  @ApiProperty({ type: [AulaDoDiaDto] }) aulas!: AulaDoDiaDto[];
}

export class GradeDaSemanaDto {
  @dia() inicio!: string;
  @dia() fim!: string;
  @dia() anterior!: string;
  @dia() proxima!: string;
  @ApiProperty({ type: [DiaDaGradeDto] }) dias!: DiaDaGradeDto[];
}

export class AulasDeHojeDto {
  @dia() data!: string;
  @ApiProperty({ type: [AulaDoDiaDto] }) aulas!: AulaDoDiaDto[];
}

export class ConsultaDaGradeDto {
  @ApiPropertyOptional({ format: 'date', description: 'Qualquer dia da semana pedida.' })
  @IsOptional()
  @Matches(DATA)
  semana?: string;
}

export class ReservaDaListaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) alunoId!: string;
  @texto('Pedro Almeida') alunoNome!: string;
  @ApiProperty({ enum: SITUACOES_DA_RESERVA }) situacao!: SituacaoDaReserva;
  @ApiProperty({ type: Number, nullable: true }) posicaoNaFila!: number | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  confirmarAte!: string | null;
}

export class DetalheDaOcorrenciaDto extends AulaDoDiaDto {
  @ApiProperty({ description: 'A aula é hoje.' }) hoje!: boolean;
  @ApiProperty({ enum: SUBSTITUICOES }) substituicao!: (typeof SUBSTITUICOES)[number];
  @ApiProperty() presencaFechada!: boolean;
  @ApiProperty({ type: [ReservaDaListaDto] }) reservas!: ReservaDaListaDto[];
}

export class ProfessorDoDiaDto {
  @ApiProperty({ enum: SUBSTITUICOES })
  @IsIn(SUBSTITUICOES)
  tipo!: (typeof SUBSTITUICOES)[number];

  @ApiPropertyOptional({ format: 'uuid', description: 'Obrigatório com `substituto`.' })
  @IsOptional()
  @IsUUID()
  professorId?: string;
}

// ---------- Reservas ----------

export class ReservarParaAlunoDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  alunoId!: string;
}

export class MinhaReservaDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: SITUACOES_DA_RESERVA }) situacao!: SituacaoDaReserva;
  @ApiProperty({ type: Number, nullable: true }) posicaoNaFila!: number | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  confirmarAte!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'Bike 12' })
  posto?: string | null;
}

export class CancelamentoDeReservaDto {
  @ApiProperty({ description: 'O cancelamento fora do prazo contou como falta.' })
  geraFalta!: boolean;
}

// ---------- Configuração ----------

const faixa = (campo: keyof typeof LIMITES_DA_CONFIGURACAO) => {
  const [minimum, maximum] = LIMITES_DA_CONFIGURACAO[campo];
  return { minimum, maximum };
};

export class ConfiguracaoDeAulasDto {
  @ApiProperty() @IsBoolean() reservaPeloApp!: boolean;

  @ApiProperty(faixa('antecedenciaMaximaDias'))
  @IsInt()
  antecedenciaMaximaDias!: number;

  @ApiProperty(faixa('cancelarSemPenalidadeHoras'))
  @IsInt()
  cancelarSemPenalidadeHoras!: number;

  @ApiProperty(faixa('aberturaDias')) @IsInt() aberturaDias!: number;

  @ApiProperty({ ...faixa('bloquearAposFaltas'), description: 'Zero desliga o bloqueio.' })
  @IsInt()
  bloquearAposFaltas!: number;

  @ApiProperty(faixa('diasDeBloqueio')) @IsInt() diasDeBloqueio!: number;
  @ApiProperty() @IsBoolean() avisarACadaFalta!: boolean;

  @ApiPropertyOptional({
    maxLength: MENSAGEM_DE_FALTA_MAXIMO,
    example: MENSAGEM_DE_FALTA_PADRAO,
    description:
      'Aviso de falta: {aula} e {data} viram o nome e o dia. Ausente mantém o salvo; vazio volta ao padrão.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MENSAGEM_DE_FALTA_MAXIMO)
  mensagemDeFalta?: string;

  @ApiProperty() @IsBoolean() listaDeEsperaAtiva!: boolean;
  @ApiProperty() @IsBoolean() promoverPrimeiroDaFila!: boolean;
  @ApiProperty(faixa('minutosParaConfirmar')) @IsInt() minutosParaConfirmar!: number;
  @ApiProperty(faixa('lembreteMinutos')) @IsInt() lembreteMinutos!: number;
  @ApiProperty() @IsBoolean() avisarAulaAlterada!: boolean;
  @ApiProperty() @IsBoolean() avisarVagaLiberada!: boolean;
  @ApiProperty() @IsBoolean() resumoDiarioAoProfessor!: boolean;

  @ApiProperty({ enum: QUEM_MARCA_PRESENCA })
  @IsIn(QUEM_MARCA_PRESENCA)
  quemMarcaPresenca!: QuemMarcaPresenca;

  @ApiProperty(faixa('fecharPresencaMinutos')) @IsInt() fecharPresencaMinutos!: number;
}

// ---------- App do aluno (T34) ----------

export class ConsultaDeAulasDoAppDto {
  @ApiPropertyOptional({ format: 'date', description: 'Padrão: hoje.' })
  @IsOptional()
  @Matches(DATA)
  data?: string;

  @ApiPropertyOptional({ enum: MODALIDADES_DE_AULA })
  @IsOptional()
  @IsIn(MODALIDADES_DE_AULA)
  modalidade?: ModalidadeDeAula;
}

export class AulaDoAppDto extends AulaDoDiaDto {
  @ApiPropertyOptional({ type: String, nullable: true, example: 'Turma da manhã' })
  descricao?: string | null;
  @ApiProperty({ enum: MODALIDADES_DE_AULA }) modalidade!: ModalidadeDeAula;
  @ApiProperty() duracaoMinutos!: number;
  @ApiProperty() vagasLivres!: number;
  @ApiProperty() naFila!: number;
  @ApiProperty() exigeReserva!: boolean;
  @ApiProperty() listaDeEspera!: boolean;
  @ApiProperty({ description: 'O plano do aluno inclui a aula.' }) incluidaNoPlano!: boolean;
  @ApiProperty({ description: 'A reserva pelo app está aberta para este dia.' })
  reservaAberta!: boolean;
  @ApiProperty({ type: MinhaReservaDto, nullable: true })
  minhaReserva!: MinhaReservaDto | null;
}

export class AulasDoAppDto {
  @dia() data!: string;
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Fim do bloqueio por faltas, se houver.',
  })
  bloqueadoAte!: string | null;
  @ApiPropertyOptional({
    example: 2,
    description: 'Cancelar até quantas horas antes sem contar falta.',
  })
  cancelarSemPenalidadeHoras?: number;
  @ApiPropertyOptional({ example: 2, description: 'Reservas e filas do aluno na semana do dia.' })
  reservasNaSemana?: number;
  @ApiProperty({ type: [AulaDoAppDto] }) aulas!: AulaDoAppDto[];
}

export class ReservaDoAppDto extends MinhaReservaDto {
  @ApiProperty({ format: 'uuid' }) aulaId!: string;
  @texto('CrossFit') nome!: string;
  @dia() data!: string;
  @texto('06:30') horario!: string;
}
