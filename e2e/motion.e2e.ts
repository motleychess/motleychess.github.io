import { test, expect, type Page } from '@playwright/test';
import { expectScreen, headline, watchErrors } from './helpers';

// SPEC "Motion", new poster: the pieces slide in one by one, 450 ms in total. Once
// per page load and once on a new day, never with reduced motion.

const DAYS = { weekday: ['2027-02-08T12:00:00', 'Solve it', 'daily-poster'], Sunday: ['2027-02-07T12:00:00', 'Find them', 'sunday-poster'] } as const;

/** Notes, frame by frame, when anything on the page is moving. */
async function watchMotion(page: Page) {
  await page.addInitScript(() => {
    const seen: number[] = [];
    (window as unknown as { moved: number[] }).moved = seen;
    const look = () => {
      if (document.getAnimations().some((a) => a.playState === 'running')) seen.push(performance.now());
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}
/** How long things moved since the last call, in ms. 0 means not at all. */
async function moved(page: Page): Promise<number> {
  await page.waitForTimeout(800);
  return page.evaluate(() => {
    const seen = (window as unknown as { moved: number[] }).moved.splice(0);
    return seen.length ? seen.at(-1)! - seen[0]! + 1 : 0;
  });
}
const lookAgain = (page: Page) => page.evaluate(() => {
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('focus'));
});

for (const [kind, [iso, main, screen]] of Object.entries(DAYS)) {
  test(`${kind}: the poster slides in on the first showing only, and again on a new day`, async ({ page }) => {
    const errors = watchErrors(page);
    await watchMotion(page);
    await page.clock.setFixedTime(new Date(iso));
    await page.goto('/');
    await expectScreen(page, screen);
    const first = await moved(page);
    expect(first).toBeGreaterThan(250);
    expect(first).toBeLessThan(700); // 450 ms, with room for a slow test machine

    await page.getByRole('button', { name: main, exact: true }).tap();
    await moved(page);
    await page.goBack();
    await expectScreen(page, screen);
    expect(await moved(page), 'Back').toBe(0);
    await page.getByRole('button', { name: 'Help', exact: true }).tap();
    await expectScreen(page, 'help');
    await moved(page);
    await page.getByRole('button', { name: 'Daily', exact: true }).tap();
    await expectScreen(page, screen);
    expect(await moved(page), 'Daily from help').toBe(0);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await moved(page), 'turning the phone').toBe(0);
    await lookAgain(page);
    expect(await moved(page), 'looking again on the same day').toBe(0);

    await page.clock.setFixedTime(new Date(new Date(iso).getTime() + 86_400_000));
    await lookAgain(page);
    expect(await moved(page), 'a new day').toBeGreaterThan(250);
    expect(errors).toEqual([]);
  });

  test(`${kind}: with reduced motion the poster is in place at once`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await watchMotion(page);
    await page.clock.setFixedTime(new Date(iso));
    await page.goto('/');
    await expectScreen(page, screen);
    expect(await moved(page)).toBe(0);
    await page.clock.setFixedTime(new Date(new Date(iso).getTime() + 86_400_000));
    await lookAgain(page);
    await expect(page.getByText(kind === 'Sunday' ? 'Monday 8 February' : 'Tuesday 9 February')).toBeVisible();
    expect(await moved(page), 'a new day').toBe(0);
  });

  test(`${kind}: every poster button works while the pieces slide in`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.clock.setFixedTime(new Date(iso));
    for (const [name, opens] of [['Daily', screen], ['Beat', 'beat-poster'], ['Run', screen], ['Poster wall', 'wall'], ['Help', 'help'],
      [main, kind === 'Sunday' ? 'sunday-rules' : 'daily-board']] as const) {
      await page.goto('/');
      await expectScreen(page, screen);
      // Pressed from inside the page, so it lands during the 450 ms.
      const during = await page.evaluate((label) => {
        const busy = document.getAnimations().some((a) => a.playState === 'running');
        [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === label)!.click();
        return busy;
      }, name);
      expect(during, `${name} was pressed during the motion`).toBe(true);
      await expectScreen(page, opens);
      await page.waitForTimeout(500);
      await expectScreen(page, opens);
      await expect(page.locator('h1')).toHaveCount(1);
    }
    expect(errors).toEqual([]);
  });
}

test('midnight in the middle of the slide leaves one whole poster, of the new day', async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.setFixedTime(new Date('2027-02-07T23:59:59'));
  await page.goto('/');
  await expectScreen(page, 'sunday-poster');
  await page.clock.setFixedTime(new Date('2027-02-08T00:00:01'));
  await lookAgain(page);
  await expectScreen(page, 'daily-poster');
  await expect(headline(page)).toHaveAccessibleName('Seven knights');
  await expect(page.locator('h1')).toHaveCount(1);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  await expect(page.getByText('Monday 8 February')).toBeVisible();
  expect(errors).toEqual([]);
});
