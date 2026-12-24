import { expect, test } from 'vitest';
import page from '../index.html?raw';
import { PALETTES, SHAPES } from '../kit/src/poster.js';

// The loading screen is written out in index.html, so it can show before any code. These keep it equal to the kit.
const tiles = [...page.matchAll(/<div class="t"[\s\S]*?<\/svg><\/div>/g)].map((m) => m[0]);
const TURNS_INTO = ['k', 'p', 'r', 'b', 'q', 'n'] as const; // M o t l e y

test('each letter turns into the kit\'s own piece, filled by the same rule', () => {
  expect(tiles).toHaveLength(6);
  tiles.forEach((tile, i) => {
    const kind = TURNS_INTO[i]!, piece = /<svg class="p"[^>]*><path ([^>]*)\/>/.exec(tile)![1]!;
    expect(/ d="([^"]+)"/.exec(' ' + piece)![1], kind).toBe(SHAPES[kind]);
    expect(piece.includes('fill-rule="evenodd"'), kind).toBe(kind === 'b' || kind === 'n');
  });
});

test('every colour is in the sets, and the tiles are backgrounds in the order of the wordmark', () => {
  const known = new Set(PALETTES.flatMap((P) => [P.bg, P.ink, P.them, P.light, P.dark, P.btn, P.on, ...P.inks]));
  for (const tile of tiles) for (const [c] of tile.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) expect(known, c).toContain(c);
  // The script finds the tile of a colour by exactly this.
  const grounds = tiles.map((t) => / style="background:([^"]+)"/.exec(t)![1]);
  expect(grounds.map((c) => PALETTES.find((P) => P.bg === c)?.name)).toEqual(['Cobalt', 'Yellow', 'Vermilion', 'Green', 'Pink', 'Black']);
});
