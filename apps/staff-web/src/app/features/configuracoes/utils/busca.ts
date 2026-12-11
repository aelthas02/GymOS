/** Marca de quem a busca escondeu; o estilo da página dá `display: none` a ela. */
const OCULTO = 'data-fora-da-busca';

/** As opções de um cartão: campos, linhas com chave e itens de atalho. */
const OPCOES = 'ui-field, app-linha-com-chave, [data-opcao]';

/** Minúsculas, sem acento e sem espaço repetido: "Catraca " acha "catraca". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const contem = (elemento: Element | null, termo: string): boolean =>
  normalizar(elemento?.textContent ?? '').includes(termo);

const mostrar = (elemento: Element, visivel: boolean): void => {
  if (visivel) {
    elemento.removeAttribute(OCULTO);
  } else {
    elemento.setAttribute(OCULTO, '');
  }
};

/**
 * Filtra um cartão. O título ou o subtítulo batem: o cartão inteiro aparece. Senão, só as opções
 * que batem aparecem; sem opção que bata, o cartão aparece se algum outro texto dele bater.
 */
function filtrarCartao(cartao: HTMLElement, termo: string): boolean {
  // Só as opções de primeiro nível: uma linha com chave pode ter um campo dentro.
  const todas = [...cartao.querySelectorAll(OPCOES)];
  const opcoes = todas.filter(
    (opcao) => !todas.some((outra) => outra !== opcao && outra.contains(opcao)),
  );
  opcoes.forEach((opcao) => mostrar(opcao, true));
  if (!termo || contem(cartao.querySelector('header'), termo)) {
    return true;
  }
  const achadas = opcoes.filter((opcao) => contem(opcao, termo));
  if (achadas.length) {
    opcoes.forEach((opcao) => mostrar(opcao, achadas.includes(opcao)));
    return true;
  }
  return contem(cartao, termo);
}

/**
 * Aplica a busca de Configurações a todos os grupos (`[data-grupo]`) e cartões (`[data-cartao]`)
 * dentro de `raiz`. Grupo sem cartão visível some. Devolve se algo ficou visível.
 */
export function aplicarBusca(raiz: HTMLElement, busca: string): boolean {
  const termo = normalizar(busca);
  let algum = false;
  for (const grupo of raiz.querySelectorAll<HTMLElement>('[data-grupo]')) {
    let noGrupo = false;
    for (const cartao of grupo.querySelectorAll<HTMLElement>('[data-cartao]')) {
      const visivel = filtrarCartao(cartao, termo);
      mostrar(cartao, visivel);
      noGrupo ||= visivel;
    }
    // O nome do grupo também vale: "cobrança" mostra o grupo inteiro.
    if (termo && !noGrupo && contem(grupo.querySelector('h2'), termo)) {
      grupo.querySelectorAll<HTMLElement>('[data-cartao]').forEach((cartao) => {
        filtrarCartao(cartao, '');
        mostrar(cartao, true);
      });
      noGrupo = true;
    }
    mostrar(grupo, noGrupo || !termo);
    algum ||= noGrupo;
  }
  return algum || !termo;
}
