import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { decodeDeal } from '../kit/src/link.js';
import { parse } from '../kit/src/chess.js';
import { PALETTES } from '../kit/src/poster.js';
import { answer as reply, newGame, play as makeMove, startBoard, undo, type Game } from '../src/game/game';
import { lostPalette, wonPalette } from '../src/game/palettes';
import { answer, play, SAMPLE_DAY, start } from '../src/game/puzzle';
import { huntSample, checkHunt, tapSquare, tapTray, type HuntResult } from '../src/game/hunt';
import type { Sound } from '../src/sound';
import { createStore, type SoundSetting, type Store } from '../src/store';
import { createSounds } from '../src/ui/sounds';

// Which sounds are asked for, in which order and when. The Sound is a fake that writes its calls down; the positions are
// real ones. That the screens call this at the right moment is checked in e2e/sound.e2e.ts.

const PLAYS = ['select', 'move', 'moment', 'poster', 'playTune'];
class Fake {
  calls: { at: number; text: string }[] = [];
  playing = false; running = true; on = true;
  board: unknown; loops = 0; fail = false; onEnd = () => {};
  private note(name: string, ...args: unknown[]) { this.calls.push({ at: performance.now(), text: [name, ...args].join(' ') }); if (this.fail) throw new Error('broken'); }
  wake() { this.note('wake'); }
  cut() { this.note('cut'); }
  setColours(name: string) { this.note('setColours', name); }
  setOn(on: boolean, quietly = false) { this.on = on; this.note('setOn', on, quietly); if (!on) this.playing = false; }
  setHidden(hidden: boolean) { this.note('setHidden', hidden); if (hidden) this.playing = false; }
  select(p: string, sq: number) { this.note('select', p, sq); }
  move(p: string, sq: number, theirs = false) { this.note('move', p, sq, theirs ? 'theirs' : 'mine'); }
  poster(p: string, n: number) { this.note('poster', p, n); }
  moment(m: string, n?: number) { this.note('moment', m, ...(n === undefined ? [] : [n])); if (['mate', 'won', 'lost', 'draw', 'deal', 'dare', 'found'].includes(m)) this.playing = false; }
  playTune(board: unknown, o: { loops: number; loud: number; onEnd: () => void }) { this.board = board; this.onEnd = () => { this.playing = false; o.onEnd(); }; this.loops = o.loops; this.playing = true; this.note('playTune', o.loops, o.loud); }
  stopTune() { this.playing = false; this.note('stopTune'); }
}

/** Node calls listeners in the order they were added. In a page, those for the capture phase come first, then the screens' own. */
class Win {
  private all: [string, (e: Event) => void, boolean][] = [];
  addEventListener(name: string, f: (e: Event) => void, capture = false) { this.all.push([name, f, capture]); }
  dispatchEvent(e: Event, screens: () => void = () => undefined) {
    const run = (phase: boolean) => { for (const [name, f, capture] of this.all) if (name === e.type && capture === phase) f(e); };
    run(true); screens(); run(false);
  }
}

let fake: Fake, saved: Store, sounds: ReturnType<typeof createSounds>;
let doc: EventTarget & { hidden: boolean; loading: boolean; documentElement: { dataset: { screen?: string } } }, win: Win;
type El = HTMLElement & { isConnected: boolean };
let now: El | null; // the screen

function setUp(setting: SoundSetting = 'sounds', tap = true) {
  win = new Win();
  doc = Object.assign(new EventTarget(), { hidden: false, loading: false, documentElement: { dataset: {} }, querySelector: () => (doc.loading ? {} : null) }) as typeof doc;
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  fake = new Fake();
  saved = createStore(null);
  saved.update((d) => { d.sound = setting; });
  sounds = createSounds(fake as unknown as Sound, () => saved);
  sounds.listen();
  now = null;
  if (tap) { doc.dispatchEvent(new Event('pointerdown')); doc.dispatchEvent(new Event('pointerup')); fake.calls = []; }
}
beforeEach(() => { vi.useFakeTimers(); setUp(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const micro = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const wait = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); };
/** What has sounded since the last call; colours, wake and stops only when asked for. */
function heard(all = false) {
  const out = fake.calls.filter((c) => all || PLAYS.includes(c.text.split(' ')[0]!)).map((c) => c.text);
  fake.calls = [];
  return out;
}
/** Shows a screen as the router does: builds it, tells the old one, then puts it there. */
async function show(name: string, build: (el: El) => void = () => undefined) {
  const el = { isConnected: false } as El, old = now;
  build(el);
  if (old) { win.dispatchEvent(new Event('leave')); old.isConnected = false; }
  el.isConnected = true;
  now = el;
  doc.documentElement.dataset.screen = name;
  await micro();
}
/** A press on a button of this class, and what it does. */
async function press(kind: string, does: () => void | Promise<void> = () => undefined, disabled = false) {
  const button = { closest: () => button, matches: (q: string) => q.split(', ').includes('.' + kind), getAttribute: () => (disabled ? 'true' : null) };
  doc.dispatchEvent(new Event('pointerdown'));
  doc.dispatchEvent(new Event('pointerup'));
  const click = new Event('click');
  Object.defineProperty(click, 'target', { value: button });
  let done: void | Promise<void> = undefined;
  win.dispatchEvent(click, () => { done = does(); });
  await done;
  await micro();
  await wait(1);
}
const POSTER = { piece: 'n', n: 6, board: Array<null>(64).fill(null) };
const poster = (key = 'deal a', more = {}) => show('beat-poster', (el) => sounds.poster({ el, key, ...POSTER, ...more }));
const at = (text: string) => fake.calls.find((c) => c.text === text)!.at;

const sq = (name: string) => 'abcdefgh'.indexOf(name[0]!) + (8 - Number(name[1])) * 8;
const setOut = (pieces: Record<string, string>, options = {}) => {
  const b = Array<string | null>(64).fill(null);
  for (const [at, p] of Object.entries(pieces)) b[sq(at)] = p;
  return newGame(b, options);
};
const landed = (g: Game, theirs = false) => sounds.landed(g.line.at(-1)!.move[1], g.line.at(-2)?.position ?? g.start, g.board, theirs,
  g.end ? (g.end.reason === 'mate' ? 'mate' : 'draw') : undefined);
const theirs = (g: Game, from: string, to: string) => reply(g, `${g.moves}:${g.board.map((p) => p ?? '.').join('')}`, [sq(from), sq(to)]);
const mine = (g: Game, from: string, to: string) => makeMove(g, sq(from), sq(to));

describe('a Daily', () => {
  test('solved with one wrong move', async () => {
    let st = start(SAMPLE_DAY, saved);
    await press('btn', () => show('daily-board'));
    expect(heard()).toEqual(['moment tap']);
    sounds.select(st.board[5]!, 5);
    st = play(st, 5, 40, saved).state;
    sounds.wrong(231);
    expect(heard()).toEqual(['select q 5']);
    await wait(231);
    expect(heard()).toEqual(['moment wrong']);
    sounds.select(st.board[5]!, 5);
    let before = st.board;
    st = play(st, 5, 21, saved).state;
    sounds.landed(21, before, st.board);
    before = st.board;
    st = answer(st);
    sounds.landed(st.answer![1], before, st.board, true);
    await wait(500);
    const first = heard();
    expect(first[0]).toBe('select q 5');
    expect(first[1]).toBe('move q 21 mine');
    expect(first.some((c) => c.startsWith(`move r ${st.answer![1]} theirs`))).toBe(true);
    // The mate, then the poster 600 ms after it, and the streak.
    fake.calls = [];
    before = st.board;
    const m = [...Array(4096).keys()].map((i) => play(st, i >> 6, i & 63, createStore(null))).find((r) => r.outcome === 'mate')!.state;
    const t = performance.now();
    sounds.landed(m.mate![1], before, m.board, false, 'mate');
    await wait(600);
    await show('daily-solved');
    sounds.streak();
    expect(at('moment mate') - t).toBe(320);
    expect(fake.calls.map((c) => c.text)).not.toContain('moment check');
    await wait(3000);
    expect(at('moment streak') - t).toBe(1920);
    expect(heard().filter((c) => c.startsWith('moment'))).toEqual([...(before[m.mate![1]] ? ['moment capture'] : []), 'moment mate', 'moment streak']);
  });
});

describe('Beat my deal and The Run', () => {
  const ladder = { a7: 'R', b6: 'R', e1: 'K', h8: 'k', h2: 'p' };

  test('won: the mate as the king tips, and the result 1.6 s after it', async () => {
    const g = mine(setOut(ladder), 'b6', 'b8'), t = performance.now();
    expect(g.end?.result).toBe('won');
    landed(g);
    await wait(600);
    await show('beat-won');
    sounds.result('won');
    await wait(3000);
    expect([at('moment mate') - t, at('moment won') - t]).toEqual([320, 1920]);
    expect(heard()).toEqual([`move r ${sq('b8')} mine`, 'moment mate', 'moment won']);
  });
  test('their capture with check, and then their mate: lost', async () => {
    let g = theirs(mine(setOut({ e8: 'k', a3: 'r', b7: 'r', h1: 'K', h3: 'N', c2: 'P' }), 'c2', 'c3'), 'a3', 'c3');
    landed(g, true);
    await wait(300);
    expect(heard()).toEqual([`move r ${sq('c3')} theirs`, 'moment capture']);
    g = theirs(mine(g, 'h3', 'g1'), 'c3', 'h3');
    landed(g, true);
    await wait(219);
    expect(heard()).toEqual([`move r ${sq('h3')} theirs`]);
    await wait(1);
    expect(heard()).toEqual(['moment check']);
    g = theirs(mine(setOut({ e8: 'k', a2: 'r', b7: 'r', h1: 'K', c6: 'P' }), 'c6', 'c7'), 'b7', 'b1');
    expect(g.end?.result).toBe('lost');
    landed(g, true);
    await wait(600);
    await show('beat-lost');
    sounds.result('lost');
    await wait(3000);
    expect(heard()).toEqual([`move r ${sq('b1')} theirs`, 'moment mate', 'moment lost']);
  });
  test('drawn: at once when the poster is up', async () => {
    const g = mine(setOut({ h8: 'k', e6: 'Q', a1: 'K' }), 'e6', 'f7');
    expect(g.end?.reason).toBe('stalemate');
    landed(g);
    await wait(600);
    await show('beat-draw');
    sounds.result('draw');
    expect(heard()).toEqual([`move q ${sq('f7')} mine`, 'moment draw']);
  });
  test('an undo, or leaving, takes back what was still to come', async () => {
    await show('beat-board');
    const g = mine(setOut({ e8: 'k', a1: 'R', h1: 'K' }), 'a1', 'a8');
    landed(g);
    expect(undo(g).line).toHaveLength(0);
    await press('btn', () => sounds.undo());
    await wait(3000);
    expect(heard()).toEqual([`move r ${sq('a8')} mine`, 'moment undo']);
    landed(g);
    await press('btn', () => poster());
    await wait(3000);
    expect(heard()).toEqual([`move r ${sq('a8')} mine`, 'poster n 6']);
    landed(mine(setOut(ladder), 'b6', 'b8'));
    await wait(600);
    await show('beat-won');
    sounds.result('won');
    await press('btn', () => show('beat-board'));
    await wait(3000);
    expect(heard()).toEqual([`move r ${sq('b8')} mine`, 'moment mate', 'moment tap']);
  });
  test('a run: take one, take none, and a new run', async () => {
    await show('run-pick');
    await press('offer', () => { sounds.take(true); });
    await show('run-round', (el) => sounds.poster({ el, key: 'run 2', ...POSTER })); // a moment later
    expect(heard()).toEqual(['moment take']);
    await press('btn', () => { sounds.take(false); });
    await show('run-round', (el) => sounds.poster({ el, key: 'run 3', ...POSTER }));
    expect(heard()).toEqual(['moment refuse']);
    await show('run-end');
    await press('btn', () => sounds.posterComes());
    await show('run-start', (el) => sounds.poster({ el, key: 'run 1', ...POSTER }));
    expect(heard()).toEqual(['poster n 6']);
  });
  test('with Music, the tune follows the game and stops at the end; the result comes alone', async () => {
    setUp('music');
    let g = setOut(ladder);
    await show('beat-board', (el) => sounds.game(el, () => g.board));
    expect(heard()).toEqual(['playTune Infinity 0.7']);
    g = mine(g, 'b6', 'b8');
    expect((fake.board as () => unknown)()).toBe(g.board);
    landed(g);
    await wait(600);
    expect(fake.playing).toBe(false);
    await show('beat-won');
    sounds.result('won');
    await wait(3000);
    expect(heard()).toEqual([`move r ${sq('b8')} mine`, 'moment mate', 'moment won']); // the move is silent in Sound itself
    // A draw has no sound before its poster, so there the tune is stopped.
    g = setOut({ h8: 'k', e6: 'Q', a1: 'K' });
    await show('beat-board', (el) => sounds.game(el, () => g.board));
    landed(mine(g, 'e6', 'f7'));
    expect(fake.playing).toBe(false);
  });
});

describe('a dare', () => {
  test('sounds on the first tap, once, whatever that tap does', async () => {
    for (const does of ['blank', 'btn'] as const) {
      setUp('sounds', false);
      doc.loading = true;
      await poster('dare a', { dare: true, board: undefined });
      doc.dispatchEvent(new Event('pointerdown')); // on the loading screen
      await wait(500);
      doc.loading = false;
      expect(heard(true).filter((c) => c !== 'stopTune')).toEqual([]);
      await press(does, does === 'btn' ? () => show('beat-board', (el) => sounds.game(el, () => [])) : undefined);
      await wait(3000);
      expect(heard()).toEqual(['moment dare']);
      await press('btn', () => poster('dare a', { dare: true, board: undefined }));
      expect(heard()).toEqual(['poster n 6']);
    }
  });
  test('opened in a page where sound is on, it sounds at once', async () => {
    await poster('dare b', { dare: true, board: undefined });
    expect(heard()).toEqual(['moment dare']);
  });
  test('a real link gives a board that can be played as a tune', () => {
    const d = decodeDeal('#d=1.prppkprpqpqpppbbpqnqbrbbqnpqkprp.9.100.')!;
    expect(startBoard(newGame(d.board as string[]))).toHaveLength(64);
    expect(parse(d.board.map((p) => p ?? '.').join(''))).toHaveLength(64);
  });
});

test('a Sunday hunt: numbers, nobody, pick up, place, wake, a wrong check and all found', async () => {
  let { state: st, store: mem } = huntSample('sunday-start');
  const done = (r: HuntResult) => {
    st = r.state;
    if (r.outcome === 'opened' && st.event.kind === 'opened') sounds.opened(st.event.n);
    if (r.outcome === 'picked') sounds.picked();
    if (r.outcome === 'placed') sounds.placed();
    if (r.outcome === 'woke') sounds.woke();
    if (r.outcome === 'wrong') sounds.wrong();
    if (r.outcome === 'solved') sounds.found(st.puzzle.pieces.length);
  };
  const numbers: number[] = [];
  for (const i of [7, 16, 21, 34, 3, 10, 5, 18, 33]) { done(tapSquare(st, i, mem)); if (st.event.kind === 'opened') numbers.push(st.event.n); }
  expect(heard()).toEqual(numbers.map((n) => (n ? `moment number ${n}` : 'moment nobody')));
  done(tapTray(st, 0, mem)); done(tapSquare(st, 9, mem));
  done(tapSquare(st, 25, mem)); // the rook
  done(tapTray(st, 2, mem)); done(tapSquare(st, 13, mem));
  done(tapTray(st, 3, mem)); done(tapSquare(st, 27, mem));
  done(checkHunt(st, mem));
  done(checkHunt(st, mem)); // nothing has changed: free, and silent
  expect(heard()).toEqual(['pickup', 'place', 'woke', 'pickup', 'place', 'pickup', 'place', 'wrong'].map((m) => 'moment ' + m));
  done(tapSquare(st, 27, mem)); done(tapSquare(st, 28, mem));
  done(checkHunt(st, mem));
  sounds.streak();
  await wait(1599);
  expect(heard()).toEqual(['moment pickup', 'moment place', 'moment found 4']);
  await wait(1);
  expect(heard()).toEqual(['moment streak']);
});

describe('menus: one sound for each tap', () => {
  test('a mode, a reroll, the wall and its days, help, buttons and sheets', async () => {
    await poster();
    expect(heard()).toEqual([]); // the first poster after loading
    await press('mode', () => poster('daily 1'));
    expect(heard()).toEqual(['poster n 6']);
    await press('mode'); // already there
    await press('btn', undefined, true); // unavailable
    expect(heard()).toEqual([]);
    const t = performance.now();
    await press('btn', () => { sounds.deal(); return poster('deal b'); });
    await wait(599);
    expect(at('moment deal') - t).toBe(0);
    expect(heard()).toEqual(['moment deal', 'poster n 6']);
    await press('mode-icon', () => show('wall'));
    expect(heard()).toEqual(['moment open']);
    await press('mode-icon'); // the wall on the wall
    expect(heard()).toEqual([]);
    await press('tile', () => poster('daily 3'));
    expect(heard()).toEqual(['poster n 6']);
    await show('wall'); // the browser's Back, silent
    expect(heard()).toEqual([]);
    await poster('daily 4'); // and Back again
    expect(heard()).toEqual(['moment close']);
    await press('btn', () => sounds.open());
    sounds.close();
    expect(heard()).toEqual(['moment open', 'moment close']);
    await press('btn');
    expect(heard()).toEqual(['moment tap']);
    await press('btn', () => { sounds.deal(); return poster('deal c'); });
    await press('btn', () => show('beat-board')); // before the new poster has had its notes
    await wait(3000);
    expect(heard()).toEqual(['moment deal', 'moment tap']);
  });
  test('held Enter is one press', async () => {
    await press('btn');
    for (let i = 0; i < 5; i++) {
      doc.dispatchEvent(Object.assign(new Event('keydown'), { repeat: true }));
      await press('btn');
    }
    expect(heard()).toEqual(['moment tap']);
  });
  test('with Music each poster plays its own tune, on over the wall and help, and not on the board of a Daily', async () => {
    setUp('music');
    await poster('deal a');
    expect(heard()).toEqual(['playTune 2 0.7']);
    for (const name of ['wall', 'help']) await press('mode-icon', () => show(name));
    expect(fake.playing).toBe(true);
    heard();
    await press('mode', () => poster('deal a'));
    expect([fake.playing, heard()]).toEqual([true, []]);
    await press('mode', () => poster('daily 1'));
    expect(heard(true).filter((c) => /Tune/.test(c))).toEqual(['stopTune', 'playTune 2 0.7']);
    await press('btn', () => show('daily-board'));
    expect(fake.playing).toBe(false);
    heard();
    // After the cards of a reroll the tune waits until they are quiet.
    await press('btn', () => { sounds.deal(); return poster('deal d'); });
    await wait(1000);
    expect(heard()).toEqual(['moment deal']);
    await wait(200);
    expect(heard()).toEqual(['playTune 2 0.7']);
  });
  test('Music saved from the last visit begins on the first poster after the first tap, not on one that is left by it', async () => {
    setUp('music', false);
    await poster();
    await wait(5000);
    expect(heard()).toEqual([]);
    await press('blank');
    await wait(200);
    expect(heard()).toEqual(['playTune 2 0.7']);
    setUp('music', false);
    await poster();
    await press('btn', () => show('daily-board'));
    await wait(500);
    expect(heard()).toEqual(['moment tap']);
  });
});

describe('the buttons', () => {
  test('the speaker steps through sounds, music and off, saves it, and starts and stops the tune', async () => {
    await poster();
    expect(sounds.setting()).toBe('sounds');
    let icon = '';
    sounds.follow(() => { icon = sounds.setting(); });
    await press('mode-icon', () => { sounds.next(); });
    expect([icon, saved.get().sound, fake.playing]).toEqual(['music', 'music', true]);
    expect(heard(true)).toContain('setOn true true');
    await press('mode-icon', () => { sounds.next(); });
    expect([icon, saved.get().sound, fake.playing, fake.on]).toEqual(['off', 'off', false, false]);
    heard();
    await press('mode-icon', () => { sounds.next(); });
    expect(heard()).toEqual(['moment name']);
    expect([icon, saved.get().sound, fake.playing]).toEqual(['sounds', 'sounds', false]);
  });
  test('fast taps: each cuts off what the one before began, and the tune does not wait for the name', async () => {
    await show('beat-board', (el) => sounds.game(el, () => []));
    heard();
    for (let i = 0; i < 6; i++) await press('mode-icon', () => { sounds.next(); });
    const all = heard(true).filter((c) => /^(cut|moment|playTune|stopTune)/.test(c));
    expect(all.filter((c) => !c.startsWith('stop'))).toEqual(['cut', 'playTune Infinity 0.7', 'cut', 'cut', 'cut', 'moment name', 'cut', 'playTune Infinity 0.7', 'cut', 'cut', 'cut', 'moment name']);
  });
  test('Rerolls by keyboard, one after the other: each cuts off the cards of the one before, and only the last poster has its notes', async () => {
    await poster();
    for (const key of 'bcdefg') await press('btn', () => { sounds.deal(); return poster('deal ' + key); });
    await wait(3000);
    expect(heard(true).filter((c) => /^(cut|moment|poster)/.test(c))).toEqual([...Array(6).fill(['cut', 'moment deal']).flat(), 'poster n 6']);
  });
  test('Music chosen just after a Reroll: its tune at once, and never its notes', async () => {
    await poster();
    await press('btn', () => { sounds.deal(); return poster('deal b'); });
    await wait(200);
    await press('mode-icon', () => { sounds.next(); });
    await wait(3000);
    expect(heard()).toEqual(['moment deal', 'playTune 2 0.7']);
  });
  test('in the middle of a game: what was still to come goes on, except when it goes off', async () => {
    const g = mine(setOut({ e8: 'k', a1: 'R', h1: 'K' }), 'a1', 'a8');
    await show('beat-board', (el) => sounds.game(el, () => g.board));
    landed(g);
    await press('mode-icon', () => { sounds.next(); });
    await wait(300);
    expect(heard()).toEqual([`move r ${sq('a8')} mine`, 'playTune Infinity 0.7', 'moment check']); // Sound leaves the check out under a tune
    landed(g);
    await press('mode-icon', () => { sounds.next(); });
    await wait(300);
    expect(heard()).toEqual([`move r ${sq('a8')} mine`]);
  });
  test('a mate just heard is not cut off by the speaker, but by Off it is', async () => {
    const g = mine(setOut({ a7: 'R', b6: 'R', e1: 'K', h8: 'k', h2: 'p' }), 'b6', 'b8');
    await show('beat-board', (el) => sounds.game(el, () => g.board));
    landed(g);
    await wait(400);
    heard(true);
    await press('mode-icon', () => { sounds.next(); });
    expect(heard(true).filter((c) => /cut|Tune \d|Tune I/.test(c))).toEqual([]); // no tune either: the game is over
    await press('mode-icon', () => { sounds.next(); });
    expect(heard(true)).toContain('cut');
  });
  test('another tab changes the setting, quietly', async () => {
    await poster();
    saved.update((d) => { d.sound = 'off'; });
    win.dispatchEvent(new Event('storage'));
    expect([sounds.setting(), fake.on]).toEqual(['off', false]);
    saved.update((d) => { d.sound = 'sounds'; });
    win.dispatchEvent(new Event('storage'));
    expect(heard(true)).toContain('setOn true true');
  });
});

test('off: nothing is woken, and turning it off drops what was still to come', async () => {
  await show('beat-board', (el) => sounds.game(el, () => []));
  sounds.wrong(200);
  sounds.next(); sounds.next();
  heard();
  await wait(1000);
  expect(heard()).toEqual([]);
  setUp('off', false);
  expect(fake.on).toBe(false); // so Sound itself does nothing at all
  await poster();
  await press('blank');
  expect(fake.playing).toBe(false);
});

test('a hidden page is silent, and nothing has piled up when it is shown; the tune of a game goes on', async () => {
  const g = setOut({ e8: 'k', a1: 'R', h1: 'K' });
  landed(mine(g, 'a1', 'a8'));
  heard();
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  await wait(3000);
  sounds.select('n', 3);
  expect(heard()).toEqual([]);
  setUp('music');
  await show('beat-board', (el) => sounds.game(el, () => g.board));
  for (const hidden of [true, false]) {
    doc.hidden = hidden;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(fake.playing).toBe(!hidden);
  }
});

test('while the browser refuses sound, or takes it away, nothing is given to it; the first tap still sounds', async () => {
  setUp('sounds', false);
  fake.running = false;
  await show('beat-board');
  await press('btn');
  expect(heard()).toEqual([]);
  await wait(200); // sound starts a moment after the tap
  fake.running = true;
  await wait(20);
  expect(heard()).toEqual(['moment tap']);
  // A call comes in, and the game goes on through it.
  fake.running = false;
  for (let i = 0; i < 5; i++) {
    await press('sq', () => { sounds.select('n', 3); });
    await wait(1100);
    sounds.select('q', 4); // seen without a tap, as a reply is
  }
  fake.running = true;
  await wait(2000);
  expect(heard()).toEqual([]);
  // The call ends: the next tap brings sound back, with its own sound only.
  fake.running = false;
  await press('sq', () => { sounds.select('r', 5); });
  doc.dispatchEvent(new Event('pointerdown'));
  sounds.select('b', 6);
  await wait(50);
  fake.running = true;
  await wait(20);
  expect(heard()).toEqual(['select b 6']);
});

test('music only where the speaker button is: not on a poster with a date row, whose own sounds stay', async () => {
  setUp('music');
  await poster('deal a');
  heard();
  await press('btn', () => poster('run 3', { board: undefined }));
  expect(fake.playing).toBe(false);
  await wait(3000);
  expect(heard()).toEqual(['poster n 6']);
  await show('beat-board', (el) => sounds.game(el, () => []));
  expect(heard()).toEqual(['playTune Infinity 0.7']);
  await poster('dare z', { dare: true, board: undefined });
  await wait(3000);
  expect([fake.playing, heard()]).toEqual([false, ['moment dare']]);
});

test('a poster’s tune that has ended does not begin again after help or the wall, but does after another screen', async () => {
  setUp('music');
  await poster('deal a');
  await press('mode-icon', () => show('help'));
  fake.onEnd();
  heard();
  await press('mode', () => poster('deal a'));
  await wait(3000);
  expect(heard()).toEqual([]);
  await press('btn', () => show('daily-board'));
  await press('btn', () => poster('deal a'));
  expect(heard()).toEqual(['moment tap', 'playTune 2 0.7']);
  fake.onEnd();
  await press('mode', () => poster('daily 1'));
  await press('mode', () => poster('deal a'));
  expect(heard()).toEqual(['playTune 2 0.7', 'playTune 2 0.7']);
  // Chosen again, it plays again.
  fake.onEnd();
  for (let i = 0; i < 3; i++) await press('mode-icon', () => { sounds.next(); });
  expect(heard()).toEqual(['moment name', 'playTune 2 0.7']);
});

test('“Your posters” opens the wall as its icon does', async () => {
  await show('daily-solved');
  await press('btn', () => show('wall'));
  expect(heard()).toEqual(['moment open']);
  await press('btn', () => show('wall')); // last month
  expect(heard()).toEqual(['moment tap']);
});

test('sound that breaks does not break the game', async () => {
  fake.fail = true;
  expect(() => { sounds.select('n', 3); sounds.undo(); sounds.colours('Pink'); sounds.next(); sounds.next(); sounds.next(); }).not.toThrow();
  await poster();
  await press('btn');
});

test('won and lost colours keep the name of the set they come from', () => {
  for (const P of PALETTES) for (const Q of [lostPalette(P), wonPalette(P)]) expect(Q.name).toBe(P.name);
});
