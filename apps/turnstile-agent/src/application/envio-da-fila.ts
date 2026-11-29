import {
  TAMANHO_DO_LOTE,
  classificarFalha,
  dividirLote,
  envioConfirmado,
  montarLote,
} from '../domain/fila';
import { type Armazem, type Diario, ErroDaApi, type ServidorDoAgente, textoDoErro } from './portas';

/** Quantos pendentes olhar para montar um lote de uma só unidade. */
const JANELA_DA_FILA = 500;
/** Tantas recusas sem nenhum sucesso indicam um problema geral: o envio para e volta no ciclo seguinte. */
const RECUSAS_SEGUIDAS_PARA_PARAR = 10;

export interface ResultadoDoEsvaziamento {
  enviados: number;
  recusados: number;
  /** `false` quando parou antes de esvaziar (sem conexão ou credencial recusada). */
  completo: boolean;
}

/** Envia a fila em lotes. Um acesso só sai dela depois de a API confirmar o lote. */
export class EnvioDaFila {
  private emAndamento: Promise<ResultadoDoEsvaziamento> | null = null;

  constructor(
    private readonly armazem: Armazem,
    private readonly servidor: ServidorDoAgente,
    private readonly diario: Diario,
  ) {}

  /** Um envio por vez; quem chega durante um envio recebe o mesmo, que lê a fila até o fim. */
  enviar(): Promise<ResultadoDoEsvaziamento> {
    this.emAndamento ??= this.esvaziar().finally(() => {
      this.emAndamento = null;
    });
    return this.emAndamento;
  }

  private async esvaziar(): Promise<ResultadoDoEsvaziamento> {
    const resultado: ResultadoDoEsvaziamento = { enviados: 0, recusados: 0, completo: false };
    let maximo = TAMANHO_DO_LOTE;
    let recusasSeguidas = 0;
    while (recusasSeguidas < RECUSAS_SEGUIDAS_PARA_PARAR) {
      const academia = this.armazem.academia();
      if (!academia) {
        return resultado;
      }
      const lote = montarLote(this.armazem.pendentes(academia.tenantId, JANELA_DA_FILA), maximo);
      if (lote.length === 0) {
        return { ...resultado, completo: true };
      }
      const ids = lote.map((item) => item.registro.idDeOrigem);
      try {
        const resposta = await this.servidor.enviarAcessos(
          lote.map((item) => item.registro),
          lote[0]?.unidadeId ?? null,
        );
        if (!envioConfirmado(resposta, lote.length)) {
          throw new ErroDaApi(null, 'A resposta não confirma o lote enviado.');
        }
        this.armazem.confirmarEnvio(ids);
        this.armazem.marcarCredencialRecusada(false);
        resultado.enviados += lote.length;
        recusasSeguidas = 0;
        maximo = TAMANHO_DO_LOTE;
      } catch (erro) {
        const falha = classificarFalha(erro instanceof ErroDaApi ? erro.status : null);
        if (falha === 'conteudo_recusado' && lote.length > 1) {
          maximo = dividirLote(lote.length);
        } else if (falha === 'conteudo_recusado') {
          this.armazem.recusar(ids[0] as string, textoDoErro(erro));
          this.diario.erro('A API recusou um acesso; ele ficou guardado fora da fila', {
            idDeOrigem: ids[0],
            motivo: textoDoErro(erro),
          });
          resultado.recusados += 1;
          recusasSeguidas += 1;
          maximo = TAMANHO_DO_LOTE;
        } else {
          if (falha === 'credencial_recusada') {
            this.armazem.marcarCredencialRecusada(true);
          }
          this.diario.aviso('Fila não enviada; nova tentativa no próximo ciclo', {
            motivo: textoDoErro(erro),
          });
          return resultado;
        }
      }
    }
    return resultado;
  }
}
