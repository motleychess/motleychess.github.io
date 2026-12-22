import '@fontsource/anton';
import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import { dayNumber, headline, posterSVG, styleOfTheDay } from '../kit/src/poster.js';
import { sundayArt } from '../kit/src/hidden.js';
import table from '../kit/data/headlines.json';
import daily from '../kit/data/puzzles.json';
import sundays from '../kit/data/sundays.json';

// Placeholder for step 1 of the build plan: today's poster and nothing else. Replace it with real screens.
const day = Math.max(dayNumber(), daily.firstDay);
const app = document.querySelector<HTMLElement>('#app')!;
const isSunday = (day + 3) % 7 === 6;

if (isSunday) {
  const puzzle = sundays.puzzles[Math.floor((day - sundays.firstDay) / 7) % sundays.puzzles.length]!;
  const art = sundayArt(puzzle, day, false);
  app.innerHTML = `<svg viewBox="0 268 390 372" role="img" aria-label="${puzzle.pieces.length} hidden">${art.paths.map((p) => `<path d="${p.d}" fill="${p.fill}" transform="${p.tf}"/>`).join('')}${art.numbers.map((n) => `<text x="${n.x}" y="${n.y}" font-size="${n.size}" fill="${n.fill}" text-anchor="middle" font-family="Anton" font-weight="400">${n.text}</text>`).join('')}</svg>`;
} else {
  const puzzle = daily.puzzles[(day - daily.firstDay) % daily.puzzles.length]!;
  app.innerHTML = posterSVG({ piece: puzzle.piece, n: puzzle.n, style: styleOfTheDay(day), lines: headline(puzzle.piece, puzzle.n), table, foot: 'Mate in two.' });
}
