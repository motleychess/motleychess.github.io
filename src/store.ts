// The only file that touches local storage. One versioned record under one key.
// Works when storage is blocked, full or empty: the record then lives in memory for this visit.

export const KEY = 'motley';
export const VERSION = 1;

// found: the right first move was played. mate: the move that gave mate, so a solved day shows the same poster.
// started: the day number on which this record was first saved. counts: solved in time to count towards the streak
// (src/game/puzzle.ts dated). shown: the answer was shown after three wrong tries; never with solved.
// On a Sunday, tries holds the total looks and hunt holds the board.
export interface DayResult {
  tries: number; solved: boolean; found?: boolean; mate?: [number, number]; hunt?: SavedHunt;
  started?: number; counts?: true; shown?: true;
}
// Squares are 0 to 35. placed: [square, place in the army], oldest first. woken: which of those squares were woken.
// checked: this army was checked and is wrong, and nothing has changed since. Left out otherwise.
export interface SavedHunt { open: number[]; placed: [number, number][]; woken: number[]; wrong: number; checked?: true }
export const SOUND_SETTINGS = ['sounds', 'music', 'off'] as const; // in the order of the speaker button
export type SoundSetting = (typeof SOUND_SETTINGS)[number];
export interface Saved {
  v: typeof VERSION;
  daily: Record<string, DayResult>; // keyed by day number
  streak: { best: number }; // the current streak is worked out from the days (src/game/puzzle.ts streakOf)
  beat: { game: unknown; best: Record<string, number> }; // game in progress, best move counts by deal
  run: { current: unknown; best: number };
  seen: { rules: boolean; help: boolean }; // the Sunday rules screen, and the Daily board's one-line hint
  sound: SoundSetting;
}

export const empty = (): Saved => ({
  v: VERSION,
  daily: {},
  streak: { best: 0 },
  beat: { game: null, best: {} },
  run: { current: null, best: 0 },
  seen: { rules: false, help: false },
  sound: 'sounds',
});

type Backend = Pick<Storage, 'getItem' | 'setItem'>;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

// A hunt is kept whole or not at all. Whether it fits that day's puzzle is checked in src/game/hunt.ts.
function savedHunt(x: unknown): SavedHunt | null {
  if (!isObj(x)) return null;
  const { open, placed, woken, wrong } = x;
  const below = (n: number) => (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;
  const distinct = (l: unknown[]) => new Set(l).size === l.length;
  if (!Array.isArray(open) || !open.every(below(36))) return null;
  if (!Array.isArray(placed) || !placed.every((q) => Array.isArray(q) && q.length === 2 && below(36)(q[0]) && below(16)(q[1]))) return null;
  const at = placed.map((q) => q[0]);
  if (!Array.isArray(woken) || !distinct(woken) || !woken.every((w) => at.includes(w))) return null;
  if (!distinct([...open, ...at]) || !distinct(placed.map((q) => q[1]))) return null;
  if (!Number.isSafeInteger(wrong) || (wrong as number) < 0) return null;
  const hunt: SavedHunt = { open: [...open], placed: placed.map((q) => [q[0], q[1]]), woken: [...woken], wrong: wrong as number };
  if (x.checked === true) hunt.checked = true;
  return hunt;
}

// Keeps whatever parts of an older or damaged record still have the right shape.
export function upgrade(raw: unknown): Saved {
  const out = empty();
  if (!isObj(raw) || raw.v !== VERSION) return out;
  if (isObj(raw.daily)) {
    for (const [k, d] of Object.entries(raw.daily)) {
      if (/^\d+$/.test(k) && isObj(d) && Number.isInteger(d.tries) && (d.tries as number) >= 0 && typeof d.solved === 'boolean') {
        const r: DayResult = { tries: d.tries as number, solved: d.solved };
        if (d.found === true) r.found = true;
        const sq = (x: unknown) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 64;
        if (Array.isArray(d.mate) && d.mate.length === 2 && d.mate.every(sq)) r.mate = [d.mate[0], d.mate[1]];
        const hunt = savedHunt(d.hunt);
        if (hunt) r.hunt = hunt;
        if (Number.isInteger(d.started) && (d.started as number) >= 0) r.started = d.started as number;
        if (d.counts === true && r.solved) r.counts = true;
        if (d.shown === true && !r.solved) r.shown = true;
        out.daily[k] = r;
      }
    }
  }
  if (isObj(raw.streak)) {
    const s = raw.streak, n = (x: unknown) => (Number.isInteger(x) && (x as number) >= 0 ? (x as number) : 0);
    out.streak = { best: n(s.best) };
    // Saved before step 11, the streak was a count and the day it last grew. Those days were each solved on their
    // date, so they are marked as counting, and the streak stays what it was. Older solved days are left uncounted.
    const current = n(s.current), last = s.lastDay;
    if (Number.isInteger(last)) {
      for (let i = 0; i < current; i++) {
        const r = out.daily[String((last as number) - i)];
        if (r?.solved) r.counts = true;
      }
    }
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
  if (isObj(raw.seen) && typeof raw.seen.help === 'boolean') out.seen.help = raw.seen.help;
  if (SOUND_SETTINGS.includes(raw.sound as SoundSetting)) out.sound = raw.sound as SoundSetting;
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
  get(): Readonly<Saved>; // the latest record, including what other tabs saved
  update(change: (s: Saved) => void): void; // `change` may run again on a newer record, so it must depend only on that record
  persistent(): boolean; // false when nothing can be saved this visit
}

const parseSaved = (text: string | null): Saved => {
  try {
    return text ? upgrade(JSON.parse(text)) : empty();
  } catch {
    return empty(); // damaged record: start fresh, it is replaced on the next write
  }
};

const isNewer = (text: string | null): boolean => {
  try {
    const raw: unknown = text ? JSON.parse(text) : null;
    return isObj(raw) && typeof raw.v === 'number' && raw.v > VERSION;
  } catch {
    return false;
  }
};

// Other tabs share the record, so it is read again before every use and never written back from an old copy.
// Changes that could not be written wait in `unsaved` and are replayed on top of whatever is saved now.
export function createStore(backend: Backend | null = defaultBackend()): Store {
  let text: string | null = null; // the saved text that `data` was built from
  let data = empty(); // the saved record plus the unsaved changes
  let unsaved: ((s: Saved) => void)[] = [];
  let ok = backend !== null;
  let newer = false; // saved by a later version of the site: read as empty here, and never written over

  // Brings `data` up to date. False when storage cannot be read: `data` then stays as it was.
  function refresh(): boolean {
    if (!backend) return false;
    let now: string | null;
    try {
      now = backend.getItem(KEY);
    } catch {
      ok = false; // blocked
      return false;
    }
    if (now !== text) {
      newer = isNewer(now);
      const next = parseSaved(now);
      for (const change of unsaved) change(next);
      text = now;
      data = next;
    }
    return true;
  }

  refresh();
  return {
    get() {
      refresh();
      return data;
    },
    update(change) {
      const readable = refresh();
      const next = structuredClone(data);
      change(next);
      data = next;
      if (!backend) return;
      if (readable && !newer) { // never write over a record that could not be read, or a newer one
        try {
          const out = JSON.stringify(next);
          backend.setItem(KEY, out);
          text = out;
          unsaved = [];
          ok = true;
          return;
        } catch {
          // full or blocked: keep going in memory
        }
      }
      unsaved.push(change);
      ok = false;
    },
    persistent: () => ok,
  };
}

// Opened on first use, so tests and tools that never save do not touch storage.
let shared: Store | null = null;
export const store = (): Store => (shared ??= createStore());
