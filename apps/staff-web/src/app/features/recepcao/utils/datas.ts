/** `19/11/2026` → `2026-11-19`; texto incompleto ou data inexistente vira `null`. */
export function dataParaIso(texto: string): string | null {
  const achado = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  if (!achado) {
    return null;
  }
  const [, dia = '', mes = '', ano = ''] = achado;
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  const confere =
    data.getUTCFullYear() === Number(ano) &&
    data.getUTCMonth() === Number(mes) - 1 &&
    data.getUTCDate() === Number(dia);
  return confere ? `${ano}-${mes}-${dia}` : null;
}
