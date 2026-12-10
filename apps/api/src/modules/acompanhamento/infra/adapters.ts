import { Injectable, Logger } from '@nestjs/common';
import { Resvg } from '@resvg/resvg-js';
import { ModulosDoTenant } from '../../autenticacao/application/perfil';
import { Armazenamento } from '../../integracoes/application/armazenamento';
import { Logotipo } from '../../integracoes/application/logotipo';
import { MB, type RegraDeTipo } from '../../integracoes/domain/armazenamento';
import { type LogotipoDoIcone, logotipoPodeSerDesenhado } from '../../integracoes/domain/pwa';
import type { ProvedorDeDadosDoTitular } from '../../platform/application/direitos-do-titular';
import { Consentimentos } from '../../platform/application/protecao-de-dados';
import { type DataCivil, dataCivilEm, FUSO_PADRAO } from '../../platform/domain/relogio';
import { CAMINHO_DO_LOGOTIPO, ehCaminhoDoLogotipo } from '../../platform/domain/tenant';
import { ContextoDoTenant } from '../../platform/infra/contexto/contexto-do-tenant';
import {
  RepositorioDeAvaliacoes,
  RepositorioDeConfiguracaoDaSaude,
} from '../../saude/application/portas';
import { RepositorioDeConsultas } from '../../saude/application/portas-da-nutricao';
import type { DocumentoDoAcompanhamento, ImagemRgb } from '../application/documento';
import {
  ArquivosDoAcompanhamento,
  type AvaliacoesLidas,
  GeradorDoPdfDoAcompanhamento,
  IdentidadeDaAcademia,
  type MedidasDaAvaliacao,
  SaudeDoAcompanhamento,
} from '../application/portas';
import { gerarPdfDoAcompanhamento } from './pdf-do-acompanhamento';
import { RepositorioDeMetasPrisma, RepositorioDePdfsPrisma } from './repositorios.prisma';

const PASTA = 'acompanhamento';
const TIPO_DO_PDF = 'application/pdf';
const SO_PDF: Readonly<Record<string, RegraDeTipo>> = {
  [TIPO_DO_PDF]: {
    extensoes: ['pdf'],
    limiteEmBytes: 5 * MB,
    assinatura: (b) => b.subarray(0, 4).toString('latin1') === '%PDF',
  },
};
/** A URL do PDF vale 10 minutos. */
const VALIDADE_DA_URL_EM_SEGUNDOS = 600;

@Injectable()
export class ArquivosDoAcompanhamentoNoArmazenamento extends ArquivosDoAcompanhamento {
  constructor(private readonly armazenamento: Armazenamento) {
    super();
  }

  async guardar(nome: string, conteudo: Buffer): Promise<string> {
    const { chave } = await this.armazenamento.enviar(
      { pasta: PASTA, nome, tipo: TIPO_DO_PDF, conteudo },
      SO_PDF,
    );
    return chave;
  }

  url(chave: string): Promise<{ url: string; expiraEm: Date }> {
    return this.armazenamento.urlAssinada(chave, VALIDADE_DA_URL_EM_SEGUNDOS);
  }
}

@Injectable()
export class GeradorDoPdfDoAcompanhamentoLocal extends GeradorDoPdfDoAcompanhamento {
  gerar(documento: DocumentoDoAcompanhamento): Buffer {
    return gerarPdfDoAcompanhamento(documento);
  }
}

/** O logotipo vira 144 × 144 pixels (36 pt a 4×) sobre branco: sem transparência no PDF. */
const LADO_DO_LOGOTIPO = 144;

@Injectable()
export class IdentidadeDaAcademiaDoTenant extends IdentidadeDaAcademia {
  private readonly logger = new Logger(IdentidadeDaAcademiaDoTenant.name);

  constructor(
    private readonly contexto: ContextoDoTenant,
    private readonly logotipos: Logotipo,
  ) {
    super();
  }

  async atual(): Promise<{ nome: string; cor: string; logotipo: ImagemRgb | null }> {
    const { nome, corDestaque, logotipoUrl } = this.contexto.tenant();
    return { nome, cor: corDestaque, logotipo: await this.logotipo(logotipoUrl) };
  }

  private async logotipo(url: string | null): Promise<ImagemRgb | null> {
    if (!url || !ehCaminhoDoLogotipo(url)) {
      return null;
    }
    const arquivo = url.slice(CAMINHO_DO_LOGOTIPO.length + 1);
    const conteudo = await this.logotipos.ler(arquivo);
    if (!conteudo) {
      return null;
    }
    const logotipo: LogotipoDoIcone = {
      tipo: arquivo.endsWith('.svg') ? 'image/svg+xml' : 'image/png',
      conteudo,
    };
    if (!logotipoPodeSerDesenhado(logotipo)) {
      return null;
    }
    try {
      return emPixels(logotipo);
    } catch (err) {
      // Logotipo que o resvg não desenha: o PDF sai com as iniciais.
      this.logger.warn({ err }, 'Logotipo não desenhado no PDF do acompanhamento');
      return null;
    }
  }
}

/** SVG ou PNG para pixels RGB com o resvg (não executa script nem acessa a rede). */
function emPixels(logotipo: LogotipoDoIcone): ImagemRgb {
  const lado = LADO_DO_LOGOTIPO;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}">` +
    `<rect width="${lado}" height="${lado}" fill="#ffffff"/>` +
    `<image width="${lado}" height="${lado}" preserveAspectRatio="xMidYMid meet" ` +
    `href="data:${logotipo.tipo};base64,${logotipo.conteudo.toString('base64')}"/></svg>`;
  const imagem = new Resvg(svg, { font: { loadSystemFonts: false } }).render();
  const rgba = imagem.pixels;
  const rgb = Buffer.alloc((rgba.length / 4) * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    rgb[j] = rgba[i] ?? 255;
    rgb[j + 1] = rgba[i + 1] ?? 255;
    rgb[j + 2] = rgba[i + 2] ?? 255;
  }
  return { largura: imagem.width, altura: imagem.height, rgb };
}

const medidas = (avaliacao: {
  data: DataCivil;
  pesoDecimos: number;
  gorduraDecimos: number | null;
  massaMagraDecimos: number | null;
}): MedidasDaAvaliacao => ({
  data: avaliacao.data,
  pesoDecimos: avaliacao.pesoDecimos,
  gorduraDecimos: avaliacao.gorduraDecimos,
  massaMagraDecimos: avaliacao.massaMagraDecimos,
});

/** O que o acompanhamento lê da Saúde (módulo extra `saude`). */
@Injectable()
export class SaudeDoAcompanhamentoAdapter extends SaudeDoAcompanhamento {
  constructor(
    private readonly modulos: ModulosDoTenant,
    private readonly contexto: ContextoDoTenant,
    private readonly consentimentos: Consentimentos,
    private readonly avaliacoesRepo: RepositorioDeAvaliacoes,
    private readonly configuracoes: RepositorioDeConfiguracaoDaSaude,
    private readonly consultas: RepositorioDeConsultas,
  ) {
    super();
  }

  ligada(): Promise<boolean> {
    return this.modulos.ativo(this.contexto.tenant(), 'saude');
  }

  /** A última e a anterior, decifradas: cada campo lido vai para o log de acesso. */
  async avaliacoes(alunoId: string, quem: string): Promise<AvaliacoesLidas> {
    if (!(await this.ligada())) {
      return { situacao: 'desligada' };
    }
    if (!(await this.consentimentos.elegivel(alunoId, 'dados_de_saude'))) {
      return { situacao: 'sem_consentimento' };
    }
    const [ultima, anterior] = await this.avaliacoesRepo.resumosDoAluno(alunoId);
    const atual = ultima ? await this.avaliacoesRepo.abrir(ultima.id, quem) : null;
    if (!atual) {
      return { situacao: 'nenhuma' };
    }
    const antes = anterior ? await this.avaliacoesRepo.abrir(anterior.id, quem) : null;
    return {
      situacao: 'lida',
      atual: medidas(atual),
      anterior: antes ? medidas(antes) : null,
    };
  }

  async prazoDaAvaliacao(
    alunoId: string,
  ): Promise<{ ultima: DataCivil | null; periodicidadeDias: number }> {
    const [ultima] = await this.avaliacoesRepo.resumosDoAluno(alunoId);
    const { periodicidadeDias } = await this.configuracoes.avaliacoes();
    return { ultima: ultima?.data ?? null, periodicidadeDias };
  }

  async nutricao(
    alunoId: string,
    agora: Date,
  ): Promise<{ ultimaRealizada: DataCivil | null; temMarcada: boolean }> {
    const consultas = await this.consultas.doAluno(alunoId);
    const realizadas = consultas
      .filter((consulta) => consulta.situacao === 'realizada')
      .map((consulta) => consulta.inicio.getTime());
    const temMarcada = consultas.some(
      (consulta) =>
        (consulta.situacao === 'aguardando' || consulta.situacao === 'confirmada') &&
        consulta.inicio > agora,
    );
    return {
      ultimaRealizada: realizadas.length
        ? dataCivilEm(new Date(Math.max(...realizadas)), FUSO_PADRAO)
        : null,
      temMarcada,
    };
  }
}

/** LGPD: a meta e os PDFs gerados (com os arquivos). Sem guarda legal: a exclusão apaga. */
@Injectable()
export class DadosDoTitularDoAcompanhamento implements ProvedorDeDadosDoTitular {
  readonly dominio = 'acompanhamento';

  constructor(
    private readonly metas: RepositorioDeMetasPrisma,
    private readonly pdfs: RepositorioDePdfsPrisma,
    private readonly armazenamento: Armazenamento,
  ) {}

  async exportar(alunoId: string): Promise<unknown> {
    const meta = await this.metas.doAluno(alunoId);
    const pdfs = await this.pdfs.doAluno(alunoId, 1000);
    return {
      meta: meta
        ? {
            tipo: meta.tipo,
            exercicio: meta.exercicio,
            valorInicial: meta.valorInicial,
            valorAlvo: meta.valorAlvo,
            inicio: meta.inicio,
            prazo: meta.prazo,
          }
        : null,
      pdfs: pdfs.map((pdf) => ({
        geradoEm: pdf.geradoEm,
        enviadoEm: pdf.enviadoEm,
        proximosPassos: pdf.passos,
      })),
    };
  }

  /** Sem guarda legal: `anonimizar` também apaga. */
  async excluirOuAnonimizar(alunoId: string): Promise<{ registros: number }> {
    const metas = await this.metas.excluirDoAluno(alunoId);
    const { chaves, registros } = await this.pdfs.excluirDoAluno(alunoId);
    for (const chave of chaves) {
      await this.armazenamento.remover(chave);
    }
    return { registros: metas + registros };
  }
}
