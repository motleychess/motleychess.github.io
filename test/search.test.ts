import { describe, expect, test, vi } from 'vitest';
import { allMoves, apply, ending, inCheck, mateInTwo, matesNow, parse, reply } from '../kit/src/chess.js';
import { rng } from '../kit/src/poster.js';
import puzzles from '../kit/data/puzzles.json';
import type { Cell, Move } from '../src/game/puzzle';
import { createOpponent } from '../src/opponent/client';
import { choose } from '../src/opponent/opponent';
import { legalMoves } from '../src/opponent/search';

const read = (s: string) => parse(s) as Cell[];
const run = (b: Cell[]) => choose(b, 'run');
const play = (b: Cell[], m: Move) => apply(b, m[0], m[1]) as Cell[];
const moves = (b: Cell[], white: boolean) => allMoves(b, white) as Move[];
// The same position from the other side: ranks turned over, colours swapped.
const turn = (m: Move): Move => [m[0] ^ 56, m[1] ^ 56];
const flip = (b: Cell[]) => b.map((_, i) => { const p = b[i ^ 56]; return p ? (p === p.toUpperCase() ? p.toLowerCase() : p.toUpperCase()) : null; }) as Cell[];
const sorted = (ms: Move[]) => ms.map((m) => m.join('-')).sort().join(' ');

// Positions from simulated games between random armies, the opponent to move, with every first move that forces mate in two.
// The kit's mateInTwo worked the answers out on the flipped board. None has a mate in one.
const MATES_IN_TWO: [string, string][] = [
  ['..k.....p.....p..p..........p....K....bB....r.................r.', '62-57'],
  ['b.......pp...k..nb..........b.........b.PK.Pb.......r..b........', '52-49'],
  ['k.....n...............p...........r................q....rP...PK.', '56-57 34-38 34-58'],
  ['p...krr....rp.pn.P................P.P.P.....P..........rPN.PKP..', '11-59 5-61'],
  ['rpqr.n...ppbn.k.p....n........................q.PK..Pq..RRBB....', '53-35'],
  ['nr...pp..pn.........k.p........r..P..q.....bN.........KPN.P.NPPR', '43-36'],
  ['nrp.k.pq...ppn........n..........p..........P...bq....Nr...PKRRB', '7-39 7-42'],
  ['prb.kpR.....prp.................NN........r.....q..RK.P.N.PP.NbB', '48-20'],
  ['p.pr..bnpn..bkp......................q.....B......NN....PPQRKB..', '12-39'],
  ['brbpk.bnpp..p.............p..r..P.RP.....K..Q....P......BP...q..', '61-34'],
  ['.rqbr.rb.pb...bp.....k...p.n...P.P...PP.....P.....r...P.....K.P.', '2-38'],
  ['.Qpbkrq....pp....p..........n...P...........P.....rB.P.bP.BRKP..', '28-45'],
  ['pqqrkB.p..pb..........n..............P..r.....P.q...PK.....P.BPq', '63-45'],
  ['bpr.kpq.r.p......p..b...........................P..P.qPPRPBK.N..', '20-41'],
  ['.prn.b....p..ppnRn.......N..pq...k...............PP.R.N..N..KB.q', '63-61'],
  ['.....pp........p...p......k..K.p....P............PP.....PP....q.', '62-38'],
  ['....kb.p....r........p.p.....qp..KNp............PN.PPN..R.N..NB.', '12-9'],
  ['..p.krqpnnn....n.b.....................b........R..PNPP..nBPKP.N', '39-53 17-53'],
  ['pR.nkb.nn..p........q.............p.....q.N.....N.P..K..PPP..N.q', '40-26'],
  ['RBRpkpp..p..b........q.b...q..............P......B...PPPPP.PK.P.', '27-51'],
  ['..bp.k..pp..b..p......................p...PP....P.P....qRN.P.K..', '38-46 12-39'],
  ['.q...qpp...k.....p..p....b............Bb..P...N.R.P..P.PPqb.K.QP', '58-51 58-49'],
  ['q..pk.pp...b..n..n..n............K..N.........P..R..Q.R.rNPP.PNP', '0-24'],
  ['.pppk.b......r.............pp.b.b......P........PP..K.P.RR.P.PPP', '32-25'],
  ['...bk..pR..p.p.....B...........p.N...............NPPP...NP.PKN.q', '3-39'],
  ['.b.......p.n...p...p..k..p..........NP..PK..........N.P.q..P.q..', '61-59'],
  ['.r.n.pp.....pp.n...nk.r.....n..........bq.......P.K.PP.PP..P.N..', '1-2'],
  ['rp.r....p.n.p.............k.........P.b.....P.N.Nq.P.P.PR...K.R.', '49-56'],
  ['.............k.......p..n...........r....p.................K....', '24-34'],
  ['...r.p.p.....n.......k..p...p..........rK.......................', '3-1'],
  ['qprpk.b.p.pp.........Bb..N..........N......K.b....N..B.PNNb..P..', '0-27 0-36'],
  ['p.N.k..p.np.........N........R.b..........q.P......N..P..PrPK...', '42-44'],
  ['pQb..qppn...k..B...p........b..........q.B.......N.R.P....RB.K..', '39-63'],
  ['..Rp.kp.p.np.n.p..b..........R...KPP........r...P.....rPR..P....', '54-49 10-16'],
  ['n...kBrbpp.n.....b.....N........................N..PP.....RPKNrB', '62-61'],
  ['r...k.r.p.qpr..r.......b...................P.....KP.P....R.B.P..', '0-1'],
  ['.nn..k.n.p..p.......K..b.n.............P...b....P..P.P...NP..PB.', '25-10'],
  ['..Q................k.B..r........................P.PPP.R....K..P', '24-56'],
  ['rk.....np..ppp..p...................P..........PK......P...q..b.', '59-50'],
  ['pp.nkrn.r.................r......r...........P..q..PKPPN.....P.r', '48-20 26-28 8-12'],
  ['R..pk.rr...npbpn....b......N......................PRPRQQ.rP..KP.', '57-58'],
  ['brbrk.pn...p........n....p..K....P.....P.....P.....RB...rb.P..NP', '7-22 7-13'],
  ['.b.nkn.b..p...rn..N..........b.............R.q...RK.P..qBP......', '45-43'],
  ['.rkB..p..ppn..................R...q.............P...BP...bN.KP.Q', '34-42'],
  ['.r...r...pp.r....n.....n.........k.....P..........P...P..P.K....', '5-61'],
  ['np.k.n........p..........PPp...r....b............P.K..........r.', '27-35'],
  ['..........ppk..p....p...........q..p.np....P.................K..', '32-48 32-50'],
  ['p.....nn....pp....................k...........P.......r.K.......', '34-41'],
];

// Replies of the 'run' level. Unlike 'beat' in opponent.test.ts, CHANGING THESE IS ALLOWED: no dare link depends on The Run.
// The list only makes sure that a change is noticed. After a change made on purpose, write the new replies here.
const PINNED: [string, number, number][] = [
  ['bnpbknpqprbbnnrp...................N............BP.BNNBNBNBPKNRP', 10, 55],
  ['nrrrkrbqprbnrrpp......Q.........................NR.BQRBPBBBBKRBB', 9, 49],
  ['bqbqkrbppbprbnpr...Q............................PNNQQNP.BQBPKPBP', 13, 19],
  ['bppnkpppqpnpbppr...........................B....PPPP.BPPBPQNKQPR', 9, 17],
  ['nrrrkrbqp..n.rp......Bp.....b...............B...N.R.R.BPr.BBKR.B', 2, 50],
  ['bqbqkrbpp....np....p..Q...r............bN...Kb..PN.Q..P.B.BP.Pr.', 3, 12],
  ['pn.pkpp...npp.ppp.n...........n.P..P...B........nP.PPP.nPRP.K.P.', 30, 45],
  ['.qrrkrrb.prpprnb..B...................BP........qBBPK...NRBP.PbB', 13, 53],
  ['rbnbkpbq..nr..n........R....n....r............N..N.NNPNrqNPRK.R.', 7, 23],
  ['rnpr.pp.ppnp.kpp....p..n...........P....RNP......P..P..P.P.R.KPP', 23, 29],
  ['bpp.kppp..np.ppr.........p...........K.b..P....P.q.P..P......NPR', 0, 54],
  ['rqnpkrr.rnn...b......b......n...q.........K.........Pbq..P.P....', 9, 19],
  ['rb.bkpb...nr..n.............n....r..N.....NnN.......NP..q.PN.KRq', 63, 47],
  ['bpb.kprp.pp..pn.......b...n.................b...NNr...P....K.P.N', 2, 38],
  ['nrrrkrbqprbn.rp.......p.........................N.RBR.BPBBBBKRBB', 10, 28],
  ['p.pbkb.ppb.ppB.p.p....................q.P.........PP..Pbb.PRKPRB', 4, 13],
  ['pnppkbpbnbp.pp.pn.B...............................QPP..PqPNRKNPP', 1, 18],
  ['bnpbknpqpr.bn.rp.b..........nN......N...........BP.BN.BNBNBPKNRP', 28, 43],
  ['rb.pknb..n....ppn........b.........K...........P....r...........', 1, 28],
  ['nr.rkrb.p..n.r.......Rp.....q.p.................N.r.B.BPr.B.K..B', 28, 52],
  ['bq.pkrpbnnnn..pn................b.........P.....P..PNPPbPPnPKP..', 58, 43],
  ['qqqqkqqqqqqqqqqq................................QQQQQQQQQQQQKQQQ', 8, 48],
  ['.......k.....K........Q.........................................', -1, -1],
];

// After the opponent's first move, how many of the player's replies are not answered with mate.
function escapes(b: Cell[], first: Move) {
  const after = play(b, first), replies = moves(after, true);
  expect(replies.length).toBeGreaterThan(0);
  return replies.filter((r) => {
    const n = play(after, r), m = run(n);
    return !m || ending(play(n, m), true) !== 'mate';
  });
}

describe('"finds every mate in two in the daily puzzles, played from its side"', () => {
  const boards = puzzles.puzzles.map((p) => flip(read(p.board)));
  test('it answers all 365 puzzles with their only winning move', () => {
    expect(boards).toHaveLength(365);
    const wrong = puzzles.puzzles.filter((p, i) => run(boards[i]!)?.join() !== turn([p.from, p.to]).join());
    expect(wrong).toEqual([]);
  });
  test('then it mates, whatever the reply', () => {
    const missed = puzzles.puzzles.flatMap((p, i) => escapes(boards[i]!, turn([p.from, p.to])));
    expect(missed).toEqual([]);
  }, 60_000);
});

describe('"the opponent never misses a mate in two"', () => {
  test('in positions from other games it plays one of the winning moves, then mates', () => {
    const missed = MATES_IN_TWO.filter(([s, wins]) => {
      const b = read(s), m = run(b)!;
      return !wins.split(' ').includes(m.join('-')) || escapes(b, m).length > 0;
    });
    expect(missed).toEqual([]);
  }, 60_000);
  test('the list of winning moves is the kit\'s own', () => {
    const small = [...MATES_IN_TWO].sort((a, b) => a[0].replace(/\./g, '').length - b[0].replace(/\./g, '').length).slice(0, 5);
    for (const [s, wins] of small) {
      const b = flip(read(s));
      expect(matesNow(b)).toEqual([]);
      expect(sorted((mateInTwo(b) as Move[]).map(turn))).toBe(wins.split(' ').sort().join(' '));
    }
  }, 60_000);
});

describe('"The Run needs a search at least three moves deep"', () => {
  test('it leaves a free queen alone when taking it allows mate', () => {
    const b = read('......k...n..ppp...........Q............................R.....K.');
    expect(matesNow(play(b, reply(b) as Move))).not.toEqual([]); // 'beat' takes it
    expect(matesNow(play(b, run(b)!))).toEqual([]);
  });
  test('ahead, it does not give a stalemate away', () => {
    for (const s of ['K.........N..q...r......k.......................................', '..............................N.....k...........r..q...........K']) {
      const b = read(s);
      expect(ending(play(b, reply(b) as Move), true)).toBe('draw'); // 'beat' does
      expect(ending(play(b, run(b)!), true)).not.toBe('draw');
    }
  });
  test.each(['q', 'rr'])('it mates a bare king (%s)', (army) => {
    let b = read(army.padEnd(4, '.') + 'k' + '.'.repeat(30) + 'K' + '.'.repeat(28));
    let left = 50;
    for (; left && !ending(b, true); left--) {
      b = play(b, turn(run(flip(b))!)); // the king defends itself as well as it can
      const m = run(b);
      if (m) b = play(b, m);
    }
    expect(ending(b, true)).toBe('mate');
  });
});

describe('"Pieces move as in ordinary chess": the fast move generator is the kit\'s', () => {
  test('both give the same moves for both sides, all through games between random armies', () => {
    const r = rng(7), pick = (s: string) => s[Math.floor(r() * s.length)]!;
    const seen = { positions: 0, promotions: 0, backPawns: 0, checks: 0, pins: 0 };
    for (let game = 0; game < 40; game++) {
      const bag = ['ppppnnbbrrq', 'pppppn', 'nbrq', 'qrb'][game % 4]!;
      const row = () => Array.from({ length: 16 }, () => pick(bag));
      const them = row(), you = row();
      them[4] = 'k';
      you[12] = 'k';
      let b = [...them, ...Array(32).fill(null), ...you.map((p) => p.toUpperCase())] as Cell[];
      for (let k = 0, white = true; k < 90; k++, white = !white) {
        const kit = moves(b, white);
        for (const side of [white, !white]) {
          const theirs = side === white ? kit : moves(b, side);
          expect(sorted(legalMoves(b, side)), b.map((p) => p ?? '.').join('')).toBe(sorted(theirs));
          seen.positions++;
          const pawn = side ? 'P' : 'p';
          if (theirs.some(([f, t]) => b[f] === pawn && (t < 8 || t > 55))) seen.promotions++;
          if (theirs.some(([f]) => b[f] === pawn && (side ? f > 55 : f < 8))) seen.backPawns++;
          if (inCheck(b, side)) seen.checks++;
          // A piece whose removal opens its own king to attack is pinned.
          else if (b.some((p, i) => p && p.toLowerCase() !== 'k' && (p === p.toUpperCase()) === side && inCheck(b.map((q, j) => (j === i ? null : q)), side))) seen.pins++;
        }
        if (!kit.length) break;
        b = play(b, kit[Math.floor(r() * kit.length)]!);
      }
    }
    for (const [what, n] of Object.entries(seen)) expect(n, what).toBeGreaterThan(20);
  }, 60_000);
});

describe('"so every phone gives the same reply"', () => {
  test('every pinned reply is unchanged, in any order and more than once', () => {
    const wrong = (list: typeof PINNED) => list.filter(([s, from, to]) => (run(read(s)) ?? [-1, -1]).join() !== [from, to].join());
    expect(wrong(PINNED)).toEqual([]);
    expect(wrong([...PINNED].reverse())).toEqual([]);
  });
  test('it uses neither the clock nor Math.random, and leaves the board alone', () => {
    const spies = [vi.spyOn(Math, 'random'), vi.spyOn(Date, 'now'), vi.spyOn(performance, 'now')];
    const b = read(PINNED[5]![0]), copy = [...b];
    run(b);
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
    expect(b).toEqual(copy);
  });
  test('without a legal move the reply is null', () => {
    expect(run(read('.......k.....K........Q.........................................'))).toBeNull(); // stalemate
    expect(run(read('.......k......Q......K..........................................'))).toBeNull(); // mate
  });
});

test('"so the page never freezes": the page waits longer for The Run than for a one-move reply', async () => {
  vi.useFakeTimers();
  const silent = { postMessage() {}, addEventListener() {}, terminate: vi.fn() }, b = read(PINNED[5]![0]);
  const o = createOpponent({ make: () => silent as unknown as Worker }), move = o.ask(b, { level: 'run' });
  await vi.advanceTimersByTimeAsync(19_999);
  expect(silent.terminate).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(2);
  expect(silent.terminate).toHaveBeenCalled();
  expect(await move).toEqual(run(b));

  const quick = { ...silent, terminate: vi.fn() };
  void createOpponent({ make: () => quick as unknown as Worker }).ask(b);
  await vi.advanceTimersByTimeAsync(4001);
  expect(quick.terminate).toHaveBeenCalled();
  vi.useRealTimers();
});
