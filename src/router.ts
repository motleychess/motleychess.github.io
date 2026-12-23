// Screens by name. /?screen=<name> opens a screen with its sample data; a plain address opens today's poster.
// An address with a dare after the # opens that dare. Moving between screens keeps the address clean and uses history,
// so Back works.
import { linkRoute } from './game/beat';

export interface Nav {
  go(name: string, params?: unknown): void;
  // As go, but takes the place of the current screen in history, so Back skips it.
  replace(name: string, params?: unknown): void;
  // As go, for a screen that belongs to the one it opens from. back(), from it or whatever replaced it, then goes down to
  // that step and shows the next screen there, so going round and round adds no steps. Elsewhere back() is replace().
  goAbove(name: string, params?: unknown): void;
  back(name: string, params?: unknown): void;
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

// Decides what a fresh page load shows: a sample, a dare, or home.
export function initialRoute(search: string, home: () => Route, hash = ''): Route {
  const name = new URLSearchParams(search).get('screen');
  const sc = name ? screens.get(name) : undefined;
  if (name && sc?.sample) return { name, params: sc.sample() };
  const dare = linkRoute(hash);
  return dare && screens.has(dare.name) ? dare : home();
}

// Home is a poster for a day; any other screen is left alone at midnight.
const isHomeShape = (r: Route) => (r.name === 'daily-poster' || r.name === 'sunday-poster') && !!r.params && typeof (r.params as { day?: unknown }).day === 'number' && (r.params as { home?: boolean }).home === true;

export function createRouter(root: HTMLElement, home: () => Route) {
  let current: Route | null = null;
  let next: Route | null = null; // what back() shows once the browser has gone down a step

  function show(r: Route) {
    const sc = screens.get(r.name);
    if (!sc) throw new Error('Unknown screen ' + r.name);
    current = r;
    const view = sc.render(r.params, nav);
    // Tells the screen going away, so it can drop listeners it added to window or document.
    for (const old of root.children) old.dispatchEvent(new Event('leave'));
    root.replaceChildren(view);
    document.documentElement.dataset.screen = r.name;
    document.title = sc.title ? `${sc.title(r.params)} · Motley Chess` : 'Motley Chess';
    window.scrollTo(0, 0);
  }

  const nav: Nav = {
    has: (name) => screens.has(name),
    go: (name, params) => move('pushState', name, params),
    replace: (name, params) => move('replaceState', name, params, isAbove()),
    goAbove: (name, params) => move('pushState', name, params, true),
    back(name, params) {
      if (!isAbove()) return nav.replace(name, params);
      if (!next) history.back(); // once, however often it is asked: popstate comes a moment later
      next = { name, params: params ?? null };
    },
  };
  const isAbove = () => (history.state as { above?: boolean } | null)?.above === true;

  function move(how: 'pushState' | 'replaceState', name: string, params: unknown, above = false) {
    if (!screens.has(name)) return; // not built yet
    const r = { name, params: params ?? null };
    // Without the #, so a dare stays in the address only while its poster shows.
    try { history[how](above ? { ...r, above } : r, '', location.pathname + location.search); } catch { /* params that cannot be cloned still show */ }
    show(r);
    focusHeadline();
  }

  // After every move between screens, Back and Forward too, so screen readers start at the top.
  // Not on a first load or when home changes at midnight. (A page restored whole by the browser fires no popstate.)
  const focusHeadline = () => root.querySelector<HTMLElement>('[data-focus]')?.focus();

  // What the address alone says to show. The state marks it as shown.
  function arrive() {
    const r = initialRoute(location.search, home, location.hash);
    try { history.replaceState(r, ''); } catch { /* ignore */ }
    show(r);
  }

  // A dare pasted into an open tab. Most browsers send popstate for it first, and then the state is set.
  window.addEventListener('hashchange', () => {
    if (history.state || !linkRoute(location.hash)) return;
    arrive();
    focusHeadline();
  });

  window.addEventListener('popstate', (e) => {
    if (next) {
      const to = next;
      next = null;
      return nav.replace(to.name, to.params);
    }
    const r = e.state as Route | null;
    // The same screen when a sheet on it was closed: it stays as it is.
    if (!(r && current && r.name === current.name && JSON.stringify(r.params) === JSON.stringify(current.params))) {
      if (r && screens.has(r.name)) show(r); else arrive();
      focusHeadline();
    }
    // Forward to the step of a sheet that has closed: nothing is there, so back to the screen's own step.
    if ((r as { sheet?: boolean } | null)?.sheet && !document.querySelector('dialog[open]')) history.back();
  });

  return {
    nav,
    start: arrive,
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
