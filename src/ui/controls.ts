// Buttons and the mode row. Square corners, flat colour.
import { dateLine } from '../game/daily';
import { h, s } from './dom';

export type Mode = 'daily' | 'beat' | 'run';

// The Run comes in step 7. Until then its button and its part of help are hidden. True brings both back.
export const SHOW_RUN = false;

// The main button is filled and about twice as wide as the secondary one, which is outlined.
export function button(text: string, kind: 'main' | 'second', onclick?: () => void): HTMLButtonElement {
  return h('button', { type: 'button', class: 'btn btn-' + kind, onclick }, text);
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

export interface ModeRowOpts { current?: Mode; go: (to: Mode | 'wall' | 'help') => void }

// Daily, Beat and Run, the current one underlined (none on help), then the poster wall and help.
export function modeRow({ current, go }: ModeRowOpts): HTMLElement {
  const tab = (m: Mode, label: string) => h('button', { type: 'button', class: 'mode', 'aria-current': m === current ? 'page' : undefined, onclick: () => go(m) }, label);
  return h('nav', { class: 'mode-row', 'aria-label': 'Modes' },
    tab('daily', 'Daily'), tab('beat', 'Beat'), SHOW_RUN && tab('run', 'Run'),
    h('span', { class: 'mode-gap' }),
    h('button', { type: 'button', class: 'mode-icon', 'aria-label': 'Poster wall', onclick: () => go('wall') }, gridIcon()),
    h('button', { type: 'button', class: 'mode-icon mode-help', 'aria-label': 'Help', onclick: () => go('help') }, '?'));
}
