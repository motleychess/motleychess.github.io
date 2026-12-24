import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dayNumber, expectScreen, headline, solveIt, solvePuzzle, watchErrors, openPage, reloadPage } from './helpers';
import { button, hunts, settle, solveHunt } from './hunt';

// Step 4, offline use. The build is served from a subfolder, as on GitHub Pages, by a
// server that each test can stop.

test.use({ serviceWorkers: 'allow' });
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

class Site {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'motley-'));
  private server?: http.Server;
  port = 0;
  sent = 0; // bytes, uncompressed
  received = 0; // bytes as a player gets them: GitHub Pages sends text compressed, and fonts and pictures as they are
  constructor() { fs.cpSync(dist, this.folder, { recursive: true }); }
  get url() { return `http://localhost:${this.port}/motley-chess/`; }
  async start() {
    this.server = http.createServer((q, a) => {
      const at = new URL(q.url!, 'http://x').pathname;
      const file = path.join(this.folder, at.replace('/motley-chess/', '/').replace(/\/$/, '/index.html'));
      if (!at.startsWith('/motley-chess/') || !fs.existsSync(file)) { a.writeHead(404).end(); return; }
      const body = fs.readFileSync(file);
      this.sent += body.length;
      this.received += /\.(html|js|css|json|webmanifest|svg)$/.test(file) ? gzipSync(body).length : body.length;
      a.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'text/plain', 'cache-control': 'max-age=600' }).end(body); // as GitHub Pages
    });
    await new Promise<void>((done) => this.server!.listen(this.port, done));
    this.port = (this.server.address() as AddressInfo).port;
  }
  async stop() {
    this.server?.closeAllConnections();
    await new Promise<void>((done) => (this.server ? this.server.close(() => done()) : done()));
    this.server = undefined;
  }
  /** Publishes a new version: another script name, page and service worker. */
  publish() {
    const old = fs.readdirSync(path.join(this.folder, 'assets')).find((f) => f.endsWith('.js'))!;
    const code = fs.readFileSync(path.join(this.folder, 'assets', old), 'utf8');
    fs.rmSync(path.join(this.folder, 'assets', old));
    fs.writeFileSync(path.join(this.folder, 'assets', 'index-New00000.js'), `${code}\nwindow.version = 2;`);
    for (const f of ['index.html', 'sw.js']) {
      const file = path.join(this.folder, f);
      fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll(old, 'index-New00000.js').replace(/VERSION = "\w+"/, 'VERSION = "second"'));
    }
  }
}

let site: Site;
test.beforeEach(async () => { site = new Site(); await site.start(); });
test.afterEach(async () => { await site.stop(); fs.rmSync(site.folder, { recursive: true, force: true }); });

async function visit(page: Page, iso: string) {
  await page.clock.setFixedTime(new Date(iso));
  await openPage(page, site.url);
  await expect(headline(page)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
}

test('after one visit everything works with the server gone', async ({ page }) => {
  const errors = watchErrors(page);
  await visit(page, '2027-01-20T12:00:00');
  await site.stop();
  await reloadPage(page);
  await expect(headline(page)).toHaveAccessibleName('Seven bishops');
  expect(await page.evaluate(() => [...document.fonts].map((f) => f.status))).toEqual(['loaded', 'loaded']);

  await page.clock.setFixedTime(new Date('2027-01-24T12:00:00')); // another day, a Sunday
  await reloadPage(page);
  await expectScreen(page, 'sunday-poster');
  await settle(page);
  await button(page, 'Find them').tap();
  await settle(page);
  await button(page, 'Got it').tap();
  await settle(page);
  await solveHunt(page, hunts[(dayNumber(2027, 1, 24) - dayNumber(2027, 1, 3)) / 7]!);
  await settle(page);
  await button(page, 'Your posters').tap();
  await settle(page);
  await page.getByRole('button', { name: /^Friday 15 January/ }).tap();
  await settle(page);
  await solveIt(page).tap();
  await solvePuzzle(page, 2027, 1, 15);
  await settle(page);
  await button(page, 'Share').tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  await settle(page);
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Save image').tap()]);
  expect(file.suggestedFilename()).toBe('motley-chess-15-january.png');
  expect(errors).toEqual([]);
});

test('a new version arrives on the next load, does not break a second tab, and then works offline', async ({ page, context }) => {
  const errors = watchErrors(page);
  const version = () => page.evaluate(() => (window as unknown as { version?: number }).version);
  await visit(page, '2027-01-20T12:00:00');
  const other = await context.newPage();
  await visit(other, '2027-01-20T12:00:00');
  site.publish();
  await reloadPage(page);
  await expect(headline(page)).toBeVisible();
  expect(await version()).toBe(2);
  await other.getByRole('button', { name: 'Poster wall' }).tap();
  await expectScreen(other, 'wall');
  await other.close();
  await reloadPage(page);
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).map((k) => k.split('|').at(-1)))).toEqual(['second']);
  await site.stop();
  await reloadPage(page);
  await expect(headline(page)).toHaveAccessibleName('Seven bishops');
  expect(await version()).toBe(2);
  expect(errors).toEqual([]);
});

for (const [kind, setup] of Object.entries({
  refused: () => { ServiceWorkerContainer.prototype.register = async () => { throw new DOMException('no', 'SecurityError'); }; },
  missing: () => { delete (Navigator.prototype as unknown as Record<string, unknown>)['serviceWorker']; },
})) {
  test(`with service workers ${kind} the site still works, without errors`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(setup);
    await openPage(page, site.url, { waitUntil: 'load' });
    await button(page, 'Poster wall').tap();
    await expectScreen(page, 'wall');
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
  });
}

test('the first visit, with what is stored for offline, is under 300 KB as a player receives it', async ({ page }) => {
  await visit(page, '2027-01-20T12:00:00');
  await page.waitForTimeout(500);
  console.log(`first visit: ${site.received} bytes received, ${site.sent} uncompressed`);
  expect(site.received).toBeGreaterThan(80_000);
  expect(site.received).toBeLessThan(300_000); // SPEC "Targets"
});

test('the manifest is valid, its icons load at their size, and Chrome would install it', async ({ page, context }) => {
  await visit(page, '2027-01-20T12:00:00');
  const cdp = await context.newCDPSession(page);
  expect((await cdp.send('Page.getAppManifest')).errors).toEqual([]);
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
  const href = await page.locator('link[rel=manifest]').evaluate((l: HTMLLinkElement) => l.href);
  const manifest = await (await page.request.get(href)).json() as { start_url: string; icons: { src: string; sizes: string }[] };
  expect(new URL(manifest.start_url, href).href).toBe(site.url);
  expect(manifest.icons.length).toBeGreaterThan(0);
  for (const i of manifest.icons) {
    const png = await (await page.request.get(new URL(i.src, href).href)).body();
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(i.sizes);
  }
});
