import { DOCUMENT, inject } from '@angular/core';
import { semMovimento, SUAVE } from './movimento';

const JANELAS = '.ui-modal__backdrop, app-qr-de-checkin';
const DURACAO = 200;

/**
 * Saída das janelas. As telas as removem de várias formas (`open` do modal ou um `@if` em volta),
 * então, quando uma some do documento, uma cópia inerte dela faz o fade e desce, e é descartada.
 */
export function animarSaidaDasJanelas(): void {
  const documento = inject(DOCUMENT);
  if (typeof MutationObserver !== 'function') {
    return;
  }
  new MutationObserver((mudancas) => {
    for (const no of mudancas.flatMap((mudanca) => Array.from(mudanca.removedNodes))) {
      if (!(no instanceof Element) || no.closest('[data-saindo]') || no.isConnected) {
        continue;
      }
      const janela = no.matches(JANELAS) ? no : no.querySelector(JANELAS);
      if (janela && !semMovimento()) {
        despedir(documento, janela);
      }
    }
  }).observe(documento.body, { childList: true, subtree: true });
}

function despedir(documento: Document, janela: Element): void {
  const copia = janela.cloneNode(true) as HTMLElement;
  // A cópia não repete a entrada.
  copia.style.animation = 'none';
  // Sem ids repetidos e sem recarregar o vídeo.
  copia.querySelectorAll('[id]').forEach((no) => no.removeAttribute('id'));
  copia
    .querySelectorAll('iframe, video')
    .forEach((no) => no.replaceWith(documento.createElement('div')));

  // O `ui-modal` em volta mantém o estilo da janela que sobe de baixo.
  const moldura = documento.createElement(janela.matches('app-qr-de-checkin') ? 'div' : 'ui-modal');
  moldura.setAttribute('data-saindo', '');
  moldura.setAttribute('aria-hidden', 'true');
  moldura.inert = true;
  moldura.append(copia);
  documento.body.append(moldura);

  const opcoes: KeyframeAnimationOptions = { duration: DURACAO, easing: SUAVE, fill: 'forwards' };
  copia.querySelector('.ui-modal__panel')?.animate([{ transform: 'translateY(40px)' }], opcoes);
  const fade = copia.animate([{ opacity: 0 }], opcoes);
  void fade.finished.finally(() => moldura.remove());
}
