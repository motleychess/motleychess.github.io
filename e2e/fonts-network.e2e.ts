import { test, expect } from '@playwright/test';
import { expectScreen, headline, solvePuzzle, watchErrors, openPage, SITE } from './helpers';

// Point 3: fonts before the first poster, Latin only, no other traffic, no cookies.

async function recordFirstPaint(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __first?: unknown };
    new MutationObserver(() => {
      const app = document.getElementById('app');
      if (w.__first || !app || !app.querySelector('h1')) return;
      w.__first = Object.fromEntries([...document.fonts].map((f) => [f.family.replace(/"/g, ''), f.status]));
    }).observe(document, { childList: true, subtree: true });
  });
}

test('Anton and Archivo have loaded when the poster first appears', async ({ page }) => {
  await recordFirstPaint(page);
  // Slow the fonts down so a race would show.
  await page.route('**/*.woff2', async (r) => { await new Promise((s) => setTimeout(s, 1200)); await r.continue(); });
  await openPage(page, '/');
  await expect(headline(page)).toBeVisible();
  const first = await page.evaluate(() => (window as unknown as { __first: Record<string, string> }).__first);
  expect(Object.keys(first).some((k) => /anton/i.test(k)), JSON.stringify(first)).toBe(true);
  for (const [family, status] of Object.entries(first)) {
    if (/anton|archivo/i.test(family)) expect(status, family).toBe('loaded');
  }
});

test('only Latin font files are requested, and only from the site itself', async ({ page }) => {
  const fonts: string[] = [];
  const foreign: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.origin !== SITE) foreign.push(r.url());
    if (/\.(woff2?|ttf|otf)$/.test(u.pathname)) fonts.push(u.pathname);
  });
  for (const iso of ['2027-01-02T12:00:00', '2027-01-03T12:00:00']) {
    await page.clock.setFixedTime(new Date(iso));
    await openPage(page, '/');
    await expect(headline(page)).toBeVisible();
  }
  expect(fonts.length).toBeGreaterThan(0);
  for (const f of fonts) expect(f).toMatch(/-latin-[^/]*\.woff2$/);
  expect(fonts.join(' ')).not.toMatch(/latin-ext|cyrillic|greek|vietnamese/);
  expect(foreign).toEqual([]);
});

// The opponent's worker file comes from the site itself when a board first opens; nothing else may be fetched.
test('no requests after load, even after tapping everything, and no cookies', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2027-01-04T12:00:00'));
  await openPage(page, '/', { waitUntil: 'load' });
  await expect(headline(page)).toBeVisible();
  const later: string[] = [];
  // Saving the picture reads a blob: address, which is the page's own memory.
  page.on('request', (r) => { if (!r.url().startsWith('blob:')) later.push(r.url()); });
  await page.getByRole('button', { name: 'Daily', exact: true }).dblclick();
  await page.getByRole('button', { name: 'Beat', exact: true }).dblclick();
  await expectScreen(page, 'beat-poster');
  await page.getByRole('button', { name: /^Play for/ }).click();
  await expectScreen(page, 'beat-board');
  await page.goBack();
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  for (const [name, screen] of [['Poster wall', 'wall'], ['Help', 'help']] as const) {
    await page.getByRole('button', { name, exact: true }).dblclick();
    await expectScreen(page, screen);
    await page.goBack();
    await expectScreen(page, 'daily-poster');
  }
  await page.getByRole('button', { name: 'Solve it', exact: true }).click();
  await solvePuzzle(page, 2027, 1, 4);
  await page.getByRole('button', { name: 'Share', exact: true }).dblclick();
  await page.getByRole('button', { name: 'Save image', exact: true }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Your posters', exact: true }).dblclick();
  await expectScreen(page, 'wall');
  await page.waitForTimeout(2000);
  expect(later.filter((u) => !(u.startsWith(SITE) && /\/assets\/worker-[\w-]+\.js$/.test(u)))).toEqual([]);
  expect(later.length, 'the worker is fetched once').toBeLessThanOrEqual(1);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => document.cookie)).toBe('');
});

test('the poster still appears when the fonts never arrive', async ({ page }) => {
  const errors = watchErrors(page);
  await page.route('**/*.woff2', (r) => r.abort());
  await openPage(page, '/');
  await expect(headline(page)).toBeVisible({ timeout: 5000 });
  await expect(page.getByRole('button', { name: 'Solve it' })).toBeVisible();
  expect(errors.filter((e) => !/Failed to load resource|net::ERR/.test(e))).toEqual([]);
});

test('the poster still appears within a few seconds when the fonts hang', async ({ page }) => {
  await page.route('**/*.woff2', () => { /* never answer */ });
  const from = Date.now();
  await openPage(page, '/', { waitUntil: 'commit' });
  await expect(headline(page)).toBeVisible();
  expect(Date.now() - from).toBeLessThan(10_000); // 3 seconds for the fonts, then the loading screen's own round
});
