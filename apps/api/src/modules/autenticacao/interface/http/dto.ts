import { ApiProperty } from '@nestjs/swagger';
import { validarSenhaForte } from '@gymos/shared-validation';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  registerDecorator,
  ValidateIf,
} from 'class-validator';
import { ACOES, MODULOS_EXTRAS, type ModuloExtra, type Permissao } from '../../domain/permissoes';

/** Ao menos 8 caracteres, com letra e número (a mesma regra do formulário, T08). */
function SenhaForte(): PropertyDecorator {
  return (alvo, propriedade) =>
    registerDecorator({
      name: 'senhaForte',
      target: alvo.constructor,
      propertyName: String(propriedade),
      options: { message: 'senha deve ter ao menos 8 caracteres, com letra e número' },
      validator: {
        validate: (valor: unknown) => typeof valor === 'string' && validarSenhaForte(valor),
      },
    });
}

export class EntrarNoPainelDto {
  @ApiProperty({ example: 'carla@ritmo.com.br', maxLength: 254 })
  @IsString()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ maxLength: 128 })
  @IsString()
  @MaxLength(128)
  senha!: string;
}

export class EntrarNoAppDto {
  @ApiProperty({ description: 'CPF (com ou sem pontuação) ou e-mail.', example: '123.456.789-09' })
  @IsString()
  @MaxLength(254)
  identificador!: string;

  @ApiProperty({ maxLength: 128 })
  @IsString()
  @MaxLength(128)
  senha!: string;
}

export class PrimeiroAcessoDto {
  @ApiProperty({ description: 'CPF (com ou sem pontuação) ou e-mail.', example: '123.456.789-09' })
  @IsString()
  @MaxLength(254)
  identificador!: string;

  @ApiProperty({ description: 'Código entregue pela recepção.', example: 'K7M2QX9P' })
  @IsString()
  @MaxLength(32)
  codigo!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @SenhaForte()
  @MaxLength(128)
  senha!: string;
}

/** A academia da sessão: o front guarda o id (cabeçalho x-gymos-academia) e aplica as cores. */
export class TrocarSenhaDto {
  @ApiProperty({ description: 'A senha usada para entrar hoje.', maxLength: 128 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  senhaAtual!: string;

  @ApiProperty({ description: 'Ao menos 8 caracteres, com letra e número.', maxLength: 128 })
  @SenhaForte()
  @MaxLength(128)
  novaSenha!: string;
}

export class AcademiaDaSessaoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'ritmo' })
  slug!: string;

  @ApiProperty({ example: 'Academia Ritmo' })
  nome!: string;

  @ApiProperty({ example: '#22C98A' })
  corDestaque!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Já com ?academia=<id> no logotipo enviado.',
  })
  logotipoUrl!: string | null;
}

export class SessaoDto {
  @ApiProperty({ description: 'JWT de acesso, válido por 10 minutos (Authorization: Bearer).' })
  accessToken!: string;

  @ApiProperty({ format: 'date-time' })
  expiraEm!: string;

  @ApiProperty({ type: AcademiaDaSessaoDto, required: false })
  academia?: AcademiaDaSessaoDto;
}

/** Cartão da tela "Escolha a academia" e da troca de academia. */
export class AcademiaDaPessoaDto extends AcademiaDaSessaoDto {
  @ApiProperty({ example: 'Aluno', description: 'Tipo de acesso na equipe, ou "Aluno".' })
  papel!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Centro' })
  unidade!: string | null;
}

export class EscolhaDeAcademiaDto {
  @ApiProperty({ description: 'Token de escolha: 5 minutos, uso único.' })
  token!: string;

  @ApiProperty({ format: 'date-time' })
  expiraEm!: string;

  @ApiProperty({ description: 'Primeiro nome, para o "Olá" da tela.', example: 'Lucas' })
  nome!: string;

  @ApiProperty({ type: [AcademiaDaPessoaDto] })
  academias!: AcademiaDaPessoaDto[];
}

/**
 * Resposta do login: com a academia conhecida (subdomínio, x-tenant ou uma só academia no índice),
 * a sessão; com duas ou mais academias, só `escolha` (o cookie de refresh não é gravado).
 */
export class EntradaDto {
  @ApiProperty({ required: false })
  accessToken?: string;

  @ApiProperty({ format: 'date-time', required: false })
  expiraEm?: string;

  @ApiProperty({ type: AcademiaDaSessaoDto, required: false })
  academia?: AcademiaDaSessaoDto;

  @ApiProperty({ type: EscolhaDeAcademiaDto, required: false })
  escolha?: EscolhaDeAcademiaDto;
}

export class EscolherAcademiaDto {
  @ApiProperty({ description: 'O token de escolha devolvido pelo login.' })
  @IsString()
  @MaxLength(4096)
  token!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  academiaId!: string;
}

export class TrocarDeAcademiaDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  academiaId!: string;

  @ApiProperty({
    maxLength: 128,
    description: 'A senha de novo, conferida na academia de destino.',
  })
  @IsString()
  @MaxLength(128)
  senha!: string;
}

export class AcademiasDaPessoaDto {
  @ApiProperty({ format: 'uuid', description: 'A academia da sessão atual.' })
  atualId!: string;

  @ApiProperty({ type: [AcademiaDaPessoaDto] })
  academias!: AcademiaDaPessoaDto[];
}

export class AceitarConviteDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  token!: string;

  @ApiProperty({ example: 'Diego Martins', maxLength: 120 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nome!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @SenhaForte()
  @MaxLength(128)
  senha!: string;
}

export class EsqueciSenhaDoPainelDto {
  @ApiProperty({ example: 'carla@ritmo.com.br' })
  @IsString()
  @MaxLength(254)
  email!: string;
}

export class EsqueciSenhaDoAppDto {
  @ApiProperty({ description: 'CPF (com ou sem pontuação) ou e-mail.' })
  @IsString()
  @MaxLength(254)
  identificador!: string;
}

export class RedefinirSenhaDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  token!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @SenhaForte()
  @MaxLength(128)
  senha!: string;
}

export class ConvidarDto {
  @ApiProperty({ example: 'diego@ritmo.com.br' })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Diego Martins', maxLength: 120 })
  @ValidateIf((_dto, valor) => valor !== null)
  @IsString()
  @MaxLength(120)
  nome!: string | null;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  tipoDeAcessoId!: string;
}

export class ConviteCriadoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  expiraEm!: string;
}

class TipoDeAcessoResumoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Gerente' })
  nome!: string;
}

export class PerfilDto {
  @ApiProperty({ enum: ['staff', 'aluno'] })
  tipo!: 'staff' | 'aluno';

  @ApiProperty({ format: 'uuid', description: 'Usuário da equipe ou aluno.' })
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  nome!: string | null;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: TipoDeAcessoResumoDto, nullable: true })
  tipoDeAcesso!: TipoDeAcessoResumoDto | null;

  @ApiProperty({
    type: [String],
    description: `Permissões \`modulo:acao\` (ações: ${ACOES.join(', ')}).`,
    example: ['alunos:ver', 'alunos:criar'],
  })
  permissoes!: Permissao[];

  @ApiProperty({ enum: MODULOS_EXTRAS, enumName: 'ModuloExtra', isArray: true })
  modulos!: ModuloExtra[];
}

export class SobrescreverModuloDto {
  @ApiProperty({ type: Boolean, nullable: true, description: 'null volta ao que o plano dá.' })
  @ValidateIf((_dto, valor) => valor !== null)
  @IsBoolean()
  ativo!: boolean | null;
}

export class TipoDeAcessoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Gerente' })
  nome!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'gerente',
    description: 'Só os tipos padrão têm chave.',
  })
  chave!: string | null;

  @ApiProperty({ description: 'Funcionários cadastrados com este tipo.' })
  funcionarios!: number;

  @ApiProperty({
    type: [String],
    description: `Permissões \`modulo:acao\` (ações: ${ACOES.join(', ')}).`,
    example: ['alunos:ver', 'alunos:criar'],
  })
  permissoes!: string[];
}

export class NovoTipoDeAcessoDto {
  @ApiProperty({ example: 'Instrutor', maxLength: 60 })
  @IsString()
  @Matches(/\S/, { message: 'nome não pode ficar em branco' })
  @MaxLength(60)
  nome!: string;
}

export class PermissoesDoTipoDto {
  @ApiProperty({ type: [String], example: ['alunos:ver', 'alunos:criar'] })
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  permissoes!: string[];
}

export class UsuarioDoPainelDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Carla Menezes' })
  nome!: string;

  @ApiProperty()
  ativo!: boolean;
}
