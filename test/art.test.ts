import { expect, test } from 'vitest';
import { PALETTES, SHAPES } from '../kit/src/poster.js';
import { FIRST_DAY, isSunday, puzzleOf, styleOfDay, type Piece, type Style } from '../src/game/daily';
import { posterPieces, type Shape } from '../src/ui/art';

const KINDS = [...'pnbrq'] as Piece[];
const style = (over: Partial<Style> = {}): Style => ({ palette: PALETTES[0]!, flip: false, low: false, ...over });
const isTile = (a: Shape) => /^M-?[\d.]+ [\d.]+H/.test(a.d) && a.tf.endsWith('translate(0 0)');
const turned = (a: Shape) => a.tf.includes('rotate(180)');

test('"Never draw more or fewer pieces than the headline says"', () => {
  for (const piece of KINDS) for (let n = 1; n <= 15; n++) for (const tiles of [false, true]) for (const flip of [false, true]) for (const low of [false, true]) {
    const { pieces } = posterPieces(piece, n, style({ tiles, flip, low })), what = `${n}${piece} ${tiles}`;
    expect(pieces.map((p) => p.nth).sort((a, b) => a - b), what).toEqual(Array.from({ length: n }, (_, i) => i));
    const tiled = tiles || piece === 'r';
    expect(pieces.filter((p) => isTile(p.shapes[0]!)).length, what).toBe(tiled ? n : 0);
    if (tiled) expect(pieces.every((p) => p.shapes.length === 2 && !isTile(p.shapes[1]!)), what).toBe(true);
  }
});
test('on tiles every piece keeps the kit’s silhouette, and only an upright foot reaches further down', () => {
  for (const piece of KINDS) for (let n = 1; n <= 15; n++) for (const { shapes } of posterPieces(piece, n, style({ tiles: true })).pieces) {
    const a = shapes[1]!;
    if (turned(a)) expect(a.d).toBe(SHAPES[piece]); else expect(a.d).not.toBe(SHAPES[piece]);
    expect(a.rule).toBe(piece === 'b' ? 'evenodd' : 'nonzero');
  }
});
test('a turned foot takes the place of the edge of its tile, so no colour shows between two feet', () => {
  for (const piece of KINDS) for (let n = 2; n <= 15; n++) for (const { shapes: [tile, a] } of posterPieces(piece, n, style({ tiles: true })).pieces) {
    const gap = /^M\S+ \S+H(\S+)l5 4H(\S+)l5 -4H/.exec(tile!.d);
    expect(!!gap).toBe(turned(a!));
    if (!gap) continue;
    const [, x, scale] = /translate\((\S+) \S+\) rotate\(180\) scale\((\S+)\)$/.exec(a!.tf)!.map(Number) as [number, number, number];
    const foot = { p: [34, 166], b: [34, 166], q: [32, 168], r: [30, 170], n: [44, 178] }[piece]!;
    expect(Number(gap[1])).toBeCloseTo(x - foot[1]! * scale, 1);
    expect(Number(gap[2]) + 5).toBeCloseTo(x - foot[0]! * scale, 1);
  }
});
test('the same day has the same look, the one the day rule gives its piece (the rule itself: day-rule.test.ts)', () => {
  for (let day = FIRST_DAY; day < FIRST_DAY + 365; day++) {
    if (isSunday(day)) continue;
    const a = puzzleOf(day), b = puzzleOf(day);
    if (a.kind !== 'daily' || b.kind !== 'daily') throw new Error('expected a daily');
    expect(a.style).toEqual(b.style);
    expect(a.style).toEqual(styleOfDay(day, a.piece));
  }
});

// Step 10: Parade, Sixteen, Bands and Board, drawn through the kit's compose.
const NEW_LOOKS = ['parade', 'sixteen', 'bands', 'board'] as const;
const isBlock = (a: Shape) => !/scale\([\d.]+\)$/.test(a.tf); // a silhouette is always scaled last
test('the new looks show the count: n pieces in colour, or n bands with one piece cut out of them', () => {
  for (const look of NEW_LOOKS) for (const P of PALETTES) for (const piece of KINDS) for (let n = 1; n <= 15; n++) {
    const s = style({ palette: P, look, flip: n % 2 === 0, low: n % 3 === 0 }), { pieces } = posterPieces(piece, n, s), what = `${look} ${P.name} ${n}${piece}`;
    const shapes = pieces.flatMap((p) => p.shapes), silhouettes = shapes.filter((a) => !isBlock(a));
    expect(shapes.every((a) => a.dark), `${what}: each says what it becomes on a dark day`).toBe(true);
    if (look === 'bands') {
      expect(shapes.filter(isBlock).length, what).toBe(n);
      expect(silhouettes.map((a) => a.fill), what).toEqual([P.bg]);
    } else if (look === 'sixteen') {
      expect(silhouettes.length, what).toBe(16);
      expect(silhouettes.filter((a) => a.fill !== P.tone).length, what).toBe(n);
      expect(silhouettes.filter((a) => a.dark === '2').length, `${what}: the quiet places stay quiet`).toBe(16 - n);
      // On a dark day every held place is the lighter stripe grey (#45454e), about 1.9:1 from the empty ones
      // (#18181c); the front grey (#2b2b32) would be only 1.26:1 from them.
      expect(silhouettes.filter((a) => a.fill !== P.tone).every((a) => a.dark === '1'), `${what}: held places all light grey`).toBe(true);
    } else expect(silhouettes.length, what).toBe(n);
    // Every silhouette is the kit's, at most reaching a little further down: never redrawn or stretched.
    for (const a of silhouettes) expect(a.d.slice(0, 12), what).toBe(SHAPES[piece].slice(0, 12));
  }
});
test('on Board each piece stands on its own square, and squares and bands reach under the next, so no line shows', () => {
  for (const piece of KINDS) for (let n = 1; n <= 15; n++) {
    for (const p of posterPieces(piece, n, style({ look: 'board' })).pieces) {
      expect(isBlock(p.shapes[0]!)).toBe(true);
      expect(p.shapes.length).toBeLessThanOrEqual(2);
      expect(p.shapes[0]!.bare, 'it can slide in as tiles do').toBeTruthy();
    }
    for (const look of ['board', 'bands'] as const) {
      const blocks = posterPieces(piece, n, style({ look })).pieces.flatMap((p) => p.shapes).filter(isBlock);
      expect(blocks.every((a) => /l4 4|l-4 4/.test(a.d)), `${look} ${n}${piece}`).toBe(true); // tile() in art.ts
    }
  }
});
