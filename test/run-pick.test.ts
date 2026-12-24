import { expect, test } from 'vitest';
import { PALETTES } from '../kit/src/poster.js';
import { contrast } from '../src/game/palettes';
import { outside, panelInk, panelOrder } from '../src/ui/theme';

// Where no colour of the set reaches 4.5 to 1 on a panel, it takes the set's best. The name is 19 px at weight 800,
// large text, for which 3 to 1 is enough: Yellow's red (4.27), Peach's red (4.15) and Lemon's green (4.42).
const SHORT: Record<string, [panel: number, least: number]> = { Yellow: [0, 4.2], Peach: [2, 4.1], Lemon: [2, 4.4] };
test('the names and pieces of "Take one" read well on every panel, in all 18 sets', () => {
  for (const P of PALETTES) {
    for (const [k, panel] of P.inks.entries()) {
      const c = contrast(panelInk(P, k), panel), short = SHORT[P.name];
      if (short?.[0] === k) {
        expect(c, P.name).toBe(Math.max(...[P.ink, P.bg, P.them, P.on, P.btn, P.light, P.dark, ...P.inks].map((x) => contrast(x, panel))));
        expect(c, P.name).toBeGreaterThan(short[1]);
      } else expect(c, `${P.name} ${k}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});
test('Vermilion looks as in run-pick.png', () => {
  const P = PALETTES.find((x) => x.name === 'Vermilion')!;
  expect([0, 1, 2].map((k) => panelInk(P, k))).toEqual(['#ffd3de', '#2a0a12', '#2a0a12']);
});
test('in every set, neither outer panel of "Take one" is the colour of the bars beside the page', () => {
  for (const P of PALETTES) {
    const order = panelOrder(P);
    expect([...order].sort(), P.name).toEqual([0, 1, 2]);
    for (const k of [order[0]!, order[2]!]) expect(P.inks[k]!.toLowerCase(), P.name).not.toBe(outside(P).toLowerCase());
  }
  expect(panelOrder(PALETTES.find((x) => x.name === 'Vermilion')!)).toEqual([1, 0, 2]); // its dark panel in the middle
});
