import { Injectable } from '@nestjs/common';
import { Auditoria } from '../../platform/application/auditoria';
import { Relogio } from '../../platform/domain/relogio';
import type { Tenant } from '../../platform/domain/tenant';
import {
  DURACAO_DA_REDEFINICAO_MS,
  DURACAO_DO_CODIGO_DE_PRIMEIRO_ACESSO_MS,
  emMs,
  interpretarIdentificador,
  normalizarEmail,
  type Publico,
  tokenDaAcademia,
  usoUnicoDisponivel,
} from '../domain/credenciais';
import { CredencialPeloIdentificador, PortaoDeEntrada } from './entrada';
import {
  CifraDeSenha,
  DescricaoDosAcessos,
  EnderecosDosApps,
  EnvioDeEmail,
  GeradorDeSegredos,
  RepositorioDeCredenciaisDeAluno,
  RepositorioDeRedefinicoes,
  RepositorioDeRefresh,
  RepositorioDeUsuarios,
  type ReivindicacoesDoAcesso,
} from './portas';

/**
 * "Esqueci minha senha": se a conta existir e tiver e-mail, manda o link de redefinição. A resposta
 * é a mesma nos dois casos, para não revelar quem tem conta.
 */
@Injectable()
export class SolicitarRedefinicaoDeSenha {
  constructor(
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly credencial: CredencialPeloIdentificador,
    private readonly redefinicoes: RepositorioDeRedefinicoes,
    private readonly segredos: GeradorDeSegredos,
    private readonly enderecos: EnderecosDosApps,
    private readonly email: EnvioDeEmail,
    private readonly relogio: Relogio,
  ) {}

  async executar(tenant: Tenant, publico: Publico, identificador: string): Promise<void> {
    const destino = await this.destino(publico, identificador);
    if (!destino) {
      return;
    }
    const token = tokenDaAcademia(tenant.id, this.segredos.token());
    await this.redefinicoes.criar({
      publico,
      sujeitoId: destino.sujeitoId,
      tokenHash: this.segredos.hash(token),
      expiraEm: emMs(this.relogio.agora(), DURACAO_DA_REDEFINICAO_MS),
    });
    const base =
      publico === 'staff' ? this.enderecos.painel(tenant.slug) : this.enderecos.app(tenant.slug);
    const link = `${base}/redefinir-senha?token=${token}`;
    await this.email.enviar({
      para: destino.email,
      assunto: `Redefinição de senha · ${tenant.nome}`,
      texto:
        `Recebemos um pedido para redefinir a sua senha na ${tenant.nome}. Crie uma nova em ` +
        `${link} (o link vale por 1 hora). Se não foi você, ignore este e-mail.`,
      finalidade: 'transacional',
    });
  }

  private async destino(
    publico: Publico,
    identificador: string,
  ): Promise<{ sujeitoId: string; email: string } | null> {
    if (publico === 'staff') {
      const usuario = await this.usuarios.porEmail(normalizarEmail(identificador));
      return usuario?.ativo ? { sujeitoId: usuario.id, email: usuario.email } : null;
    }
    const interpretado = interpretarIdentificador(identificador);
    const credencial = interpretado ? await this.credencial.buscar(interpretado) : null;
    return credencial?.email ? { sujeitoId: credencial.alunoId, email: credencial.email } : null;
  }
}

/** Troca a senha pelo link de redefinição e encerra todas as sessões da conta. */
@Injectable()
export class RedefinirSenha {
  constructor(
    private readonly redefinicoes: RepositorioDeRedefinicoes,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly credenciais: RepositorioDeCredenciaisDeAluno,
    private readonly refresh: RepositorioDeRefresh,
    private readonly segredos: GeradorDeSegredos,
    private readonly cifra: CifraDeSenha,
    private readonly relogio: Relogio,
  ) {}

  async executar(
    publico: Publico,
    dados: { token: string; senha: string },
  ): Promise<'ok' | 'indisponivel'> {
    const agora = this.relogio.agora();
    const pedido = await this.redefinicoes.porTokenHash(this.segredos.hash(dados.token));
    if (pedido?.publico !== publico || !usoUnicoDisponivel(pedido, agora)) {
      return 'indisponivel';
    }
    const senhaHash = await this.cifra.cifrar(dados.senha);
    await this.redefinicoes.marcarUsada(pedido.id, agora);
    if (publico === 'staff') {
      await this.usuarios.definirSenha(pedido.sujeitoId, senhaHash);
    } else {
      await this.credenciais.salvar({ alunoId: pedido.sujeitoId, senhaHash });
    }
    await this.refresh.revogarDoSujeito(publico, pedido.sujeitoId, agora);
    return 'ok';
  }
}

export type ResultadoDaTroca = 'ok' | 'invalido' | 'bloqueado' | 'igual' | 'demo';

/**
 * Troca da própria senha com a sessão aberta (E3). Confere a senha atual com o limite de tentativas
 * do login (conta própria, `troca-de-senha`), grava a nova, encerra as outras sessões da conta (a
 * família do refresh atual continua) e audita. Login único: vale só para a credencial desta academia;
 * a mesma pessoa em outra academia mantém a senha de lá.
 */
@Injectable()
export class TrocarSenha {
  constructor(
    private readonly portao: PortaoDeEntrada,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly credenciais: RepositorioDeCredenciaisDeAluno,
    private readonly refresh: RepositorioDeRefresh,
    private readonly segredos: GeradorDeSegredos,
    private readonly cifra: CifraDeSenha,
    private readonly descricoes: DescricaoDosAcessos,
    private readonly auditoria: Auditoria,
    private readonly relogio: Relogio,
  ) {}

  async executar(
    sessao: ReivindicacoesDoAcesso,
    dados: { senhaAtual: string; novaSenha: string; ip: string; refreshAtual: string | null },
  ): Promise<ResultadoDaTroca> {
    // A conta de teste da demo é compartilhada: ninguém troca a senha dela.
    if (sessao.demo) {
      return 'demo';
    }
    const { publico, sujeitoId, tenantId } = sessao;
    const conta = `${publico}:troca-de-senha:${sujeitoId}`;
    const conferida = await this.portao.tentar({ tenantId, ip: dados.ip }, conta, async () => {
      const hash = await this.hashAtual(publico, sujeitoId);
      return (await this.portao.conferir(dados.senhaAtual, hash)) && hash ? hash : null;
    });
    if (conferida.tipo !== 'ok') {
      return conferida.tipo;
    }
    if (await this.cifra.conferir(dados.novaSenha, conferida.valor)) {
      return 'igual';
    }
    const senhaHash = await this.cifra.cifrar(dados.novaSenha);
    if (publico === 'staff') {
      await this.usuarios.definirSenha(sujeitoId, senhaHash);
    } else {
      await this.credenciais.salvar({ alunoId: sujeitoId, senhaHash });
    }
    await this.refresh.revogarDoSujeito(
      publico,
      sujeitoId,
      this.relogio.agora(),
      await this.familiaAtual(publico, sujeitoId, dados.refreshAtual),
    );
    const quem = await this.descricoes.descrever(publico, sujeitoId);
    await this.auditoria.registrarAtividade({
      quem: { id: publico === 'staff' ? sujeitoId : null, nome: quem?.nome ?? 'Usuário' },
      papel: quem?.papel ?? (publico === 'staff' ? '' : 'Aluno'),
      acao: 'trocou-a-propria-senha',
      detalhe: publico === 'staff' ? 'pelo painel' : 'pelo app do aluno',
    });
    return 'ok';
  }

  private async hashAtual(publico: Publico, sujeitoId: string): Promise<string | null> {
    if (publico === 'staff') {
      const usuario = await this.usuarios.porId(sujeitoId);
      return usuario?.ativo ? usuario.senhaHash : null;
    }
    return (await this.credenciais.porAluno(sujeitoId))?.senhaHash ?? null;
  }

  /** A família do cookie desta sessão, se for da mesma conta; sem ela, todas as sessões caem. */
  private async familiaAtual(
    publico: Publico,
    sujeitoId: string,
    token: string | null,
  ): Promise<string | undefined> {
    const atual = token ? await this.refresh.porTokenHash(this.segredos.hash(token)) : null;
    return atual?.publico === publico && atual.sujeitoId === sujeitoId && !atual.revogadoEm
      ? atual.familiaId
      : undefined;
  }
}

/**
 * Código de primeiro acesso do aluno, entregue pela recepção (o T15a chama ao cadastrar). Gera um
 * novo a cada chamada; o anterior deixa de valer.
 */
@Injectable()
export class GerarCodigoDePrimeiroAcesso {
  constructor(
    private readonly credenciais: RepositorioDeCredenciaisDeAluno,
    private readonly segredos: GeradorDeSegredos,
    private readonly relogio: Relogio,
  ) {}

  async executar(alunoId: string, email: string | null): Promise<string> {
    const codigo = this.segredos.codigo();
    await this.credenciais.salvar({
      alunoId,
      ...(email === null ? {} : { email: normalizarEmail(email) }),
      codigoHash: this.segredos.hash(codigo),
      codigoExpiraEm: emMs(this.relogio.agora(), DURACAO_DO_CODIGO_DE_PRIMEIRO_ACESSO_MS),
    });
    return codigo;
  }
}
