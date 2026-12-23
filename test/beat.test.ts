import { afterEach, describe, expect, test, vi } from 'vitest';
import headlines from '../kit/data/headlines.json';
import { allMoves } from '../kit/src/chess.js';
import { dealOfTheDay, PALETTES } from '../kit/src/poster.js';
import {
  beatHome, boardOf, boardRoute, boardView, brokenView, cleanName, dareMessage, dealOfDay, featured, freshDeal, inProgress,
  linkRoute, nextDeal, posterRoute, posterView, resultRoute, resultView, sampleBoard, SAMPLES, savedMatch, saveMatch, sheetView, styleOf,
  type Dare, type Deal, type Result, type ResultName, type Table,
} from '../src/game/beat';
import { FIRST_DAY } from '../src/game/daily';
import { drawLook, newGame, play, type End, type Game } from '../src/game/game';
import { createMatch, type Happened, type Match } from '../src/game/match';
import { contrast, drawColours, lostKing, lostPalette, wonPalette } from '../src/game/palettes';
import type { Cell, Move } from '../src/game/puzzle';
import type { Opponent } from '../src/opponent/client';
import { choose, OPPONENT_VERSION } from '../src/opponent/opponent';
import { initialRoute, register } from '../src/router';
import { createStore, KEY, type Store } from '../src/store';

const HERE = 'https://motleychess.github.io/index.html?screen=beat-won#x';
const DAY = FIRST_DAY + 3;
const deal = dealOfDay(DAY), SAM: Dare = { name: 'Sam', moves: 24 };
const storage = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const memory = () => createStore(null);

register('dare-open', { render: () => null as never });

// A match whose wait ends when the test says so, against the real opponent.
function table(t: Table, s: Store) {
  const seen: Happened[] = [], waits: (() => void)[] = [];
  const opponent: Opponent = { ask: async (b, { signal } = {}) => (signal?.aborted ? null : choose(b)), close: vi.fn() };
  const match = createMatch(t, { on: (w) => seen.push(w), store: s, opponent, wait: (then) => waits.push(then) });
  const pass = async () => { for (const w of waits.splice(0)) w(); await new Promise((r) => setTimeout(r)); };
  return { match, seen, pass, opponent, waits };
}
const first = (m: Match) => allMoves(m.game.board, true)[0] as Move;
const over = (moves: number, result: End['result'], piece: End['piece'] = 'q') =>
  ({ ...newGame(boardOf(deal)), moves, end: { result, piece, reason: result === 'draw' ? 'fifty' : 'mate' } }) as Game;

describe('deals', () => {
  test('"Multiply each piece’s count by its weight and take the highest", as the shared deals of 2027 do', () => {
    for (let day = FIRST_DAY; day < FIRST_DAY + 365; day++) {
      const kit = dealOfTheDay(day), d = dealOfDay(day);
      expect([d.piece, d.n, d.day]).toEqual([kit.piece, kit.n, day]);
      expect(boardOf(d)).toEqual(kit.board);
      expect(styleOf(d)).toEqual(kit.style);
    }
    expect(featured('kqqrrrpppppppppp'.slice(0, 16))).toEqual({ piece: 'p', n: 10 });
  });
  test('"The mode opens on the shared deal of the day. Reroll gives a fresh random deal, without limit"', () => {
    const s = memory();
    expect(beatHome(s, DAY)).toEqual({ name: 'beat-poster', params: { deal } });
    const one = nextDeal({ deal }, s, DAY).params as Table, two = nextDeal(one, s, DAY).params as Table;
    expect(new Set([deal, one.deal, two.deal].map((d) => d.armies)).size).toBe(3);
    expect(one.deal.day).toBeUndefined();
    expect(structuredClone(one)).toEqual(one);
  });
});

describe('the game in progress', () => {
  test('the Beat tab opens it once a move is made, and its poster says "Carry on"', () => {
    const s = memory(), other = { deal: freshDeal(7) }, { match } = table(other, s);
    expect(beatHome(s, DAY)).toEqual(posterRoute({ deal }));
    expect(posterView(other, s).main).toMatch(/^Play for \d\.\d×$/);
    match.play(...first(match));
    expect(beatHome(s, DAY)).toEqual(posterRoute(other));
    expect(posterView(other, s).main).toBe('Carry on');
    expect(posterView({ deal }, s).main).not.toBe('Carry on');
    expect(posterView({ ...other, dare: SAM }, s).main).toBe('Take the dare');
    // Reroll goes to today's deal first, then to fresh ones, and the game stays until a move in another.
    expect(nextDeal(other, s, DAY)).toEqual(posterRoute({ deal }));
    expect((nextDeal({ deal }, s, DAY).params as Table).deal.armies).not.toBe(deal.armies);
    const later = table({ deal }, s);
    expect(inProgress(other, s)).toEqual(match.game);
    later.match.play(...first(later.match));
    expect(inProgress(other, s)).toBeNull();
    expect(beatHome(s, DAY)).toEqual(posterRoute({ deal }));
    expect((nextDeal({ deal }, s, DAY).params as Table).deal.armies).not.toBe(deal.armies);
  });
  test('a dare in progress opens on its own poster, with undo off', () => {
    const s = memory(), t = { deal, dare: SAM }, { match } = table(t, s);
    match.play(...first(match));
    expect(match.undo()).toBe(false);
    expect(beatHome(s, DAY)).toEqual({ name: 'dare-open', params: t });
    expect(posterView(t, s).main).toBe('Carry on');
    expect(inProgress({ deal }, s)).toBeNull();
    expect(inProgress({ deal, dare: { ...SAM, moves: 23 } }, s)).toBeNull();
  });
  test('saved after the move, closed, and opened again: the reply still comes, and is the same', async () => {
    const b = storage(), one = table({ deal }, createStore(b));
    one.match.play(...first(one.match));
    one.match.leave();
    await one.pass();
    expect(one.seen.map((x) => x.kind)).toEqual(['move']); // nothing after the screen has gone
    expect(one.opponent.close).toHaveBeenCalled();
    const two = table({ deal }, createStore(b));
    expect(two.match.game).toEqual(one.match.game);
    await two.pass();
    expect(two.seen).toMatchObject([{ kind: 'reply', move: choose(one.match.game.board), result: null }]);
    expect(inProgress({ deal }, createStore(b))).toEqual(two.match.game);
  });
  test('damaged saved games are ignored', () => {
    const s = memory(), { match } = table({ deal, dare: SAM }, s);
    match.play(...first(match));
    const good = structuredClone(s.get().beat.game) as Record<string, any>;
    const bad: unknown[] = [undefined, 7, 'x', [], {}, { ...good, game: null }, { ...good, deal: null }, { ...good, deal: { ...good.deal, look: null } },
      { ...good, deal: { ...good.deal, day: 'x' } }, { ...good, deal: freshDeal(1) }, { ...good, dare: undefined }, { ...good, dare: null },
      { ...good, dare: { name: 5, moves: 24 } }, { ...good, dare: { name: 'Sam', moves: 100 } }, { ...good, dare: { name: 'much too long a name', moves: 4 } },
      { ...good, deal: { ...good.deal, look: { ...good.deal.look, paletteIndex: 'length' } } }, { ...good, game: { ...good.game, moves: 0, line: [] } }];
    for (const game of bad) {
      s.update((d) => { d.beat.game = game; });
      expect(savedMatch(s), JSON.stringify(game)).toBeNull();
      expect(beatHome(s, DAY).name).toBe('beat-poster');
    }
    s.update((d) => { d.beat.game = good; });
    expect(savedMatch(s)).toMatchObject({ deal, dare: SAM });
  });
  test('a game saved before there were tiles goes on, with stripes', () => {
    const s = memory(), tiled: Deal = { ...deal, look: { ...deal.look, tiles: true } }, { match } = table({ deal: tiled }, s);
    match.play(...first(match));
    expect(savedMatch(s)!.deal).toEqual(tiled);
    s.update((d) => { delete (d.beat.game as { deal: Deal }).deal.look.tiles; });
    expect(savedMatch(s)).toEqual({ game: match.game, deal: { ...deal, look: { ...deal.look, tiles: false } } });
  });
  test('a finished game is forgotten, and the best win on each deal is kept', () => {
    const s = memory();
    saveMatch(play(newGame(boardOf(deal)), ...(allMoves(boardOf(deal), true)[0] as Move)), { deal }, s);
    for (const [moves, result] of [[30, 'won'], [24, 'won'], [26, 'won'], [3, 'lost'], [5, 'draw']] as const) saveMatch(over(moves, result), { deal }, s);
    expect(s.get().beat).toEqual({ game: null, best: { [deal.armies]: 24 } });
  });
  test('the site still works when storage is blocked', () => {
    const no = () => { throw new Error('SecurityError'); }, s = createStore({ getItem: no, setItem: no });
    const { match } = table({ deal }, s);
    match.play(...first(match));
    expect(inProgress({ deal }, s)).toEqual(match.game);
  });
});

describe('playing', () => {
  afterEach(() => vi.useRealTimers());
  test('"Wait before replying, so the move is noticed": 500 ms in all', async () => {
    vi.useFakeTimers();
    const on = vi.fn(), opponent: Opponent = { ask: (b) => new Promise((r) => setTimeout(() => r(choose(b)), 300)), close() {} };
    const m = createMatch({ deal }, { on, store: memory(), opponent });
    m.play(...first(m));
    await vi.advanceTimersByTimeAsync(499);
    expect(on).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(on).toHaveBeenCalledTimes(2);
  });
  test('undo while the reply is on its way stops it; undoing does not refund the move count', async () => {
    const s = memory(), { match, seen, pass, waits } = table({ deal }, s), board = match.game.board;
    expect(match.undo()).toBe(false);
    match.play(...first(match));
    expect(match.play(...first(match))).toBe(false); // their turn
    const old = waits.splice(0);
    expect(match.undo()).toBe(true);
    match.play(...first(match)); // the same move again, while the old wait still runs
    for (const w of old) w();
    await new Promise((r) => setTimeout(r));
    expect(seen.map((x) => x.kind)).toEqual(['move', 'undo', 'move']);
    await pass();
    expect(seen.map((x) => x.kind)).toEqual(['move', 'undo', 'move', 'reply']);
    match.undo();
    expect(match.game).toMatchObject({ board, moves: 2, line: [] });
    expect(inProgress({ deal }, s)).toEqual(match.game);
  });
  test('it says when the game ends, and where to go', async () => {
    const s = memory(), { match, seen, pass } = table({ deal, dare: SAM }, s);
    for (let i = 0; i < 400 && !match.game.end; i++) {
      const all = allMoves(match.game.board, true) as Move[];
      match.play(...all[(i * 7) % all.length]!);
      await pass();
    }
    const last = seen.at(-1)!;
    expect(last.game.end).not.toBeNull();
    expect(last.result).toEqual(resultRoute(last.game, { deal, dare: SAM }));
    expect(seen.slice(0, -1).every((x) => x.result === null)).toBe(true);
    expect(savedMatch(s)).toBeNull();
  });
});

describe('dare links', () => {
  const link = (d: Deal, name: string, moves = 24) => dareMessage({ deal: d, moves, name, href: HERE });
  const hash = (url: string) => new URL(url).hash;
  const good = hash(link(deal, 'Sam').url), [, armies = '', , look = ''] = good.split('.');
  const why = (h: string) => { const r = linkRoute(h); return r?.name === 'dare-broken' ? (r.params as { why: string }).why : r?.name; };

  test('the message and the address', () => {
    const { text, url } = link(deal, '  Sam ');
    expect(text).toBe('I won this deal in 24 moves. Can you beat it?');
    expect(link(deal, '', 1).text).toBe('I won this deal in 1 move. Can you beat it?');
    expect(url).toBe('https://motleychess.github.io/' + good);
    expect(good).toBe(`#d=${OPPONENT_VERSION}.${deal.armies}.24.${look}.Sam`);
  });
  test('"a link opened on a second phone gives the same armies and colours, and the same moves get the same replies"', async () => {
    const mine = { deal: freshDeal(99) }, one = table(mine, memory());
    const r = initialRoute('', () => ({ name: 'home', params: null }), hash(link(mine.deal, 'Sam').url));
    expect(r).toEqual({ name: 'dare-open', params: { deal: mine.deal, dare: SAM } });
    const two = table(r.params as Table, memory());
    expect(styleOf((r.params as Table).deal)).toEqual(styleOf(mine.deal));
    for (let i = 0; i < 12 && !one.match.game.end; i++) {
      const all = allMoves(one.match.game.board, true) as Move[], m = all[(i * 5) % all.length]!;
      for (const side of [one, two]) { side.match.play(...m); await side.pass(); }
      expect(two.match.game.board).toEqual(one.match.game.board);
    }
    expect(two.seen.map((x) => x.move)).toEqual(one.seen.map((x) => x.move));
  });
  test('the look goes with the link: tiles too, and a link from before there were tiles has stripes', () => {
    const lookOf = (h: string) => (linkRoute(h)!.params as Table).deal.look;
    for (const flip of [false, true]) for (const low of [false, true]) for (const tiles of [false, true]) {
      const sent = { ...deal, look: { paletteIndex: 7, flip, low, tiles } }, h = hash(link(sent, 'Sam').url);
      expect(h).toContain(`.24.7${+flip + 2 * +tiles}${+low}.Sam`);
      expect(lookOf(h)).toEqual(sent.look);
      // The results of a dare keep the look, and so does the dare sent back.
      expect(resultView('dare-won', { deal: sent, moves: 21, piece: 'q', dare: SAM }).style).toMatchObject({ flip, tiles });
    }
    expect(lookOf(good.replace(look, '300'))).toEqual({ paletteIndex: 3, flip: false, low: false, tiles: false });
    expect(lookOf(good.replace(look, '311'))).toEqual({ paletteIndex: 3, flip: true, low: true, tiles: false });
  });
  test('the name is optional, 12 characters at most, and comes back as it was sent', () => {
    for (const [sent, got] of [['', ''], ['   ', ''], ['J.R.', 'J.R.'], ['Zoë 🐴', 'Zoë 🐴'], ['Maximiliana Rose', 'Maximiliana'], ['<b>Sam</b>', '<b>Sam</b>'], ['50% & #1', '50% & #1'], ['🐴'.repeat(14), '🐴'.repeat(12)]] as const) {
      expect(cleanName(sent)).toBe(got);
      expect(linkRoute(hash(link(deal, sent).url))).toMatchObject({ name: 'dare-open', params: { dare: { name: got, moves: 24 } } });
    }
    const family = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}'; // one emoji, five characters
    for (const [sent, got] of [['a\nb', 'a b'], ['a\r\n\tb\u2028c', 'a b c'], ['\u200b', ''], ['\u200b\u3164\ufe0f \u2800', ''], ['\u202eSam', '\u202eSam'], ['Sam\ud83d', 'Sam'], ['\udc34🐴\ud83d', '🐴'], ['\ud83d', ''], [family.repeat(3), family.repeat(2)]] as const) {
      expect(cleanName(sent)).toBe(got);
      expect(cleanName(got)).toBe(got);
      expect(linkRoute(hash(link(deal, sent).url))).toMatchObject({ params: { dare: { name: got } } });
    }
    // A chat app may leave the last full stop out of the address.
    expect(linkRoute(hash(link(deal, '').url).slice(0, -1))).toMatchObject({ name: 'dare-open', params: { dare: { name: '' } } });
  });
  test('"Reject anything malformed"', () => {
    const swap = (from: string, to: string) => good.replace(from, to);
    for (const h of ['#d', '#d=', '#d=1', '#d=1.', '#dare', good.slice(0, 20), good.slice(0, 40), good + '.x', good + '%E0%A4%A', swap(armies, armies.slice(1)),
      swap(armies, armies.replace('k', 'q')), swap(armies, armies.toUpperCase()), swap('.24.', '.0.'), swap('.24.', '.100.'), swap('.24.', '.2x.'),
      swap(look, '900'), swap(look, '1200'), swap(look, '040'), swap(armies, 'pppp' + 'k' + 'ppppppppppp' + 'q'.repeat(12) + 'k' + 'qqq')]) expect(why(h), h).toBe('broken');
    // A poster draws 12 of a piece at most.
    expect(why(swap(armies, 'rnbqkbnr' + 'pppppppp' + 'pppppppp' + 'ppppkbrq'))).toBe('dare-open');
    expect(why(swap(armies, 'rnbqkbnr' + 'pppppppp' + 'pppppppp' + 'ppppkpbr'))).toBe('broken');
    expect(why(swap('d=1', 'd=2'))).toBe('version');
    expect(brokenView({ why: 'version' }).note[0]).toMatch(/another version of the game/);
  });
  test('samples come first, and other hashes are ignored', () => {
    const home = () => ({ name: 'home', params: null });
    register('beat-won', { sample: () => SAMPLES['beat-won'], render: () => null as never });
    expect(initialRoute('?screen=beat-won', home, good)).toEqual({ name: 'beat-won', params: SAMPLES['beat-won'] });
    expect(initialRoute('', home, good).name).toBe('dare-open');
    for (const h of ['', '#', '#top', '#x=1']) expect(initialRoute('', home, h).name).toBe('home');
  });
});

describe('words', () => {
  const result = (g: Game, dare?: Dare) => { const r = resultRoute(g, dare ? { deal, dare } : { deal }); return { name: r.name, ...resultView(r.name, r.params) }; };
  const sample = (name: ResultName) => resultView(name, SAMPLES[name]);

  test('posters, as in the pictures', () => {
    expect(posterView(SAMPLES['beat-poster'], memory())).toEqual({ lines: ['Eight', 'pawns'], main: 'Play for 1.6×', left: '', right: '' });
    expect(posterView(SAMPLES['dare-open'], memory())).toEqual({ lines: ['Beat', '24'], main: 'Take the dare', left: 'Sam dares you', right: 'Same armies' });
    expect(posterView({ deal, dare: { name: '', moves: 5 } }, memory()).left).toBe('A friend dares you');
    expect(brokenView(SAMPLES['dare-broken'])).toMatchObject({ left: 'Beat my deal', note: ['Part of this dare is missing. Ask for it again, or play today’s deal.'], main: 'Play today’s deal', palette: { bg: '#0e1145', ink: '#ffffff', btn: '#2f3ce0', on: '#ffffff' } });
    expect(sheetView(24).note).toBe('They get the same armies, the same side and 24 moves to beat.');
  });
  test('the board, as in the pictures', () => {
    const t = SAMPLES['beat-board'], { game, selected } = sampleBoard('beat-board');
    expect(boardView(game, selected, t)).toEqual({ screen: 'beat-board', lines: ['Bishop', 'to move'], note: ['41 to 65', 'Move 1'], art: { piece: 'b', fill: '#ffc53d' } });
    expect(boardView(game, null, t)).toMatchObject({ lines: ['Your', 'move'], art: { piece: 'p' } });
    expect(boardView(play(game, 48, 41), null, { ...t, dare: SAM })).toMatchObject({ lines: ['Their', 'turn'], note: ['41 to 65', 'Move 1. Beat 24.'], art: { piece: 'b' } });
    const check = sampleBoard('beat-check').game;
    expect(check.board.map((p: Cell) => p ?? '.').join('')).toBe('pnrbkn.b' + 'prr.b...' + '.'.repeat(32) + '.PPPNK.r' + 'PBQP.PRP');
    expect(boardView(check, null, t)).toEqual({ screen: 'beat-check', lines: ['Check', 'on you'], note: ['27 to 37', 'Move 5'], art: { piece: 'r', fill: '#0e1145' } });
  });
  test('results, as in the pictures', () => {
    const row = { left: 'Beat my deal', right: '1.6× deal' };
    expect(sample('beat-won')).toMatchObject({ ...row, lines: ['Won in', '24'], art: { piece: 'q', fill: '#ffc53d', king: '#0e1145' }, note: ['Think someone can do it faster? Send them the same armies.'], main: { text: 'Dare a friend' }, second: { text: 'New deal' } });
    expect(sample('beat-lost')).toMatchObject({ ...row, lines: ['Lost to', 'a rook'], art: { piece: 'r', fill: '#2f3ce0', king: '#ffffff' }, note: ['You lasted 31 moves. Same armies, another try?'], main: { text: 'New deal' }, second: { text: 'Same deal' } });
    expect(sample('beat-draw')).toMatchObject({ ...row, lines: ['Nobody', 'wins'], art: null, note: ['A draw after 40 moves. Only wins can be sent as a dare.'], main: { text: 'New deal' }, second: { text: 'Same deal' } });
    expect(sample('dare-won')).toMatchObject({ left: 'Sam’s dare', right: 'Dare won', lines: ['Beat by', 'three'], note: ['You took 21 moves.', 'Sam took 24.'], main: { text: 'Send it back' }, second: { text: 'New deal' } });
    expect(sample('dare-even')).toMatchObject({ left: 'Sam’s dare', right: 'A tie', lines: ['Dead', 'even'], note: ['You both took 24 moves.'], main: { text: 'Try again' }, second: { text: 'New deal' } });
    expect(sample('dare-lost')).toMatchObject({ left: 'Sam’s dare', right: 'Dare lost', lines: ['Missed', 'by two'], note: ['You took 26 moves.', 'Sam took 24.'], main: { text: 'Try again' }, second: { text: 'New deal' } });
  });
  test('a dare lost or drawn on the board keeps the dare, and trying again is the main button', () => {
    for (const [end, name] of [['lost', 'beat-lost'], ['draw', 'beat-draw']] as const) {
      expect(result(over(1, end), { name: 'James', moves: 9 })).toMatchObject({ name, left: 'James’s dare', main: { text: 'Try again', does: 'again' }, second: { text: 'New deal', does: 'next' } });
      expect(resultRoute(over(1, end), { deal, dare: SAM }).params.dare).toEqual(SAM);
    }
    expect(result(over(1, 'lost')).note).toEqual(['You lasted 1 move. Same armies, another try?']);
  });
  test('a win above 99 reads "Got there" and cannot be sent', () => {
    expect(result(over(99, 'won'))).toMatchObject({ lines: ['Won in', '99'], main: { does: 'send' } });
    expect(result(over(104, 'won'))).toMatchObject({ name: 'beat-won', lines: ['Got', 'there'], note: ['You won in 104 moves. Dares stop at 99.'], main: { does: 'next' }, second: { does: 'again' } });
    expect(result(over(104, 'won'), { name: '', moves: 5 })).toMatchObject({ name: 'dare-lost', lines: ['Got', 'there'], left: 'A friend’s dare', note: ['You took 104 moves.', 'Your friend took 5.'] });
  });
  test('a gap is in words up to fifteen, then in digits', () => {
    const line = (moves: number, target: number) => result(over(moves, 'won'), { name: '', moves: target }).lines.join(' ');
    expect([line(5, 20), line(5, 21), line(20, 5), line(21, 5)]).toEqual(['Beat by fifteen', 'Beat by 16', 'Missed by fifteen', 'Missed by 16']);
  });
  test('every result headline has been measured', () => {
    const keys = new Set(Object.keys(headlines));
    for (let moves = 1; moves <= 120; moves++) {
      for (const dare of [undefined, { name: '', moves: 1 }, SAM, { name: '', moves: 99 }]) expect(keys).toContain(result(over(moves, 'won'), dare).lines.join('|'));
    }
    for (const piece of ['p', 'n', 'b', 'r', 'q', 'k'] as const) expect(keys).toContain(result(over(9, 'lost', piece)).lines.join('|'));
  });
  test('opening or playing a sample never touches saved progress', () => {
    const s = memory(), t = SAMPLES['beat-poster'], { match } = table(t, s);
    match.play(48, 41);
    expect(s.get()).toEqual(memory().get());
    expect(posterView(t, s).main).toBe('Carry on');
    expect(boardRoute(t).params).toEqual(t);
  });
});

describe('colours of results', () => {
  test('text reads at 4.5:1 or better in every set, and the three pieces can be told apart', () => {
    for (const P of PALETTES) for (const [kind, D] of [['lost', lostPalette(P)], ['won', wonPalette(P)]] as const) {
      expect(contrast(D.ink, D.bg), `${P.name} ${kind} text`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(D.on, D.btn), `${P.name} ${kind} button`).toBeGreaterThanOrEqual(4.5);
      expect(D.inks, `${P.name} ${kind}`).toHaveLength(3);
    }
  });
  test('the number of moves alone picks the picture of a draw', () => {
    expect([40, 41, 42, 43].map(drawLook)).toEqual([1, 2, 0, 1]);
    for (let moves = 1; moves < 200; moves++) expect(drawLook(moves)).toBe(drawLook(moves + 3));
  });
  test('the two kings of a draw can be told apart, in the loss colours too', () => {
    for (const P of PALETTES) {
      expect(contrast(...drawColours(P)), P.name).toBeGreaterThan(2.5);
      const [yours, theirs] = drawColours(P, true);
      for (const c of [theirs, lostPalette(P).bg]) expect(contrast(yours, c), P.name).toBeGreaterThan(1.9);
    }
  });
  test('the fallen king of a lost game stands out from the piece that won and from the background', () => {
    expect(PALETTES.map(lostKing)).toEqual(['#ffffff', '#e2431f', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#b3123a', '#ff5a36', '#e2231a']);
    PALETTES.forEach((P, paletteIndex) => {
      const { style, art } = resultView('beat-lost', { ...SAMPLES['beat-lost'], deal: { ...SAMPLES['beat-lost'].deal, look: { paletteIndex, flip: false, low: false } } });
      expect(art!.king, P.name).toBe(lostKing(P));
      for (const c of [style.palette.bg, art!.fill]) expect(contrast(art!.king, c), P.name).toBeGreaterThan(1.9);
    });
  });
  test('a won dare never has the background of a lost one', () => {
    for (const P of PALETTES) expect(wonPalette(P).bg, P.name).not.toBe(lostPalette(P).bg);
    expect(wonPalette(PALETTES[1]!)).toMatchObject({ bg: '#ffffff', ink: '#0e1145' });
    expect(wonPalette(PALETTES[8]!)).toMatchObject({ bg: '#f7b500', ink: '#141414' });
  });
  test('Cobalt, as in the pictures', () => {
    expect(lostPalette(PALETTES[0]!)).toMatchObject({ bg: '#0e1145', ink: '#ffffff', inks: ['#2f3ce0', '#ffffff', '#ffc53d'], btn: '#2f3ce0', on: '#ffffff' });
    expect(wonPalette(PALETTES[0]!)).toMatchObject({ bg: '#ffc53d', ink: '#0e1145', inks: ['#2f3ce0', '#0e1145', '#ffffff'], btn: '#0e1145', on: '#ffc53d' });
    expect(lostPalette(PALETTES[5]!)).toMatchObject({ bg: '#111114', inks: ['#ff5a36', '#ffffff', '#ffc53d'] }); // "In Black, use the front piece colour"
  });
});
