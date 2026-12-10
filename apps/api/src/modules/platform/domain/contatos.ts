/**
 * Contatos da academia (E1): o que a tela Ajuda do app mostra, cada um com a sua ação (ligar,
 * WhatsApp, e-mail, mapa, site, Instagram). Campo vazio é `null` e some da tela.
 */
export interface ContatosDaAcademia {
  /** Só dígitos, com DDD (10 ou 11). */
  telefone: string | null;
  /** Só dígitos, com DDD (10 ou 11); o link do WhatsApp acrescenta o 55. */
  whatsapp: string | null;
  email: string | null;
  endereco: string | null;
  /** Texto livre, uma linha por período ("Seg a sex: 6h às 23h"). */
  horario: string | null;
  /** URL http(s). */
  site: string | null;
  /** Nome do perfil, sem o "@". */
  instagram: string | null;
}

export const CONTATOS_VAZIOS: ContatosDaAcademia = {
  telefone: null,
  whatsapp: null,
  email: null,
  endereco: null,
  horario: null,
  site: null,
  instagram: null,
};

export const FORMATO_DO_TELEFONE = /^\d{10,11}$/;
export const FORMATO_DO_INSTAGRAM = /^[A-Za-z0-9._]{1,30}$/;

/** Tira espaços das pontas; texto vazio vira `null`. Telefones ficam só com dígitos e o @ sai. */
export function normalizarContatos(dados: ContatosDaAcademia): ContatosDaAcademia {
  const texto = (valor: string | null): string | null => {
    const limpo = valor?.trim() ?? '';
    return limpo === '' ? null : limpo;
  };
  const digitos = (valor: string | null): string | null => texto(valor?.replace(/\D/g, '') ?? null);
  return {
    telefone: digitos(dados.telefone),
    whatsapp: digitos(dados.whatsapp),
    email: texto(dados.email)?.toLowerCase() ?? null,
    endereco: texto(dados.endereco),
    horario: texto(dados.horario),
    site: texto(dados.site),
    instagram: texto(dados.instagram)?.replace(/^@/, '') ?? null,
  };
}
