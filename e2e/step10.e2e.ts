import { test, expect } from '@playwright/test';
import { GAMES, linkOf } from './beat';
import { expectScreen, openPage, watchErrors } from './helpers';

// Step 10 playtest: bugs found, one test each.

// SPEC "Dare link": "#d=2. ..." with the leading 2 as the version, and "Reject anything malformed". A version written with
// a leading zero is read as 2 and the dare opens, while a count with a leading zero ("07") is rejected as broken.
test('a dare link with its version written as 02 is broken, as a count written as 07 is', async ({ page }) => {
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const link = linkOf({ ...GAMES.win, look: { paletteIndex: 17, flip: true, low: true, art: 'board' } }, 7, 'Sam');
  expect(link).toContain('#d=2.');
  await openPage(page, link.replace('.7.', '.07.'));
  await expectScreen(page, 'dare-broken');
  await page.goto('about:blank');
  await openPage(page, link.replace('#d=2.', '#d=02.'));
  await expectScreen(page, 'dare-broken');
  expect(errors).toEqual([]);
});
