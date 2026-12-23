// Home: today's poster, a Daily or a Sunday. `home: true` lets it change at midnight.
import { isSunday, today } from '../game/daily';

export function homeRoute() {
  const day = today();
  return { name: isSunday(day) ? 'sunday-poster' : 'daily-poster', params: { day, home: true } };
}
