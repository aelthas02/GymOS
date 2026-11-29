/** O mesmo nome de `CACHE_DE_DADOS` em `public/sw.js`. */
export const CACHE_DE_DADOS = 'gymos-aluno-dados-v1';

/**
 * Apaga do aparelho o que o service worker guardou do aluno (o treino): quem entrar depois neste
 * celular não pode ver o do anterior. O aviso ao service worker descarta as buscas em andamento.
 */
export async function limparDadosDoAluno(): Promise<void> {
  try {
    navigator.serviceWorker?.controller?.postMessage({ tipo: 'limpar-dados' });
    await globalThis.caches?.delete(CACHE_DE_DADOS);
  } catch {
    // sem Cache API não há o que apagar
  }
}
