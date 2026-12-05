import { type Email, EnvioDeEmail } from '../../application/portas';

/** O provedor escolhido a cada envio: o da academia demo é sempre o fake. */
export class EnvioDeEmailPorTenant extends EnvioDeEmail {
  constructor(private readonly escolher: () => EnvioDeEmail) {
    super();
  }

  enviar(email: Email): Promise<void> {
    return this.escolher().enviar(email);
  }
}
