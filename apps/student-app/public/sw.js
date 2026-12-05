/*
 * Service worker do app do aluno (T32). O que ele guarda:
 * - o shell (index.html, JS, CSS e fontes), para o app abrir sem rede;
 * - as imagens (logotipo e ícones incluídos) e a identidade da academia;
 * - o treino (`GET /api/app/treino`), no modo "stale-while-revalidate".
 * Todo o resto da API, inclusive o que é financeiro, vai sempre à rede e não é guardado. As
 * execuções feitas sem rede ficam numa fila do app (core/offline), que tem o token.
 */
const VERSAO = 'v1';
const PREFIXO = 'gymos-aluno-';
const CACHE_DO_SHELL = `${PREFIXO}shell-${VERSAO}`;
const CACHE_DE_IMAGENS = `${PREFIXO}imagens-${VERSAO}`;
/** O mesmo nome em core/offline/dados-locais.ts, que o apaga na saída. */
const CACHE_DE_DADOS = `${PREFIXO}dados-${VERSAO}`;

/** Onde o app está publicado ("/" ou "/app/" na demo): a pasta deste arquivo. */
const BASE = new URL('./', self.location.href).pathname;
const INDEX = `${BASE}index.html`;
/** Nome com hash de conteúdo (main-QXKT7OLQ.js, chunk-Cua0-_0k.js): nunca muda. */
const COM_HASH = /-[\w-]{8}\.(js|css)$/;
const IDENTIDADE = '/api/public/tenant';
const IMAGEM_DA_ACADEMIA = /^\/api\/public\/tenant\/(logotipo|icone)\//;
const TREINO = '/api/app/treino';
/** Versões antigas do app deixam arquivos para trás; os mais velhos saem primeiro. */
const LIMITE_DO_SHELL = 150;
const LIMITE_DE_IMAGENS = 100;

/** Sobe a cada saída: uma busca do aluno anterior que ainda esteja voando não é guardada. */
let geracao = 0;

/**
 * Um arquivo que não existe pode voltar como o index.html com 200 (o fallback da SPA, num deploy no
 * meio do caminho, por exemplo). Guardado no lugar de um JS, quebraria o app até limpar o cache.
 */
const podeGuardar = (resposta) =>
  resposta.ok && !resposta.headers.get('content-type')?.includes('text/html');

async function aparar(cache, limite) {
  const chaves = await cache.keys();
  await Promise.all(
    chaves
      .filter((requisicao) => new URL(requisicao.url).pathname !== INDEX)
      .slice(0, Math.max(0, chaves.length - limite))
      .map((requisicao) => cache.delete(requisicao)),
  );
}

async function guardarNoCache(nome, chave, resposta, limite) {
  const cache = await caches.open(nome);
  await cache.put(chave, resposta);
  if (limite) {
    await aparar(cache, limite);
  }
}

async function guardar(urls) {
  const cache = await caches.open(CACHE_DO_SHELL);
  await Promise.allSettled(
    urls.map(async (url) => {
      const destino = new URL(url, self.location.origin);
      if (destino.origin !== self.location.origin || (await cache.match(destino.href))) {
        return;
      }
      const resposta = await fetch(destino.href);
      if (podeGuardar(resposta)) {
        await cache.put(destino.href, resposta);
      }
    }),
  );
  await aparar(cache, LIMITE_DO_SHELL);
}

/** O index.html e o que ele referencia: o suficiente para abrir já na segunda visita. */
async function prepararShell() {
  const resposta = await fetch(INDEX, { cache: 'no-store' });
  if (!resposta.ok) {
    throw new Error('Sem o index.html não há shell para guardar.');
  }
  const html = await resposta.clone().text();
  await guardarNoCache(CACHE_DO_SHELL, INDEX, resposta);
  const arquivos = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|woff2))"/g)];
  // Os caminhos do index são relativos ao <base href>.
  const base = new URL(BASE, self.location.origin);
  await guardar(arquivos.map((achado) => new URL(achado[1], base).href));
}

/**
 * Nome, cor e logotipo: na primeira visita são pedidos antes de o service worker assumir a página, e
 * sem eles o app abriria sem rede e sem a cara da academia. A falta deles não impede a instalação.
 */
async function prepararIdentidade() {
  const resposta = await fetch(IDENTIDADE);
  if (!resposta.ok) {
    return;
  }
  const { logotipoUrl } = await resposta.clone().json();
  await guardarNoCache(CACHE_DO_SHELL, IDENTIDADE, resposta);
  if (typeof logotipoUrl === 'string' && IMAGEM_DA_ACADEMIA.test(logotipoUrl)) {
    const logotipo = await fetch(logotipoUrl);
    if (logotipo.ok) {
      await guardarNoCache(CACHE_DE_IMAGENS, logotipoUrl, logotipo, LIMITE_DE_IMAGENS);
    }
  }
}

async function cachePrimeiro(event, nome, limite) {
  const salvo = await caches.match(event.request, { cacheName: nome });
  if (salvo) {
    return salvo;
  }
  const resposta = await fetch(event.request);
  if (podeGuardar(resposta)) {
    event.waitUntil(guardarNoCache(nome, event.request, resposta.clone(), limite));
  }
  return resposta;
}

async function redeComReserva(event, nome) {
  try {
    const resposta = await fetch(event.request);
    if (podeGuardar(resposta)) {
      event.waitUntil(guardarNoCache(nome, event.request, resposta.clone()));
    }
    return resposta;
  } catch (erro) {
    const salvo = await caches.match(event.request, { cacheName: nome, ignoreVary: true });
    if (salvo) {
      return salvo;
    }
    throw erro;
  }
}

/** Responde com a imagem guardada e atualiza por trás. */
async function revalidarImagem(event) {
  const salvo = await caches.match(event.request, { cacheName: CACHE_DE_IMAGENS });
  const rede = fetch(event.request).then(async (resposta) => {
    if (podeGuardar(resposta)) {
      await guardarNoCache(CACHE_DE_IMAGENS, event.request, resposta.clone(), LIMITE_DE_IMAGENS);
    }
    return resposta;
  });
  if (salvo) {
    event.waitUntil(rede.catch(() => undefined));
    return salvo;
  }
  return rede;
}

async function avisarJanelas(mensagem, clientId) {
  const janela = clientId ? await self.clients.get(clientId) : undefined;
  janela?.postMessage(mensagem);
}

async function treino(event) {
  const cache = await caches.open(CACHE_DE_DADOS);
  const salvo = await cache.match(event.request.url, { ignoreVary: true });
  const daBusca = geracao;
  const rede = fetch(event.request).then(async (resposta) => {
    if (daBusca !== geracao) {
      return resposta;
    }
    if (resposta.ok) {
      await cache.put(event.request.url, resposta.clone());
    } else if (resposta.status === 404) {
      // A ficha deixou de existir.
      await cache.delete(event.request.url);
    } else if (resposta.status === 401 && salvo) {
      // O token venceu e a tela recebeu o guardado: sem este aviso, ele nunca se atualizaria.
      await avisarJanelas({ tipo: 'sessao-vencida' }, event.clientId);
    }
    return resposta;
  });
  if (salvo) {
    event.waitUntil(rede.catch(() => undefined));
    return salvo;
  }
  return rede;
}

/** Páginas: rede primeiro (versão nova do app); sem ela, o shell guardado. */
async function navegacao(event) {
  const reserva = () => caches.match(INDEX, { cacheName: CACHE_DO_SHELL });
  try {
    const resposta = await fetch(event.request);
    if (resposta.ok && resposta.headers.get('content-type')?.includes('text/html')) {
      event.waitUntil(guardarNoCache(CACHE_DO_SHELL, INDEX, resposta.clone()));
    }
    return resposta.status >= 500 ? ((await reserva()) ?? resposta) : resposta;
  } catch {
    return (await reserva()) ?? Response.error();
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([prepararShell(), prepararIdentidade().catch(() => undefined)]).then(() =>
      self.skipWaiting(),
    ),
  );
});

self.addEventListener('activate', (event) => {
  const atuais = [CACHE_DO_SHELL, CACHE_DE_IMAGENS, CACHE_DE_DADOS];
  event.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter((nome) => nome.startsWith(PREFIXO) && !atuais.includes(nome))
            .map((nome) => caches.delete(nome)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.tipo === 'guardar' && Array.isArray(event.data.urls)) {
    event.waitUntil(guardar(event.data.urls));
  }
  if (event.data?.tipo === 'limpar-dados') {
    geracao += 1;
    event.waitUntil(caches.delete(CACHE_DE_DADOS));
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }
  const caminho = url.pathname;
  if (caminho.startsWith('/api/')) {
    if (caminho === IDENTIDADE) {
      event.respondWith(redeComReserva(event, CACHE_DO_SHELL));
    } else if (IMAGEM_DA_ACADEMIA.test(caminho)) {
      event.respondWith(cachePrimeiro(event, CACHE_DE_IMAGENS, LIMITE_DE_IMAGENS));
    } else if (caminho === TREINO) {
      event.respondWith(treino(event));
    }
    // O resto da API não passa por aqui.
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(navegacao(event));
  } else if (
    COM_HASH.test(caminho) ||
    caminho.startsWith('/fonts/') ||
    caminho.startsWith(`${BASE}fonts/`)
  ) {
    event.respondWith(cachePrimeiro(event, CACHE_DO_SHELL));
  } else if (request.destination === 'image') {
    event.respondWith(revalidarImagem(event));
  } else if (/\.(js|css)$/.test(caminho)) {
    event.respondWith(redeComReserva(event, CACHE_DO_SHELL));
  }
});

/** A mesma regra de core/link-interno.ts e do aviso na API. */
function linkDoAviso(link) {
  return typeof link === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(link) ? link : '/avisos';
}

/** Corpo enviado pelo T13e: { avisoId, tipo, titulo, texto, link, tag }. */
self.addEventListener('push', (event) => {
  let aviso = {};
  try {
    aviso = event.data?.json() ?? {};
  } catch {
    // corpo que não é JSON: mostra o aviso genérico (o navegador exige mostrar algo)
  }
  event.waitUntil(
    self.registration.showNotification(aviso.titulo || 'Aviso da academia', {
      body: aviso.texto || '',
      tag: aviso.tag,
      icon: '/api/public/tenant/icone/192.png',
      data: { link: linkDoAviso(aviso.link) },
    }),
  );
});

async function abrirNoApp(link) {
  const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  // Só as janelas deste app: o painel pode estar aberto no mesmo host.
  const janela = janelas.find((aberta) => new URL(aberta.url).pathname.startsWith(BASE));
  if (!janela) {
    await self.clients.openWindow(`${BASE}${link.slice(1)}`);
    return;
  }
  // O app já aberto navega sozinho, sem recarregar.
  janela.postMessage({ tipo: 'abrir-link', link });
  await janela.focus();
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(abrirNoApp(linkDoAviso(event.notification.data?.link)));
});
