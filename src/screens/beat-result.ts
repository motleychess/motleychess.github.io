// How a game of Beat my deal ended: "Won in 24", "Lost to a rook", "Nobody wins", and for a dare "Beat by three",
// "Dead even" and "Missed by two". Also "Broken link", for a dare that cannot be read.
import {
  boardRoute, brokenView, nextDeal, resultView, SAMPLES, todaysRoute,
  type Broken, type Choice, type Result, type ResultName, type ResultView,
} from '../game/beat';
import { contrast } from '../game/palettes';
import { applyTheme } from '../ui/theme';
import { button, buttonRow } from '../ui/controls';
import { openDareSheet } from '../ui/dare-sheet';
import { drawPiece, posterArt } from '../ui/poster';
import { dateRow, fallenKing, matePicture, named, picture, resultFrame, type Picture } from '../ui/result';
import { ignoreRepeatTap } from '../ui/taps';
import type { Route, Nav, Screen } from '../router';

// The lighter stripe, for your king: your pieces are white, and nearly every set has white in it.
const lighter = ([, a, b]: readonly string[]) => (contrast(a!, '#ffffff') < contrast(b!, '#ffffff') ? a! : b!);
// A draw: both kings still stand.
const twoKings = (yours: string, theirs: string): Picture => picture({ top: 32, rise: [156, 200] },
  drawPiece('k', yours, 'translate(-22 32) scale(2)'), drawPiece('k', theirs, 'translate(150 172) scale(1.3)'));

function pictureOf(v: ResultView, name: ResultName, { deal }: Result) {
  const { inks } = v.style.palette;
  if (v.art) return matePicture(v.art.piece, v.art.fill, v.art.king, true);
  if (name === 'beat-draw') return twoKings(lighter(inks), inks[0]!);
  const art = posterArt({ piece: deal.piece, n: deal.n, style: v.style, lines: v.lines });
  if (v.style.flip) art.classList.add('flip');
  return art;
}

const go = (nav: Nav, to: Route) => nav.go(to.name, to.params);

// beat-dare is beat-won with the sheet open, for its picture only.
type Params = Result & { sheet?: string };

export const beatResult = (screen: ResultName | 'beat-dare'): Screen<Params> => {
  const name = screen === 'beat-dare' ? 'beat-won' : screen;
  return {
    sample: () => SAMPLES[screen],
    title: (p) => resultView(name, p).lines.join(' '),
    render(p, nav) {
      const v = resultView(name, p), P = v.style.palette, sender = p.dare?.name;
      applyTheme(P);
      const dare = (from: HTMLElement) => openDareSheet(frame, { deal: p.deal, moves: p.moves, from, cover: frame.querySelector<SVGGraphicsElement>('.headline'), sample: p.sheet });
      const choice = ({ text, does }: Choice, kind: 'main' | 'second') => {
        const b = button(text, kind, () => (does === 'send' ? dare(b) : go(nav, does === 'again' ? boardRoute(p) : nextDeal(p))));
        return b;
      };
      const main = choice(v.main, 'main');
      const frame = resultFrame({
        row: dateRow(v.left, v.right, sender), lines: v.lines, ink: P.ink, picture: pictureOf(v, name, p),
        note: v.note.map((line) => named(line, sender)), actions: buttonRow(choice(v.second, 'second'), main),
      });
      frame.classList.add('deal');
      if (p.sheet !== undefined) queueMicrotask(() => { if (frame.isConnected) dare(main); });
      return ignoreRepeatTap(frame);
    },
  };
};

export const dareBroken: Screen<Broken> = {
  sample: () => SAMPLES['dare-broken'],
  title: () => 'Broken link',
  render(p, nav) {
    const v = brokenView(p), P = v.palette;
    applyTheme(P);
    const frame = resultFrame({
      row: dateRow(v.left), lines: v.lines, ink: P.ink,
      picture: picture({ top: 157, rise: null }, fallenKing(P.inks[0]!, 22, 157, 1.9)),
      note: v.note.map((line) => [line]), actions: buttonRow(button(v.main, 'main', () => go(nav, todaysRoute()))),
    });
    frame.classList.add('deal');
    return ignoreRepeatTap(frame);
  },
};
