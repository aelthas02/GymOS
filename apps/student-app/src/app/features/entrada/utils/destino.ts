import { ehLinkInterno } from '../../../core/link-interno';

/** Para onde ir depois de entrar: o que a pessoa tentou abrir (um aviso) ou o Início. */
export function destinoDepoisDaEntrada(voltar: string | null): string {
  return ehLinkInterno(voltar) ? voltar : '/inicio';
}
