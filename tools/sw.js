// The service worker: keeps one whole version of the site for use offline.
// tools/offline.mjs fills in VERSION and FILES at build time and writes this to dist/sw.js.
const VERSION = '__VERSION__';
const FILES = ['__FILES__']; // './' is the page itself

const SCOPE = self.registration.scope;
// user.github.io is shared with other projects, so a cache is ours only if it names this site and this address.
const OURS = `motley-chess|${SCOPE}|`;
const CACHE = OURS + VERSION;
const url = (file) => new URL(file, SCOPE).href;
const PAGE = url('./');
const LISTED = new Set(FILES.map(url));
const PATIENCE = 2000; // ms to wait for the network before showing the saved page

// All or nothing. Files with a hash in their name come from the browser's own cache when the page has just loaded them.
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try {
    await cache.addAll(FILES.map((f) => new Request(url(f), { cache: f.startsWith('./assets/') ? 'default' : 'no-cache' })));
    // While a new version is being published, the page and this file can briefly come from different versions.
    const page = await (await cache.match(PAGE)).text();
    for (const [f] of page.matchAll(/\.\/assets\/[\w.-]+/g)) if (!FILES.includes(f)) throw new Error('The page is from another version');
  } catch (err) {
    await caches.delete(CACHE);
    throw err;
  }
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(OURS) && name !== CACHE) await caches.delete(name);
})()));

// A new version normally waits until every page using the old one is closed, so an open page never loses its files.
// A page says which script it runs. If that page is the only one open and is already from this version, there is no need to wait.
self.addEventListener('message', (e) => e.waitUntil((async () => {
  if (!LISTED.has(e.data?.script)) return;
  const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(SCOPE));
  if (open.length <= 1) await self.skipWaiting();
})()));

async function saved(address) {
  try { return await (await caches.open(CACHE)).match(address, { ignoreVary: true }); } catch { return undefined; } // caches blocked
}

// The page: from the network, so new versions arrive at once. Saved when offline, slow, or the server is in trouble.
async function page(request) {
  const live = fetch(request, { cache: 'no-cache' }).then(async (r) => (r.ok || r.type === 'opaqueredirect' ? r : (await saved(PAGE)) ?? r));
  const late = new Promise((done) => setTimeout(done, PATIENCE)).then(() => saved(PAGE));
  try {
    return (await Promise.race([live, late])) ?? (await live);
  } catch {
    return (await saved(PAGE)) ?? Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const at = new URL(request.url);
  at.hash = '';
  if (request.mode === 'navigate') {
    at.search = '';
    if (at.href === PAGE || at.href === url('./index.html')) e.respondWith(page(request));
  } else if (LISTED.has(at.href) && at.href !== PAGE) {
    e.respondWith(saved(at.href).then((r) => r ?? fetch(request)));
  }
});
