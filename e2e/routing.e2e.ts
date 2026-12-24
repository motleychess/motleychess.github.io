import { test, expect } from '@playwright/test';
import { expectedFor, headline, openAt, screenName, watchErrors, openPage, reloadPage, SITE } from './helpers';

// Point 1 and 2 of step 1: what a plain address and ?screen= open.

test('a plain address before 2027 opens on 1 January 2027\'s Daily poster', async ({ page }) => {
  const errors = watchErrors(page);
  await openAt(page, '2026-12-22T09:00:00');
  const want = expectedFor(2027, 1, 1);
  expect(await screenName(page)).toBe('daily-poster');
  await expect(headline(page)).toHaveAccessibleName(want.headline);
  await expect(page.getByText(want.dateLine)).toBeVisible();
  await expect(page.getByText('Mate in two')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Solve it' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a Sunday before 2027 still shows 1 January 2027\'s puzzle', async ({ page }) => {
  await openAt(page, '2026-12-27T12:00:00');
  await expect(headline(page)).toHaveAccessibleName(expectedFor(2027, 1, 1).headline);
  expect(await screenName(page)).toBe('daily-poster');
});

test('?screen=daily-poster opens the Saturday 9 January "Six knights" sample', async ({ page }) => {
  const errors = watchErrors(page);
  await openAt(page, '2027-03-14T12:00:00', '/?screen=daily-poster'); // a Sunday, to prove the sample wins
  expect(await screenName(page)).toBe('daily-poster');
  await expect(headline(page)).toHaveAccessibleName('Six knights');
  await expect(page.getByText('Saturday 9 January')).toBeVisible();
  expect(errors).toEqual([]);
});

const fallbacks = ['nope', 'run', 'run-poster', '', '__proto__', 'constructor',
  'toString', 'DAILY-POSTER', '<img src=x onerror=alert(1)>', 'a'.repeat(4000)];
for (const name of fallbacks) {
  test(`?screen=${name.slice(0, 30)} falls back to today's poster without errors`, async ({ page }) => {
    const errors = watchErrors(page);
    await openAt(page, '2027-01-02T12:00:00', `/?screen=${encodeURIComponent(name)}`);
    expect(await screenName(page)).toBe('daily-poster');
    await expect(headline(page)).toHaveAccessibleName(expectedFor(2027, 1, 2).headline);
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

// Built in steps 2, 4, 5 and 7: these used to be in the fallback list above.
for (const [name, title] of [['daily-board', 'Your move'], ['daily-selected', 'Queen to move'], ['daily-wrong', 'Not that one'],
  ['daily-finish', 'Now finish it'], ['daily-solved', 'Second try'], ['help', 'How it works'], ['wall', 'January'],
  ['beat-poster', 'Eight pawns'], ['beat-board', 'Bishop to move'], ['dare-open', 'Beat 24'],
  ['run-start', 'Round one'], ['run-round', 'Four left'], ['run-pick', 'Take one'], ['run-board', 'Knight to move'], ['run-end', 'Fell at seven']] as const) {
  test(`?screen=${name} opens its sample, survives a reload and saves nothing`, async ({ page }) => {
    const errors = watchErrors(page);
    await openAt(page, '2027-03-14T12:00:00', `/?screen=${name}`); // a Sunday, so the sample must win
    for (let i = 0; i < 2; i++) {
      expect(await screenName(page)).toBe(name);
      await expect(headline(page)).toHaveAccessibleName(title);
      expect(await page.evaluate(() => localStorage.length)).toBe(0);
      await reloadPage(page);
      await expect(headline(page)).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}

test('reload, Back and Forward keep the right poster', async ({ page }) => {
  await openAt(page, '2027-01-02T12:00:00');
  await openPage(page, '/?screen=daily-poster');
  await expect(headline(page)).toHaveAccessibleName('Six knights');
  await page.goBack();
  await expect(headline(page)).toHaveAccessibleName(expectedFor(2027, 1, 2).headline);
  await page.goForward();
  await expect(headline(page)).toHaveAccessibleName('Six knights');
  await reloadPage(page);
  await expect(headline(page)).toHaveAccessibleName('Six knights');
  await expect(page.locator('h1')).toHaveCount(1);
});

test('works under a sub-path, as on GitHub Pages', async ({ page }) => {
  const errors = watchErrors(page);
  const bad: string[] = [];
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.url()); });
  // Forward http://pages.test/motley-chess/* to the preview server's root.
  await page.route('http://pages.test/**', async (route) => {
    const u = new URL(route.request().url());
    if (!u.pathname.startsWith('/motley-chess/')) return route.fulfill({ status: 404, body: 'not here' });
    const res = await route.fetch({ url: SITE + '/' + u.pathname.slice('/motley-chess/'.length) + u.search });
    await route.fulfill({ response: res });
  });
  await page.clock.install({ time: new Date('2027-01-02T12:00:00') });
  await openPage(page, 'http://pages.test/motley-chess/');
  await expect(headline(page)).toHaveAccessibleName(expectedFor(2027, 1, 2).headline);
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});

// BUG (low): the Sunday poster exists and sets data-screen="sunday-poster", but
// /?screen=sunday-poster falls back to the Daily. the rule that: every screen
// opens at /?screen=<name> with sample data.
test('?screen=sunday-poster opens the "Four hidden" sample of Sunday 10 January 2027', async ({ page }) => {
  const errors = watchErrors(page);
  await openAt(page, '2027-03-03T12:00:00', '/?screen=sunday-poster'); // a Wednesday, so the sample must win
  expect(await screenName(page)).toBe('sunday-poster');
  await expect(headline(page)).toHaveAccessibleName('Four hidden'); // the pictures' made-up army
  await expect(page.getByText('A queen, a rook and two knights')).toBeVisible();
  await expect(page.getByText('Sunday 10 January')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Find them' })).toBeVisible();
  expect(errors).toEqual([]);
});
