import { expect, test } from 'vitest';
import { PALETTES } from '../kit/src/poster.js';
import { contrast } from '../src/game/palettes';
import { panelInk } from '../src/ui/theme';

test('the names and pieces of "Take one" read well on every panel, in all nine sets', () => {
  for (const P of PALETTES) {
    for (const [k, panel] of P.inks.entries()) {
      const c = contrast(panelInk(P, k), panel);
      // Yellow's red takes no colour of the set at 4.5 to 1. Its best is 4.27, and the name is large bold text.
      if (P.name === 'Yellow' && k === 0) {
        expect(c).toBe(Math.max(...[P.ink, P.bg, P.them, P.on, P.btn, P.light, P.dark, ...P.inks].map((x) => contrast(x, panel))));
        expect(c).toBeGreaterThan(4.2);
      } else expect(c, `${P.name} ${k}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});
test('Vermilion looks as in run-pick.png', () => {
  const P = PALETTES.find((x) => x.name === 'Vermilion')!;
  expect([0, 1, 2].map((k) => panelInk(P, k))).toEqual(['#ffd3de', '#2a0a12', '#2a0a12']);
});
