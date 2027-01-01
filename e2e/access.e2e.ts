import { test, expect, type Page } from '@playwright/test';
import { headline, openAt, screenName, watchErrors, openPage } from './helpers';

// Points 5 and 6: buttons, keyboard, touch, sizes, narrow screens, zoom, motion,
// and buttons for screens that are not built yet.

const CONTROLS = ['Daily', 'Beat', 'Run', 'Sound: sounds on', 'Poster wall', 'Help'];
const DAYS = { weekday: '2027-01-02T12:00:00', sunday: '2027-01-03T12:00:00' };

async function measure(page: Page) {
  return page.evaluate(() => {
    const small: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent?.trim()) continue;
      const el = n.parentElement!;
      if (el.closest('[aria-hidden="true"] svg, svg')) continue; // poster art is scaled artwork
      if (el.closest('.site-footer')) continue; // 14 px, the one exception (SPEC)
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 16) small.push(`${n.textContent.trim()} (${size}px)`);
    }
    const targets = [...document.querySelectorAll<HTMLElement>('button, a[href], [role="button"], input, select')].map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.getAttribute('aria-label') || el.textContent!.trim(), w: r.width, h: r.height, right: r.right, left: r.left };
    });
    const clickable = [...document.querySelectorAll<HTMLElement>('[onclick], div[tabindex="0"], span[tabindex="0"]')].length;
    return { small, targets, clickable, scrollWidth: document.documentElement.scrollWidth, width: innerWidth };
  });
}

for (const [kind, iso] of Object.entries(DAYS)) {
  test(`${kind}: every control is a real button, reachable with Tab, with a visible focus ring`, async ({ page }) => {
    await openAt(page, iso);
    const m = await measure(page);
    expect(m.clickable).toBe(0);
    const names: string[] = [];
    for (let i = 0; i < m.targets.length; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const a = document.activeElement as HTMLElement;
        const cs = getComputedStyle(a);
        return { tag: a.tagName, name: a.getAttribute('aria-label') || a.textContent!.trim(), outline: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
      });
      expect(info.tag, info.name).toBe(['Source', 'License'].includes(info.name) ? 'A' : 'BUTTON');
      expect(info.outline, info.name).not.toBe('none');
      expect(info.width, info.name).toBeGreaterThanOrEqual(2);
      names.push(info.name);
    }
    expect(names).toEqual([...CONTROLS, kind === 'sunday' ? 'Find them' : 'Solve it', 'Source', 'License']);
  });

  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    test(`${kind} at ${vp.width} px: targets at least 44 px, no text under 16 px, no sideways scroll`, async ({ page }) => {
      await page.setViewportSize(vp);
      await openAt(page, iso);
      const m = await measure(page);
      expect(m.small).toEqual([]);
      for (const t of m.targets) {
        expect(t.w, `${t.name} width`).toBeGreaterThanOrEqual(44);
        expect(t.h, `${t.name} height`).toBeGreaterThanOrEqual(44);
        expect(t.right, `${t.name} inside the screen`).toBeLessThanOrEqual(m.width + 0.5);
      }
      expect(m.scrollWidth).toBeLessThanOrEqual(m.width);
    });
  }

  // BUG (medium): at 200% page zoom a 390 px phone has 195 CSS px. The page then
  // scrolls sideways (242 px wide), "Solve it" hangs off the right edge and the
  // mode row runs into the headline.
  test(`${kind} at 200% zoom (195 CSS px): nothing runs off the screen`, async ({ page }) => {
    await page.setViewportSize({ width: 195, height: 422 });
    await openAt(page, iso);
    const m = await measure(page);
    for (const t of m.targets) expect(t.right, `${t.name} inside the screen`).toBeLessThanOrEqual(m.width + 0.5);
    expect(m.scrollWidth).toBeLessThanOrEqual(m.width);
  });
}

async function gapUnderModeRow(page: Page): Promise<number> {
  return page.evaluate(async () => {
    await document.fonts.ready;
    const nav = document.querySelector('nav')!.getBoundingClientRect();
    const svg = document.querySelector('h1 svg') as SVGSVGElement;
    const text = svg.querySelector('text') as SVGTextElement;
    const group = text.parentElement as unknown as SVGGElement;
    // Top of the inked letters of the first headline line, in page pixels.
    const ctm = text.getScreenCTM()!;
    const size = parseFloat(group.getAttribute('font-size')!);
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = `400 ${size}px Anton`;
    const ascent = ctx.measureText(text.textContent!).actualBoundingBoxAscent;
    const baseline = ctm.f + ctm.d * Number(text.getAttribute('y'));
    return baseline - ascent * ctm.d - nav.bottom;
  });
}

test('the mode row clears the headline letters at 390 px (control)', async ({ page }) => {
  await openAt(page, DAYS.weekday);
  expect(await gapUnderModeRow(page)).toBeGreaterThanOrEqual(0);
});

// BUG (medium, same cause as above): at 200% zoom the headline letters start
// under the Daily / Beat / Run row.
test('the mode row does not overlap the headline at 200% zoom', async ({ page }) => {
  await page.setViewportSize({ width: 195, height: 422 });
  await openAt(page, DAYS.weekday);
  expect(await gapUnderModeRow(page)).toBeGreaterThanOrEqual(0);
});

test('with reduced motion nothing animates', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await openPage(page, '/', { waitUntil: 'commit' });
  await expect(headline(page)).toBeVisible();
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
  expect(running).toBe(0);
  await context.close();
});

test('on a wide screen the poster sits in a centred column of 390 to 480 px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 }); // high enough for its art at full size: lower, it is held sideways
  await openAt(page, DAYS.weekday);
  const box = await page.locator('h1').boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(390);
  expect(box!.width).toBeLessThanOrEqual(480);
  expect(Math.abs(box!.x + box!.width / 2 - 640)).toBeLessThanOrEqual(1);
});

// Point 6: the unbuilt screens' buttons do nothing yet, but must not break anything.
// Beat, Poster wall, Help, Solve it and Find them are built: they must open their screen, however often
// they are pressed, and one Back must return to the very same poster.
// The first drawing writes "0" where a later one writes "0.00", and may leave out a
// transform that moves nothing (scale 1, there and back); the picture is the same.
const plain = (html: string) => html
  .replace(/-?\d+\.\d+/g, (n) => String(Number(n)))
  .replace(/ transform="translate\((\S+) (\S+)\) scale\(1\) translate\(-\1 -\2\)"/g, '');
// The speaker works too, but changes its name (sound.e2e.ts).
const UNBUILT = CONTROLS.filter((c) => !c.startsWith('Sound') && c !== 'Help' && c !== 'Poster wall' && c !== 'Beat' && c !== 'Run');
for (const [kind, iso] of Object.entries(DAYS)) {
  const main = kind === 'sunday' ? 'Find them' : 'Solve it';
  test(`${kind}: tapping, double tapping and pressing every button leaves the page intact`, async ({ page }) => {
    const errors = watchErrors(page);
    await openAt(page, iso);
    // While tiles slide in they go without the parts that reach under each other, so wait until they have arrived.
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('path[data-bare]')].filter((p) => p.getAttribute('d') === p.getAttribute('data-bare')).length)).toBe(0);
    const before = await page.locator('main').innerHTML();
    const url = page.url();
    for (const name of UNBUILT) {
      const b = page.getByRole('button', { name, exact: true });
      await b.tap();
      await b.dblclick();
      await b.click({ clickCount: 5, delay: 0 });
      await b.focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Space');
    }
    await expect(headline(page)).toBeVisible();
    expect(await screenName(page)).toBe(kind === 'sunday' ? 'sunday-poster' : 'daily-poster');
    expect(page.url()).toBe(url);
    expect(await page.locator('main').innerHTML()).toBe(before);

    const opens: [string, string][] = [['Beat', 'beat-poster'], ['Run', 'run-start'], ['Poster wall', 'wall'], ['Help', 'help'], [main, kind === 'sunday' ? 'sunday-rules' : 'daily-board']];
    for (const [name, screen] of opens) {
      const b = page.getByRole('button', { name, exact: true });
      const presses: (() => Promise<void>)[] = [
        () => b.tap(), () => b.dblclick(), () => b.click({ clickCount: 5, delay: 0 }),
        async () => { await b.focus(); await page.keyboard.press('Enter'); },
        async () => { await b.focus(); await page.keyboard.press('Space'); },
      ];
      for (const press of presses) {
        // A poster ignores a tap on the same spot for 400 ms after it opens.
        await page.waitForTimeout(450);
        await press();
        await expect(page.locator('html')).toHaveAttribute('data-screen', screen);
        expect(page.url()).toBe(url);
        await page.goBack();
        await expect(page.locator('html')).toHaveAttribute('data-screen', `${kind === 'sunday' ? 'sunday' : 'daily'}-poster`);
        // The art is fitted to its room a frame after the screen is up.
        await expect.poll(async () => plain(await page.locator('main').innerHTML())).toBe(plain(before));
      }
    }
    expect(errors).toEqual([]);
  });
}

test('Back after tapping around leaves the site rather than looping', async ({ page }) => {
  await page.goto('about:blank');
  await openPage(page, '/');
  await expect(headline(page)).toBeVisible();
  for (const name of UNBUILT) await page.getByRole('button', { name, exact: true }).click();
  // Each built screen costs exactly one Back.
  for (const name of ['Beat', 'Run', 'Poster wall', 'Help', 'Solve it']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-screen', 'daily-poster');
    await page.goBack();
    await expect(page.locator('html')).toHaveAttribute('data-screen', 'daily-poster');
  }
  await page.goBack();
  expect(page.url()).toBe('about:blank');
});

for (const [width, height] of [[320, 568], [360, 800], [375, 667], [390, 844]] as const) {
  test(`the main button sits in the same place on every day of 2027 at ${width} x ${height}, without scrolling`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date('2027-01-01T12:00:00'));
    await openPage(page, '/');
    await expect(headline(page)).toBeVisible();
    const places: Record<string, string> = {};
    const seen = new Set<string>();
    for (let d = 1; d <= 365; d++) {
      const day = new Date(2027, 0, d, 12);
      await page.clock.setFixedTime(day);
      const [at, date] = await page.evaluate(() => {
        window.dispatchEvent(new Event('focus')); // the poster moves to the new day
        document.dispatchEvent(new Event('visibilitychange'));
        return new Promise<[string, string]>((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
          const r = [...document.querySelectorAll('main button')].at(-1)!.getBoundingClientRect();
          const e = document.documentElement;
          const scrolls = e.scrollHeight > innerHeight || e.scrollWidth > innerWidth ? ', page scrolls' : '';
          done([`top ${Math.round(r.top)}, left ${Math.round(r.left)}, right ${Math.round(r.right)}, height ${Math.round(r.height)}${scrolls}`, document.querySelector('main')!.innerText.match(/\d+\s(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*/)?.[0] ?? '']);
        })));
      });
      places[at] ??= date;
      seen.add(date);
    }
    expect(seen.size, 'every day was really shown').toBe(365);
    expect(Object.keys(places), JSON.stringify(places)).toHaveLength(1);
    expect(Object.keys(places)[0]).not.toContain('scrolls');
  });
}

for (const [iso, short, full] of [['2027-01-09T12:00:00', 'Sat 9 January', 'Saturday 9 January'],
  ['2027-01-10T12:00:00', 'Sun 10 January', 'Sunday 10 January']] as const) {
  test(`the poster shows "${short}", while screen readers and the page title get "${full}"`, async ({ page }) => {
    await openAt(page, iso);
    const seen = page.getByText(short, { exact: true });
    await expect(seen).toBeVisible();
    expect(await seen.evaluate((e) => e.getBoundingClientRect().width)).toBeGreaterThan(80);
    // The full date is only for screen readers, so it takes no room on screen.
    expect(await page.getByText(full, { exact: true }).evaluate((e) => e.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
    const heard = await page.locator('main').ariaSnapshot();
    expect(heard).toContain(full);
    expect(heard).not.toContain(short);
    await expect(page).toHaveTitle(new RegExp(full));
  });
}

// Hidden in the first release, back since step 7.
test('every mode row offers The Run, and help explains it', async ({ page }) => {
  for (const s of ['daily-poster', 'sunday-poster', 'beat-poster', 'run-start', 'wall', 'help']) {
    await openPage(page, `/?screen=${s}`);
    await expect(page.locator('html')).toHaveAttribute('data-screen', s);
    await expect(page.getByRole('navigation', { name: 'Modes' }).getByRole('button', { name: 'Run', exact: true }), s).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: 'The Run' })).toBeVisible();
});
