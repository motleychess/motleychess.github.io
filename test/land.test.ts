import { expect, test } from 'vitest';
import { between, centre, poseOf, quarters } from '../src/land';

const at = (a: number, b: number, c: number, d: number, e: number, f: number) => poseOf({ a, b, c, d, e, f });
test('reads a place back from a matrix, mirrored or turned', () => {
  expect(at(2, 0, 0, 2, 10, 20)).toMatchObject({ x: 10, y: 20, s: 2, r: 0, m: 1 });
  expect(at(-2, 0, 0, 2, 10, 20)).toMatchObject({ s: 2, m: -1 });
  expect(Math.abs(at(-2, 0, 0, 2, 10, 20).r)).toBeCloseTo(0);
  expect(at(0, 1, -1, 0, 0, 0).r).toBeCloseTo(90);
});
test('starts and ends exactly in place, even when it has to turn round', () => {
  const from = at(-2, 0, 0, 2, 300, 40), to = at(0.2, 0, 0, 0.2, 50, 400), n = (s: string) => s.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
  expect(n(between(from, to, 0)).slice(0, 2)).toEqual([300, 40]);
  const end = n(between(from, to, 1));
  expect(end[0]).toBeCloseTo(50); expect(end[1]).toBeCloseTo(400); expect(end[3]).toBeCloseTo(0.2);
});
test('nine tiles cut into 36 squares', () => {
  const q = quarters(Array.from({ length: 9 }, (_, i) => ({ x: (i % 3) * 130, y: Math.floor(i / 3) * 124, w: 130, h: 124, fill: String(i) })));
  expect(q).toHaveLength(36);
  expect(q[35]).toEqual({ x: 325, y: 310, w: 65, h: 62, fill: '8' });
});
test('turns and is mirrored about the middle of what is drawn, which goes straight', () => {
  const n = (s: string) => s.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
  const c = { x: 103, y: 101 }; // a knight is not in the middle of its box
  const from = at(-2, 0, 0, 2, 300, 40), to = at(0.2, 0, 0, 0.2, 50, 400), A = centre(from, c), B = centre(to, c);
  for (const t of [0, 0.3, 0.75, 0.8, 1]) {
    const [x, y, r, sx, sy] = n(between(from, to, t, c));
    const m = centre({ x: x!, y: y!, s: sy!, r: r!, m: 1 }, { x: c.x * Math.sign(sx!) * Math.abs(sx! / sy!), y: c.y });
    expect(m.x).toBeCloseTo(A.x + (B.x - A.x) * t); expect(m.y).toBeCloseTo(A.y + (B.y - A.y) * t);
  }
  const up = at(-1, 0, 0, -1, 100, 100); // upside down
  expect(Math.abs(up.r)).toBeCloseTo(180);
});
test('a mirrored piece is never squashed: alike pieces face the last way at once, others turn in one step halfway', () => {
  const n = (s: string) => s.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number);
  const from = at(-2, 0, 0, 2, 300, 40), to = at(0.2, 0, 0, 0.2, 50, 400);
  for (const t of [0, 0.2, 0.49, 0.51, 0.8, 1]) {
    for (const how of ['end', 'keep', 'half'] as const) {
      const [, , , sx, sy] = n(between(from, to, t, undefined, undefined, how));
      expect(Math.abs(sx!)).toBeCloseTo(sy!); // never narrower than it is high
    }
    expect(Math.sign(n(between(from, to, t, undefined, undefined, 'half'))[3]!)).toBe(t < 0.5 ? -1 : 1);
  }
});
