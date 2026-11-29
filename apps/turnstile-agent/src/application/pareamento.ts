import { normalizarCodigoDigitado, validarUrlDaApi } from '../domain/seguranca';
import { type Armazem, type CofreDeCredencial, ErroDaApi, type TrocaDeCodigo } from './portas';

export class CodigoDePareamentoRecusado extends Error {
  constructor() {
    super('Código de pareamento inválido, vencido ou já usado. Gere um novo no painel.');
    this.name = 'CodigoDePareamentoRecusado';
  }
}

export interface PedidoDePareamento {
  codigo: string;
  nome: string;
  versao: string;
  apiUrl: string;
  tenant: string | null;
}

/** O usuário digita o código do painel; o agente o troca pela credencial própria e a protege. */
export async function parear(
  pedido: PedidoDePareamento,
  dependencias: { servidor: TrocaDeCodigo; cofre: CofreDeCredencial; armazem: Armazem },
): Promise<{ agenteId: string }> {
  const apiUrl = validarUrlDaApi(pedido.apiUrl);
  const codigo = normalizarCodigoDigitado(pedido.codigo);
  if (!codigo) {
    throw new CodigoDePareamentoRecusado();
  }
  await dependencias.cofre.conferir();
  let troca: { agenteId: string; credencial: string };
  try {
    troca = await dependencias.servidor.trocarCodigo({
      codigo,
      nome: pedido.nome,
      versao: pedido.versao,
    });
  } catch (erro) {
    if (erro instanceof ErroDaApi && erro.status === 400) {
      throw new CodigoDePareamentoRecusado();
    }
    throw erro;
  }
  await dependencias.cofre.gravar({ apiUrl, tenant: pedido.tenant, ...troca });
  // O cache pode ser de outro pareamento (até de outra academia): a próxima carga o refaz.
  dependencias.armazem.esquecerAcademia();
  return { agenteId: troca.agenteId };
}
