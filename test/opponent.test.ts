import { afterEach, describe, expect, test, vi } from 'vitest';
import { parse } from '../kit/src/chess.js';
import { encodeDeal } from '../kit/src/link.js';
import { dealOfTheDay } from '../kit/src/poster.js';
import type { Cell } from '../src/game/puzzle';
import { createOpponent } from '../src/opponent/client';
import { choose, OPPONENT_VERSION } from '../src/opponent/opponent';
import type { Request, Response } from '../src/opponent/worker';

// Positions and the replies players already have. [board, from, to]; -1 means no legal move.
// If a reply changes, do not edit this list alone: raise OPPONENT_VERSION and the number in the dare link with it.
const VERSION_1: [string, number, number][] = [
  ['bnpbknpqprbbnnrp...................N............BP.BNNBNBNBPKNRP', 10, 17], // opening
  ['rbbpknbprnnnrbpp.................N..............BB.PNRQPPQPBKNQQ', 13, 48], // opening
  ['nrrrkrbqprbnrrpp......Q.........................NR.BQRBPBBBBKRBB', 15, 22], // opening
  ['bqnpkrpbnnnnbbpn...............................NPPPPQPPBPPBPKP.P', 8, 18], // opening
  ['bqbqkrbppbprbnpr...Q............................PNNQQNP.BQBPKPBP', 10, 19], // opening
  ['bnqbkrqrprbpnrqb.............................R..NNPNR.NNNRQPKPPN', 13, 45], // opening
  ['bppnkpppqpnpbppr...........................B....PPPP.BPPBPQNKQPR', 3, 18], // opening
  ['rb.pknbprnn.r.pp.................N.............b.BBPNQ.PPbP.KN.Q', 57, 50], // middle
  ['nrrrkrbqp..n.rp......Bp.....b...............B...N.R.R.BPr.BBKR.B', 14, 21], // middle
  ['bq.pkrpbnnnn..pn...b.....b.......n........P.....P..P.PP.PPBPKPNP', 33, 43], // middle
  ['bqbqkrbpp....np....p..Q...r............bN...Kb..PN.Q..P.B.BP.Pr.', 62, 61], // middle
  ['bpp.kppp.pnpbppr..........................P.N.B.PP.P.KPPBq....PR', 57, 56], // middle
  ['pn.pkpp...npp.ppp.n...........n.P..P...B........nP.PPP.nPRP.K.P.', 18, 35], // middle
  ['rqnpkrr.rnnq..b......b......n......N...............KPbq..P.P....', 11, 35], // middle
  ['.qrrkrrb.prpprnb..B...................BP........qBBPK...NRBP.PbB', 9, 18], // middle
  ['qpprkbpnppppp..p.....p.......................P....BBb.B.BBPPKPBB', 7, 13], // middle
  ['rbnbkpbq..nr..n........R....n....r............N..N.NNPNrqNPRK.R.', 55, 23], // middle
  ['p.pb.b.ppb.ppk.p.p.................P..q.P.........P...Pbb.PRKPRB', 55, 62], // middle
  ['rnpr.pp.ppnp.kpp....p..n...........P....RNP......P..P..P.P.R.KPP', 23, 38], // middle
  ['rb.pknb..nn...pp.....................r..r..P..K...P...bP.....b..', 40, 42], // late
  ['bpp.kppp..np.ppr.........p...........K.b..P....P.q.P..P......NPR', 0, 54], // late
  ['pn.pkpp...np..ppp...p.........n.PP.....B........n.nPPPPnPRPK....', 15, 31], // late
  ['rqnpkrr.rnn...b......b......n...q.........K.........Pbq..P.P....', 32, 59], // late
  ['qpprkbp.ppppp..p.....p.n.................B...PBB..B.K...B.PP.P.B', 5, 14], // late
  ['rb.bkpb...nr..n.............n....r..N.....NnN.......NP..q.PN.KRq', 63, 47], // late
  ['rnprkpp.ppnp..p.....p.....R....p...PP....NP..K...n....PP.P.....P', 4, 13], // late
  ['bpb.kprp.pp..pn.......b...n.................b...NNr...P....K.P.N', 50, 49], // late
  ['rbbpkRbprnnnr.pp.................N..............bB.PN.QPPQPBKNQQ', 11, 5], // in check
  ['nrrrkrbqprbn.rp.......p.........................N.RBR.BPBBBBKRBB', 10, 28], // in check
  ['rb.bkpbq..nr..n...nN...r....n....r........N......N.NNPN.q.PRK.R.', 23, 19], // in check
  ['p.pbkb.ppb.ppB.p.p....................q.P.........PP..Pbb.PRKPRB', 4, 13], // in check
  ['rnpr.pp.ppnp.kpp....p..n...........P....RN...R...PP.P..P.P.R.KPP', 13, 4], // in check
  ['pnppkbpbnbp.pp.pn.B...............................QPP..PqPNRKNPP', 8, 18], // in check
  ['b..pkpb..p.p.......n........pp.pP..b...................pb..K....', 55, 63], // promotes
  ['bnpbknpqpr.bn.rp.b..........nN......N...........BP.BN.BNBNBPKNRP', 28, 43], // mates
  ['rb.pknb..n....ppn........b.........K...........P....r...........', 1, 28], // mates
  ['nr.rkrb.p..n.r.......Rp.....q.p.................N.r.B.BPr.B.K..B', 28, 52], // mates
  ['bq.pkrpbnnnn..pn................b.........P.....P..PNPPbPPnPKP..', 58, 43], // mates
  ['qqqqkqqqqqqqqqqq................................QQQQQQQQQQQQKQQQ', 8, 53], // all queens
  ['.......k.....K........Q.........................................', -1, -1], // stalemate: no move
];
const PINNED: Record<number, [string, number, number][]> = { 1: VERSION_1 };
const board = (i: number) => parse(VERSION_1[i]![0]) as Cell[];

describe('"The opponent must always answer the same position with the same move"', () => {
  test('every pinned reply is unchanged', () => {
    const pinned = PINNED[OPPONENT_VERSION];
    expect(pinned, 'OPPONENT_VERSION has no pinned replies: add them beside VERSION_1').toBeDefined();
    const changed = pinned!.filter(([b, from, to]) => (choose(parse(b) as Cell[]) ?? [-1, -1]).join() !== [from, to].join());
    expect(changed, 'Replies changed. Old dares would no longer be fair: raise OPPONENT_VERSION and the number in the dare link').toEqual([]);
  });
  test('the version is the leading number of the dare link', () => {
    const link = encodeDeal({ board: dealOfTheDay(20819).board, moves: 24, paletteIndex: 0, flip: false, low: false, tiles: false, name: '' });
    expect(link.startsWith('#d=' + OPPONENT_VERSION + '.'), 'raise OPPONENT_VERSION and the link version together').toBe(true);
  });
  test('it uses neither the clock nor Math.random, and leaves the board alone', () => {
    const random = vi.spyOn(Math, 'random'), clock = [vi.spyOn(Date, 'now'), vi.spyOn(performance, 'now')];
    const b = board(10), copy = [...b];
    expect(choose(b)).toEqual(choose(copy));
    expect(b).toEqual(copy);
    for (const s of [random, ...clock]) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
});

// A stand-in worker. `mode` says how it misbehaves; `answer(n)` delivers the nth request's reply by hand.
class Fake {
  sent: Request[] = [];
  stopped = 0;
  on: Record<string, ((e: unknown) => void)[]> = {};
  constructor(private mode: 'good' | 'silent' | 'throws' = 'good') {}
  addEventListener(type: string, f: unknown) { (this.on[type] ??= []).push(f as (e: unknown) => void); }
  emit(type: string, data?: Response) { this.on[type]?.forEach((f) => f({ data })); }
  postMessage(r: Request) {
    if (this.mode === 'throws') throw new Error('cannot send');
    this.sent.push(structuredClone(r));
    if (this.mode === 'good') queueMicrotask(() => this.answer(this.sent.length - 1));
  }
  answer(n: number) { const r = this.sent[n]!; this.emit('message', { id: r.id, move: choose(r.board, r.level) }); }
  terminate() { this.stopped++; }
}
const using = (f: Fake, limit?: number) => createOpponent({ make: () => f as unknown as Worker, limit });
afterEach(() => vi.useRealTimers());

describe('"Chooses replies in a Web Worker"', () => {
  test('the worker answers with the request it was asked', async () => {
    const got: Response[] = [];
    vi.stubGlobal('postMessage', (r: Response) => got.push(r));
    let handler!: (e: { data: Request }) => void;
    vi.stubGlobal('addEventListener', (_: string, f: typeof handler) => { handler = f; });
    await import('../src/opponent/worker');
    handler({ data: { id: 7, board: board(3), level: 'beat' } });
    expect(got).toEqual([{ id: 7, move: choose(board(3)) }]);
    vi.unstubAllGlobals();
  });
  test('ask gives the move, and answers out of order go to the right request', async () => {
    const good = using(new Fake());
    expect(await good.ask(board(0))).toEqual(choose(board(0)));
    const f = new Fake('silent'), o = using(f), a = o.ask(board(1)), b = o.ask(board(2));
    f.answer(1);
    f.answer(0);
    expect(await a).toEqual(choose(board(1)));
    expect(await b).toEqual(choose(board(2)));
    f.answer(0); // a repeat is ignored
  });
  test('a cancelled request gives null, and its late answer is ignored', async () => {
    const f = new Fake('silent'), o = using(f), stop = new AbortController(), a = o.ask(board(1), { signal: stop.signal });
    stop.abort();
    expect(await a).toBeNull();
    f.answer(0);
    expect(await o.ask(board(1), { signal: stop.signal })).toBeNull();
    expect(f.sent).toHaveLength(1);
    expect(f.stopped).toBe(0);
  });
  test('close cancels everything, and asking again still works', async () => {
    const f = new Fake('silent'), o = using(f), a = o.ask(board(1));
    o.close();
    expect(await a).toBeNull();
    expect(f.stopped).toBe(1);
    expect(await o.ask(board(2))).toEqual(choose(board(2)));
  });
});

describe('the game never hangs: the page gives the identical reply when the worker cannot', () => {
  const right = () => [choose(board(4)), choose(board(5))];
  test('workers are blocked or missing', async () => {
    const o = createOpponent({ make: () => { throw new Error('blocked'); } });
    expect(await Promise.all([o.ask(board(4)), o.ask(board(5))])).toEqual(right());
    expect(await createOpponent().ask(board(4))).toEqual(right()[0]); // no Worker in Node at all
  });
  test.each(['error', 'messageerror'])('the worker fails to load or crashes (%s), with requests open', async (type) => {
    const f = new Fake('silent'), o = using(f), both = Promise.all([o.ask(board(4)), o.ask(board(5))]);
    f.emit(type);
    expect(await both).toEqual(right());
    expect(await o.ask(board(4))).toEqual(right()[0]);
    expect(f.sent).toHaveLength(2); // the broken worker is not asked again
  });
  test('the worker cannot be sent to', async () => {
    expect(await using(new Fake('throws')).ask(board(4))).toEqual(right()[0]);
  });
  test('the worker never answers', async () => {
    vi.useFakeTimers();
    const f = new Fake('silent'), a = using(f, 4000).ask(board(4)), done = vi.fn();
    void a.then(done);
    await vi.advanceTimersByTimeAsync(3999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(await a).toEqual(right()[0]);
    expect(f.stopped).toBe(1);
  });
  test('a request can still be cancelled after the page took over', async () => {
    const f = new Fake('silent'), stop = new AbortController(), a = using(f).ask(board(4), { signal: stop.signal });
    f.emit('error');
    stop.abort();
    expect(await a).toBeNull();
  });
});
