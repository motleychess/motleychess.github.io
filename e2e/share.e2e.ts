import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { dayNumber, expectScreen, FOOTER, headline, seeResult, watchErrors, openPage, reloadPage, SITE } from './helpers';
import { button, settle } from './hunt';

// Step 4, sharing. "Done when": the shared image matches the poster on screen.
// Real phones have to be checked by the author; this is Chrome only.

/** Opens the result of a solved day. */
async function openResult(page: Page, date = '2027-01-04', tries = 3) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  await page.addInitScript((v) => localStorage.setItem('motley', v),
    JSON.stringify({ v: 1, daily: { [dayNumber(y, m, d)]: { tries, solved: true } }, streak: { current: 0, best: 0, lastDay: null } }));
  await page.clock.setFixedTime(new Date(`${date}T12:00:00`));
  await openPage(page, '/');
  await expect(seeResult(page)).toBeVisible();
}
async function toResult(page: Page) {
  await seeResult(page).tap();
  await expect(page.locator('html')).toHaveAttribute('data-screen', /daily-solved|sunday-found/);
  await settle(page);
}
/** A phone with a share sheet. `fails` is the error it answers with. */
async function phone(page: Page, fails = '') {
  await page.addInitScript((name) => {
    const w = window as unknown as { calls: ShareData[] };
    w.calls = [];
    navigator.canShare = () => true;
    navigator.share = async (d) => {
      w.calls.push(d!);
      await new Promise((done) => setTimeout(done, 300)); // a real share sheet stays open for a while
      if (name) throw new DOMException('no', name);
    };
  }, fails);
}
const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: ShareData[] }).calls.length);
async function shared(page: Page) {
  await expect.poll(() => calls(page)).toBe(1);
  return page.evaluate(async () => {
    const d = (window as unknown as { calls: ShareData[] }).calls[0]!;
    const f = d.files![0]!;
    const bytes = [...new Uint8Array(await f.arrayBuffer())].map((c) => String.fromCharCode(c)).join('');
    return { text: d.text!, name: f.name, type: f.type, image: btoa(bytes) };
  });
}
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Share your poster' });

// Weekdays with the headline high and low, all five pieces, and Sunday, whose result is what is shared.
for (const [date, words] of [['2027-01-04', 'queens, high'], ['2027-01-05', 'pawns on tiles, high'], ['2027-01-06', 'rooks, low'],
  ['2027-01-08', 'bishops, low'], ['2027-01-09', 'knights, high'], ['2027-02-01', 'knights on tiles, low'], ['2027-02-07', 'a Sunday']] as const) {
  test(`the shared image matches the poster on screen: ${date}, ${words}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 + FOOTER }, deviceScaleFactor: 1080 / 390, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage();
    await phone(page);
    await openResult(page, date);
    const isSunday = words === 'a Sunday';
    await page.evaluate(() => { document.querySelector<HTMLElement>('nav')!.style.visibility = 'hidden'; });
    const screen = (await page.screenshot()).toString('base64');
    await toResult(page);
    await button(page, 'Share').tap();
    const got = await shared(page);
    const file = Buffer.from(got.image, 'base64');
    expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([1080, 1920]);
    expect(got.type).toBe('image/png');
    const [, m, d] = date.split('-').map(Number);
    expect(got.text).toBe(`Motley Chess, ${d} ${m === 1 ? 'January' : 'February'}: ${isSunday ? 'Found in three' : 'Third try'}. ${SITE}/`);

    // Lays the picture and the headline of the screen over the image. Each may sit a
    // little higher or lower there, because the image has no top row and no buttons.
    const off = await page.evaluate(async ([a, b, sunday]) => {
      const pixels = async (png: string) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 1080;
        c.height = 1920;
        const g = c.getContext('2d')!;
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, 1080, 1920).data;
      };
      const [on, out] = [await pixels(a as string), await pixels(b as string)];
      const scale = 1080 / 390;
      const best = (top: number, bottom: number) => {
        let least = 1;
        for (let dy = -90; dy <= 90; dy++) {
          let wrong = 0;
          let all = 0;
          for (let y = Math.round(top * scale); y < bottom * scale; y += 5) {
            for (let x = 2; x < 1080; x += 5) {
              const i = (y * 1080 + x) * 4;
              const j = ((y + dy) * 1080 + x) * 4;
              all++;
              if (Math.abs(on[i]! - out[j]!) + Math.abs(on[i + 1]! - out[j + 1]!) + Math.abs(on[i + 2]! - out[j + 2]!) > 90) wrong++;
            }
          }
          least = Math.min(least, wrong / all);
        }
        return least;
      };
      // SPEC poster zones, in poster pixels: art and headline, headline high or low.
      return sunday ? best(275, 630) : Math.min(best(275, 630) + best(56, 262), best(66, 425) + best(450, 655));
    }, [screen, got.image, isSunday] as const);
    // Edges fall on other pixels, so a little always differs. Another day's poster differs by far more.
    expect(off).toBeLessThan(0.02);
    await context.close();
  });
}

test('one share for a double tap, and closing the share sheet changes nothing', async ({ page }) => {
  const errors = watchErrors(page);
  await phone(page, 'AbortError');
  await openResult(page);
  await toResult(page);
  const r = (await button(page, 'Share').boundingBox())!;
  for (let n = 0; n < 2; n++) await page.touchscreen.tap(r.x + 30, r.y + 30);
  await page.waitForTimeout(600);
  expect(await calls(page)).toBe(1);
  await expect(sheet(page)).toHaveCount(0);
  await expectScreen(page, 'daily-solved');
  expect(errors).toEqual([]);
});

test('when the phone refuses to share, our own sheet opens', async ({ page }) => {
  const errors = watchErrors(page);
  await phone(page, 'NotAllowedError');
  await openResult(page);
  await toResult(page);
  await button(page, 'Share').tap();
  await expect(sheet(page).getByRole('button', { name: 'Save image' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('when the picture cannot be drawn, the link can still be copied', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await phone(page);
  await openResult(page);
  await toResult(page);
  await button(page, 'Share').tap();
  await expect(sheet(page)).toContainText('The picture could not be made.');
  await expect(sheet(page).getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: 'Save image' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('without a share sheet: copy and save', async ({ page, context }) => {
  const errors = watchErrors(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openResult(page, '2027-02-07');
  await toResult(page);
  await button(page, 'Share').tap();
  await expect(sheet(page)).toBeVisible();
  await settle(page);
  await button(page, 'Copy link').tap();
  await expect(page.locator('dialog [aria-live], dialog [role=status]')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`Motley Chess, 7 February: Found in three. ${SITE}/`);
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Save image').tap()]);
  expect(file.suggestedFilename()).toBe('motley-chess-7-february.png');
  const png = fs.readFileSync(await file.path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920]);
  expect(errors).toEqual([]);
});

// It used to save two. Every other button ignores a second press within 400 ms.
test('double tapping Save image saves one file', async ({ page }) => {
  await openResult(page);
  await toResult(page);
  await button(page, 'Share').tap();
  await expect(sheet(page)).toBeVisible();
  await settle(page);
  let files = 0;
  page.on('download', () => files++);
  const r = (await button(page, 'Save image').boundingBox())!;
  for (let n = 0; n < 2; n++) {
    await page.touchscreen.tap(r.x + 30, r.y + 20);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(800);
  expect(files).toBe(1);
});

for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 195, height: 422 }]) {
  test(`when copying is refused the address is shown, inside the sheet, at ${vp.width} px`, async ({ page }) => {
    await page.setViewportSize(vp);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new DOMException('no', 'NotAllowedError'); } } });
      document.execCommand = () => false;
    });
    await openResult(page);
    await toResult(page);
    await button(page, 'Share').tap();
    await page.waitForTimeout(450); // Copy link may be where Share was, and a second tap there is ignored for 400 ms
    await button(page, 'Copy link').tap();
    await expect(sheet(page).getByLabel('The address is')).toHaveValue(`${SITE}/`);
    for (const b of await sheet(page).getByRole('button').all()) {
      const r = (await b.boundingBox())!;
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
      expect(r.x + r.width).toBeLessThanOrEqual(vp.width);
      expect(r.y + r.height).toBeLessThanOrEqual(vp.height);
    }
  });
}

test('our own sheet by keyboard: focus goes in, stays in and comes back', async ({ page }) => {
  await openResult(page);
  await toResult(page);
  await button(page, 'Share').focus();
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toBeVisible();
  await settle(page);
  const name = () => page.evaluate(() => {
    const a = document.activeElement!;
    return a.closest('dialog') || a === document.body ? a.getAttribute('aria-label') ?? (a === document.body ? 'page' : a.textContent) : 'OUTSIDE';
  });
  const seen: (string | null)[] = [];
  for (let n = 0; n < 7; n++) { await page.keyboard.press('Tab'); seen.push(await name()); }
  expect(seen).not.toContain('OUTSIDE');
  expect(seen.slice(0, 3)).toEqual(['Close', 'Copy link', 'Save image']);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await expect(button(page, 'Share')).toBeFocused();
});

async function openSheet(page: Page) {
  await button(page, 'Share').tap();
  await expect(sheet(page)).toBeVisible();
  await settle(page);
}

test('Back with the sheet open leaves no sheet behind', async ({ page }) => {
  const errors = watchErrors(page);
  await openResult(page);
  await toResult(page);
  await openSheet(page);
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expectScreen(page, 'daily-solved');
  await expect(headline(page)).toHaveAccessibleName('Third try');
  await expect(button(page, 'Share')).toBeFocused();
  await settle(page);
  await expectScreen(page, 'daily-solved');
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  expect(errors).toEqual([]);
});

for (const date of ['2027-01-05', '2027-01-10']) {
  test(`however the sheet closes, one Back then leaves the result: ${date}, from the wall`, async ({ page }) => {
    const errors = watchErrors(page);
    await openResult(page, date);
    await page.clock.setFixedTime(new Date('2027-01-12T12:00:00'));
    await reloadPage(page);
    await button(page, 'Poster wall').tap();
    await expectScreen(page, 'wall');
    await settle(page);
    await page.getByRole('button', { name: date === '2027-01-05' ? /^Tuesday 5 January/ : /^Sunday 10 January/ }).tap();
    await settle(page);
    await toResult(page);
    const result = date === '2027-01-05' ? 'daily-solved' : 'sunday-found';
    for (const close of [
      () => button(page, 'Close').tap(),
      () => button(page, 'Close').dblclick(),
      () => page.keyboard.press('Escape'),
      async () => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); },
      () => page.mouse.click(200, 40), // outside the sheet
      () => page.goBack(),
    ]) {
      await openSheet(page);
      await close();
      await expect(sheet(page)).toHaveCount(0);
      await expect(button(page, 'Share')).toBeFocused();
      await settle(page);
      await expectScreen(page, result);
    }
    await page.goBack();
    await expectScreen(page, date === '2027-01-05' ? 'daily-poster' : 'sunday-back');
    await page.goBack();
    await expectScreen(page, 'wall');
    expect(errors).toEqual([]);
  });
}

// The sheet's step stays ahead in the history. Forward used to land on it, and the next Back seemed to do nothing.
test('Forward after the sheet was closed does not cost a wasted Back', async ({ page }) => {
  await openResult(page);
  await toResult(page);
  await openSheet(page);
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await settle(page);
  await page.goForward();
  await settle(page);
  if (await sheet(page).count()) await page.goBack(); // opening the sheet again would be fine too
  await page.goBack();
  await expectScreen(page, 'daily-poster');
});

test('quick Back and Forward around a closed sheet settle, and sharing still works', async ({ page }) => {
  const errors = watchErrors(page);
  await openResult(page);
  await toResult(page);
  await openSheet(page);
  await button(page, 'Close').tap();
  await settle(page);
  const steps = await page.evaluate(async () => {
    let n = 0;
    window.addEventListener('popstate', () => n++);
    for (const way of [1, 1, 1, -1, 1, 1]) { // ends on the result
      history.go(way);
      await new Promise((r) => setTimeout(r, 60));
    }
    await new Promise((r) => setTimeout(r, 500));
    const before = n;
    await new Promise((r) => setTimeout(r, 500));
    return n - before;
  });
  expect(steps, 'still moving by itself').toBe(0);
  await expectScreen(page, 'daily-solved');
  await openSheet(page);
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expectScreen(page, 'daily-solved');
  await settle(page);
  await button(page, 'Your posters').tap();
  await expectScreen(page, 'wall');
  await page.goBack();
  await expectScreen(page, 'daily-solved');
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  expect(errors).toEqual([]);
});

test('a reload with the sheet open, then Back and Forward', async ({ page }) => {
  const errors = watchErrors(page);
  await openResult(page);
  await toResult(page);
  await openSheet(page);
  await reloadPage(page);
  await expectScreen(page, 'daily-poster');
  await expect(sheet(page)).toHaveCount(0);
  await page.goBack();
  await expectScreen(page, 'daily-solved');
  await page.goForward();
  await expectScreen(page, 'daily-poster');
  await page.goBack();
  await expectScreen(page, 'daily-solved');
  await page.goBack();
  await expectScreen(page, 'daily-poster');
  expect(errors).toEqual([]);
});
