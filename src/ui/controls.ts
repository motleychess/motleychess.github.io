// Buttons and the mode row. Square corners, flat colour.
import { h, s } from './dom';

export type Mode = 'daily' | 'beat' | 'run';

// The main button is filled and about twice as wide as the secondary one, which is outlined.
export function button(text: string, kind: 'main' | 'second', onclick?: () => void): HTMLButtonElement {
  return h('button', { type: 'button', class: 'btn btn-' + kind, onclick }, text);
}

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
    tab('daily', 'Daily'), tab('beat', 'Beat'), tab('run', 'Run'),
    h('span', { class: 'mode-gap' }),
    h('button', { type: 'button', class: 'mode-icon', 'aria-label': 'Poster wall', onclick: () => go('wall') }, gridIcon()),
    h('button', { type: 'button', class: 'mode-icon mode-help', 'aria-label': 'Help', onclick: () => go('help') }, '?'));
}
