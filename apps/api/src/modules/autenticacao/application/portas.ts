import type { Publico } from '../domain/credenciais';
import type { ModuloExtra, Permissao } from '../domain/permissoes';
import type { Sobrescritas } from '../domain/modulos-do-plano';
import type { TipoDeAcesso, TipoPadrao } from '../domain/tipos-de-acesso';

// Portas do domínio de autenticação. Os repositórios rodam no contexto do tenant (RLS); os demais
// são serviços de infraestrutura com adapter próprio.

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  senhaHash: string | null;
  ativo: boolean;
  tipoDeAcesso: TipoDeAcesso;
}

export abstract class RepositorioDeUsuarios {
  abstract porEmail(email: string): Promise<Usuario | null>;
  abstract porId(id: string): Promise<Usuario | null>;
  /** `senhaHash` nulo é o usuário que ainda não aceitou o convite (Funcionário com acesso, T26a). */
  abstract criar(dados: {
    nome: string;
    email: string;
    senhaHash: string | null;
    tipoDeAcessoId: string;
  }): Promise<Usuario>;
  abstract definirSenha(id: string, senhaHash: string): Promise<void>;
  abstract definirAtivo(id: string, ativo: boolean): Promise<void>;
  abstract definirTipoDeAcesso(id: string, tipoDeAcessoId: string): Promise<void>;
  /** Usuários do painel, ativos ou não, por nome (filtro "Usuário" do Log de atividades). */
  abstract listar(): Promise<UsuarioDoPainel[]>;
  /**
   * Quantos outros Administradores conseguem entrar (ativos e com senha; convite pendente não conta).
   * Trava até o fim da transação, para duas saídas de Administradores não passarem juntas.
   */
  abstract contarOutrosAdministradoresEmAtividade(excetoId: string): Promise<number>;
}

export type UsuarioDoPainel = Pick<Usuario, 'id' | 'nome' | 'ativo'>;

export interface FuncionariosPorTipo {
  porTipo: ReadonlyMap<string, number>;
  /** Funcionários sem tipo de acesso ("Sem acesso"). */
  semTipo: number;
}

/**
 * Quantos funcionários cada tipo de acesso tem, para a tela Permissões. O adapter é do domínio de
 * funcionários (`funcionarios/infra`).
 */
export abstract class ContagemDeFuncionariosPorTipo {
  abstract contar(): Promise<FuncionariosPorTipo>;
}

export interface CredencialDoAluno {
  id: string;
  alunoId: string;
  email: string | null;
  senhaHash: string | null;
  codigoHash: string | null;
  codigoExpiraEm: Date | null;
}

export abstract class RepositorioDeCredenciaisDeAluno {
  abstract porAluno(alunoId: string): Promise<CredencialDoAluno | null>;
  abstract porEmail(email: string): Promise<CredencialDoAluno | null>;
  /** Cria ou atualiza a credencial do aluno (T15a chama ao cadastrar ou gerar o código). */
  abstract salvar(
    dados: Pick<CredencialDoAluno, 'alunoId'> & Partial<Omit<CredencialDoAluno, 'id' | 'alunoId'>>,
  ): Promise<CredencialDoAluno>;
}

/**
 * Busca do aluno pelo CPF ou pelo e-mail, com o índice cego do T13c (adapter do T15a em
 * `alunos/infra`). O e-mail só cai na coluna da credencial quando o aluno não o tem no cadastro.
 */
export abstract class LocalizadorDeAlunoPorCpf {
  abstract alunoDoCpf(cpf: string): Promise<string | null>;
  abstract alunoDoEmail(email: string): Promise<string | null>;
}

export abstract class RepositorioDeTiposDeAcesso {
  abstract porId(id: string): Promise<TipoDeAcesso | null>;
  abstract porChave(chave: string): Promise<TipoDeAcesso | null>;
  abstract porIds(ids: readonly string[]): Promise<TipoDeAcesso[]>;
  abstract listar(): Promise<TipoDeAcesso[]>;
  /** `null` quando o nome já é de outro tipo da academia. */
  abstract criar(dados: {
    nome: string;
    permissoes: readonly Permissao[];
  }): Promise<TipoDeAcesso | null>;
  abstract definirPermissoes(id: string, permissoes: readonly Permissao[]): Promise<void>;
  /** Cria os tipos padrão que faltarem no tenant do contexto. Idempotente. */
  abstract garantirPadrao(padrao: readonly TipoPadrao[]): Promise<void>;
}

export interface Convite {
  id: string;
  email: string;
  nome: string | null;
  tipoDeAcessoId: string;
  expiraEm: Date;
  usadoEm: Date | null;
}

export abstract class RepositorioDeConvites {
  abstract criar(dados: Omit<Convite, 'id' | 'usadoEm'> & { tokenHash: string }): Promise<Convite>;
  abstract porTokenHash(tokenHash: string): Promise<Convite | null>;
  abstract marcarUsado(id: string, quando: Date): Promise<void>;
}

export interface TokenDeRefresh {
  id: string;
  familiaId: string;
  publico: Publico;
  sujeitoId: string;
  expiraEm: Date;
  usadoEm: Date | null;
  revogadoEm: Date | null;
}

export abstract class RepositorioDeRefresh {
  abstract criar(
    dados: Omit<TokenDeRefresh, 'id' | 'usadoEm' | 'revogadoEm'> & {
      tokenHash: string;
    },
  ): Promise<void>;
  abstract porTokenHash(tokenHash: string): Promise<TokenDeRefresh | null>;
  /** Marca como usado só se ainda não foi: devolve false quando outro uso chegou antes. */
  abstract marcarUsado(id: string, quando: Date): Promise<boolean>;
  abstract revogarFamilia(familiaId: string, quando: Date): Promise<void>;
  /** Com `excetoFamiliaId`, a sessão dessa família continua (troca da própria senha). */
  abstract revogarDoSujeito(
    publico: Publico,
    sujeitoId: string,
    quando: Date,
    excetoFamiliaId?: string,
  ): Promise<void>;
}

export interface RedefinicaoDeSenha {
  id: string;
  publico: Publico;
  sujeitoId: string;
  expiraEm: Date;
  usadoEm: Date | null;
}

export abstract class RepositorioDeRedefinicoes {
  abstract criar(
    dados: Omit<RedefinicaoDeSenha, 'id' | 'usadoEm'> & { tokenHash: string },
  ): Promise<void>;
  abstract porTokenHash(tokenHash: string): Promise<RedefinicaoDeSenha | null>;
  abstract marcarUsada(id: string, quando: Date): Promise<void>;
}

export abstract class RepositorioDeModulos {
  abstract sobrescritas(): Promise<Sobrescritas>;
  abstract sobrescrever(modulo: ModuloExtra, ativo: boolean | null): Promise<void>;
}

/** Hash de senha (argon2id). */
export abstract class CifraDeSenha {
  abstract cifrar(senha: string): Promise<string>;
  abstract conferir(senha: string, hash: string): Promise<boolean>;
}

/** Segredos aleatórios (tokens de refresh, convites, códigos) e o hash com que são guardados. */
export abstract class GeradorDeSegredos {
  abstract token(): string;
  abstract codigo(): string;
  abstract hash(segredo: string): string;
}

export interface ReivindicacoesDoAcesso {
  publico: Publico;
  sujeitoId: string;
  tenantId: string;
  /** Sessão de demonstração (papel `student_demo`): só vale na academia demo. */
  demo?: true;
}

export abstract class EmissorDeTokens {
  abstract emitir(reivindicacoes: ReivindicacoesDoAcesso, agora: Date): string;
  /** null quando o token é inválido, expirado ou de outro emissor. */
  abstract verificar(token: string, agora: Date): ReivindicacoesDoAcesso | null;
}

/** Um contador de tentativas erradas: a chave já leva o tenant (`<tenantId>:ip:<ip>`). */
export interface Contador {
  chave: string;
  limite: number;
  janelaMs: number;
}

/** Contagem de tentativas erradas de login por IP e por conta, em janela deslizante. */
export abstract class LimiteDeTentativas {
  /** true quando algum contador já chegou ao limite dentro da janela. */
  abstract bloqueado(contadores: readonly Contador[], agora: Date): Promise<boolean>;
  abstract registrarFalha(contadores: readonly Contador[], agora: Date): Promise<void>;
  abstract limpar(contador: Contador): Promise<void>;
  /** Marca a chave como usada; true só na primeira vez dentro do prazo (token de uso único). */
  abstract consumir(chave: string, validadeMs: number): Promise<boolean>;
}

export interface Email {
  para: string;
  assunto: string;
  texto: string;
  /** `transacional` (acesso, senha) ou `marketing`, como as demais mensagens (T13d). */
  finalidade: 'transacional' | 'marketing';
}

/** Única porta de e-mail do sistema: o canal de e-mail da Mensageria (T13d) delega a ela. */
export abstract class EnvioDeEmail {
  abstract enviar(email: Email): Promise<void>;
}

export interface PermissaoNegada {
  tenantId: string;
  usuarioId: string;
  permissao: Permissao;
  /** Método e rota do Nest, por exemplo `DELETE /api/alunos/:id`. */
  rota: string;
}

/** Gancho do 403 do guard; o T13b implementa gravando "Tentativa negada" na auditoria. */
export abstract class AoNegarPermissao {
  abstract registrar(negada: PermissaoNegada): Promise<void>;
}

/** Endereços do painel e do app do aluno de uma academia, para os links dos e-mails. */
export abstract class EnderecosDosApps {
  abstract painel(slug: string): string;
  abstract app(slug: string): string;
}

/** Academia e sujeito de uma opção do login único (o mesmo par do índice global de acesso). */
export interface OpcaoDeAcademia {
  tenantId: string;
  sujeitoId: string;
}

export interface ConteudoDaEscolha {
  publico: Publico;
  opcoes: OpcaoDeAcademia[];
}

/**
 * Token curto da tela "Escolha a academia": assinado, 5 minutos, com as opções em que a senha
 * conferiu. O uso único fica no `LimiteDeTentativas.consumir` pelo `id`.
 */
export abstract class AssinaturaDaEscolha {
  abstract emitir(conteudo: ConteudoDaEscolha, agora: Date): { token: string; expiraEm: Date };
  abstract verificar(token: string, agora: Date): (ConteudoDaEscolha & { id: string }) | null;
}

/** Como a pessoa aparece no cartão da academia; roda no tenant do contexto. */
export interface DescricaoDoAcesso {
  nome: string;
  /** Tipo de acesso da equipe (Gerente, Professor...) ou "Aluno". */
  papel: string;
  unidade: string | null;
}

export abstract class DescricaoDosAcessos {
  abstract descrever(publico: Publico, sujeitoId: string): Promise<DescricaoDoAcesso | null>;
}
