// Home: today's poster, a Daily or a Sunday. `home: true` lets it change at midnight.
import { beatHome, type Deal } from '../game/beat';
import { isSunday, today } from '../game/daily';
import type { Nav } from '../router';
import type { Mode } from './controls';

export function homeRoute() {
  const day = today();
  return { name: isSunday(day) ? 'sunday-poster' : 'daily-poster', params: { day, home: true } };
}

// The Daily tab on a day's poster: from a past day (or a sample, which has none) to today's. On today's it does nothing.
export function goDaily(nav: Nav, day?: number) {
  const to = homeRoute();
  if (day !== to.params.day) nav.go(to.name, to.params);
}

// The Beat tab: the game in progress, or today's deal. On that very poster it does nothing.
export function goBeat(nav: Nav, deal?: Deal) {
  const to = beatHome();
  if (deal?.armies !== (to.params as { deal: Deal }).deal.armies) nav.go(to.name, to.params);
}

// Where each button of the mode row leads. on: the day or the deal of the poster it stands on.
export function goMode(nav: Nav, to: Mode | 'wall' | 'help', on: { day?: number; deal?: Deal } = {}) {
  if (to === 'daily') goDaily(nav, on.day);
  else if (to === 'beat') goBeat(nav, on.deal);
  else nav.go({ run: 'run-start', wall: 'wall', help: 'help' }[to]);
}
