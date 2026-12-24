// Daily result: "Second try". The mating piece large, the fallen king at its foot, the note and the streak.
import { puzzleOf, samplePuzzle, type DailyPuzzle } from '../game/daily';
import { resultHeadline, SAMPLE_SOLVED, solvedNote, streakNote, type SolvedParams } from '../game/puzzle';
import { dailyCard } from '../game/share';
import { applyTheme } from '../ui/theme';
import { matePicture, resultPoster } from '../ui/result';
import { ignoreRepeatTap } from '../ui/taps';
import type { Screen } from '../router';

export const dailySolved: Screen<SolvedParams> = {
  sample: () => SAMPLE_SOLVED,
  title: (p) => resultHeadline(p.tries).join(' '),
  render(p, nav) {
    const P = ((p.sample ? samplePuzzle : puzzleOf)(p.day) as DailyPuzzle).style.palette;
    applyTheme(P);
    return ignoreRepeatTap(resultPoster({
      label: 'Daily', day: p.day, lines: resultHeadline(p.tries), ink: P.ink,
      ...matePicture(p.matePiece, P.inks[1]!, P.inks[0]!),
      note: [solvedNote(p.firstPiece, p.firstTo, p.matePiece), streakNote(p.streak)].filter(Boolean),
      card: dailyCard(p, location.href),
    }, nav));
  },
};
