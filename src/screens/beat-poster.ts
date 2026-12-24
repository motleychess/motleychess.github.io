// The posters a game of Beat my deal starts from: "Eight pawns" on your own deal, and "Beat 24" when a friend dares you.
import { boardOf, boardRoute, nextDeal, posterView, SAMPLES, styleOf, type Table } from '../game/beat';
import { applyTheme } from '../ui/theme';
import { heldAs, posterArt } from '../ui/poster';
import { armyStrip } from '../ui/army';
import { button, buttonRow, modeRow } from '../ui/controls';
import { goMode } from '../ui/home';
import { onLookAgain } from '../ui/look-again';
import { dateRow } from '../ui/result';
import { sounds } from '../ui/sounds';
import { ignoreRepeatTap } from '../ui/taps';
import { tuneButton } from '../ui/tune';
import { h } from '../ui/dom';
import type { Nav, Screen } from '../router';

function render(t: Table, nav: Nav): HTMLElement {
  const { deal, dare } = t, style = styleOf(deal), board = boardOf(deal);
  applyTheme(style.palette);
  const { lines, left, right } = posterView(t);

  // "Play for 1.6×" or "Carry on". A dare in progress also offers a way out of it.
  let main = '';
  const actions = buttonRow();
  const fill = () => {
    const now = posterView(t).main;
    if (now === main) return;
    main = now;
    const next = (text: string, how: 'go' | 'replace') => button(text, 'second', () => { if (how === 'replace') sounds.deal(); const to = nextDeal(t); nav[how](to.name, to.params); });
    const second = !dare ? next('Reroll', 'replace') : now === 'Carry on' && next('New deal', 'go');
    const to = boardRoute(t);
    actions.replaceChildren(...(second ? [second] : []), button(now, 'main', () => nav.go(to.name, to.params)));
  };
  fill();

  const key = `${dare ? 'dare' : 'deal'} ${deal.armies}`, tune = tuneButton();
  const frame = h('div', { class: 'frame poster deal side' + heldAs(deal.piece, style) },
    dare ? dateRow(left, right, dare.name) : modeRow({ current: 'beat', go: (to) => goMode(nav, to, { deal }) }),
    h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, posterArt({ piece: deal.piece, n: deal.n, style, lines, key, tune })),
    tune,
    h('div', { class: 'armies' }, armyStrip(board, true, 'You'), armyStrip(board, false, 'Them')),
    actions);
  onLookAgain(frame, fill); // the game may have gone on, or ended, in another tab
  sounds.poster({ el: frame, key, piece: deal.piece, n: deal.n, board, dare: !!dare });
  return ignoreRepeatTap(frame);
}

export const beatPoster = (name: 'beat-poster' | 'dare-open'): Screen<Table> => ({
  sample: () => SAMPLES[name],
  title: (t) => posterView(t).lines.join(' '),
  render,
});
