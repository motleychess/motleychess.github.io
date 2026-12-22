// The only file that touches local storage. One versioned record under one key.
// Works when storage is blocked, full or empty: the record then lives in memory for this visit.

export const KEY = 'motley';
export const VERSION = 1;

export interface DayResult { tries: number; solved: boolean }
export interface Saved {
  v: typeof VERSION;
  daily: Record<string, DayResult>; // keyed by day number
  streak: { current: number; best: number; lastDay: number | null };
  beat: { game: unknown; best: Record<string, number> }; // game in progress, best move counts by deal
  run: { current: unknown; best: number };
  seen: { rules: boolean };
}

export const empty = (): Saved => ({
  v: VERSION,
  daily: {},
  streak: { current: 0, best: 0, lastDay: null },
  beat: { game: null, best: {} },
  run: { current: null, best: 0 },
  seen: { rules: false },
});

type Backend = Pick<Storage, 'getItem' | 'setItem'>;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

// Keeps whatever parts of an older or damaged record still have the right shape.
export function upgrade(raw: unknown): Saved {
  const out = empty();
  if (!isObj(raw) || raw.v !== VERSION) return out;
  if (isObj(raw.daily)) {
    for (const [k, d] of Object.entries(raw.daily)) {
      if (/^\d+$/.test(k) && isObj(d) && Number.isInteger(d.tries) && (d.tries as number) >= 0 && typeof d.solved === 'boolean') {
        out.daily[k] = { tries: d.tries as number, solved: d.solved };
      }
    }
  }
  if (isObj(raw.streak)) {
    const s = raw.streak, n = (x: unknown) => (Number.isInteger(x) && (x as number) >= 0 ? (x as number) : 0);
    out.streak = { current: n(s.current), best: n(s.best), lastDay: Number.isInteger(s.lastDay) ? (s.lastDay as number) : null };
  }
  if (isObj(raw.beat)) {
    out.beat.game = raw.beat.game ?? null;
    if (isObj(raw.beat.best)) for (const [k, m] of Object.entries(raw.beat.best)) if (Number.isInteger(m) && (m as number) > 0) out.beat.best[k] = m as number;
  }
  if (isObj(raw.run)) {
    out.run.current = raw.run.current ?? null;
    if (Number.isInteger(raw.run.best) && (raw.run.best as number) >= 0) out.run.best = raw.run.best as number;
  }
  if (isObj(raw.seen) && typeof raw.seen.rules === 'boolean') out.seen.rules = raw.seen.rules;
  return out;
}

function defaultBackend(): Backend | null {
  try {
    const s = globalThis.localStorage;
    return s ?? null;
  } catch {
    return null; // reading localStorage itself throws when cookies are blocked
  }
}

export interface Store {
  get(): Readonly<Saved>;
  update(change: (s: Saved) => void): void;
  persistent(): boolean; // false when nothing can be saved this visit
}

export function createStore(backend: Backend | null = defaultBackend()): Store {
  let data = empty();
  let ok = backend !== null;
  if (backend) {
    let text: string | null = null;
    try {
      text = backend.getItem(KEY);
    } catch {
      ok = false; // blocked
    }
    try {
      if (text) data = upgrade(JSON.parse(text));
    } catch {
      // damaged record: start fresh, it is replaced on the next write
    }
  }
  return {
    get: () => data,
    update(change) {
      const next = structuredClone(data);
      change(next);
      data = next;
      if (!backend) return;
      try {
        backend.setItem(KEY, JSON.stringify(data));
        ok = true;
      } catch {
        ok = false; // full or blocked: keep going in memory
      }
    },
    persistent: () => ok,
  };
}

// Opened on first use, so tests and tools that never save do not touch storage.
let shared: Store | null = null;
export const store = (): Store => (shared ??= createStore());
