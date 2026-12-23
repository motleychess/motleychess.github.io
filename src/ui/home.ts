// Home: today's poster, a Daily or a Sunday. `home: true` lets it change at midnight.
import { isSunday, today } from '../game/daily';
import type { Nav } from '../router';

export function homeRoute() {
  const day = today();
  return { name: isSunday(day) ? 'sunday-poster' : 'daily-poster', params: { day, home: true } };
}

// The Daily tab on a day's poster: from a past day (or a sample, which has none) to today's. On today's it does nothing.
export function goDaily(nav: Nav, day?: number) {
  const to = homeRoute();
  if (day !== to.params.day) nav.go(to.name, to.params);
}
