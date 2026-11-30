import { Injectable, Logger } from '@nestjs/common';
import { formatarDataBr } from '@gymos/shared-pipes/formatadores';
import { type Executor, RegistroDeAtividade } from '../../alunos/application/autoria';
import { type DataCivil, Relogio } from '../../platform/domain/relogio';
import { type ChaveDeTabela, podeVer, type QuemPede, TABELAS, TIPOS } from '../domain/catalogo';
import { secaoDaTabela, secaoDoBloco } from './documento';
import {
  RelatorioInvalidoError,
  RelatorioNaoEncontradoError,
  RelatorioSemPermissaoError,
} from './erros';
import {
  ArquivosDosRelatorios,
  type Documento,
  type Exportacao,
  FilaDasExportacoes,
  type FiltrosSalvos,
  type FormatoDeExportacao,
  FORMATOS_DE_EXPORTACAO,
  GeradorDeArquivo,
  RepositorioDeExportacoes,
  type SecaoDoDocumento,
  type SituacaoDaExportacao,
} from './portas';
import { Relatorios } from './relatorios';

export interface SituacaoDoPedido {
  id: string;
  formato: FormatoDeExportacao;
  situacao: SituacaoDaExportacao;
  nomeDoArquivo: string;
  /** URL assinada, só quando pronta. */
  url: string | null;
  expiraEm: string | null;
}

/**
 * Exportação em PDF e Excel (T22): o pedido entra na fila, o worker monta o arquivo com os mesmos
 * blocos e tabelas da tela e o guarda no armazenamento; a tela acompanha e baixa por URL assinada.
 */
@Injectable()
export class ExportacoesDeRelatorios {
  private readonly logger = new Logger(ExportacoesDeRelatorios.name);

  constructor(
    private readonly exportacoes: RepositorioDeExportacoes,
    private readonly fila: FilaDasExportacoes,
    private readonly gerador: GeradorDeArquivo,
    private readonly arquivos: ArquivosDosRelatorios,
    private readonly relatorios: Relatorios,
    private readonly atividade: RegistroDeAtividade,
    private readonly relogio: Relogio,
  ) {}

  async pedir(
    executor: Executor,
    quem: QuemPede,
    pedido: {
      formato: FormatoDeExportacao;
      filtros: FiltrosSalvos;
      tabela?: ChaveDeTabela;
    },
  ): Promise<SituacaoDoPedido> {
    if (!FORMATOS_DE_EXPORTACAO.includes(pedido.formato)) {
      throw new RelatorioInvalidoError('Exporte em PDF ou Excel.');
    }
    if (!TIPOS[pedido.filtros.tipo]) {
      throw new RelatorioInvalidoError('Tipo de relatório inválido.');
    }
    const tabela = pedido.tabela ?? null;
    if (tabela && !podeVer(TABELAS[tabela], quem)) {
      throw new RelatorioSemPermissaoError();
    }
    const filtros = { tipo: pedido.filtros.tipo, ...this.relatorios.validar(pedido.filtros) };
    const titulo = tabela ? TABELAS[tabela].titulo : `Relatório ${TIPOS[filtros.tipo].rotulo}`;
    const exportacao = await this.exportacoes.criar({
      usuarioId: executor.usuarioId,
      formato: pedido.formato,
      pedido: { filtros, tabela, quem },
      nomeDoArquivo: `${nomeDeArquivo(titulo)}-${filtros.de}-a-${filtros.ate}.${pedido.formato}`,
      criadoEm: this.relogio.agora(),
    });
    await this.fila.gerar(exportacao.id);
    await this.atividade.registrar(executor, {
      acao: 'exportou-relatorio',
      detalhe: `${titulo} em ${pedido.formato === 'pdf' ? 'PDF' : 'Excel'}`,
    });
    return this.situacao(exportacao);
  }

  /** Só quem pediu acompanha e baixa. */
  async obter(usuarioId: string, id: string): Promise<SituacaoDoPedido> {
    const exportacao = await this.exportacoes.porId(id);
    if (!exportacao || exportacao.usuarioId !== usuarioId) {
      throw new RelatorioNaoEncontradoError('Exportação não encontrada.');
    }
    return this.situacao(exportacao);
  }

  /** O job da fila. Sem o registro (transação ainda aberta), falha e a fila tenta de novo. */
  async processar(id: string): Promise<void> {
    const exportacao = await this.exportacoes.porId(id);
    if (!exportacao) {
      throw new RelatorioNaoEncontradoError('Exportação não encontrada.');
    }
    if (exportacao.situacao !== 'na_fila') {
      return;
    }
    try {
      const conteudo = await this.gerador.gerar(
        exportacao.formato,
        await this.documento(exportacao),
      );
      const chave = await this.arquivos.guardar(
        exportacao.nomeDoArquivo,
        exportacao.formato,
        conteudo,
      );
      await this.exportacoes.concluir(id, {
        situacao: 'pronta',
        chave,
        concluidaEm: this.relogio.agora(),
      });
    } catch (err) {
      this.logger.error({ err, exportacaoId: id }, 'Falha ao gerar a exportação');
      await this.exportacoes.concluir(id, {
        situacao: 'falhou',
        chave: null,
        concluidaEm: this.relogio.agora(),
      });
    }
  }

  /** Relatório inteiro: um trecho (aba) por bloco visível e a tabela do tipo escolhido. */
  async documento({ pedido }: Pick<Exportacao, 'pedido'>): Promise<Documento> {
    const { filtros, quem, tabela } = pedido;
    const secoes: SecaoDoDocumento[] = [];
    // Em série: todos usam a conexão da transação do job.
    if (!tabela) {
      for (const chave of this.relatorios.blocosVisiveis(quem)) {
        secoes.push(secaoDoBloco(await this.relatorios.bloco(quem, chave, filtros)));
      }
    }
    const principal = tabela ?? TIPOS[filtros.tipo].tabela;
    if (podeVer(TABELAS[principal], quem)) {
      secoes.push(secaoDaTabela(await this.relatorios.tabela(quem, principal, filtros)));
    }
    return {
      titulo: tabela ? TABELAS[tabela].titulo : `Relatório ${TIPOS[filtros.tipo].rotulo}`,
      subtitulo: `Período: ${formatarDataBr(filtros.de as DataCivil)} a ${formatarDataBr(filtros.ate as DataCivil)}`,
      secoes,
    };
  }

  private async situacao(exportacao: Exportacao): Promise<SituacaoDoPedido> {
    const assinada =
      exportacao.situacao === 'pronta' && exportacao.chave
        ? await this.arquivos.url(exportacao.chave)
        : null;
    return {
      id: exportacao.id,
      formato: exportacao.formato,
      situacao: exportacao.situacao,
      nomeDoArquivo: exportacao.nomeDoArquivo,
      url: assinada?.url ?? null,
      expiraEm: assinada?.expiraEm.toISOString() ?? null,
    };
  }
}

export function nomeDeArquivo(titulo: string): string {
  return titulo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
