# Motley Chess starter kit

The tested parts of Motley Chess: poster drawing, chess rules, a year of puzzles and the challenge link.
No dependencies. Read this with the design specification; the spec explains why, this shows exactly what.

| File | What it is |
| --- | --- |
| `src/poster.js` | Silhouettes, nine colour sets, poster composition, day-based generator, poster as SVG |
| `src/chess.js` | Legal moves, check, mate, draw by no moves, mate-in-two solver, placeholder opponent |
| `src/link.js` | Pack and unpack a Beat my deal link |
| `data/puzzles.json` | 365 daily puzzles, 1 January to 31 December 2027, each with one winning first move |
| `src/hidden.js` | Hidden army, the Sunday special: clues, checking, poster art |
| `data/sundays.json` | 52 Sunday puzzles for 2027, solvable by logic alone |
| `data/headlines.json` | Font size and positions for 434 headlines in Anton: `[size, x1, y1, x2, y2]`, relative to the headline block |
| `tools/check.mjs` | Proves the data is sound. Takes two to three minutes |
| `tools/check-sundays.mjs` | Proves every Sunday has one answer and needs no guess |
| `tools/generate-puzzles.c`, `tools/generate-sundays.c` | Find new puzzles |
| `brand/` | Wordmark, app icons and link preview, ready to use |
| `demo.html` | Eight posters drawn by the kit |

## Try it

    npx serve
    # open demo.html

    npm run check

## Good to know

- `board` is 64 entries, a8 first and h1 last. Capitals are the player, `null` is empty.
- A puzzle has `from` and `to` (the only winning first move), `piece` and `n` (for the poster) and `kind` (difficulty).
- Sundays use `sundays.json`. The Sunday entries in `puzzles.json` are spares.
- `reply()` looks one move ahead. It is repeatable, which Beat my deal needs, but too weak for The Run.
- `chess.js` does not include the 50-move or repetition draws. They need game history, so add them in game state.
- More puzzles: `gcc -O3 tools/generate-puzzles.c -o generate && ./generate 4000 > raw.txt`. Change the seed `S` first, or you get the same ones. Each line is board, from, to, featured piece, its count, is check, is capture, number of replies, pieces on the board, your points, their points. They still need picking and dating.
- Anton and Archivo are not included. Download both from Google Fonts and bundle them; both use the SIL Open Font License.
