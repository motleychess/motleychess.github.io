# Motley Chess

<p align="center"><img src="public/brand/wordmark.svg" alt="Motley" width="480"></p>

Chess with random, unfair armies. Every deal prints its own poster.

**[Play Motley Chess](https://motleychess.github.io/)**

<a href="https://motleychess.github.io/"><img src="docs/screens.png" alt="Four phone screens from Motley Chess: the daily puzzle poster, a Beat my deal board mid-game, the piece pick in The Run and the month's wall of posters" width="100%"></a>

## The game

| Mode | What you do |
| --- | --- |
| Daily | One mate-in-two puzzle a day, the same for everyone |
| Sunday special | Hunt a hidden army by logic |
| Beat my deal | Win with an unfair army in as few moves as you can, then dare a friend to do better |
| The Run | One army, round after round. Pieces you lose are gone for good |

There are no accounts, trackers, cookies or servers. Progress is saved in your browser, and the game works offline once opened.

## Development

You need Node.js 22.12 or newer.

```sh
npm install
npm run dev          # local site
npm run check        # types, unit tests, puzzle checks and build

npx playwright install chromium
npx playwright test -c e2e   # browser tests
```

## Repository structure

| Path | Contents |
| --- | --- |
| `src/` | Screens, game state, the computer opponent and styles |
| `kit/` | Poster drawing, chess rules, puzzles and dare links |
| `test/`, `e2e/` | Unit and browser tests |
| `design/` | Screen designs |
| `docs/SPEC.md` | Specification: rules, screens, colour and type |
| `tools/` | Build and check tools |

Built with TypeScript and Vite, without a UI framework.

## License

Copyright © 2026-2027 Georgios Hadjiantonis. All rights reserved, see [LICENSE](LICENSE). You may play the game and share what it produces for personal, non-commercial purposes. The Anton and Archivo fonts are under the SIL Open Font License 1.1 ([Anton](public/OFL-Anton.txt), [Archivo](public/OFL-Archivo.txt)).
