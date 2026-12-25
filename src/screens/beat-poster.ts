// The posters a game of Beat my deal starts from: "Eight pawns" on your own deal, and "Beat 24" when a friend dares you.
// Reroll and New deal leave the game in progress, so while there is one they ask for a second tap, and then end it.
import { allMoves } from '../../kit/src/chess.js';
import { boardOf, boardRoute, endMatch, endsGame, nextDeal, posterView, SAMPLES, saveMatch, styleOf, type Table } from '../game/beat';
import { newGame, play } from '../game/game';
import type { Move } from '../game/puzzle';
import { applyTheme } from '../ui/theme';
import { heldAs, posterArt } from '../ui/poster';
import { armyStrip } from '../ui/army';
import { button, buttonRow, modeRow, twoTapButton } from '../ui/controls';
import { goMode } from '../ui/home';
import { liveRegion } from '../ui/live';
import { onLookAgain } from '../ui/look-again';
import { dateRow } from '../ui/result';
import { sounds } from '../ui/sounds';
import { ignoreRepeatTap } from '../ui/taps';
import { markReroll, takeReroll, toBoard } from '../ui/to-board';
import { h } from '../ui/dom';
import type { Nav, Screen } from '../router';

// armed: a sample with a game in progress and its Reroll or New deal tapped once.
type Params = Table & { armed?: true };

function render(p: Params, nav: Nav): HTMLElement {
  const { armed, ...t } = p, { deal, dare } = t, style = styleOf(deal), board = boardOf(deal);
  applyTheme(style.palette);
  const { lines, left, right } = posterView(t);
  const quick = takeReroll(); // this poster came from a reroll
  const key = `${dare ? 'dare' : 'deal'} ${deal.armies}`;
  const { el: live, say } = liveRegion();

  // "Play for 1.6×" or "Carry on". A dare in progress also offers a way out of it.
  let main = '';
  const actions = buttonRow();
  const fill = () => {
    const now = posterView(t).main;
    if (now === main) return;
    main = now;
    const next = (text: string, how: 'go' | 'replace') => twoTapButton({
      text, spoken: 'Tap again to end your game.', named: 'Tap again to end your game', armed: !!armed && now === 'Carry on', say,
      asks: () => endsGame(t, 'next'),
      go() {
        const to = nextDeal(t); // before the game ends: from a game on another day's deal, today's comes first
        if (endsGame(t, 'next')) endMatch(undefined, deal);
        if (how === 'replace') { sounds.deal(); markReroll(); }
        nav[how](to.name, to.params);
      },
    });
    const second = !dare ? next('Reroll', 'replace') : now === 'Carry on' && next('New deal', 'go');
    const to = boardRoute(t);
    actions.replaceChildren(...(second ? [second] : []), button(now, 'main', () => toBoard(frame, { piece: deal.piece, n: deal.n, key, quick }, () => nav.go(to.name, to.params))));
  };
  fill();

  const frame = h('div', { class: 'frame poster deal side' + heldAs(deal.piece, style) },
    dare ? dateRow(left, right, dare.name) : modeRow({ current: 'beat', go: (to) => goMode(nav, to, { deal }) }),
    h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, posterArt({ piece: deal.piece, n: deal.n, style, lines, key })),
    h('div', { class: 'armies' }, armyStrip(board, true, 'You'), armyStrip(board, false, 'Them')),
    actions, live);
  onLookAgain(frame, fill); // the game may have gone on, or ended, in another tab
  sounds.poster({ el: frame, key, piece: deal.piece, n: deal.n, board: dare ? undefined : board, dare: !!dare });
  return ignoreRepeatTap(frame);
}

// A sample's game in progress, one move in, kept with the sample (never saved).
export function sampleInProgress(t: Table): void {
  const b = boardOf(t.deal);
  saveMatch(play(newGame(b, { undo: !t.dare }), ...(allMoves(b, true)[0] as Move)), t);
}

export const beatPoster = (name: 'beat-poster' | 'dare-open'): Screen<Params> => ({
  sample: () => SAMPLES[name],
  title: (t) => posterView(t).lines.join(' '),
  render,
});

// beat-armed and dare-armed: the game in progress ("Carry on"), with Reroll or New deal tapped once.
export const beatArmed = (name: 'beat-poster' | 'dare-open'): Screen<Params> => ({
  ...beatPoster(name),
  sample: () => { sampleInProgress(SAMPLES[name]); return { ...SAMPLES[name], armed: true }; },
});
