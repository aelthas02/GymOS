import qrcode from 'qrcode-generator';

/** O desenho do QR como um único caminho SVG (um quadrado por módulo escuro). */
export function desenharQr(texto: string): { caminho: string; lado: number } {
  const codigo = qrcode(0, 'M');
  codigo.addData(texto);
  codigo.make();
  const lado = codigo.getModuleCount();
  let caminho = '';
  for (let linha = 0; linha < lado; linha++) {
    for (let coluna = 0; coluna < lado; coluna++) {
      if (codigo.isDark(linha, coluna)) {
        caminho += `M${coluna} ${linha}h1v1h-1z`;
      }
    }
  }
  return { caminho, lado };
}
