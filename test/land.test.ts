import { expect, test } from 'vitest';
import { between, centre, clearAt, groupOf, poseOf, quarters, REACH, SUNDAY_END, SUNDAY_GO, tint, wave, type Box } from '../src/land';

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

test('a growing piece changes colour while still small', () => {
  const t = tint(1, 12);
  expect(t.start).toBe(0);
  expect(t.length).toBeGreaterThanOrEqual(0.1);
  expect(t.length).toBeLessThan(0.4);
  expect(tint(1, 1.2).length).toBe(1); // never grows past 1.4 times: all the way
});
test('words wait for a piece passing over them; only the date row lets one end among its words', () => {
  const word: Box = [0, 100, 100, 140];
  // Passes over the word until 400 ms, and ends clear of it.
  const passing = { at: (ms: number): Box | null => (ms < 400 ? [0, 120, 50, 130] : null), end: [0, 0, 50, 50] as Box };
  expect(clearAt([passing], [{ box: word }], 300, 630)).toBe(400);
  // Ends where it meets the box of the date row (the large piece between its words): no wait.
  const staying = { at: (): Box | null => [0, 120, 50, 130], end: [0, 120, 50, 130] as Box };
  expect(clearAt([staying], [{ box: word, among: true }], 300, 630)).toBe(300);
  // The same piece over the headline: it waits, until the end at most.
  const until = (ms: number): Box | null => (ms < 544 ? [0, 120, 50, 130] : null);
  expect(clearAt([{ at: until, end: [0, 120, 50, 130] }], [{ box: word }], 300, 630)).toBe(544);
  const always = { at: (): Box | null => [0, 120, 50, 130], end: [0, 0, 50, 50] as Box };
  expect(clearAt([always], [{ box: word }], 300, 630)).toBe(630);
});
test('the squares change corner to corner, 9 ms apart, from 120 ms', () => {
  expect(wave(0, 8)).toBe(120);
  expect(wave(7, 8)).toBe(183);
  expect(wave(63, 8)).toBe(246);
});
test('Sundays: each square belongs to the tile it comes from, a tile keeps being drawn, and it all takes about 0.65 s', () => {
  expect([0, 1, 2, 6, 7, 8, 14, 35].map(groupOf)).toEqual([0, 0, 1, 0, 0, 1, 4, 8]);
  const q = quarters(Array.from({ length: 9 }, (_, i) => ({ x: 0, y: 0, w: 2, h: 2, fill: String(i), drawn: true })));
  expect(q.every((t, i) => t.drawn && t.fill === String(groupOf(i)))).toBe(true);
  expect(SUNDAY_END).toBeGreaterThan(600);
  expect(SUNDAY_END).toBeLessThan(700);
  // The copies set off together once the last group has turned away (8 x 12 + 90), and land together.
  expect(SUNDAY_GO).toBe(186);
  expect(SUNDAY_END).toBe(646);
  // Each moving copy reaches well over a device pixel under the next ones, at any size: no seam between two.
  expect(REACH).toBeGreaterThanOrEqual(1.5);
});
