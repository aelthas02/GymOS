// Cores fixas do seletor de cor livre (categorias da Loja): a faixa de matiz, a área de saturação e
// brilho e o xadrez por baixo da transparência mostram cor por definição, não seguem o tema.

/** Faixa de matiz, de 0 a 360 graus. */
export const FAIXA_DE_MATIZ =
  'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)';

/** Por cima da cor pura do matiz: branco à esquerda (sem saturação) e preto embaixo (sem brilho). */
export const AREA_DE_SATURACAO_E_BRILHO =
  'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)';

/** O xadrez que aparece através de uma cor transparente. */
export const XADREZ_DA_TRANSPARENCIA = {
  cor: '#fff',
  imagem:
    'linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)',
} as const;

/** Contorno dos marcadores sobre qualquer cor: anel branco com sombra escura. */
export const MARCADOR_DA_COR = { anel: '#fff', sombra: '0 0 0 1px rgb(0 0 0 / 45%)' } as const;

/** A cor pura de um matiz (o fundo da área de saturação e brilho). */
export const corPuraDoMatiz = (matiz: number): string => `hsl(${matiz} 100% 50%)`;

/** Exemplo do campo de entrada do seletor. */
export const EXEMPLO_DE_COR_LIVRE = '#22C98A ou rgba(34, 201, 138, 1)';
