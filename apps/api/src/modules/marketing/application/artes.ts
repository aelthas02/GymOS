import { Injectable } from '@nestjs/common';
import { Armazenamento } from '../../integracoes/application/armazenamento';
import { MB, type RegraDeTipo, TIPOS_PERMITIDOS } from '../../integracoes/domain/armazenamento';
import {
  CATALOGO_DE_ARTES,
  desenharArte,
  FORMATOS_DA_ARTE,
  type FormatoDaArte,
  fotoPodeSerDesenhada,
  type ImagemDaArte,
  PESO_DA_FONTE,
} from '../domain/arte';
import { DadosDoMarketingInvalidosError } from '../domain/erros';
import type { DadosDaArte } from '../domain/publicacao';
import type { ConfiguracaoDoMarketing } from '../domain/regras';
import { AcademiaDoMarketing, RenderizadorDeArte } from './portas';

/** Pasta das imagens que a academia envia por `POST /arquivos`. */
export const PASTA_DAS_IMAGENS = 'marketing';
const PASTA_DAS_ARTES = 'marketing/artes';
/** A arte com foto de fundo passa dos 5 MB de um upload comum. */
const TIPOS_DA_ARTE = {
  'image/png': { ...(TIPOS_PERMITIDOS['image/png'] as RegraDeTipo), limiteEmBytes: 15 * MB },
};

export interface ArtesDaPublicacao {
  arteFeedChave: string;
  arteStoriesChave: string;
}

const TIPO_PELA_EXTENSAO: Readonly<Record<string, ImagemDaArte['tipo']>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
};

/**
 * Renderiza a arte no servidor (feed 1080×1080 e stories 1080×1920) a partir do modelo, com o
 * logotipo e a cor da academia, e a guarda no `Armazenamento`.
 */
@Injectable()
export class Artes {
  constructor(
    private readonly armazenamento: Armazenamento,
    private readonly renderizador: RenderizadorDeArte,
    private readonly academia: AcademiaDoMarketing,
  ) {}

  async gerar(
    dados: DadosDaArte,
    identidade: ConfiguracaoDoMarketing['identidade'],
  ): Promise<ArtesDaPublicacao> {
    const academia = await this.academia.atual();
    const modelo = CATALOGO_DE_ARTES[dados.modeloDeArte];
    const fundo = dados.imagemChave ? await this.imagem(dados.imagemChave) : null;
    const comum = {
      titulo: dados.titulo,
      texto: dados.texto,
      cor: dados.usarIdentidade && identidade.usarCores ? academia.corDestaque : modelo.cor,
      rotulo: modelo.nome,
      pesoDoTitulo: PESO_DA_FONTE[identidade.fonteDosTitulos],
      rodape: identidade.rodape,
      academia: academia.nome,
      logotipo: dados.usarIdentidade && identidade.usarLogo ? academia.logotipo : null,
      fundo,
    };
    return {
      arteFeedChave: await this.guardar('feed', desenharArte({ ...comum, formato: 'feed' })),
      arteStoriesChave: await this.guardar(
        'stories',
        desenharArte({ ...comum, formato: 'stories' }),
      ),
    };
  }

  async remover(artes: ArtesDaPublicacao): Promise<void> {
    await this.armazenamento.remover(artes.arteFeedChave);
    await this.armazenamento.remover(artes.arteStoriesChave);
  }

  url(chave: string, validadeEmSegundos?: number): Promise<string> {
    return this.armazenamento
      .urlAssinada(chave, validadeEmSegundos)
      .then((assinada) => assinada.url);
  }

  private async guardar(formato: FormatoDaArte, svg: string): Promise<string> {
    const { chave } = await this.armazenamento.enviar(
      {
        pasta: PASTA_DAS_ARTES,
        nome: `${formato}-${FORMATOS_DA_ARTE[formato].largura}.png`,
        tipo: 'image/png',
        conteudo: this.renderizador.paraPng(svg),
      },
      TIPOS_DA_ARTE,
    );
    return chave;
  }

  /** Só imagem desta academia, na pasta do marketing, em PNG ou JPEG. */
  private async imagem(chave: string): Promise<ImagemDaArte> {
    const tipo = TIPO_PELA_EXTENSAO[chave.slice(chave.lastIndexOf('.') + 1)];
    const daPasta = chave.split('/').slice(2, -1).join('/') === PASTA_DAS_IMAGENS;
    // `ler` recusa a chave de outra academia.
    const conteudo = daPasta ? await this.armazenamento.ler(chave) : null;
    if (!tipo || !conteudo || !fotoPodeSerDesenhada({ tipo, conteudo })) {
      throw new DadosDoMarketingInvalidosError(
        'Não foi possível usar esta imagem. Envie um PNG ou JPEG de até 8.192 pixels de lado.',
      );
    }
    return { tipo, conteudo };
  }
}
