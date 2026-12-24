import { test, expect, type Page } from '@playwright/test';
import { headline, tapMove, watchErrors, openPage, reloadPage } from './helpers';

// Point 4: blocked, full and empty storage must not break the page.

const setups: Record<string, () => void> = {
  'blocked (getter throws)': () => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
  },
  'missing (null)': () => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { return null; } });
  },
  'every method throws': () => {
    for (const k of ['getItem', 'setItem', 'removeItem', 'key', 'clear'] as const) {
      (Storage.prototype as unknown as Record<string, unknown>)[k] = () => { throw new DOMException('blocked', 'SecurityError'); };
    }
  },
  'full (setItem throws QuotaExceededError)': () => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  },
  'full of junk from elsewhere and a future version': () => {
    try {
      for (const k of ['motley', 'motley-chess', 'motley:v1', 'motley-chess:v1', 'store', 'state']) {
        localStorage.setItem(k, k.length % 2 ? '{not json' : '{"version":999,"daily":"x","streak":-1}');
      }
    } catch { /* ignore */ }
  },
  empty: () => { try { localStorage.clear(); } catch { /* ignore */ } },
};

async function useEverything(page: Page) {
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await page.getByRole('button', { name: 'Beat', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-screen', 'beat-poster');
  await page.goBack();
  await expect(headline(page)).toHaveAccessibleName('Five bishops');
  for (const [name, title] of [['Poster wall', 'January'], ['Help', 'How it works']] as const) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(headline(page)).toHaveAccessibleName(title);
    await page.goBack();
    await expect(headline(page)).toHaveAccessibleName('Five bishops');
  }
  await page.getByRole('button', { name: 'Solve it', exact: true }).click();
  await tapMove(page, 45, 46); // a wrong first move on 2 January, so the site writes
  await expect(headline(page)).toHaveAccessibleName('Not that one');
}

for (const [label, setup] of Object.entries(setups)) {
  test(`storage ${label}: the poster shows and buttons do not throw`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(setup);
    await page.clock.install({ time: new Date('2027-01-02T12:00:00') });
    await openPage(page, '/');
    await expect(headline(page)).toHaveAccessibleName('Five bishops');
    await useEverything(page);
    await reloadPage(page);
    await expect(headline(page)).toHaveAccessibleName('Five bishops');
    expect(errors).toEqual([]);
  });
}
