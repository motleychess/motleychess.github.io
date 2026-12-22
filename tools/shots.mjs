// npm run shots [name ...]  Takes a picture of each built screen, to compare with design/screens/.
// A screen counts as built when /?screen=<name> shows it and sets data-screen="<name>" on <html>.
import { mkdirSync, readdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
const only = process.argv.slice(2), names = readdirSync('design/screens').filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)).filter((n) => !only.length || only.includes(n));
if (!names.length) { console.error('No such screen in design/screens'); process.exit(1); }
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
mkdirSync('shots', { recursive: true });
let built = 0;
for (const n of names) {
  await page.goto(server.resolvedUrls.local[0] + '?screen=' + n);
  await page.evaluate(() => document.fonts.ready);
  if (!(await page.waitForFunction((id) => document.documentElement.dataset.screen === id, n, { timeout: 1500 }).catch(() => null))) { console.log('not built yet  ' + n); continue; }
  await page.screenshot({ path: 'shots/' + n + '.png' }); built++; console.log('shots/' + n + '.png');
}
console.log(built + ' of ' + names.length + ' built');
await browser.close(); await server.close();
