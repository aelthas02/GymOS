import type { Agente, Dispositivo } from '../../configuracoes/utils/apresentacao';
import type { ResultadoDoTeste } from '../../configuracoes/data-access/catraca.store';

/** O instalador do agente chega com o T24b; até lá, "Baixar agente" não aparece. */
export const INSTALADOR_DO_AGENTE: string | null = null;

/** O agente pareado e não revogado; entre vários, o que está no ar. */
export function agenteDaAcademia(agentes: readonly Agente[]): Agente | undefined {
  const pareados = agentes.filter((agente) => !agente.revogadoEm);
  return pareados.find((agente) => agente.online) ?? pareados[0];
}

/** A catraca do assistente: a que ele criou ou, sem ligação, a de mesmo nome. */
export function catracaDoAssistente(
  dispositivos: readonly Dispositivo[],
  dispositivoId: string | null,
  nome: string,
): Dispositivo | undefined {
  return (
    dispositivos.find((item) => item.id === dispositivoId) ??
    dispositivos.find((item) => item.nome.trim().toLowerCase() === nome.trim().toLowerCase())
  );
}

export function textoDoResultado({ estado, motivo }: ResultadoDoTeste): string {
  switch (estado) {
    case 'ok':
      return 'Conexão confirmada.';
    case 'falhou':
      return motivo ? `O teste falhou: ${motivo}` : 'O teste falhou.';
    default:
      return 'O agente da catraca não respondeu. Confira se o computador dele está ligado.';
  }
}
