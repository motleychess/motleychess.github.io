# Motley Chess: concept and design specification

22 December 2026

Motley Chess is chess with unfair, random armies, where every deal prints its own poster. It ships as a static site with no server: Daily and Beat my deal first, The Run second.

## Concept

The armies are random and unequal, and the unfairness is the point. Nobody can lean on memorised openings, so a beginner and a club player both have to look at the board.

Each deal is announced by a poster. Its picture is a literal count: “Six knights” shows six knights. The same poster is the start screen, the result and the thing people share.

**Principles**

- **The deal is the headline.** Say what the player was dealt before showing any controls.
- **The picture is the count.** Never draw more or fewer pieces than the headline says.
- **Same date, same everything.** Everyone gets the same position, colours and poster on the same day.
- **Few choices.** Three modes, no settings needed to start.

**Out of scope:** standard chess, a plain “play the computer” mode, accounts, online leaderboards, adverts and player-chosen themes.

The product must not use the name, wording or artwork of Really Bad Chess, the game that inspired it.

## Name and brand

The official name is **Motley Chess**. The short form is **Motley**. The line underneath is “Unfair chess, daily.”

| Place | Use |
| --- | --- |
| Web address, page title, repository | Motley Chess |
| Wordmark and conversation | Motley |
| Link preview, help | Motley Chess, with the line underneath |

- **Wordmark:** “Motley” in Anton, one letter per tile, in six background colours: cobalt, yellow, vermilion, green, pink, black. Keep that order and sentence case. Below 60 px tall, use the plain word in one colour.
- **App icon:** a red pawn with navy and white pawns behind it, on yellow. At 60 px and smaller, use the version with one pawn behind.
- **Link preview:** 1200 × 630 px, the name on the left and eleven pawns on the right.
- **On posters:** no logo. The headline is always the loudest thing. Shared images carry the name and web address in small type at the foot.

The files the site uses are in `public/brand/`.

## Game rules

Pieces move as in ordinary chess. Only the armies change.

| Rule | Behaviour |
| --- | --- |
| Sides | The player is always white, at the bottom, and moves first |
| Army size | 16 pieces each: one king plus 15 random pieces, filling the two back rows |
| Kings | Always on e1 and e8 |
| Pawns | May start on the back row. A two-square first move is allowed only from the second row (ranks 2 and 7) |
| Promotion | Always to a queen, with no menu |
| Castling, en passant | Not in the game |
| Win | Checkmate |
| Draw | No legal move while not in check. Add a draw after 50 moves each without a capture or pawn move, and on threefold repetition |
| Undo | Allowed in full games. Undoing does not refund the move count |

**Points.** Pawn 1, knight 3, bishop 3, rook 5, queen 9. The king counts as 0.

**Multiplier.** Their starting points divided by yours, shown to one decimal place. 53 against 31 is 0.6×; 25 against 57 is 2.3×. A weaker army pays more.

**Featured piece.** Each army has one, and it names the poster. Multiply each piece’s count by its weight and take the highest: pawn 0.5, knight 1, bishop 1, rook 1.1, queen 1.6.

## The three modes

### Daily

One puzzle a day, the same for everyone: white to play, mate in two. It should take a couple of minutes.

- The position comes from a game between random armies, so it always looks unfamiliar.
- Exactly one first move works. There is never a mate in one.
- A wrong first move slides back, the headline changes to “Not that one” and the try counts. There is no limit on tries.
- After the right first move, the opponent replies and the player finishes the mate. Any mating move is accepted.
- The result headline is the number of tries: “First try”, “Second try”, and “Got there” from six onwards.
- After three wrong tries, **Show me** takes the place of Poster. It plays the mate, and the result reads “Shown it”. A shown day neither adds to nor breaks the streak, and stays dark on the wall like an unsolved day. Sundays have no Show me.
- The first time the board is opened, its note reads “Tap a piece, then its square.” until the first move.
- Difficulty climbs through the week. Monday’s answer is a check with few replies, midweek’s is a capture, and Friday’s and Saturday’s is a quiet move.
- A day counts towards the streak if it is started on its own date and solved before the end of the next day, even if the next day’s puzzle is solved first. Sundays too. Past days stay playable from the wall, but a day started late never counts.
- Today’s result counts down to the next puzzle on its streak line: “Streak: six days. Next in 7 h 12 min.”. Share also carries a dare once that day’s Beat my deal deal is won.

### Sunday special: Hidden army

On Sundays the Daily is a different game. An army is hiding on a 6 × 6 board, and the player works out where from how the pieces attack. It counts towards the streak like any other Daily.

- The poster names the size of the army: “Four hidden”. The player is told which pieces they are, such as a queen, a rook and two knights.
- Four squares start open. An open square shows how many hidden pieces attack it. Pieces block each other, as in chess.
- Tapping a closed square opens it and costs one look.
- Opening a square with a piece on it wakes the piece. It is revealed and costs three extra looks.
- To place a piece, pick it from the tray and tap a closed square. Tapping a placed piece picks it up again.
- **Check** works once every piece is placed. A wrong check costs one look, and numbers that do not fit turn red.
- The result is the number of looks: “Found in nine”. Fewer is better, and each puzzle has a par.
- The rules screen, “How to hunt”, shows the first time only and stays available from help.

Sundays always use the Black colour set. The poster's 3 × 3 grid is 360 px high and stands on the same line as other days' tiles. It hides its pieces in dark tiles and lights them up once solved. A missed Sunday stays dark on the wall until it is played.

### Beat my deal

A full game with unfair armies, won in as few moves as possible, then sent to a friend as a dare.

1. The mode opens on the shared deal of the day. **Reroll** gives a fresh random deal, without limit.
2. The player wins in 24 moves. The poster reads “Won in 24” and offers **Dare a friend**.
3. The friend opens the link and sees “Beat 24”, with the same armies, side and colours.
4. The result is “Beat by three”, “Dead even” or “Missed by two”. **Send it back** creates a new link with the better score.

- The deal of the day follows the week: their points divided by yours run 0.7 on Monday, then 0.8, 0.9, 1.0, 1.15 and 1.35, up to 1.6 on Sunday.
- The opponent must always answer the same position with the same move. Otherwise two players’ move counts cannot be compared.
- Only wins can be sent. Undo is off when answering a dare.
- Scores in links cannot be verified. That is fine between friends, and the reason there is no leaderboard.

### The Run

Keep one army alive for as many rounds as possible. Losses are permanent.

1. Round one starts with a normal 16-piece random army.
2. Win, and only the surviving pieces go on. A promoted queen stays a queen.
3. Between rounds, **Take one** offers three different pieces from knight, bishop, rook and queen. Choose one, or take none and double the next round’s score.
4. The next opponent is stronger: 20 points in round one, 4 more each round, capped at 75.
5. A loss or a draw ends the run: “Fell at seven”.

- Survivors are set out again before each round, king on e1, strongest pieces nearest the king, back row first.
- A round is worth its number: round five scores 5, or 10 after taking none.
- Undo is off. The run is saved after every move, so closing the page never loses it.
- **Resign** is on the run's board. The first tap turns it into “Tap again to resign” for a few seconds; a second tap ends the run as a loss, on the run end screen. The other modes have no Resign.
- One colour set and one look last the whole run. As pieces are lost the poster shows fewer pieces, in that look.

## Screens and flow

*Diagram: Each mode starts on a poster and ends on a poster (screen flow · three modes, highlighted boxes are posters)*

Daily\
Beat my deal\
The Run\
Puzzle poster\
Board\
Result poster\
Poster wall\
Deal poster\
Board\
Result poster\
Friend: Beat 24\
Round poster\
Board\
Take one\
Fell at seven\
win\
next round\
loss or draw

The app opens straight on today’s Daily poster, not on a menu. Every screen is drawn in `design/screens/`.

| Screen | Headline | Content | Actions |
| --- | --- | --- | --- |
| Daily poster | “Six knights” | Date, art, both armies, “White to play. Mate in two.” | Solve it |
| Daily result | “Second try” | Large picture of the mating piece, fallen king, streak | Share, Poster wall |
| Deal poster | “Eight rooks” | Art, both armies with points | Reroll, Play for 0.6× |
| Board | “Your move”, “Their turn”, “Knight to move”, “Check on you” | Large picture of the selected or last-moved piece, points, board | Undo, Poster |
| Win | “Won in 24” | Mating piece, fallen king, multiplier | Dare a friend, New deal |
| Loss | “Lost to a pawn” | Dark version of the colour set | Same deal, New deal |
| Dare received | “Beat 24” | Sender’s name, art, both armies | Take the dare |
| Dare result | “Beat by three”, “Dead even”, “Missed by two” | Both move counts | Send it back, New deal |
| Round poster | “Round one”, then “Four left” | Art, both armies, lost pieces at 22% opacity | Play round five |
| Take one | “Take one” | Three full-height colour panels, one piece each | Choose, or take none and score double |
| Run end | “Fell at seven” | The piece that gave mate, best run | Share, New run |
| Poster wall | “December” | Three posters per row, date and result on each | Open a day |

**Footer.** Every screen has a footer pinned to its foot: “© Georgios Hadjiantonis” at the left (“© G. Hadjiantonis” below 560 px wide), links to the source code and the licence at the right, on one line. The screen above it is that much lower, and where a page is longer than the window the footer stays in view. It is there as soon as the loading screen has gone, with no transition, in the set’s background and text colours. On short phones the words above a board are smaller and closer to make room; the squares are not. In windows held sideways, and on desktops, the board fills the height down to the footer, so it is 44 px smaller. It is the one place with text under 16 px: 14 px, regular weight.

**Getting between modes.** Each mode’s first poster has a row at the very top: Daily, Beat and Run in the 17 px text style, with the current one underlined. A grid icon opens the poster wall and a question mark opens help. On the Daily poster, the date and “Mate in two” sit beside the button.

**Smaller screens.** A dare sheet asks for an optional name and offers Copy link and Send dare. A draw reads “Nobody wins”. A damaged dare reads “Broken link” and offers today’s deal. Help reads “How it works”. All are drawn in `design/screens/`.

**Sunday screens**

| Screen | Headline | Content | Actions |
| --- | --- | --- | --- |
| Sunday poster | “Four hidden” | Dark grid with true numbers, which pieces are hiding | Find them |
| Rules, first time only | “How to hunt” | Three short rules with small examples | Got it |
| Hunt | “Open a square”, “Nobody attacks”, “Queen to place”, “Knight placed”, “Woke the rook”, “All four placed”, “Not quite” | Large number or piece, looks so far, board, tray | Poster, Check |
| Found | “Found in nine” | The poster lit up, par, streak | Your posters, Share |

These are drawn in `design/screens/`.

### Loading screen

The loading screen plays in full every time the site opens, and cannot be skipped. It takes about three seconds and ends on the first screen, usually today’s poster.

Six tiles fill the screen, one for each letter of Motley, in the wordmark’s colours and order. Each letter turns into a chess piece: M king, o pawn, t rook, l bishop, e queen, y knight.

| Moment | Starts at | What happens |
| --- | --- | --- |
| Dealt | 0.1 s | Tiles slide in, 70 ms apart |
| The name | 0.8 s | The tiles read Motley |
| Turning | 1.1 s | Letters roll up and pieces replace them, 80 ms apart |
| Today’s colour | 2.2 s | The tile in the screen’s background colour empties and grows to fill the screen |
| The poster | 2.8 s | Headline, art and controls rise into place |

- **It plays once per opening.** Moving between modes, or coming back to a page that is still open, does not play it again.
- **No matching tile:** the tiles are Cobalt, Yellow, Vermilion, Green, Pink and Black. For every other set (Violet, Sky, Paper, Lilac, Mint, Maroon, Peach, Lemon, Ice, Olive, Rust, Plum, Hero, Gamma, Villain, Armour, Blockbuster, Neon and Noir), the black tile changes to the day’s colour first. On Sundays the black tile takes over as it is. A dare uses its own colours.
- **Not ready in time:** letters and pieces keep swapping. After 8 seconds a line appears below the tiles, which make room for it: "Still dealing. Your connection is slow." It always leaves on the pieces, never on the letters.
- **Failed:** "The deal didn’t arrive. Check your connection." with a Try again button.
- **Wide screens:** three tiles across and two down.
- **Reduced motion:** the name shows without moving, then the poster.

The tiles are drawn in the page itself, with letters as shapes, so they appear before any font or code has arrived.

### Sound

Every piece is an instrument, and the board is the tune. All sound is made in code while the game runs, by `src/sound.ts`: no audio files, about 8 KB compressed.

| Piece | Instrument |
| --- | --- |
| Pawn | Woodblock |
| Knight | Two hooves |
| Bishop | A marimba bar that slides |
| Rook | Drum and bass |
| Queen | A rolled chord |
| King | A low gong |

- **A move** plays the piece's instrument. Files further right sound higher, so a game makes its own melody. The opponent sounds lower and quieter.
- **The tune** reads the board like a page, a8 to h1, one sixteenth note per square, with a quiet bass and brush underneath.
- **A full board** would be a drum roll, then silence. Four rules prevent that:
  - Three or more neighbours of the same kind share a beat: the first and every third play, the rest are a soft shaker.
  - Every second time through, pawns in a line only shake.
  - The more pieces in two rows, the quieter each one.
  - An empty row faintly repeats the big pieces from two or four rows above.
- **Sounds or music, never both.** With Music chosen, moves make no sound of their own; the tune changing is what you hear. Checkmate, a win, a loss or a draw stops the tune, then plays alone.
- **Each colour set** has its own key, speed and four chords, so the same day sounds the same for everyone.
- **When the tune plays:** only with Music chosen. In Beat my deal and The Run it plays instead of move sounds, follows the board and changes with every move. Never on the boards of the Daily or of Sundays. A tap on the art of a poster does nothing.
- **Sounds during play** are on to begin with. A speaker button steps through Sounds, Music and Off, and the choice is saved. It stands in the top row of the posters, the wall and help, and in the top right corner of every board, at the same height and margin. Turning sound on plays the name: king, pawn, rook, bishop, queen, knight.
- **The loading screen is silent on the website.** Browsers block sound until the first tap. Where sound is allowed it would play: six cards, the six pieces as they turn, then the day's chord as the colour fills the screen.
- **A poster arriving** plays one soft note for each piece in the picture, so six knights are six notes, ending on the knight's own sound.
- **Menus are quiet otherwise.** Buttons tick like a card; the wall and help slide open and shut. Scrolling makes no sound.
- **With Music chosen,** each poster with a speaker button plays its own tune twice as it arrives. Music never plays on a screen without that button. Sundays play only the bass and brush, so nothing hidden is given away.
- **Never sound alone.** Everything heard is also shown and announced to screen readers.
- Reduced motion does not change sound.

## Poster system

Every poster is one silhouette repeated in flat colour, once per piece held. It has one of six looks: stripes, tiles, Parade, Sixteen, Bands or Board. The code that draws it is in the starter kit (`src/poster.js`) and should be used as it is.

**Frame.** Design at 390 × 844 px. Side margins are 18 px. The art and headline share the top 640 px; the armies and buttons sit below.

| Zone | Headline high | Headline low |
| --- | --- | --- |
| Date or mode line | y 22 | y 22 |
| Headline block | y 54 to 266 | y 446 to 658 |
| Art | y 268 to 640 | y 60 to 432 |
| Armies and points | y 664 to 730 | y 664 to 730 |
| Buttons, 58 px tall | y 758 to 816 | y 758 to 816 |

**Stripes: one recipe per piece**

| Piece | Composition |
| --- | --- |
| Knight | Heads step right and slightly down. The front one is complete; the rest show as stripes. No eye: the knight is a plain silhouette |
| Bishop | Upright, stepping right on one baseline. The front one shows its notch, filled with the background colour |
| Pawn | As the bishop. The front pawn takes the accent colour |
| Rook | Never striped. Rooks use any of the other five looks |
| Queen | As the bishop. Pieces behind lose their right-hand crown point so the front crown stays clean |

**Tiles: one recipe for every piece**

- Each piece has its own coloured tile. All tiles on a poster are the same size, and so are all pieces.
- Every other piece is upside down, like playing cards. The one at the bottom left stands upright (bottom right when the poster faces the other way).
- The grid, across and down: 1 × 1 for one piece, 1 × 2 for two, 2 × 2 up to four, 3 × 2 up to six, 3 × 3 up to nine, 4 × 3 up to twelve, 5 × 3 up to fifteen.
- The grid is 360 px high and stands on the same line as striped art: y 280 to 640, or 72 to 432 with the headline low. The gap to the headline is then at least 14 px in both.
- Rows fill from the bottom. Places left over show the background, at the top.
- Each piece is centred on its foot, so two pieces standing foot to foot meet exactly.
- A piece has at least 3.5:1 contrast with its tile, in every set.

**Parade, Sixteen, Bands and Board.** Like tiles, these four use the art area from y 280 to 640 (72 to 432 with the headline low), keep the 18 px margins where they stand whole, and never stretch a piece. Each shows the count, 1 to 12, for every piece.

- **Parade:** the pieces side by side in balanced rows, fuller rows at the front, a gap of 8% of their height between them, in the set's inks that stand out from the background.
- **Sixteen:** an army's sixteen places in a 4 × 4 grid, filling from the front rank. Pieces held take the set's inks; the other places take the set's quiet `tone`, about 1.45:1 from the background. On a lost result, where the art colour is drawn but is under 3:1 from the background (Hero, Blockbuster, Cobalt, Green, Olive, Rust, Violet), the tone is taken on the way toward white instead, so empty places do not look like held ones in a paler shade.
- **Bands:** one band of colour for each piece across the full width, with one large piece cut out of them in the background colour, standing on the art's bottom line.
- **Board:** a corner of a chessboard, 3 × 2, 4 × 3 or 5 × 4 squares, with at least one empty rank. Pieces fill from the front rank; a piece on a dark square is white and one on a light square is the opponent colour, so no piece stands on a square of its own colour. Paper and Vermilion have their own Board squares. On a won result, where the set's light square is under 1.6:1 from the won background (Villain, Armour, Blockbuster, Vermilion, Paper, Ice), the board takes its own squares, from the won background toward the opponent colour: light is the first that is 1.6:1 from the background, dark the next that is 1.2:1 from light.

**Which look is used.** The day decides, the same for everyone: the six looks come up equally often, in shuffled blocks of six days. Rooks never get stripes; a rook day that would be striped picks one of the other five. Rerolled deals and The Run use the same odds, The Run keeps one look for the whole run, and a dare link carries the look.

**What varies:** the piece, the count (1 to 12), the look, the colour set, facing left or right, and headline high or low.

**What never varies**

- Pieces are never stretched. Width and height always scale together.
- Flat colour only: no gradients, shadows, outlines, textures or rounded corners.
- Art may run off the sides, but never under the headline.
- One silhouette set everywhere: poster, board, army strips and results.

## Colour

Colours are predefined sets, never mixed at random. Each colour in a set has one job, so any piece works in any set.

| Set | Background | Text | Front piece | Stripe 1 | Stripe 2 | Light square | Dark square | Opponent |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Cobalt | #2f3ce0 | #ffffff | #0e1145 | #ffc53d | #ffffff | #5f6dff | #4351f0 | #0e1145 |
| Yellow | #ffc53d | #0e1145 | #e2431f | #0e1145 | #ffffff | #5f6dff | #4351f0 | #0e1145 |
| Violet | #6a2fd0 | #ffffff | #1b0840 | #ff9ede | #ffffff | #9060e6 | #8250dc | #1b0840 |
| Vermilion | #ff5a36 | #2a0a12 | #2a0a12 | #ffd3de | #ffffff | #e2431f | #cf3816 | #2a0a12 |
| Green | #0b6b43 | #e3ff8f | #06281a | #d6f56b | #ffffff | #2b8c61 | #248058 | #06281a |
| Black | #111114 | #ffffff | #ff5a36 | #ffffff | #ffc53d | #e2431f | #cf3816 | #111114 |
| Pink | #f7a8c4 | #3d0616 | #b3123a | #ffffff | #3d0616 | #d8486f | #c93a62 | #3d0616 |
| Sky | #8fd3ff | #0b1d4d | #0b1d4d | #ffffff | #ff5a36 | #3f83c9 | #3272b6 | #0b1d4d |
| Paper | #f3f3ee | #141414 | #e2231a | #141414 | #f7b500 | #7a7a76 | #686864 | #141414 |
| Lilac | #c7b5ff | #24104f | #24104f | #ffffff | #ff5a36 | #8f78e0 | #806ad4 | #24104f |
| Mint | #9fe3c3 | #0c3326 | #0c3326 | #ffffff | #2f3ce0 | #419473 | #368767 | #0c3326 |
| Maroon | #6e1023 | #ffd3de | #ffd3de | #2a0510 | #ff9ede | #cc5c74 | #bd4d66 | #2a0510 |
| Peach | #ffc2a8 | #3b1208 | #3b1208 | #ffffff | #e2431f | #c36f52 | #b76146 | #3b1208 |
| Lemon | #f4ec5a | #1d2a12 | #1d2a12 | #ffffff | #2f9e5a | #8e8820 | #827b1a | #1d2a12 |
| Ice | #c8d9ea | #0f1b2d | #0f1b2d | #e2231a | #ffffff | #6988ab | #607c9b | #0f1b2d |
| Olive | #555f1c | #f4f1c9 | #1f2408 | #f4f1c9 | #ff8a1f | #8a9640 | #7c8836 | #1f2408 |
| Rust | #a03d19 | #fff1e0 | #3a1206 | #fff1e0 | #ffc53d | #d66a40 | #c95e36 | #3a1206 |
| Plum | #4a1a5c | #ffd84d | #ffd84d | #1c0624 | #ff9ede | #a86cc0 | #975cae | #1c0624 |
| Hero | #b3161f | #ffffff | #0d1b5e | #ffc72c | #ffffff | #d17379 | #cb6167 | #0d1b5e |
| Gamma | #7fd13b | #22093f | #22093f | #ffffff | #7b3fe4 | #619f2d | #589029 | #22093f |
| Villain | #55207f | #b8f53c | #b8f53c | #1c0730 | #ff8a1f | #a284b9 | #9675b0 | #1c0730 |
| Armour | #8a1016 | #ffcc4d | #ffcc4d | #2a0406 | #ff7a45 | #c07e81 | #b86d71 | #2a0406 |
| Blockbuster | #08626a | #fff1e2 | #03252a | #ff8a3d | #fff1e2 | #5e999e | #4b8c92 | #03252a |
| Neon | #140a26 | #ff4fae | #ff4fae | #2ee6ff | #ffffff | #d0429f | #b93690 | #140a26 |
| Noir | #e8e4dc | #121212 | #121212 | #c7102e | #ffffff | #908d88 | #82807b | #121212 |

The player’s pieces are always white. Button colours, Sixteen's quiet `tone` and the Board squares for Paper and Vermilion are in the starter kit.

**Measured contrast.** Text on background is at least 5.9:1 in every set, and pieces on board squares at least 3.1:1. The squares in Violet, Green and Paper are slightly darker than on the designs, to reach that.

**Which set is used**

- **Daily:** the date picks it, the same for everyone. The 25 sets come in shuffled blocks of 25 days, so each comes up evenly and two weekdays in a row never share a set. Sundays are always Black, so a Black Saturday or Monday may stand beside one; that is fine.
- **Beat my deal:** a fresh deal picks one at random, and the link carries it to the friend.
- **The Run:** picked at the start and kept until the end.
- **Loss screens:** the background becomes the set’s opponent colour, with white text and the art in the original background colour. Where the opponent colour is the background (Black, Neon), use the front piece colour for the art. A lost dare uses the same treatment. A dare that is won swaps the background and stripe 1, with text in whichever of the opponent colour or white reads better.

A new set must pass the same contrast levels before it is added. There are 25 sets, so a colour returns about once in 25 days.

## Typography

Two typefaces, two roles, nothing in between. Both are open source and must be bundled with the site so it works offline.

| Role | Typeface | Setting |
| --- | --- | --- |
| Poster headline | Anton, regular weight | 78 to 119 px, fitted (below) |
| In-game headline | Anton, regular weight | About 56 px, line height 1.18 |
| Wall title | Anton, regular weight | 80 px |
| Buttons | Archivo, 800 main, 600 secondary | 19 px |
| Notes on result screens | Archivo, 600 | 19 to 20 px, line height 1.3 |
| Date, mode and round line | Archivo, 600 | 17 px |
| Army labels and points | Archivo, 600 | 16 px |

- Always set Anton to `font-weight: 400`. Headings are bold by default, and browsers fake a bold that ruins the letters.
- Use sentence case, never all capitals.
- No text smaller than 16 px, except the footer (14 px).

**Fitting the headline.** Headlines are always two lines at one shared size, left aligned. Use the largest size that satisfies both limits:

1. Neither line is wider than 354 px.
2. The block is no taller than 212 px, or 200 px when the second line has no descender (“rooks”, “24”).

Leave 9 px between the lines, plus the first line’s descender when it has one (“Eight”). Align the visible left edge of each line to x = 18, not the letter’s built-in margin. Measured sizes and positions for every headline are in the starter kit, so nothing needs measuring at run time.

## Components, motion and accessibility

**Buttons.** 58 px tall, square corners. The main button is filled with the set’s button colour; the secondary one has a 2.5 px outline in the text colour. The main button is always on the right and about twice as wide.

**Board.** Eight squares across the full width, edge to edge, about 49 px each.

| State | Treatment |
| --- | --- |
| Selected piece | 4 px inner ring, #ffe14d |
| Legal empty square | Dot, #ffe14d, about a quarter of the square wide |
| Legal capture | 4 px inner ring, #ffe14d |
| Last move | 2 px inner ring on both squares, in the set’s text colour, or white where that is under 2:1 from either square (Neon). The keyboard focus ring follows the same rule |
| Check | Headline changes to “Check on you” |

Some earlier design sketches mark selected squares in solid orange. Ignore those: a white piece on that orange has only 2.1:1 contrast.

**Input.** Tap a piece, then a square. Dragging is optional and must never be the only way.

**Motion.** None of this is in the designs yet.

| Moment | Motion | Time |
| --- | --- | --- |
| New poster, except the first after loading | Pieces slide in one by one from the back, front piece last | 450 ms in total |
| Move | Piece slides to its square | 160 ms |
| Opponent | Wait before replying, so the move is noticed | 500 ms |
| Checkmate | The Land transition to the result (below). With reduced motion: king tips over, then the result poster cuts in | 600 ms |

When the device asks for reduced motion, everything appears in place at once.

**Transitions.** One transition, called **Land**, at the moments that matter. Everything else keeps its quick change.

- **Poster to board** (Daily, Beat my deal, a dare, The Run). The poster's own pieces shrink and drop onto their real squares, front piece first, since the picture is a count of the real army. The poster's words fade out; its art and the box of its filled button go in one step at 120 ms. The squares change colour in one step, corner to corner, from 120 ms; then the other pieces and the large piece above the board come in. Words and buttons arrive at 380 ms, or once no piece is crossing them (about 0.5 s held sideways). About 0.65 seconds; after a reroll or a replay of the same board, half that. A resumed day whose counts differ changes plainly.
- **Checkmate to result.** 450 ms after the mating move lands, the piece that gave mate grows from its square into the result, and the king falls from his, once. The board's other pieces fade, then its squares go in one step on the reversed wave. On a loss the background changes in one step at 200 ms, once the large piece has slid off. Words arrive at 300 ms, or once the moving pieces have passed them: about 0.65 seconds for a win, 0.76 for a loss. Losses work the same way, with their piece and your king.
- **Sundays.** Tile by tile, what is on the poster's nine tiles shrinks onto its foot and each tile turns dark (#2b2b32) in one step. Then all 36 squares move together into the hunt, all alike, so nothing shows where a piece is hiding, and take their colours as they land. When solved, the squares gather back into the nine tiles, now lit. About 0.65 seconds each way.
- **Colours change in one step, never through an in-between colour.** A piece that changes colour does so while small. Filled button boxes leave and arrive in one step, when their label is half shown.
- **It never makes anyone wait.** The real screen is underneath and works at once. The first tap or key press ends the animation and still counts. Turning the phone, or a change of width, ends it.
- **Reduced motion** gets a plain change of screen.
- **Not used** between moves, for mode changes, the wall, help or the Sunday rules, or for results without a mating piece, such as a draw, a dare's result or a won Run round: those change as before.

**Accessibility**

- Every square is a real button with a label such as “e4, your knight”. Arrow keys move around the board.
- Announce moves, check and results to screen readers.
- Poster art has one text label: its headline.
- Touch targets are at least 44 px.
- Never rely on colour alone. Your pieces and theirs differ in lightness in every set.
- On wide screens, keep the poster in a centred 390 to 480 px column, surrounded by the set’s opponent colour, or white where that is the background (Black, Neon).

## Daily content

The date decides everything, so no server has to hand out the day’s puzzle.

**Day number.** Whole days since 1 January 1970, taken from the player’s local calendar date. 1 January 2027 is day 20819. The day changes at local midnight.

**Puzzles are made in advance.** The starter kit has 365, one for each day of 2027. Each was checked by a second, separate program: exactly one winning first move, and no mate in one.

Making more is cheap. About 22,600 simulated games produced 4,000 usable puzzles in four minutes. Add the next year’s file before the current one runs out.

**Sundays have their own file:** 52 Hidden army puzzles, starting on 3 January 2027. The first four hide three pieces and the rest hide four. A second program confirmed that each has one answer and can be solved by logic alone. That does not prove they feel right, so play-test a handful before launch.

**The poster is drawn from the day number:** colour set, direction, headline position, and look. The featured piece and its count come from the puzzle.

**The shared deal** for Beat my deal is generated on the phone from the same day number. It tries random armies until one meets all of these:

- The day’s featured piece really is the army’s featured piece.
- Its count is within range: knights and bishops 4 to 9, pawns 8 to 12, rooks 3 to 8, queens 3 to 4.
- The points ratio is as close as possible to the weekday’s target.

Points are only a rough guide to difficulty. Before launch, a strong chess engine should play each shared deal and flag the hopeless ones.

## Technical design

A static site with no server. Vite with TypeScript and plain components, with no framework. Publish to GitHub Pages with a GitHub Actions workflow.

| Part | Responsibility |
| --- | --- |
| `poster` | Silhouettes, colour sets, composition, poster as SVG (in the kit) |
| `chess` | Legal moves, check, mate, puzzle check (in the kit). Hidden army has its own part, hidden, also in the kit |
| `link` | Pack and unpack a dare (in the kit) |
| `opponent` | Chooses replies in a Web Worker, so the page never freezes |
| `game` | Turn order, undo, move count, 50-move and repetition draws |
| `store` | Reads and writes saved data |
| `screens` | One per row of the screens table |

**Opponent.** The kit’s version looks one move ahead. Beat my deal can launch with it. The Run needs a search at least three moves deep. Limit it by depth, not by time, so every phone gives the same reply.

**Dare link.** Everything sits after the `#`, so it never reaches a server:

```
#d=2.<16 letters: their army><16 letters: your army>.<moves>.<set><look><flip><low>.<name>
```

The set is two digits, 00 to 24, its place in `PALETTES`. The look is one digit, 0 to 5, its place in `LOOKS` (stripes, tiles, parade, sixteen, bands, board). Flip and low are 0 or 1. The leading 2 is the format version: it has gone up once, and links of version 1 are no longer read. The opponent’s rules are part of the challenge, so raise it whenever they change, and tell players when a link comes from another version. Reject anything malformed, and show the sender’s name (12 characters at most, optional) as plain text only.

**Saved data** stays in the browser’s local storage, as one versioned record:

- Daily: for each day its tries, whether it was solved or shown, the date it was started and whether it counts; plus the best streak. The current streak is worked out from the days.
- Sound: Sounds, Music or Off. Sounds when nothing is saved.
- Beat my deal: the game in progress and best move counts.
- The Run: the full run after every move, and the best round.

The site must still work when storage is blocked or empty. Clearing browser data erases progress, so say so in the help text.

**Sharing.** Draw the poster to a 1080 × 1920 image, use the phone’s share sheet where there is one, and fall back to copying the link or saving the image. Fonts must finish loading before the image is drawn.

**Offline.** Add a web app manifest and a service worker that stores the page, fonts and puzzle file.

**Limits to respect.** GitHub Pages allows 1 GB per site and about 100 GB of traffic a month. The free plan needs a public repository, and Pages is not meant for running a business ([GitHub’s limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)).

**Targets.** First visit under 300 KB including fonts, the first screen ready behind the loading screen within 2 seconds on a mid-range phone, no trackers and no cookies.

## Open decisions

The spec already assumes the choice shown first in each line. Change any of these before the step that needs it.

- **Name.** Motley Chess is chosen. A web search found no chess game with that name.
- **The Run’s numbers.** 20 points plus 4 a round is a first guess.
- [x] **Undo in Beat my deal.** Allowed on your own deal, off when answering a dare.
- **Launch date.** The puzzle file starts on 1 January 2027.
- [x] **More colour sets.** 25 now: the seven sets (Hero, Gamma, Villain, Armour, Blockbuster, Neon and Noir) are in.
