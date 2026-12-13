// Guarda só o essencial para abrir sem rede. Vai sempre buscar a versão nova primeiro,
// por isso ninguém fica preso numa versão antiga. Os dados (Supabase) nunca passam por aqui.
const VERSAO = 'pb-v1';
const BASE = ['index.html', 'admin.html', 'estilo.css', 'config.js', 'comum.js', 'dados.js', 'jogo.js', 'publico.js', 'admin.js', 'supabase.js',
  'manifest-publico.webmanifest', 'manifest-admin.webmanifest', 'icone-publico-192.png', 'icone-admin-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('organizador.html') || u.pathname.endsWith('organizador.js')) return;
  e.respondWith(fetch(r).then((res) => {
    if (res.ok) { const copia = res.clone(); caches.open(VERSAO).then((c) => c.put(r, copia)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true })));
});
