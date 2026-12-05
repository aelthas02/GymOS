import {
  type AlvoDePush,
  type MensagemDePush,
  type ResultadoDoPush,
  WebPush,
} from '../../application/portas';

/** O provedor escolhido a cada chamada: o da academia demo é sempre o fake. */
export class WebPushPorTenant extends WebPush {
  constructor(private readonly escolher: () => WebPush) {
    super();
  }

  chavePublica(): string {
    return this.escolher().chavePublica();
  }

  enviar(alvo: AlvoDePush, mensagem: MensagemDePush): Promise<ResultadoDoPush> {
    return this.escolher().enviar(alvo, mensagem);
  }
}
