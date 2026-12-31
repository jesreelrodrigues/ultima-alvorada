// O guardador da versão web: entrega do aparelho o que já foi baixado, para o jogo abrir na hora e funcionar sem internet.
// Quem decide o que baixar é a casca (index.html), que traz a lista da versão. Aqui não há lista nem versão: este arquivo quase nunca muda.
// Tudo o que é guardado tem ?v= no endereço (a conta do conteúdo), então um endereço nunca muda de conteúdo. O progresso do jogador não passa por aqui: mora no localStorage.
const RAIZ = self.registration.scope; // termina em /
// Um cofre por pasta do site: duas cópias do jogo no mesmo endereço-base (usuario.github.io/a/ e /b/) não mexem uma na outra.
// Não mude a regra do nome (a mesma de casca.html): é onde está o jogo baixado de todo mundo.
const COFRE = 'ua-web-1' + new URL(RAIZ).pathname;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(COFRE).then((c) => fetch(RAIZ, { cache: 'reload' }).then((r) => (r.ok ? c.put(RAIZ, limpa(r)) : null))).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Resposta que veio de um redirecionamento (hospedagem que troca /jogo.html por /jogo) não pode responder a uma navegação: refaz sem a marca.
const limpa = (r) => (r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r);
const serve = (r) => r.status === 200 && (r.type === 'basic' || r.type === 'default');
// Não coube no aparelho (só isso: gravação que falha porque a rede caiu no meio não é falta de espaço): a casca fica sabendo na hora,
// para dizer isso a quem joga em vez de baixar tudo de novo a cada abertura.
const cheio = async () => { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage('ua-cheio'); };

self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET' || !req.url.startsWith(RAIZ)) return;
  const u = new URL(req.url), nome = u.pathname.slice(new URL(RAIZ).pathname.length);
  if (nome === 'sw.js') return;
  // a casca, com ou sem sobras no endereço (?fbclid=... de quem recebeu o link numa rede social); só ?abertura, das fotos do montador, vai direto à rede
  if (nome === '' || nome === 'index.html') { if (/[?&]abertura\b/.test(u.search)) return; e.respondWith(casca(e)); return; }
  e.respondWith(/[?&]v=/.test(u.search) ? guardado(e, req) : fresco(e, req));
});

// A casca: primeiro a rede (é ela que traz a versão nova), com 6 s de paciência até a última letra; sem rede, ou com servidor que começa e emudece, a guardada.
async function casca(e) {
  const cofre = await caches.open(COFRE), para = new AbortController(), t = setTimeout(() => para.abort(), 6000);
  try {
    const r = await fetch(RAIZ, { cache: 'no-cache', signal: para.signal });
    if (!r.ok) throw new Error('casca ' + r.status);
    const corpo = await r.blob(), tipo = r.headers.get('content-type') || 'text/html; charset=utf-8'; clearTimeout(t);
    const nova = () => new Response(corpo, { status: 200, headers: { 'content-type': tipo } });
    e.waitUntil(cofre.put(RAIZ, nova()).catch(() => {}));
    return nova();
  } catch (erro) {
    clearTimeout(t);
    const tem = await cofre.match(RAIZ, { ignoreVary: true }); if (tem) return tem;
    return fetch(e.request);
  }
}

// Endereço com ?v= (o jogo, as pinturas, as vozes): primeiro o guardado. O que passa pela rede fica guardado ao passar (é assim que a casca baixa o jogo: ela pede, e aqui se guarda).
async function guardado(e, req) {
  const cofre = await caches.open(COFRE), tem = await cofre.match(req.url, { ignoreVary: true });
  if (tem) return tem;
  try {
    const r = limpa(await fetch(req));
    if (serve(r)) e.waitUntil(cofre.put(req.url, r.clone()).catch((erro) => { if (erro && erro.name === 'QuotaExceededError') cheio(); }));
    return r;
  } catch { return Response.error(); }
}

// Endereço sem ?v= (manifesto, ícones, imagens de abertura): primeiro a rede, que pode ter mudado; sem rede, o guardado.
async function fresco(e, req) {
  const cofre = await caches.open(COFRE);
  try {
    const r = limpa(await fetch(req));
    if (serve(r)) e.waitUntil(cofre.put(req.url, r.clone()).catch(() => {}));
    return r;
  } catch { return (await cofre.match(req.url, { ignoreVary: true })) ?? Response.error(); }
}
