// The Sunday result: "Found in nine". The poster lit up, the looks against par, and the streak.
import { foundHeadline, foundNote, SAMPLE_FOUND, SAMPLE_OVER_PAR, type FoundParams } from '../game/hunt';
import { sundayCard } from '../game/share';
import { TILES_H } from '../ui/art';
import { BLACK, gridArt, sundayTheme } from '../ui/hidden';
import { resultPoster } from '../ui/result';
import { ignoreRepeatTap } from '../ui/taps';
import type { Screen } from '../router';

type Name = 'sunday-found' | 'sunday-over-par';
export const foundName = (p: FoundParams): Name => (p.looks <= p.par ? 'sunday-found' : 'sunday-over-par');

const TOP = 432 - TILES_H; // it ends at 432

export const sundayFound = (name: Name): Screen<FoundParams> => ({
  sample: () => (name === 'sunday-found' ? SAMPLE_FOUND : SAMPLE_OVER_PAR),
  title: (p) => foundHeadline(p.looks).join(' '),
  render(p, nav) {
    sundayTheme();
    return ignoreRepeatTap(resultPoster({
      label: 'Sunday special', day: p.day, lines: foundHeadline(p.looks), ink: BLACK.ink,
      art: gridArt(p.pieces, p.artDay, true, TOP), box: { top: TOP, rise: null, tiles: TILES_H }, note: foundNote(p).map((t) => [t]),
      card: sundayCard(p, location.href),
    }, nav));
  },
});
