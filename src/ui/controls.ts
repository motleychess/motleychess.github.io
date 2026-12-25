// Buttons and the mode row. Square corners, flat colour.
import { dateLine } from '../game/daily';
import { h, s } from './dom';
import { liveRegion } from './live';
import { sounds } from './sounds';
import type { SoundSetting } from '../store';

export type Mode = 'daily' | 'beat' | 'run';

// The main button is filled and about twice as wide as the secondary one, which is outlined.
export function button(text: string, kind: 'main' | 'second', onclick?: () => void): HTMLButtonElement {
  return h('button', { type: 'button', class: 'btn btn-' + kind, onclick }, text);
}

export const ASKING = 3000; // ms that a two-tap button stays armed

export interface TwoTap {
  text: string; // "Resign", "Reroll", "New deal"
  spoken: string; // said on the first tap: "Tap again to end your game."
  named: string; // its name while armed, for screen readers: "Tap again to resign"
  asks?: () => boolean; // whether this tap needs a second one; always, if left out
  armed?: boolean; // opens as after a first tap, and stays so (for samples)
  go(): void;
  say(words: string): void;
}

// A secondary button that asks before it does something that cannot be undone: the first tap turns it into "Tap again"
// for a few seconds, and a second tap in that time does it. The second tap of a quick double tap is not one: it comes
// too soon (SETTLE), as on a board's buttons (ui/taps.ts ignoreRepeats). Both labels always take their room in it, so it
// is as wide as the longer and nothing moves when they change: while it is normal, style.css holds the room of "Tap
// again" from data-armed, so no hidden words are left in the page. say(''): the spoken question goes then too.
const SETTLE = 400; // ms
export function twoTapButton({ text, spoken, named, asks = () => true, armed = false, go, say }: TwoTap): HTMLButtonElement {
  let timer: ReturnType<typeof setTimeout> | undefined, at = 0;
  const again = h('span', {});
  const calm = (quiet = false) => {
    clearTimeout(timer);
    again.textContent = '';
    timer = undefined;
    b.classList.remove('is-asking');
    b.removeAttribute('aria-label');
    if (!quiet) say('');
  };
  const arm = (ms: number) => {
    at = performance.now();
    again.textContent = 'Tap again';
    b.classList.add('is-asking');
    b.setAttribute('aria-label', named);
    timer = setTimeout(calm, ms);
  };
  const b = button('', 'second', () => {
    if (timer) {
      if (performance.now() - at < SETTLE) return; // the second half of a double tap
      calm(true);
      return go();
    }
    if (!asks()) return go();
    arm(ASKING);
    say(spoken);
  });
  b.classList.add('two-tap');
  b.dataset.armed = 'Tap again';
  b.append(h('span', {}, text), again);
  if (armed) { arm(2 ** 31 - 1); at = -Infinity; }
  return b;
}

// "Sat 9 January", so it keeps to one line beside the button. Screen readers get the whole weekday.
export const shortDate = (day: number): Node[] => {
  const full = dateLine(day);
  return [h('span', { 'aria-hidden': 'true' }, full.replace(/^(\w{3})\w*/, '$1')), h('span', { class: 'visually-hidden' }, full)];
};

export function buttonRow(...children: (Node | false | null)[]): HTMLElement {
  return h('div', { class: 'actions' }, ...children);
}

const gridIcon = () => s('svg', { viewBox: '0 0 20 20', width: 20, height: 20, 'aria-hidden': 'true' },
  ...[[0, 0], [11.5, 0], [0, 11.5], [11.5, 11.5]].map(([x, y]) => s('rect', { x: x!, y: y!, width: 8.5, height: 8.5, fill: 'currentColor' })));

// Sounds, music or off: a speaker, a note and a crossed-out speaker, each in a 22 x 22 box.
const SPEAKER: Record<SoundSetting, string> = {
  sounds: 'M1 7.500h4.500L12 2v18l-6.500-5.500H1zM14.500 6.500l1.600-1.600a8.600 8.600 0 0 1 0 12.200l-1.600-1.600a6.300 6.300 0 0 0 0-9z',
  music: 'M7 2h13v12.5a3.5 3.5 0 1 1-3-3.46V7h-7v9.5a3.5 3.5 0 1 1-3-3.46z',
  off: 'M1 7.500h4.500L12 2v18l-6.500-5.500H1zM14 8.600l1.600-1.600 2.400 2.400 2.400-2.400L22 8.600 19.600 11l2.400 2.400-1.600 1.600-2.400-2.400-2.400 2.400L14 13.400l2.400-2.400z',
};
const SETTING: Record<SoundSetting, string> = { sounds: 'sounds on', music: 'music on', off: 'off' };

// Each tap goes on to the next setting. Only the icon and the label change. say: speaks to screen readers.
function speaker(say: (text: string) => void): HTMLElement {
  const path = s('path', { fill: 'currentColor' });
  const button = h('button', { type: 'button', class: 'mode-icon', onclick: () => say(`Sound: ${SETTING[sounds.next()]}`) },
    s('svg', { viewBox: '0 0 22 22', width: 22, height: 22, 'aria-hidden': 'true' }, path));
  button.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }); // held down it is one press
  sounds.follow(() => {
    path.setAttribute('d', SPEAKER[sounds.setting()]);
    button.setAttribute('aria-label', `Sound: ${SETTING[sounds.setting()]}`);
  });
  return button;
}

// The same button alone, in the top right corner of a board. It comes first on the screen, before the headline, as the top
// row does on a poster. So Tab goes from the headline to the board as before, and back to this one.
export const cornerSpeaker = (say: (text: string) => void) => h('div', { class: 'corner' }, speaker(say)); // say: the board's own

export interface ModeRowOpts { current?: Mode; go: (to: Mode | 'wall' | 'help') => void }

// Daily, Beat and Run, the current one underlined (none on help), then the sound, the poster wall and help.
export function modeRow({ current, go }: ModeRowOpts): HTMLElement {
  const tab = (m: Mode, label: string) => h('button', { type: 'button', class: 'mode', 'aria-current': m === current ? 'page' : undefined, onclick: () => go(m) }, label);
  const { el: live, say } = liveRegion('span');
  return h('nav', { class: 'mode-row', 'aria-label': 'Modes' },
    tab('daily', 'Daily'), tab('beat', 'Beat'), tab('run', 'Run'),
    h('span', { class: 'mode-gap' }),
    h('span', { class: 'mode-icons' },
      speaker(say), live,
      h('button', { type: 'button', class: 'mode-icon', 'aria-label': 'Poster wall', onclick: () => go('wall') }, gridIcon()),
      h('button', { type: 'button', class: 'mode-icon mode-help', 'aria-label': 'Help', onclick: () => go('help') }, '?')));
}
