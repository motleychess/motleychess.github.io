import { expect, test, vi } from 'vitest';
import { PALETTES } from '../kit/src/poster.js';
import { heard, KEYS, Sound } from '../src/sound';

test('every colour set has a key, and every key is sane', () => {
  for (const { name } of PALETTES) {
    const k = KEYS[name];
    expect(k, name).toBeDefined();
    expect(k!.mode).toHaveLength(7);
    expect(k!.chords).toHaveLength(4);
  }
});
test('the game still works where there is no sound', () => {
  const s = new Sound(true);
  expect(() => { s.wake(); s.setColours('Pink'); s.move('n', 12); s.moment('mate'); s.playTune(Array(64).fill(null)); s.setHidden(true); s.setOn(false); s.setOn(true); s.stopTune(); }).not.toThrow();
  expect(s.playing).toBe(false);
});
test('a full board is thinned out, not a drum roll', () => {
  const b = [...'rqnkbbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPNBRQKNBN'];
  const row = (r: number, pass: number) => b.slice(0, 8).map((_, c) => heard(b, r * 8 + c, pass));
  expect(row(1, 0).filter((h) => h.c && !h.ghost)).toHaveLength(3);
  expect(row(1, 1).every((h) => h.ghost)).toBe(true);
  expect(row(2, 0).filter((h) => h.c)).toHaveLength(4);
  expect(row(0, 0)[0]!.level).toBeLessThan(0.7);
  expect(heard([...'R' + '.'.repeat(63)], 0).level).toBe(1);
});
test('sounds and music never play together', () => {
  vi.useFakeTimers();
  let made = 0;
  const param = () => new Proxy({}, { get: () => () => undefined, set: () => true });
  const node = (): any => new Proxy({ connect: (n: any) => n, disconnect() {}, start() {}, stop() {} } as any, { get: (t, k) => t[k] ?? (t[k] = param()), set: (t, k, v) => ((t[k] = v), true) });
  class Fake { sampleRate = 100; currentTime = 0; state = 'running'; destination = node(); createGain = node; createConvolver = node; createDynamicsCompressor = node; createBiquadFilter = node; createBufferSource = () => (made++, node()); createOscillator = () => (made++, node()); createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }); }
  vi.stubGlobal('AudioContext', Fake);
  const s = new Sound(true);
  s.wake();
  s.move('n', 3); expect(made).toBeGreaterThan(0);
  s.playTune(Array(64).fill(null), { loops: Infinity });
  made = 0;
  s.select('q', 3); s.move('n', 3); s.moment('capture'); s.moment('check');
  expect(made).toBe(0);
  expect(s.playing).toBe(true);
  s.moment('mate');
  expect(s.playing).toBe(false);
  expect(made).toBeGreaterThan(0);
  vi.unstubAllGlobals(); vi.useRealTimers();
});
