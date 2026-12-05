import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { EnderecosDosApps } from '../../autenticacao/application/portas';
import { Auditoria } from '../../platform/application/auditoria';
import type { AutorDaAtividade } from '../../platform/domain/atividade';
import { Relogio } from '../../platform/domain/relogio';
import {
  idCurto,
  type LinkDeDemonstracao,
  type SituacaoDoLink,
  situacaoDoLink,
  validadeEmHoras,
} from '../domain/links';
import {
  AssinaturaDeLinks,
  CONFIGURACAO_DA_DEMO,
  type ConfiguracaoDaDemo,
  RepositorioDeLinksDeDemonstracao,
} from './portas';

/** Slug da academia demo (reservado: só o seed a cria). */
const SLUG_DA_DEMO = 'demo';
const LINKS_NA_LISTA = 20;

/** Quem gera ou revoga: uma pessoa da equipe (D5) ou a operação pela linha de comando. */
export interface AutorDoLink extends AutorDaAtividade {
  /** Tipo de acesso no momento da ação, como na auditoria. */
  papel: string;
}

export type LinkGerado =
  { tipo: 'ok'; id: string; url: string; expiraEm: Date } | { tipo: 'indisponivel' };

/**
 * Gera e revoga os links mágicos da academia demo (D2; a tela do painel é do D5). Roda na transação
 * da academia demo: quem chama de fora dela usa o ExecutorDeTenant. O token só sai na resposta de
 * `gerar`; o banco guarda o id, a validade, a revogação e os usos.
 */
@Injectable()
export class LinksDeDemonstracao {
  constructor(
    @Inject(CONFIGURACAO_DA_DEMO) private readonly config: ConfiguracaoDaDemo,
    private readonly links: RepositorioDeLinksDeDemonstracao,
    private readonly assinatura: AssinaturaDeLinks,
    private readonly enderecos: EnderecosDosApps,
    private readonly auditoria: Auditoria,
    private readonly relogio: Relogio,
  ) {}

  async gerar(tenantId: string, autor: AutorDoLink, horas?: number): Promise<LinkGerado> {
    if (!this.config.habilitada || tenantId !== this.config.tenantId) {
      return { tipo: 'indisponivel' };
    }
    const agora = this.relogio.agora();
    const validade = validadeEmHoras(horas, this.config.validadePadraoHoras);
    const id = randomUUID();
    const expiraEm = new Date(agora.getTime() + validade * 60 * 60 * 1000);
    await this.links.criar({ id, expiraEm, criadoPor: autor.nome });
    await this.auditoria.registrarAtividade({
      quem: { id: autor.id, nome: autor.nome },
      papel: autor.papel,
      acao: 'gerou-link-de-demonstracao',
      detalhe: `Link ${idCurto(id)}, válido por ${validade} h`,
    });
    const token = this.assinatura.assinar({ linkId: id, tenantId }, expiraEm, agora);
    const url = `${this.enderecos.app(SLUG_DA_DEMO)}/demo?token=${encodeURIComponent(token)}`;
    return { tipo: 'ok', id, url, expiraEm };
  }

  /** Se o painel desta academia mostra o bloco do link de demonstração (D5). */
  disponivelNoPainel(slug: string): boolean {
    return this.config.habilitada && this.config.vendedores.includes(slug);
  }

  /** Os últimos links, sem o token (que não é guardado). Na transação da academia demo. */
  async listar(): Promise<Array<LinkDeDemonstracao & { situacao: SituacaoDoLink }>> {
    const agora = this.relogio.agora();
    const links = await this.links.recentes(LINKS_NA_LISTA);
    return links.map((link) => ({ ...link, situacao: situacaoDoLink(link, agora) }));
  }

  /** Revogar de novo não muda nada nem audita outra vez. */
  async revogar(
    tenantId: string,
    autor: AutorDoLink,
    id: string,
  ): Promise<'ok' | 'inexistente' | 'indisponivel'> {
    if (tenantId !== this.config.tenantId) {
      return 'indisponivel';
    }
    const antes = await this.links.porId(id);
    if (!antes) {
      return 'inexistente';
    }
    if (antes.revogadoEm) {
      return 'ok';
    }
    await this.links.revogar(id, this.relogio.agora());
    await this.auditoria.registrarAtividade({
      quem: { id: autor.id, nome: autor.nome },
      papel: autor.papel,
      acao: 'revogou-link-de-demonstracao',
      detalhe: `Link ${idCurto(id)}, ${antes.usos} ${antes.usos === 1 ? 'uso' : 'usos'}`,
    });
    return 'ok';
  }
}
