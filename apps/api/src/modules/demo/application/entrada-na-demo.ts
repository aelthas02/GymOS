import { Inject, Injectable } from '@nestjs/common';
import type { Tentativa } from '../../autenticacao/application/entrada';
import { CredencialPeloIdentificador } from '../../autenticacao/application/entrada';
import { type Contador, LimiteDeTentativas } from '../../autenticacao/application/portas';
import { type SessaoAberta, Sessoes } from '../../autenticacao/application/sessoes';
import { Auditoria } from '../../platform/application/auditoria';
import { Relogio } from '../../platform/domain/relogio';
import {
  EMAIL_DO_ALUNO_DEMO,
  idCurto,
  LIMITE_DA_ENTRADA_NA_DEMO,
  type LinkDeDemonstracao,
  situacaoDoLink,
} from '../domain/links';
import {
  AssinaturaDeLinks,
  CONFIGURACAO_DA_DEMO,
  type ConfiguracaoDaDemo,
  RepositorioDeLinksDeDemonstracao,
} from './portas';

export type ResultadoDaEntradaNaDemo =
  | { tipo: 'ok'; sessao: SessaoAberta }
  /** Entrada desligada, outra academia ou a demo sem o aluno do seed. */
  | { tipo: 'indisponivel' }
  | { tipo: 'bloqueado' }
  /** Assinatura errada, outro tenant ou link que não existe. */
  | { tipo: 'invalido' }
  | { tipo: 'expirado' }
  | { tipo: 'revogado' };

/** Autor das linhas de uso na auditoria: quem entra pelo link não é da equipe. */
const QUEM_USA_O_LINK = { id: null, nome: 'Link de demonstração' } as const;

/**
 * Entrada na academia demo como o aluno fictício (D2), pelo botão "Entrar com conta de teste" ou
 * pelo link mágico. Roda na transação do tenant da requisição, que precisa ser a academia demo. Cada
 * tentativa conta no limite por IP, com ou sem sucesso. Nada aqui lança depois de gravar: o uso e a
 * auditoria só valem com o commit.
 */
@Injectable()
export class EntradaNaDemo {
  constructor(
    @Inject(CONFIGURACAO_DA_DEMO) private readonly config: ConfiguracaoDaDemo,
    private readonly limite: LimiteDeTentativas,
    private readonly credencial: CredencialPeloIdentificador,
    private readonly sessoes: Sessoes,
    private readonly links: RepositorioDeLinksDeDemonstracao,
    private readonly assinatura: AssinaturaDeLinks,
    private readonly auditoria: Auditoria,
    private readonly relogio: Relogio,
  ) {}

  /** O botão aparece no Entrar só com a entrada ligada (`GET /public/demo`). */
  disponivel(): boolean {
    return this.config.habilitada;
  }

  async peloBotao(tentativa: Tentativa): Promise<ResultadoDaEntradaNaDemo> {
    return (await this.barrar(tentativa)) ?? this.abrirSessao(tentativa.tenantId);
  }

  async peloLink(tentativa: Tentativa, token: string): Promise<ResultadoDaEntradaNaDemo> {
    const barrada = await this.barrar(tentativa);
    if (barrada) {
      return barrada;
    }
    const agora = this.relogio.agora();
    const lido = this.assinatura.ler(token, agora);
    if (lido.tipo === 'invalido' || lido.tenantId !== tentativa.tenantId) {
      return { tipo: 'invalido' };
    }
    const link = await this.links.porId(lido.linkId);
    if (!link) {
      return { tipo: 'invalido' };
    }
    // O token vencido vale como o link vencido, mas a revogação diz mais e vem primeiro.
    const situacao =
      lido.tipo === 'expirado' && !link.revogadoEm ? 'expirado' : situacaoDoLink(link, agora);
    if (situacao !== 'valido') {
      return { tipo: situacao };
    }
    const usado = await this.links.registrarUso(link.id, agora);
    if (!usado) {
      // Revogado ou vencido entre a leitura e a escrita.
      const atual = (await this.links.porId(link.id)) ?? link;
      return { tipo: atual.revogadoEm ? 'revogado' : 'expirado' };
    }
    const sessao = await this.abrirSessao(tentativa.tenantId);
    if (sessao.tipo === 'ok') {
      await this.auditarUso(usado);
    }
    return sessao;
  }

  /** Entrada desligada, fora da academia demo ou acima do limite por IP. */
  private async barrar(tentativa: Tentativa): Promise<ResultadoDaEntradaNaDemo | null> {
    if (!this.config.habilitada || tentativa.tenantId !== this.config.tenantId) {
      return { tipo: 'indisponivel' };
    }
    const contador: Contador = {
      chave: `${tentativa.tenantId}:demo:ip:${tentativa.ip}`,
      limite: LIMITE_DA_ENTRADA_NA_DEMO.porIp,
      janelaMs: LIMITE_DA_ENTRADA_NA_DEMO.janelaMs,
    };
    const agora = this.relogio.agora();
    if (await this.limite.bloqueado([contador], agora)) {
      return { tipo: 'bloqueado' };
    }
    await this.limite.registrarFalha([contador], agora);
    return null;
  }

  private async abrirSessao(tenantId: string): Promise<ResultadoDaEntradaNaDemo> {
    const credencial = await this.credencial.buscar({ tipo: 'email', email: EMAIL_DO_ALUNO_DEMO });
    if (!credencial) {
      return { tipo: 'indisponivel' };
    }
    return { tipo: 'ok', sessao: await this.sessoes.abrir('aluno', credencial.alunoId, tenantId) };
  }

  private auditarUso(link: LinkDeDemonstracao): Promise<void> {
    return this.auditoria.registrarAtividade({
      quem: QUEM_USA_O_LINK,
      papel: '',
      acao: 'usou-link-de-demonstracao',
      detalhe: `Link ${idCurto(link.id)}, uso ${link.usos}`,
    });
  }
}
