// "Take one": three panels, each one button, with a piece to add to the army. Or none, for double the next score.
import type { Piece } from '../game/daily';
import { pickView, SAMPLES, takeOne, type RunAt } from '../game/run';
import { applyTheme, panelInk, panelOrder } from '../ui/theme';
import { button, buttonRow } from '../ui/controls';
import { offerPanel } from '../ui/offer';
import { headPicture } from '../ui/poster';
import { dateRow } from '../ui/result';
import { sounds } from '../ui/sounds';
import { openStage } from '../ui/run-stage';
import { ignoreRepeatTap } from '../ui/taps';
import { h } from '../ui/dom';
import type { Screen } from '../router';

export const runPick: Screen<RunAt> = {
  sample: () => SAMPLES['run-pick'],
  title: () => 'Take one',
  render: (at, nav) => openStage('run-pick', at, nav, (run) => {
    const { lines, left, right, offers, note, none, style } = pickView(run), P = style.palette, ink = panelOrder(P);
    applyTheme(P);
    const take = (piece: Piece | null) => () => { sounds.take(!!piece); const to = takeOne(at, piece); nav.back(to.name, to.params); };
    const el = h('div', { class: 'frame poster pick deal side' },
      dateRow(left, right),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, headPicture(lines, P.ink)),
      h('div', { class: 'offers', role: 'group', 'aria-label': 'Three pieces' },
        ...offers.map(({ piece, name }, i) => offerPanel(piece, name, P.inks[ink[i]!]!, panelInk(P, ink[i]!), take(piece)))),
      h('p', { class: 'pick-note' }, note),
      buttonRow(button(none, 'main', take(null))));
    return { el: ignoreRepeatTap(el) };
  }),
};
