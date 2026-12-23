import { afterEach, expect, test, vi } from 'vitest';
import { goDaily } from '../src/ui/home';

afterEach(() => vi.useRealTimers());

test('the Daily tab goes to today from a past day or a sample, and does nothing on today', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2027, 0, 10, 12));
  const go = vi.fn(), nav = { go, replace: vi.fn(), has: () => true };
  goDaily(nav, 20828);
  expect(go).not.toHaveBeenCalled();
  goDaily(nav, 20827);
  goDaily(nav);
  expect(go.mock.calls).toEqual(Array(2).fill(['sunday-poster', { day: 20828, home: true }]));
});
