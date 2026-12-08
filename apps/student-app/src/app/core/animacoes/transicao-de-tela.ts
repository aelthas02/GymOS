import { DOCUMENT, inject } from '@angular/core';
import { type ActivatedRouteSnapshot, Router, type ViewTransitionInfo } from '@angular/router';
import { ABAS } from '../shell/abas';
import { semMovimento } from './movimento';

let ultima: ViewTransitionInfo['transition'] | undefined;

/**
 * Escolhe o movimento da troca de tela e o anota em `<html data-transicao>`, que o CSS lê: fade entre
 * as abas, deslizar para a frente numa tela interna e para trás no "‹" (ou no voltar do aparelho).
 * Sem View Transitions no navegador o roteador só troca a tela.
 */
export function aoTrocarDeTela({ transition, from, to }: ViewTransitionInfo): void {
  const documento = inject(DOCUMENT);
  const navegacao = inject(Router).currentNavigation();
  const origem = caminho(from);
  const destino = caminho(to);

  // Mesma tela (só mudou o filtro ou o parâmetro) ou o aparelho pede menos movimento.
  if (origem === destino || semMovimento()) {
    transition.skipTransition();
    return;
  }

  const raiz = documento.documentElement;
  const ehAba = (url: string) => ABAS.some((aba) => aba.link === url);
  const voltou = navegacao?.trigger === 'popstate' || !!navegacao?.extras.replaceUrl;

  raiz.dataset['transicao'] =
    ehAba(origem) && ehAba(destino)
      ? 'fade'
      : voltou
        ? 'volta'
        : ehAba(destino)
          ? 'fade'
          : 'avanca';

  ultima = transition;
  void transition.finished.finally(() => {
    // Uma troca nova já pode ter começado.
    if (ultima === transition) {
      delete raiz.dataset['transicao'];
    }
  });
}

function caminho(rota: ActivatedRouteSnapshot): string {
  const partes: string[] = [];
  for (let atual: ActivatedRouteSnapshot | null = rota; atual; atual = atual.firstChild) {
    partes.push(...atual.url.map((segmento) => segmento.path));
  }
  return `/${partes.join('/')}`;
}
