// The time to the next puzzle on the Daily result: "7 h 12 min", "12 min". No seconds, and no page code, for the tests.
export const MINUTE = 60_000;

// Till the next local midnight, as today() counts days, in ms.
export function untilNext(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}

// Whole minutes, rounded up, so it never says 0 min.
export function timeWords(ms: number): string {
  const all = Math.max(1, Math.ceil(ms / MINUTE)), hours = Math.floor(all / 60), min = all % 60;
  return hours ? `${hours} h${min ? ` ${min} min` : ''}` : `${min} min`;
}

// How long until the words change: just after the minute shown has gone.
export const untilChange = (ms: number): number => ms - (Math.ceil(ms / MINUTE) - 1) * MINUTE + 20;
