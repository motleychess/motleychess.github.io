// npm run shots [name ...]  Takes a picture of each built screen, to compare with design/screens/. Names without a
//   picture there are taken too, if the site has them.
// npm run shots -- --sideways [name ...]  The same, held sideways: four phones and three low desktop windows, saved in shots/sideways/<name>-<w>x<h>.png.
// npm run shots -- --set=Neon [--look=bands] [--sideways] [name ...]  The same in one colour set (and look), as every set
//   in the kit is made to look like it and every sample deal or run takes the look; saved in shots/sets/<Set>[-<look>]/.
//   Black stays itself, as Sundays and the wall's unsolved days use it.
// A screen counts as built when /?screen=<name> shows it and sets data-screen="<name>" on <html>.
import { mkdirSync, readdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
const args = process.argv.slice(2), side = args.includes('--sideways'), opt = (k) => args.find((a) => a.startsWith('--' + k + '='))?.split('=')[1];
// Named screens with no picture in design/screens/ (samples kept for review, such as daily-shown) are taken too.
const set = opt('set'), look = opt('look'), only = args.filter((a) => !a.startsWith('--')), all = readdirSync('design/screens').filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4));
const names = only.length ? only : all;
if (!names.length) { console.error('No such screen in design/screens'); process.exit(1); }
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' }); await server.listen();
const SIZES = side ? [[844, 390], [568, 320], [667, 375], [932, 430], [1288, 643], [1440, 800], [1920, 900]] : [[390, 844]];
const dir = (set ? 'shots/sets/' + set + (look ? '-' + look : '') + '/' : 'shots/') + (side ? 'sideways/' : '');
// Makes every set in the kit the one asked for, and every sample look take the look asked for, then shows the screen again.
const recolour = (page) => page.evaluate(async ([set, look]) => {
  const { PALETTES } = await import('/kit/src/poster.js'), want = PALETTES.find((P) => P.name === set);
  if (!want) throw new Error('No such set ' + set);
  const copy = JSON.parse(JSON.stringify(want));
  for (const P of PALETTES) { if (P.name === 'Black') continue; /* Sundays and days not solved on the wall */ for (const k of Object.keys(P)) delete P[k]; Object.assign(P, JSON.parse(JSON.stringify(copy))); }
  if (look) {
    const seen = new Set(), walk = (o) => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); if ('paletteIndex' in o) { o.art = look; o.tiles = look === 'tiles'; } Object.values(o).forEach(walk); };
    for (const m of ['/src/game/beat.ts', '/src/game/run.ts']) walk((await import(m)).SAMPLES);
  }
  history.replaceState(null, ''); dispatchEvent(new PopStateEvent('popstate', { state: null }));
}, [set, look]);
const browser = await chromium.launch();
mkdirSync(dir, { recursive: true });
let built = 0;
for (const [width, height] of SIZES) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  for (const n of names) {
    await page.goto(server.resolvedUrls.local[0] + '?screen=' + n);
    await page.evaluate(() => document.fonts.ready);
    if (!(await page.waitForFunction((id) => document.documentElement.dataset.screen === id, n, { timeout: 5000 }).catch(() => null))) { console.log('not built yet  ' + n); continue; }
    if (set && !n.startsWith('sunday-')) { await recolour(page); await page.evaluate(() => document.fonts.ready); }
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // what fits itself after a resize
    const path = dir + n + (side ? `-${width}x${height}` : '') + '.png';
    await page.screenshot({ path }); built++; console.log(path);
  }
  await page.close();
}
console.log(built + ' of ' + names.length * SIZES.length + ' built');
await browser.close(); await server.close();
