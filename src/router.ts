// Screens by name. /?screen=<name> opens a screen with its sample data; a plain address opens today's poster.
// Moving between screens keeps the address clean and uses history, so Back works.

export interface Nav {
  go(name: string, params?: unknown): void;
  has(name: string): boolean;
}

export interface Screen<P = unknown> {
  // Data matching the screen's picture in design/screens/. Omit only for a screen that has no picture.
  sample?: () => P;
  render(params: P, nav: Nav): HTMLElement;
  title?: (params: P) => string;
}

const screens = new Map<string, Screen<any>>();

export function register<P>(name: string, screen: Screen<P>) {
  screens.set(name, screen);
}

export interface Route { name: string; params: unknown }

// Decides what a fresh page load shows.
export function initialRoute(search: string, home: () => Route): Route {
  const name = new URLSearchParams(search).get('screen');
  const sc = name ? screens.get(name) : undefined;
  if (name && sc?.sample) return { name, params: sc.sample() };
  return home();
}

// Home is a poster for a day; any other screen is left alone at midnight.
const isHomeShape = (r: Route) => (r.name === 'daily-poster' || r.name === 'sunday-poster') && !!r.params && typeof (r.params as { day?: unknown }).day === 'number' && (r.params as { home?: boolean }).home === true;

export function createRouter(root: HTMLElement, home: () => Route) {
  let current: Route | null = null;

  function show(r: Route) {
    const sc = screens.get(r.name);
    if (!sc) throw new Error('Unknown screen ' + r.name);
    current = r;
    const view = sc.render(r.params, nav);
    root.replaceChildren(view);
    document.documentElement.dataset.screen = r.name;
    document.title = sc.title ? `${sc.title(r.params)} · Motley Chess` : 'Motley Chess';
    window.scrollTo(0, 0);
  }

  const nav: Nav = {
    has: (name) => screens.has(name),
    go(name, params) {
      if (!screens.has(name)) return; // not built yet
      const r = { name, params: params ?? null };
      try { history.pushState(r, ''); } catch { /* params that cannot be cloned still show */ }
      show(r);
      // Send focus to the new screen's headline, so screen readers start at the top.
      root.querySelector<HTMLElement>('[data-focus]')?.focus();
    },
  };

  window.addEventListener('popstate', (e) => {
    const r = e.state as Route | null;
    show(r && screens.has(r.name) ? r : initialRoute(location.search, home));
  });

  return {
    nav,
    start() {
      const r = initialRoute(location.search, home);
      try { history.replaceState(r, ''); } catch { /* ignore */ }
      show(r);
    },
    current: () => current,
    // Shows home again if the page is on home and home has moved on (a new day at midnight).
    refreshHome() {
      if (!current || new URLSearchParams(location.search).has('screen')) return;
      const r = home();
      if (current.name === r.name && JSON.stringify(current.params) === JSON.stringify(r.params)) return;
      if (!isHomeShape(current)) return;
      try { history.replaceState(r, ''); } catch { /* ignore */ }
      show(r);
    },
  };
}
