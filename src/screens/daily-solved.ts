// Daily result: "Second try", or "Shown it" when the answer was shown. The mating piece large, the fallen king at its
// foot, the note, and the streak with the time to the next puzzle. Share sends the poster, and once that day's Beat
// deal is won, a dare to beat it too.
import { puzzleOf, samplePuzzle, today, type DailyPuzzle } from '../game/daily';
import { dareMessage, dealOfDay } from '../game/beat';
import { inWords, resultHeadline, SAMPLE_SHOWN, SAMPLE_SOLVED, solvedNote, streakNote, type SolvedParams } from '../game/puzzle';
import { dailyCard, type WonDeal } from '../game/share';
import { store } from '../store';
import { applyTheme } from '../ui/theme';
import { matePicture, resultPoster } from '../ui/result';
import { ignoreRepeatTap } from '../ui/taps';
import { h } from '../ui/dom';
import { MINUTE, timeWords, untilChange, untilNext } from '../ui/countdown';
import type { Screen } from '../router';

const SAMPLE_LEFT = 432 * MINUTE; // "7 h 12 min", as in the mockups

// The second line: "Streak: six days. Next in 7 h 12 min.", or "Next puzzle in 7 h 12 min." with no streak. The time
// is there only on the result of today's puzzle, and goes when the clock passes midnight. It is kept up to date each
// minute in a box as wide as its longest form, so the lines never break anew during the day; the streak keeps to one
// line too, so it always starts the line. A shown day with a streak says "Streak stays at six days." alone, as the
// time would take the note to three lines.
function streakLine(p: SolvedParams, frameLeft: (stop: () => void) => void): (string | Node)[] {
  const n = p.streak, days = `${inWords(n)} ${n === 1 ? 'day' : 'days'}`;
  const lead = n ? h('span', { class: 'nowrap' }, p.shown ? `Streak stays at ${days}.` : streakNote(n)) : null;
  if ((n && p.shown) || (!p.sample && p.day !== today())) return lead ? [lead] : [];
  const time = h('span', { class: 'next' + (lead ? '' : ' alone') }), gap = document.createTextNode(' ');
  const set = (ms: number) => { time.textContent = `${lead ? 'Next' : 'Next puzzle'} in ${timeWords(ms)}.`; };
  if (p.sample) set(SAMPLE_LEFT);
  else {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (today() !== p.day) { // a new day: the next puzzle is out
        time.remove(); gap.remove();
        window.dispatchEvent(new Event('resize')); // the note fits itself again
        return;
      }
      const ms = untilNext();
      set(ms);
      timer = setTimeout(tick, untilChange(ms));
    };
    tick();
    frameLeft(() => clearTimeout(timer));
  }
  return lead ? [lead, gap, time] : [time];
}

// That day's Beat deal, if it has been won: the best count, and a dare link for it with no name.
function wonDeal(p: SolvedParams): WonDeal | undefined {
  if (p.sample) return undefined;
  const deal = dealOfDay(p.day), best = store().get().beat.best[deal.armies];
  if (!best || best > 99) return undefined; // dares stop at 99
  return { moves: best, url: dareMessage({ deal, moves: best, name: '', href: location.href }).url, today: p.day === today() };
}

function render(p: SolvedParams, nav: Parameters<Screen<SolvedParams>['render']>[1]): HTMLElement {
  const P = ((p.sample ? samplePuzzle : puzzleOf)(p.day) as DailyPuzzle).style.palette;
  applyTheme(P);
  const stops: (() => void)[] = [];
  const frame = resultPoster({
    label: 'Daily', day: p.day, lines: resultHeadline(p.tries, p.shown), ink: P.ink,
    ...matePicture(p.matePiece, P.inks[1]!, P.inks[0]!),
    note: [[solvedNote(p.firstPiece, p.firstTo, p.matePiece)], streakLine(p, (stop) => stops.push(stop))].filter((line) => line.length),
    card: dailyCard(p, location.href, wonDeal(p)),
    smallFirst: true, // two lines at 19 px, else the same two at 16 px
  }, nav);
  frame.addEventListener('leave', () => stops.forEach((stop) => stop()));
  return ignoreRepeatTap(frame);
}

const title = (p: SolvedParams) => resultHeadline(p.tries, p.shown).join(' ');
export const dailySolved: Screen<SolvedParams> = { sample: () => SAMPLE_SOLVED, title, render };
// daily-shown: "Shown it", for review (no picture in design/screens/).
export const dailyShown: Screen<SolvedParams> = { sample: () => SAMPLE_SHOWN, title, render };
