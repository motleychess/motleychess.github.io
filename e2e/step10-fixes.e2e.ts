import { test, expect, type Page } from '@playwright/test';
import { FOOTER, openPage } from './helpers';

// Step 10 review fixes: the margins of the boxed looks, upright and held sideways. Days from the day rule:
// 2 Jan 2027 Parade (five bishops), 5 Jan Sixteen (seven pawns), 9 Jan tiles (six knights), 12 Jan Bands, 6 Jan Board.

const DAYS = { parade: '2027-01-02', sixteen: '2027-01-05', tiles: '2027-01-09', bands: '2027-01-12', board: '2027-01-06' } as const;

/** The daily poster of a day: its look, where its art reaches, and where the column of words begins. */
async function posterOf(page: Page, size: { width: number; height: number }, day: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(size);
  await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
  await openPage(page, '/');
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page.evaluate(() => {
    const svg = document.querySelector<SVGSVGElement>('svg.poster-art')!, g = svg.querySelector('g[aria-hidden]')!, cover = g.lastElementChild;
    // What a reader sees: the shapes, without the parts that reach under the cover or past the foot of the window.
    const rs = [...g.querySelectorAll('path')].filter((p) => p !== cover).map((p) => p.getBoundingClientRect()).filter((r) => r.width > 0);
    const frame = document.querySelector('.frame')!;
    return {
      look: svg.dataset.look,
      left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)), top: Math.min(...rs.map((r) => r.top)),
      words: frame.getBoundingClientRect().left + parseFloat(getComputedStyle(frame).paddingLeft) + 18,
    };
  });
}

// design review: held sideways at 667 x 375, tiled art left a 23 px strip of background above it.
for (const size of [{ width: 667, height: 375 + FOOTER }, { width: 640, height: 360 + FOOTER }]) {
  for (const look of ['tiles', 'bands', 'board'] as const) {
    test(`held sideways at ${size.width} x ${size.height}, ${look} fill the height but 18 px, 18 px from the words`, async ({ page }) => {
      const at = await posterOf(page, size, DAYS[look]);
      expect(at.look).toBe(look);
      // Board fills its box from the front rank, so its top stands lower: only the words' margin is measured there.
      if (look !== 'board') expect(at.top, 'no strip thinner than the margin above the art').toBeCloseTo(18, 0);
      expect(at.words - at.right, 'the words keep their margin').toBeGreaterThanOrEqual(17.5);
    });
  }
}

// design review: Parade and Sixteen missed the 18 px side margin held sideways (13.0 at 568 x 320, 17.6 at 667 x 375,
// about 15 at 844 x 390), and stood at 19.8 upright at 430 x 932, where the headline and stripes are at 18.
for (const size of [{ width: 568, height: 320 }, { width: 667, height: 375 }, { width: 844, height: 390 }, { width: 430, height: 932 + FOOTER }, { width: 390, height: 844 + FOOTER }]) {
  for (const look of ['parade', 'sixteen'] as const) {
    test(`at ${size.width} x ${size.height}, ${look} keeps the 18 px margin at the side`, async ({ page }) => {
      const at = await posterOf(page, size, DAYS[look]);
      expect(at.look).toBe(look);
      expect(at.left).toBeCloseTo(18, 0);
      if (size.width > size.height) {
        expect(at.top, 'clear of the top of the window').toBeGreaterThanOrEqual(11);
        expect(at.words - at.right, 'clear of the words').toBeGreaterThanOrEqual(17.5);
      }
    });
  }
}
