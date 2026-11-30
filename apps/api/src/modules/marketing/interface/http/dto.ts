import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ESTADOS_DA_CONEXAO, type EstadoDaConexao } from '../../../integracoes/domain/meta';
import {
  ORIGENS_DO_ENVIO,
  type OrigemDoEnvio,
  SITUACOES_DO_ENVIO,
  type SituacaoDoEnvio,
  TIPOS_DE_MODELO,
  type TipoDeModelo,
} from '../../application/portas';
import {
  LIMITE_DE_MEMBROS,
  ORIGENS_DO_GRUPO,
  type OrigemDoGrupo,
  SITUACOES_DO_GRUPO,
  SITUACOES_DO_MEMBRO,
  type SituacaoDoGrupo,
  type SituacaoDoMembro,
  TIPOS_DE_GRUPO,
  type TipoDeGrupo,
} from '../../domain/grupo';
import {
  CANAIS_DE_PUBLICACAO,
  type CanalDePublicacao,
  FORMATOS_DE_PUBLICACAO,
  type FormatoDePublicacao,
  LIMITES_DA_PUBLICACAO,
  type ModeloDeArte,
  MODELOS_DE_ARTE,
  SITUACOES_DA_PUBLICACAO,
  type SituacaoDaPublicacao,
} from '../../domain/publicacao';
import { DIAS_MAXIMOS, type TipoDePublico, TIPOS_DE_PUBLICO } from '../../domain/publico';
import {
  CANAIS_DE_ENVIO,
  type CanalDeEnvio,
  FONTES_DOS_TITULOS,
  type FonteDosTitulos,
  LIMITE_MAXIMO_POR_SEMANA,
  TAMANHO_MAXIMO_DA_MENSAGEM,
} from '../../domain/regras';

const instante = () => ApiProperty({ type: String, format: 'date-time' });
const instanteNulo = () => ApiProperty({ type: String, format: 'date-time', nullable: true });
const textoNulo = () => ApiProperty({ type: String, nullable: true });

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

export class PaginacaoDoMarketingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number;
}

export class AgendamentoDto {
  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    description: '"Agendar"; sem ele, é agora.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  agendarPara?: string;
}

// ---------- Canais e artes ----------

export class CanalDoMarketingDto {
  @ApiProperty({ enum: CANAIS_DE_PUBLICACAO }) canal!: CanalDePublicacao;
  @ApiProperty({ example: 'Instagram' }) nome!: string;
  @ApiProperty({ enum: ESTADOS_DA_CONEXAO }) estado!: EstadoDaConexao;
  @textoNulo() contaNome!: string | null;
  @ApiProperty({ enum: FORMATOS_DE_PUBLICACAO, isArray: true }) formatos!: FormatoDePublicacao[];
}

export class ModeloDeArteDto {
  @ApiProperty({ enum: MODELOS_DE_ARTE }) chave!: ModeloDeArte;
  @ApiProperty({ example: 'Promoção do mês' }) nome!: string;
  @ApiProperty({ example: '#22C98A' }) cor!: string;
}

// ---------- Publicações ----------

export class LegendasPorCanalDto {
  @ApiPropertyOptional({ maxLength: LIMITES_DA_PUBLICACAO.legenda })
  @IsOptional()
  @IsString()
  @MaxLength(LIMITES_DA_PUBLICACAO.legenda)
  instagram?: string;

  @ApiPropertyOptional({ maxLength: LIMITES_DA_PUBLICACAO.legenda })
  @IsOptional()
  @IsString()
  @MaxLength(LIMITES_DA_PUBLICACAO.legenda)
  facebook?: string;

  @ApiPropertyOptional({ maxLength: LIMITES_DA_PUBLICACAO.legenda })
  @IsOptional()
  @IsString()
  @MaxLength(LIMITES_DA_PUBLICACAO.legenda)
  whatsapp?: string;
}

export class DadosDaPublicacaoDto {
  @ApiProperty({ enum: MODELOS_DE_ARTE })
  @IsIn(MODELOS_DE_ARTE)
  modeloDeArte!: ModeloDeArte;

  @ApiProperty({
    example: 'Plano anual com 20% de desconto',
    maxLength: LIMITES_DA_PUBLICACAO.titulo,
  })
  @IsString()
  @MaxLength(LIMITES_DA_PUBLICACAO.titulo)
  titulo!: string;

  @ApiProperty({ example: 'Em 9x no cartão', maxLength: LIMITES_DA_PUBLICACAO.texto })
  @IsString()
  @MaxLength(LIMITES_DA_PUBLICACAO.texto)
  texto!: string;

  @ApiProperty({ maxLength: LIMITES_DA_PUBLICACAO.legenda })
  @IsString()
  @MaxLength(LIMITES_DA_PUBLICACAO.legenda)
  legenda!: string;

  @ApiPropertyOptional({
    type: LegendasPorCanalDto,
    description: 'Ajuste da legenda por canal; canal sem ajuste usa `legenda`.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => LegendasPorCanalDto)
  legendas?: LegendasPorCanalDto;

  @ApiProperty({ enum: CANAIS_DE_PUBLICACAO, isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsIn(CANAIS_DE_PUBLICACAO, { each: true })
  canais!: CanalDePublicacao[];

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description:
      '"Trocar imagem": chave devolvida por `POST /arquivos` com a pasta `marketing` (PNG ou JPEG).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  imagemChave?: string | null;

  @ApiProperty({ description: '"Usar logo e cores da academia".' })
  @IsBoolean()
  usarIdentidade!: boolean;
}

export class EntregaDto {
  @ApiProperty({ enum: CANAIS_DE_PUBLICACAO }) canal!: CanalDePublicacao;
  @ApiProperty({ enum: FORMATOS_DE_PUBLICACAO }) formato!: FormatoDePublicacao;
  @ApiProperty() publicada!: boolean;
  @textoNulo() erro!: string | null;
  @ApiProperty() alcance!: number;
  @ApiProperty() cliques!: number;
  @instanteNulo() metricasEm!: string | null;
}

export class PublicacaoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: MODELOS_DE_ARTE }) modeloDeArte!: ModeloDeArte;
  @ApiProperty() titulo!: string;
  @ApiProperty() texto!: string;
  @ApiProperty() legenda!: string;
  @ApiProperty({ type: LegendasPorCanalDto }) legendas!: LegendasPorCanalDto;
  @ApiProperty({ enum: CANAIS_DE_PUBLICACAO, isArray: true }) canais!: CanalDePublicacao[];
  @textoNulo() imagemChave!: string | null;
  @ApiProperty() usarIdentidade!: boolean;
  @ApiProperty({ description: 'URL assinada de 5 min da arte quadrada (1080×1080).' })
  arteFeedUrl!: string;
  @ApiProperty({ description: 'URL assinada de 5 min da arte vertical (1080×1920).' })
  arteStoriesUrl!: string;
  @ApiProperty({ enum: SITUACOES_DA_PUBLICACAO }) situacao!: SituacaoDaPublicacao;
  @instanteNulo() agendadaPara!: string | null;
  @instanteNulo() publicadaEm!: string | null;
  @instanteNulo() enviadaParaAprovacaoEm!: string | null;
  @instanteNulo() aprovadaEm!: string | null;
  @ApiProperty({ type: [EntregaDto] }) entregas!: EntregaDto[];
  @instante() criadoEm!: string;
}

export class ConsultaDePublicacoesDto extends PaginacaoDoMarketingDto {
  @ApiPropertyOptional({ enum: SITUACOES_DA_PUBLICACAO })
  @IsOptional()
  @IsIn(SITUACOES_DA_PUBLICACAO)
  situacao?: SituacaoDaPublicacao;
}

export class PaginaDePublicacoesDto {
  @ApiProperty({ type: [PublicacaoDto] }) itens!: PublicacaoDto[];
  @textoNulo() proximoCursor!: string | null;
}

export class PedidoDeLegendaDto {
  @ApiProperty({ enum: MODELOS_DE_ARTE })
  @IsIn(MODELOS_DE_ARTE)
  modeloDeArte!: ModeloDeArte;

  @ApiProperty({ maxLength: LIMITES_DA_PUBLICACAO.titulo })
  @IsString()
  @MaxLength(LIMITES_DA_PUBLICACAO.titulo)
  titulo!: string;

  @ApiProperty({ maxLength: LIMITES_DA_PUBLICACAO.texto })
  @IsString()
  @MaxLength(LIMITES_DA_PUBLICACAO.texto)
  texto!: string;
}

export class LegendaSugeridaDto {
  @ApiProperty() legenda!: string;
}

// ---------- Públicos, modelos e mensagens ----------

export class PublicoDto {
  @ApiProperty({ enum: TIPOS_DE_PUBLICO })
  @IsIn(TIPOS_DE_PUBLICO)
  tipo!: TipoDePublico;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'Só em `vencem_em` (padrão 3), `novos_alunos` (30) e `sem_vir` (15).',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(DIAS_MAXIMOS)
  dias?: number | null;
}

export class ContagemDoPublicoDto {
  @ApiProperty({ type: PublicoDto }) publico!: PublicoDto;
  @ApiProperty({ example: 'Vencem em 3 dias' }) nome!: string;
  @ApiProperty({ description: 'Receberiam agora.' }) elegiveis!: number;
  @ApiProperty({ description: 'Sem aceite de marketing (nos leads, todos).' })
  semConsentimento!: number;
  @ApiProperty({ description: 'Já no limite da semana.' }) foraDoLimite!: number;
}

export class ConsultaDoPublicoDto {
  @ApiProperty({ enum: TIPOS_DE_PUBLICO })
  @IsIn(TIPOS_DE_PUBLICO)
  tipo!: TipoDePublico;

  @ApiPropertyOptional({ minimum: 1, maximum: DIAS_MAXIMOS })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(DIAS_MAXIMOS)
  dias?: number;
}

export class DadosDoModeloDeMensagemDto {
  @ApiProperty({ example: 'Lembrete de vencimento', maxLength: 60 })
  @IsString()
  @MaxLength(60)
  nome!: string;

  @ApiProperty({ enum: TIPOS_DE_MODELO })
  @IsIn(TIPOS_DE_MODELO)
  tipo!: TipoDeModelo;

  @ApiProperty({
    example: 'Oi, {nome}! Seu plano {plano} vence em {vencimento}.',
    maxLength: TAMANHO_MAXIMO_DA_MENSAGEM,
    description: 'Variáveis do catálogo `marketing` (sem `{link}`).',
  })
  @IsString()
  @MaxLength(TAMANHO_MAXIMO_DA_MENSAGEM)
  texto!: string;

  @ApiProperty({ type: PublicoDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => PublicoDto)
  publico!: PublicoDto;
}

export class ModeloDeMensagemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ enum: TIPOS_DE_MODELO }) tipo!: TipoDeModelo;
  @ApiProperty() texto!: string;
  @ApiProperty({ type: PublicoDto }) publico!: PublicoDto;
  @ApiProperty({ example: 'Vencem em 3 dias' }) publicoNome!: string;
  @ApiProperty() usos!: number;
}

export class PedidoDePreviaDto {
  @ApiProperty({ maxLength: TAMANHO_MAXIMO_DA_MENSAGEM })
  @IsString()
  @MaxLength(TAMANHO_MAXIMO_DA_MENSAGEM)
  texto!: string;

  @ApiProperty({ enum: CANAIS_DE_ENVIO })
  @IsIn(CANAIS_DE_ENVIO)
  canal!: CanalDeEnvio;

  @ApiPropertyOptional({ type: PublicoDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PublicoDto)
  publico?: PublicoDto;
}

export class PreviaDaMensagemDto {
  @ApiProperty({ description: 'Como sai para o aluno.' }) texto!: string;
  @textoNulo() alunoNome!: string | null;
}

export class NovaCampanhaDto extends AgendamentoDto {
  @ApiProperty({ maxLength: TAMANHO_MAXIMO_DA_MENSAGEM })
  @IsString()
  @MaxLength(TAMANHO_MAXIMO_DA_MENSAGEM)
  texto!: string;

  @ApiProperty({ type: PublicoDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => PublicoDto)
  publico!: PublicoDto;

  @ApiProperty({ enum: CANAIS_DE_ENVIO })
  @IsIn(CANAIS_DE_ENVIO)
  canal!: CanalDeEnvio;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  modeloId?: string;
}

export class DestinatariosDoEnvioDto {
  @ApiProperty() pendente!: number;
  @ApiProperty() enviada!: number;
  @ApiProperty() falha!: number;
  @ApiProperty() sem_consentimento!: number;
  @ApiProperty() limite_semanal!: number;
  @ApiProperty() cancelada!: number;
}

export class EnvioDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ enum: ORIGENS_DO_ENVIO }) origem!: OrigemDoEnvio;
  @ApiProperty() texto!: string;
  @ApiProperty({ enum: CANAIS_DE_ENVIO }) canal!: CanalDeEnvio;
  @ApiProperty({ enum: SITUACOES_DO_ENVIO }) situacao!: SituacaoDoEnvio;
  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'Fora do horário permitido, é a próxima abertura.',
  })
  agendadoPara!: string;
  @instanteNulo() concluidoEm!: string | null;
  @ApiProperty({ description: 'Alunos do alvo sem aceite, deixados de fora.' })
  semConsentimento!: number;
  @ApiProperty({ type: DestinatariosDoEnvioDto }) destinatarios!: DestinatariosDoEnvioDto;
  @instante() criadoEm!: string;
}

export class PaginaDeEnviosDto {
  @ApiProperty({ type: [EnvioDto] }) itens!: EnvioDto[];
  @textoNulo() proximoCursor!: string | null;
}

// ---------- Grupos ----------

export class DadosDoGrupoDto {
  @ApiProperty({ example: 'Turma noite (funcional)', maxLength: 60 })
  @IsString()
  @MaxLength(60)
  nome!: string;

  @ApiProperty({ enum: TIPOS_DE_GRUPO })
  @IsIn(TIPOS_DE_GRUPO)
  tipo!: TipoDeGrupo;

  @ApiProperty({ enum: ORIGENS_DO_GRUPO, description: '"Adicionar alunos por".' })
  @IsIn(ORIGENS_DO_GRUPO)
  origem!: OrigemDoGrupo;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  origemId?: string | null;

  @ApiProperty({ description: 'Convidar novos alunos automaticamente.' })
  @IsBoolean()
  convidarNovos!: boolean;

  @ApiProperty({ description: 'Só administradores enviam mensagens.' })
  @IsBoolean()
  soAdministradores!: boolean;
}

export class GrupoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ enum: TIPOS_DE_GRUPO }) tipo!: TipoDeGrupo;
  @ApiProperty({ enum: ORIGENS_DO_GRUPO }) origem!: OrigemDoGrupo;
  @textoNulo() origemId!: string | null;
  @textoNulo() origemNome!: string | null;
  @ApiProperty() convidarNovos!: boolean;
  @ApiProperty() soAdministradores!: boolean;
  @ApiProperty({ maximum: LIMITE_DE_MEMBROS, description: 'Membros e convidados.' })
  membros!: number;
  @instanteNulo() ultimaMensagemEm!: string | null;
  @ApiProperty({ enum: SITUACOES_DO_GRUPO }) situacao!: SituacaoDoGrupo;
}

export class InclusaoNoGrupoDto {
  @ApiProperty() convidados!: number;
  @ApiProperty({ description: 'Sem aceite de marketing: ficaram de fora.' })
  semConsentimento!: number;
  @ApiProperty({ description: 'Não couberam no limite do grupo.' }) semVaga!: number;
}

export class GrupoCriadoDto {
  @ApiProperty({ type: GrupoDto }) grupo!: GrupoDto;
  @ApiProperty({ type: InclusaoNoGrupoDto }) inclusao!: InclusaoNoGrupoDto;
}

export class MembroDoGrupoDto {
  @ApiProperty({ format: 'uuid', description: 'Aluno ou, no grupo da equipe, funcionário.' })
  id!: string;
  @ApiProperty() nome!: string;
  @ApiProperty({ enum: SITUACOES_DO_MEMBRO }) situacao!: SituacaoDoMembro;
}

export class NovosMembrosDto {
  @ApiProperty({ type: [String], format: 'uuid', maxItems: LIMITE_DE_MEMBROS })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(LIMITE_DE_MEMBROS)
  @IsUUID(undefined, { each: true })
  alunoIds!: string[];
}

export class SituacaoDoMembroDto {
  @ApiProperty({ enum: ['membro'], description: 'Confirma que o convidado entrou.' })
  @IsIn(['membro'])
  situacao!: 'membro';
}

export class AvisoAoGrupoDto extends AgendamentoDto {
  @ApiProperty({ maxLength: TAMANHO_MAXIMO_DA_MENSAGEM })
  @IsString()
  @MaxLength(TAMANHO_MAXIMO_DA_MENSAGEM)
  texto!: string;
}

export class OpcaoDeGrupoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() nome!: string;
}

export class OpcoesDeGrupoDto {
  @ApiProperty({ type: [OpcaoDeGrupoDto] }) planos!: OpcaoDeGrupoDto[];
  @ApiProperty({ type: [OpcaoDeGrupoDto], description: 'Vazia sem o módulo Aulas.' })
  aulas!: OpcaoDeGrupoDto[];
}

// ---------- Resultados, agenda e contatos ----------

export class ConsultaDeResultadosDto {
  @ApiPropertyOptional({ example: '2026-11', description: 'Sem ele, o mês atual.' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  mes?: string;
}

export class LinhaDeResultadoDto {
  @ApiProperty({ format: 'uuid' }) publicacaoId!: string;
  @ApiProperty() publicacao!: string;
  @ApiProperty({ enum: CANAIS_DE_PUBLICACAO }) canal!: CanalDePublicacao;
  @ApiProperty() alcance!: number;
  @ApiProperty() cliques!: number;
  @ApiProperty() novosContatos!: number;
}

export class ResultadosDoMesDto {
  @ApiProperty({ example: '2026-11' }) mes!: string;
  @ApiProperty() publicacoes!: number;
  @ApiProperty() canaisUsados!: number;
  @ApiProperty({ description: 'Instagram e Facebook.' }) alcanceTotal!: number;
  @ApiProperty() mensagensEnviadas!: number;
  @ApiProperty() mensagensEntregues!: number;
  @ApiProperty({ description: 'Entregues sobre enviadas, em pontos-base.' }) entreguesBps!: number;
  @ApiProperty({ description: 'Leads com origem marketing criados no mês.' })
  novosContatos!: number;
  @ApiProperty() viraramAlunos!: number;
  @ApiProperty({ type: [LinhaDeResultadoDto] }) linhas!: LinhaDeResultadoDto[];
}

export class ConsultaDaAgendaDto {
  @ApiPropertyOptional({
    example: '2026-11-16',
    description: 'Qualquer dia da semana; sem ele, a atual.',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  semana?: string;
}

export class ItemDaAgendaDto {
  @ApiProperty({ enum: ['publicacao', 'mensagem'] }) tipo!: 'publicacao' | 'mensagem';
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() titulo!: string;
  @ApiProperty({ type: [String] }) canais!: string[];
  @instante() quando!: string;
  @ApiProperty() situacao!: string;
  @ApiProperty({ enum: MODELOS_DE_ARTE, nullable: true }) modeloDeArte!: ModeloDeArte | null;
}

export class AgendaDaSemanaDto {
  @ApiProperty({ format: 'date' }) de!: string;
  @ApiProperty({ format: 'date' }) ate!: string;
  @ApiProperty({ type: [ItemDaAgendaDto] }) itens!: ItemDaAgendaDto[];
}

export class NovoContatoDto {
  @ApiProperty({ maxLength: 120 })
  @IsString()
  @MaxLength(120)
  nome!: string;

  @ApiProperty({ example: '(11) 90000-0101' })
  @IsString()
  @MaxLength(20)
  telefone!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  interesse?: string | null;

  @ApiPropertyOptional({ format: 'uuid', description: 'Publicação de onde a pessoa veio.' })
  @IsOptional()
  @IsUUID()
  publicacaoId?: string;

  @ApiPropertyOptional({ enum: CANAIS_DE_PUBLICACAO })
  @IsOptional()
  @IsIn(CANAIS_DE_PUBLICACAO)
  canal?: CanalDePublicacao;
}

export class ContatoCriadoDto {
  @ApiProperty({ format: 'uuid', description: 'O lead criado no CRM.' }) leadId!: string;
}

// ---------- Configurações ----------

export class RegrasDoMarketingDto {
  @ApiProperty({ example: '08:00' })
  @Matches(HORARIO)
  horarioInicio!: string;

  @ApiProperty({ example: '20:00' })
  @Matches(HORARIO)
  horarioFim!: string;

  @ApiProperty({ minimum: 1, maximum: LIMITE_MAXIMO_POR_SEMANA, example: 2 })
  @IsInt()
  @Min(1)
  @Max(LIMITE_MAXIMO_POR_SEMANA)
  limitePorSemana!: number;

  @ApiProperty({ description: 'Texto "Responda SAIR" ao final.' })
  @IsBoolean()
  incluirSair!: boolean;

  @ApiProperty({ description: 'O gerente aprova antes de a publicação sair.' })
  @IsBoolean()
  precisaAprovacao!: boolean;

  @ApiProperty({ example: '#academiaritmo #treino', maxLength: 200 })
  @IsString()
  @MaxLength(200)
  hashtags!: string;

  @ApiProperty({ example: 'Equipe Ritmo', maxLength: 80 })
  @IsString()
  @MaxLength(80)
  assinatura!: string;
}

export class IdentidadeDasArtesDto {
  @ApiProperty()
  @IsBoolean()
  usarLogo!: boolean;

  @ApiProperty()
  @IsBoolean()
  usarCores!: boolean;

  @ApiProperty({ enum: FONTES_DOS_TITULOS })
  @IsIn(FONTES_DOS_TITULOS)
  fonteDosTitulos!: FonteDosTitulos;

  @ApiProperty({ example: '@academiaritmo', maxLength: 40 })
  @IsString()
  @MaxLength(40)
  rodape!: string;
}

export class ConfiguracaoDoMarketingDto {
  @ApiProperty({ type: RegrasDoMarketingDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => RegrasDoMarketingDto)
  regras!: RegrasDoMarketingDto;

  @ApiProperty({ type: IdentidadeDasArtesDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => IdentidadeDasArtesDto)
  identidade!: IdentidadeDasArtesDto;
}

export class ConfiguracaoDoMarketingLidaDto extends ConfiguracaoDoMarketingDto {
  @ApiProperty({
    enum: [true],
    description: '"Enviar só a quem aceitou": sempre ligado, não se desliga (LGPD).',
  })
  somenteQuemAceitou!: true;
}
