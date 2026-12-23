// Starts the service worker (tools/sw.js) in the published site, once the page has loaded.
// The site works the same without it, so when it is blocked or missing nothing is said.
export function startOffline() {
  if (!import.meta.env.PROD) return;
  const start = () => void register().catch(() => { /* blocked, private window, or no secure address */ });
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
}

async function register() {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.register('./sw.js'); // relative, so it covers only this site's folder
  // Tells a new version that is ready which script this page runs, so it can take over if no older page is open.
  const watch = (w: ServiceWorker | null) => {
    if (!w) return;
    const tell = () => { if (w.state === 'installed') w.postMessage({ script: import.meta.url }); };
    tell();
    w.addEventListener('statechange', tell);
  };
  watch(reg.waiting);
  watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));
}
