import { test, expect } from '@playwright/test';
import { expectedFor, headline, openAt, screenName, watchErrors } from './helpers';

// Point 1: today's poster, Sundays, midnight, and the edges of the puzzle files.

test('every day of the first three weeks of 2027 shows that day\'s puzzle', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-01-01T12:00:00') });
  for (let d = 1; d <= 21; d++) {
    const iso = `2027-01-${String(d).padStart(2, '0')}T12:00:00`;
    await page.clock.setFixedTime(new Date(iso));
    await page.goto('/');
    const want = expectedFor(2027, 1, d);
    await expect(headline(page), iso).toHaveAccessibleName(want.headline);
    await expect(page.getByText(want.dateLine), iso).toBeVisible();
    expect(await screenName(page), iso).toBe(want.sunday ? 'sunday-poster' : 'daily-poster');
  }
});

for (const [y, m, d] of [[2027, 3, 15], [2027, 6, 30], [2027, 9, 4], [2027, 11, 11], [2027, 12, 26], [2027, 12, 31]] as const) {
  test(`${y}-${m}-${d} shows that day's puzzle`, async ({ page }) => {
    await openAt(page, `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T12:00:00`);
    const want = expectedFor(y, m, d);
    await expect(headline(page)).toHaveAccessibleName(want.headline);
    await expect(page.getByText(want.dateLine)).toBeVisible();
  });
}

for (const [iso, want] of [['2027-01-03T12:00:00', 'Three hidden'], ['2027-01-24T12:00:00', 'Three hidden'],
  ['2027-01-31T12:00:00', 'Four hidden'], ['2027-12-26T12:00:00', 'Four hidden']] as const) {
  test(`Sunday ${iso.slice(0, 10)} shows a dark "${want}" poster`, async ({ page }) => {
    const errors = watchErrors(page);
    await openAt(page, iso);
    expect(await screenName(page)).toBe('sunday-poster');
    await expect(headline(page)).toHaveAccessibleName(want);
    await expect(page.getByRole('button', { name: 'Find them' })).toBeVisible();
    const bg = await page.evaluate(() => getComputedStyle(document.querySelector('.frame') ?? document.body).backgroundColor);
    const [r, g, b] = bg.match(/\d+/g)!.map(Number);
    expect(r! + g! + b!, `background ${bg} should be dark`).toBeLessThan(120);
    expect(errors).toEqual([]);
  });
}

// SPEC says the Sunday poster lists which pieces are hiding ("A queen, a rook
// and two knights"). That is step 3 (Sunday special) of the build plan; the step 1
// poster is a first version. Turn this back on in step 3.
test.fixme('the Sunday poster says which pieces are hiding', async ({ page }) => {
  await openAt(page, '2027-01-03T12:00:00'); // pieces "qrn"
  const text = (await page.locator('main').innerText()) + (await page.locator('main').ariaSnapshot());
  expect(text).toMatch(/queen/i);
  expect(text).toMatch(/rook/i);
  expect(text).toMatch(/knight/i);
});

test.describe('in New York', () => {
  test.use({ timezoneId: 'America/New_York' });

  test('31 December 2026 23:59 to 1 January 2027 00:00, then reload', async ({ page }) => {
    const errors = watchErrors(page);
    await openAt(page, '2026-12-31T23:59:00-05:00');
    const want = expectedFor(2027, 1, 1);
    await expect(headline(page)).toHaveAccessibleName(want.headline);
    await page.clock.runFor('02:00');
    await page.reload();
    await expect(headline(page)).toHaveAccessibleName(want.headline);
    await expect(page.getByText(want.dateLine)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('the day follows the local calendar, not UTC', async ({ page }) => {
    // 21:00 Saturday 2 January in New York is already Sunday in UTC.
    await openAt(page, '2027-01-02T21:00:00-05:00');
    await expect(headline(page)).toHaveAccessibleName(expectedFor(2027, 1, 2).headline);
    expect(await screenName(page)).toBe('daily-poster');
  });

  // BUG (medium): a poster left open across midnight never changes, even when the
  // tab comes back into view. SPEC: "The day changes at local midnight."
  test('a page left open over midnight moves to the new day', async ({ page }) => {
    await openAt(page, '2027-01-02T23:59:00-05:00');
    await expect(headline(page)).toHaveAccessibleName(expectedFor(2027, 1, 2).headline);
    await page.clock.runFor('02:00');
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await expect(headline(page)).toHaveAccessibleName(expectedFor(2027, 1, 3).headline);
    expect(await screenName(page)).toBe('sunday-poster');
  });

  test('a ?screen= sample left open over midnight does not jump to today', async ({ page }) => {
    await openAt(page, '2027-01-02T23:59:00-05:00', '/?screen=daily-poster');
    await expect(headline(page)).toHaveAccessibleName('Six knights');
    await page.clock.runFor('02:00');
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await page.clock.runFor('01:00');
    await expect(headline(page)).toHaveAccessibleName('Six knights');
    expect(await screenName(page)).toBe('daily-poster');
  });

  test('a Sunday sample left open over midnight does not jump to today', async ({ page }) => {
    await openAt(page, '2027-01-02T23:59:00-05:00', '/?screen=sunday-poster');
    await page.clock.runFor('02:00');
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.clock.runFor('01:00');
    expect(await screenName(page)).toBe('sunday-poster');
    await expect(page.getByText('Sunday 10 January')).toBeVisible();
  });
});

test.describe('in Kiritimati (UTC+14)', () => {
  test.use({ timezoneId: 'Pacific/Kiritimati' });
  test('01:00 Sunday local is a Sunday even though UTC is still Saturday', async ({ page }) => {
    await openAt(page, '2027-01-03T01:00:00+14:00');
    expect(await screenName(page)).toBe('sunday-poster');
  });
});

test('31 December 2027, the last day of the puzzle file', async ({ page }) => {
  const errors = watchErrors(page);
  await openAt(page, '2027-12-31T23:59:00');
  const want = expectedFor(2027, 12, 31);
  await expect(headline(page)).toHaveAccessibleName(want.headline);
  await expect(page.getByText(want.dateLine)).toBeVisible();
  expect(errors).toEqual([]);
});

// The SPEC does not say what happens after the files run out. Today the site
// silently replays 2027 (1 January 2028 shows 1 January 2027's "Five rooks").
// This test only asks that the page still works and shows the right date.
for (const iso of ['2028-01-01T00:00:30', '2028-01-02T12:00:00', '2030-07-04T12:00:00']) {
  test(`${iso.slice(0, 10)}, after the puzzle files end, still shows a poster without errors`, async ({ page }) => {
    const errors = watchErrors(page);
    await openAt(page, iso);
    const d = new Date(iso);
    const label = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
    await expect(page.getByText(label)).toBeVisible();
    await expect(headline(page)).not.toHaveAccessibleName('');
    expect(errors).toEqual([]);
  });
}
