import { expect, test } from 'vitest';
import { PALETTES, SHAPES, styleOfTheDay } from '../kit/src/poster.js';
import { FIRST_DAY, isSunday, puzzleOf, type Piece, type Style } from '../src/game/daily';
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
test('the same day has the same look, and about one in three has tiles', () => {
  let tiled = 0, all = 0;
  for (let day = FIRST_DAY; day < FIRST_DAY + 365; day++) {
    if (isSunday(day)) continue;
    const a = puzzleOf(day), b = puzzleOf(day);
    if (a.kind !== 'daily' || b.kind !== 'daily') throw new Error('expected a daily');
    expect(a.style).toEqual(b.style);
    expect(a.style).toEqual(styleOfTheDay(day));
    all++;
    if (a.style.tiles) tiled++;
  }
  expect(tiled / all).toBeGreaterThan(0.25);
  expect(tiled / all).toBeLessThan(0.42);
});
