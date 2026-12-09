import { Injectable } from '@nestjs/common';
import { Auditoria } from '../../platform/application/auditoria';
import { Relogio } from '../../platform/domain/relogio';
import { CAMINHO_DO_LOGOTIPO, type Tenant } from '../../platform/domain/tenant';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import { ExecutorDeTenant } from '../../platform/infra/contexto/executor-de-tenant';
import {
  type IdentificadoresDeAcesso,
  IndiceDeAcesso,
} from '../../platform/infra/protecao-de-dados/indice-de-acesso';
import {
  chaveDoIdentificador,
  DURACAO_DA_ESCOLHA_MS,
  type IdentificadorDoAluno,
  interpretarIdentificador,
  MAXIMO_DE_ACADEMIAS,
  normalizarEmail,
  type Publico,
} from '../domain/credenciais';
import { podeEntrarNoPainel } from '../domain/tipos-de-acesso';
import { PortaoDeEntrada, PrimeiroAcessoDoAluno, type Tentativa } from '../application/entrada';
import {
  AssinaturaDaEscolha,
  DescricaoDosAcessos,
  LimiteDeTentativas,
  type OpcaoDeAcademia,
  RepositorioDeCredenciaisDeAluno,
  RepositorioDeUsuarios,
} from '../application/portas';
import { SolicitarRedefinicaoDeSenha } from '../application/senhas';
import { type SessaoAberta, Sessoes } from '../application/sessoes';

/** Cartão da tela "Escolha a academia" (e da troca de academia). */
export interface AcademiaDaPessoa {
  id: string;
  slug: string;
  nome: string;
  corDestaque: string;
  logotipoUrl: string | null;
  papel: string;
  unidade: string | null;
}

export interface EscolhaDeAcademia {
  token: string;
  expiraEm: Date;
  /** Primeiro nome, para o "Olá" da tela. */
  nome: string;
  academias: AcademiaDaPessoa[];
}

export type ResultadoDoLoginUnico =
  | { tipo: 'sessao'; tenant: Tenant; sessao: SessaoAberta }
  | { tipo: 'escolha'; escolha: EscolhaDeAcademia }
  | { tipo: 'invalido' }
  | { tipo: 'bloqueado' };

interface AcessoConferido {
  opcao: OpcaoDeAcademia;
  nome: string;
  academia: AcademiaDaPessoa;
}

/** Os limites do login único ficam fora de qualquer tenant (a academia ainda não é conhecida). */
const SEM_ACADEMIA = 'global';

/** O logotipo da academia é servido no tenant dela; sem subdomínio, a URL leva a academia. */
export function logotipoDaAcademia(tenant: Pick<Tenant, 'id' | 'logotipoUrl'>): string | null {
  const url = tenant.logotipoUrl;
  return url?.startsWith(`${CAMINHO_DO_LOGOTIPO}/`) ? `${url}?academia=${tenant.id}` : url;
}

function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? '';
}

function identificadoresDoAluno(identificador: IdentificadorDoAluno): IdentificadoresDeAcesso {
  return identificador.tipo === 'cpf' ? { cpf: identificador.cpf } : { email: identificador.email };
}

/**
 * Login único sem subdomínio (multi-academia). Fica na infra porque abre uma transação por academia
 * candidata (runAsTenant) e lê o índice global de acesso. O e-mail ou CPF vai ao índice global de acesso; a
 * senha é conferida em todas as academias candidatas ao mesmo tempo (o argon2 roda em paralelo, e
 * sem candidata confere um hash fictício), então o tempo não diz em quantas academias a pessoa está.
 * Antes da senha certa, a resposta é sempre a mesma. Uma academia: entra direto; duas ou mais:
 * devolve as opções com um token de escolha de 5 minutos e uso único.
 */
@Injectable()
export class LoginUnico {
  constructor(
    private readonly indice: IndiceDeAcesso,
    private readonly executor: ExecutorDeTenant,
    private readonly contexto: ContextoDoTenant,
    private readonly portao: PortaoDeEntrada,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly credenciais: RepositorioDeCredenciaisDeAluno,
    private readonly descricoes: DescricaoDosAcessos,
    private readonly assinatura: AssinaturaDaEscolha,
    private readonly limite: LimiteDeTentativas,
    private readonly sessoes: Sessoes,
    private readonly auditoria: Auditoria,
    private readonly relogio: Relogio,
    private readonly primeiroAcessoNaAcademia: PrimeiroAcessoDoAluno,
    private readonly solicitarRedefinicao: SolicitarRedefinicaoDeSenha,
  ) {}

  entrarComoEquipe(ip: string, dados: { email: string; senha: string }) {
    const email = normalizarEmail(dados.email);
    return this.entrar('staff', ip, `staff:${email}`, { email }, dados.senha);
  }

  entrarComoAluno(ip: string, dados: { identificador: string; senha: string }) {
    const identificador = interpretarIdentificador(dados.identificador);
    if (!identificador) {
      return Promise.resolve({ tipo: 'invalido' } as const);
    }
    return this.entrar(
      'aluno',
      ip,
      `aluno:${chaveDoIdentificador(identificador)}`,
      identificadoresDoAluno(identificador),
      dados.senha,
    );
  }

  /** A escolha da tela: confere o token (assinatura, prazo, uso único) e abre a sessão. */
  async escolher(
    publico: Publico,
    dados: { token: string; academiaId: string },
  ): Promise<ResultadoDoLoginUnico> {
    const conteudo = this.assinatura.verificar(dados.token, this.relogio.agora());
    const opcao = conteudo?.opcoes.find((item) => item.tenantId === dados.academiaId);
    if (!conteudo || conteudo.publico !== publico || !opcao) {
      return { tipo: 'invalido' };
    }
    if (!(await this.limite.consumir(`escolha:${conteudo.id}`, DURACAO_DA_ESCOLHA_MS))) {
      return { tipo: 'invalido' };
    }
    // A pessoa pode ter sido inativada entre a senha e a escolha.
    const acesso = await this.naAcademia(opcao.tenantId, async () =>
      (await this.senhaDoSujeito(publico, opcao.sujeitoId)) === null
        ? null
        : this.descrever(publico, opcao),
    );
    return acesso ? this.abrir(publico, acesso, 'Entrou pela escolha da academia') : invalido();
  }

  /** As academias da pessoa da sessão (a atual incluída), para "Trocar de academia". */
  async academiasDaPessoa(
    publico: Publico,
    sessao: { tenantId: string; sujeitoId: string },
  ): Promise<AcademiaDaPessoa[]> {
    const opcoes = await this.indice.daMesmaPessoa(publico, sessao.tenantId, sessao.sujeitoId);
    const acessos = await Promise.all(
      opcoes
        .slice(0, MAXIMO_DE_ACADEMIAS)
        .map((opcao) => this.naAcademia(opcao.tenantId, () => this.descrever(publico, opcao))),
    );
    return acessos.filter((acesso) => acesso !== null).map((acesso) => acesso.academia);
  }

  /**
   * Troca de academia com a sessão aberta: a senha é pedida de novo e conferida na academia de
   * destino (um token de acesso roubado não passa para outra academia, e a senha pode ser outra).
   * Registra a saída na academia de origem (transação da requisição) e a entrada na de destino.
   */
  async trocar(
    publico: Publico,
    sessao: { tenantId: string; sujeitoId: string },
    dados: { academiaId: string; senha: string; ip: string },
  ): Promise<ResultadoDoLoginUnico | { tipo: 'nao-encontrada' }> {
    const opcoes = await this.indice.daMesmaPessoa(publico, sessao.tenantId, sessao.sujeitoId);
    const alvo = opcoes.find(
      (opcao) => opcao.tenantId === dados.academiaId && opcao.tenantId !== sessao.tenantId,
    );
    if (!alvo) {
      return { tipo: 'nao-encontrada' };
    }
    const conta = `${publico}:troca:${sessao.tenantId}:${sessao.sujeitoId}`;
    const resultado = await this.portao.tentar(this.tentativa(dados.ip), conta, () =>
      this.conferir(publico, alvo, dados.senha),
    );
    if (resultado.tipo !== 'ok') {
      return resultado;
    }
    const origem = this.contexto.tenant();
    const destino = resultado.valor;
    const quem = await this.descricoes.descrever(publico, sessao.sujeitoId);
    await this.auditoria.registrarAtividade({
      quem: { id: publico === 'staff' ? sessao.sujeitoId : null, nome: quem?.nome ?? destino.nome },
      papel: quem?.papel ?? destino.academia.papel,
      acao: 'trocou-de-academia',
      detalhe: `Saiu para ${destino.academia.nome}`,
    });
    return this.abrir(publico, destino, `Trocou de academia (veio de ${origem.nome})`);
  }

  /** Primeiro acesso sem academia no endereço: o código da recepção vale na academia que o gerou. */
  async primeiroAcesso(
    ip: string,
    dados: { identificador: string; codigo: string; senha: string },
  ): Promise<ResultadoDoLoginUnico> {
    const identificador = interpretarIdentificador(dados.identificador);
    if (!identificador) {
      return invalido();
    }
    const opcoes = await this.indice.candidatos('aluno', identificadoresDoAluno(identificador));
    let bloqueado = false;
    for (const opcao of opcoes) {
      const resultado = await this.naAcademia(opcao.tenantId, async () => {
        const tentativa: Tentativa = { tenantId: opcao.tenantId, ip };
        const entrada = await this.primeiroAcessoNaAcademia.executar(tentativa, dados);
        return entrada.tipo === 'ok'
          ? ({ tipo: 'sessao', tenant: this.contexto.tenant(), sessao: entrada.sessao } as const)
          : entrada;
      });
      if (resultado?.tipo === 'sessao') {
        return resultado;
      }
      bloqueado ||= resultado?.tipo === 'bloqueado';
    }
    return bloqueado ? { tipo: 'bloqueado' } : invalido();
  }

  /** "Esqueci a senha" sem academia: um link por academia em que o e-mail ou CPF tem conta. */
  async solicitarRedefinicaoDeSenha(publico: Publico, identificador: string): Promise<void> {
    const interpretado =
      publico === 'staff'
        ? ({ email: normalizarEmail(identificador) } satisfies IdentificadoresDeAcesso)
        : (() => {
            const aluno = interpretarIdentificador(identificador);
            return aluno ? identificadoresDoAluno(aluno) : null;
          })();
    if (!interpretado) {
      return;
    }
    for (const opcao of await this.indice.candidatos(publico, interpretado)) {
      await this.naAcademia(opcao.tenantId, () =>
        this.solicitarRedefinicao.executar(this.contexto.tenant(), publico, identificador),
      );
    }
  }

  private async entrar(
    publico: Publico,
    ip: string,
    conta: string,
    identificadores: IdentificadoresDeAcesso,
    senha: string,
  ): Promise<ResultadoDoLoginUnico> {
    const resultado = await this.portao.tentar(this.tentativa(ip), conta, async () => {
      const opcoes = (await this.indice.candidatos(publico, identificadores)).slice(
        0,
        MAXIMO_DE_ACADEMIAS,
      );
      const conferidos = await Promise.all(
        opcoes.length > 0
          ? opcoes.map((opcao) => this.conferir(publico, opcao, senha))
          : [this.portao.conferir(senha, null).then(() => null)],
      );
      const validos = conferidos.filter((acesso) => acesso !== null);
      return validos.length > 0 ? validos : null;
    });
    if (resultado.tipo !== 'ok') {
      return resultado;
    }
    const [unico, ...outros] = resultado.valor;
    if (unico && outros.length === 0) {
      return this.abrir(publico, unico, 'Entrou pelo login único');
    }
    const { token, expiraEm } = this.assinatura.emitir(
      { publico, opcoes: resultado.valor.map((acesso) => acesso.opcao) },
      this.relogio.agora(),
    );
    return {
      tipo: 'escolha',
      escolha: {
        token,
        expiraEm,
        nome: primeiroNome(unico?.nome ?? ''),
        academias: resultado.valor
          .map((acesso) => acesso.academia)
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      },
    };
  }

  /** A senha na academia da opção; null se não confere ou se a pessoa não pode entrar ali. */
  private async conferir(
    publico: Publico,
    opcao: OpcaoDeAcademia,
    senha: string,
  ): Promise<AcessoConferido | null> {
    return this.naAcademia(opcao.tenantId, async () => {
      const hash = await this.senhaDoSujeito(publico, opcao.sujeitoId);
      const confere = await this.portao.conferir(senha, hash);
      return confere ? this.descrever(publico, opcao) : null;
    });
  }

  /** Hash da senha de quem pode entrar (equipe ativa com acesso ao painel; aluno com credencial). */
  private async senhaDoSujeito(publico: Publico, sujeitoId: string): Promise<string | null> {
    if (publico === 'aluno') {
      return (await this.credenciais.porAluno(sujeitoId))?.senhaHash ?? null;
    }
    const usuario = await this.usuarios.porId(sujeitoId);
    return usuario?.ativo && podeEntrarNoPainel(usuario.tipoDeAcesso) ? usuario.senhaHash : null;
  }

  private async descrever(
    publico: Publico,
    opcao: OpcaoDeAcademia,
  ): Promise<AcessoConferido | null> {
    const descricao = await this.descricoes.descrever(publico, opcao.sujeitoId);
    if (!descricao) {
      return null;
    }
    const tenant = this.contexto.tenant();
    return {
      opcao,
      nome: descricao.nome,
      academia: {
        id: tenant.id,
        slug: tenant.slug,
        nome: tenant.nome,
        corDestaque: tenant.corDestaque,
        logotipoUrl: logotipoDaAcademia(tenant),
        papel: descricao.papel,
        unidade: descricao.unidade,
      },
    };
  }

  /** Abre a sessão na academia escolhida e registra a entrada no log dela. */
  private abrir(
    publico: Publico,
    acesso: AcessoConferido,
    detalhe: string,
  ): Promise<ResultadoDoLoginUnico> {
    const { tenantId, sujeitoId } = acesso.opcao;
    return this.isolado(() =>
      this.executor.runAsTenant(tenantId, async () => {
        const sessao = await this.sessoes.abrir(publico, sujeitoId, tenantId);
        await this.auditoria.registrarAtividade({
          quem: { id: publico === 'staff' ? sujeitoId : null, nome: acesso.nome },
          papel: acesso.academia.papel,
          acao: 'entrou-na-academia',
          detalhe,
        });
        return { tipo: 'sessao', tenant: this.contexto.tenant(), sessao } as const;
      }),
    );
  }

  /**
   * Uma transação na academia indicada, fora do tenant da requisição (a troca roda com a sessão da
   * academia atual). Academia que sumiu ou falhou conta como opção que não confere.
   */
  private async naAcademia<T>(tenantId: string, fn: () => Promise<T>): Promise<T | null> {
    try {
      return await this.isolado(() => this.executor.runAsTenant(tenantId, fn));
    } catch {
      return null;
    }
  }

  private isolado<T>(fn: () => Promise<T>): Promise<T> {
    const instanteFixo = this.contexto.estado()?.instanteFixo;
    return this.contexto.executar(instanteFixo ? { instanteFixo } : {}, fn);
  }

  private tentativa(ip: string): Tentativa {
    return { tenantId: SEM_ACADEMIA, ip };
  }
}

function invalido(): ResultadoDoLoginUnico {
  return { tipo: 'invalido' };
}
