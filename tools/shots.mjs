// npm run shots [name ...]  Takes a picture of each built screen, to compare with design/screens/.
// npm run shots -- --sideways [name ...]  The same, held sideways: four phones and three low desktop windows, saved in shots/sideways/<name>-<w>x<h>.png.
// A screen counts as built when /?screen=<name> shows it and sets data-screen="<name>" on <html>.
import { mkdirSync, readdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
const args = process.argv.slice(2), side = args.includes('--sideways'), only = args.filter((a) => a !== '--sideways'), names = readdirSync('design/screens').filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)).filter((n) => !only.length || only.includes(n));
if (!names.length) { console.error('No such screen in design/screens'); process.exit(1); }
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' }); await server.listen();
const SIZES = side ? [[844, 390], [568, 320], [667, 375], [932, 430], [1288, 643], [1440, 800], [1920, 900]] : [[390, 844]], dir = side ? 'shots/sideways/' : 'shots/';
const browser = await chromium.launch();
mkdirSync(dir, { recursive: true });
let built = 0;
for (const [width, height] of SIZES) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  for (const n of names) {
    await page.goto(server.resolvedUrls.local[0] + '?screen=' + n);
    await page.evaluate(() => document.fonts.ready);
    if (!(await page.waitForFunction((id) => document.documentElement.dataset.screen === id, n, { timeout: 5000 }).catch(() => null))) { console.log('not built yet  ' + n); continue; }
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // what fits itself after a resize
    const path = dir + n + (side ? `-${width}x${height}` : '') + '.png';
    await page.screenshot({ path }); built++; console.log(path);
  }
  await page.close();
}
console.log(built + ' of ' + names.length * SIZES.length + ' built');
await browser.close(); await server.close();
