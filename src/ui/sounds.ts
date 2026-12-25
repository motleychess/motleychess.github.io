// Everything that is heard goes through here. It owns the one Sound (src/sound.ts), the setting, and what is on screen.
// The screens say what is seen, at the moment it is seen. Nothing here is ever waited for, and nothing here can fail:
// where sound is missing or broken, the game goes on without it.
import { inCheck } from '../../kit/src/chess.js';
import { Sound, type Board, type Moment, type Piece } from '../sound';
import { SOUND_SETTINGS, store, type SoundSetting, type Store } from '../store';

// ms, from MERGE.md: check after the move, mate after the move (as the king tips), the result after the mate, and the
// notes of a new poster after the cards of a reroll.
const CHECK = 220, MATE = 320, RESULT = 1600, DEALT = 600;
// How long these ring, in ms. A tune that begins by itself waits for them, as sounds and music never play together.
const RINGS: Partial<Record<Moment, number>> = { deal: 1150, name: 1700, dare: 1450, mate: 2650, won: 2000, lost: 2100, draw: 800, found: 2400, take: 700, refuse: 900 };

export interface Poster {
  el: HTMLElement; // the screen
  key: string; // names the poster, so its tune carries on when the player comes back to it from the wall or help
  piece: string; n: number; // the notes it arrives with
  board?: Board; // its tune. None on a poster without the speaker button: there music never plays
  dare?: boolean;
}
type Stage = Pick<Poster, 'el' | 'key'> & { board?: Board | (() => Board) }; // a function: a game being played, which the tune follows

export function createSounds(sound: Sound, saved: () => Store = store) {
  let known: SoundSetting = 'sounds';
  let tapped = false; // the player has tapped or pressed a key: before that, nothing sounds
  let woken = 0;
  let ran = false; // whether the browser has ever let sound run
  let held: { f: () => void; until: number }[] = [], watch: ReturnType<typeof setInterval> | undefined;
  let stage: Stage | null = null; // the poster or the game on screen
  let tune = ''; // the key of the tune that plays, or played last
  let heard = ''; // the key of a poster whose tune has had its turn, until the player goes to another screen than the wall or help
  let left = ''; // the screen before this one
  // What the latest tap has done. open: no sound yet. waiting: its sound comes with the next poster. done: one sound a tap.
  let tap: 'open' | 'waiting' | 'done' = 'done';
  let moved = false, pressing = false; // whether this tap opened another screen, and whether it is still being dealt with
  let dealt = false; // the next poster comes from a reroll
  let due: 'dare' | 'tune' | null = null; // what the first poster has to play once the player has tapped
  let endAt = -Infinity, ringing = 0, games = 0; // endAt: when the last mate was heard, or a hunt was solved
  const dares = new Set<string>(), soon = new Set<ReturnType<typeof setTimeout>>();
  let paint = () => {}; // the speaker button on screen

  const now = () => performance.now();
  const setting = (): SoundSetting => saved().get().sound;
  const loading = () => !!document.querySelector('#app[inert]');
  const isOver = (screen = '') => screen === 'wall' || screen === 'help';
  function attempt(f: () => void) {
    try { f(); } catch { try { sound.stopTune(); } catch { /* no sound at all */ } }
  }
  // Nothing is given to a browser that is not playing (before the first tap, or during a phone call): it would keep it all
  // and then play it at once. Sound starts a moment after a tap, so what belongs to that tap is held here for so long.
  function play(f: () => void): boolean {
    tap = 'done';
    if (!tapped || document.hidden || known === 'off') return false;
    if (sound.running) { ran = true; attempt(f); return true; }
    if (now() - woken > 1000) return false;
    held.push({ f, until: now() + (ran ? 300 : 1000) });
    watch ??= setInterval(() => {
      const ready = held.filter((x) => x.until > now());
      if (ready.length && !sound.running) { held = ready; return; }
      drop();
      if (ready.length) ran = true;
      for (const { f } of ready) attempt(f);
    }, 10);
    return true;
  }
  function drop() { held = []; clearInterval(watch); watch = undefined; }
  // Silences what is left of the sounds so far. A tune plays on.
  function cut() { drop(); ringing = 0; attempt(() => sound.cut()); }
  function moment(m: Moment, n?: number) {
    if (play(() => { if (n === undefined) sound.moment(m); else sound.moment(m, n); })) ringing = Math.max(ringing, now() + (RINGS[m] ?? 0));
  }
  // Whatever is still to come is dropped when the screen goes.
  function later(ms: number, f: () => void) {
    if (ms <= 0) return f();
    const timer = setTimeout(() => { soon.delete(timer); f(); }, ms);
    soon.add(timer);
  }
  const cancel = () => { soon.forEach(clearTimeout); soon.clear(); };

  function startTune() {
    if (!stage?.board || !tapped || document.hidden || known === 'off' || (sound.playing && tune === stage.key)) return;
    const { board, key } = stage;
    tune = key;
    attempt(() => sound.playTune(board, { loops: typeof board === 'function' ? Infinity : 2, loud: 0.7, onEnd: () => { heard = key; } }));
  }
  const stopTune = () => { if (sound.playing) attempt(() => sound.stopTune()); };
  // With Music chosen, the tune begins by itself.
  function startMusic() {
    if (known !== 'music' || !stage?.board || stage.key === heard) return;
    if (tapped) later(ringing - now(), startTune); else due ??= 'tune';
  }

  // Shows what is on screen once the router has put it there.
  function arrive(next: Stage, then: () => void) {
    queueMicrotask(() => {
      if (!next.el.isConnected) return;
      stage = next;
      if (due === 'tune') due = null;
      if (tune !== next.key) stopTune(); // from before the wall or help it plays on
      if (heard !== next.key || !isOver(left)) heard = '';
      then();
      startMusic();
    });
  }

  function change(to: SoundSetting) {
    const from = known;
    known = to;
    if (!tapped) sound.on = to !== 'off'; // setOn would wake it
    else attempt(() => sound.setOn(to !== 'off', true));
    if (to === 'off') { cancel(); cut(); }
    if (from === 'music' && to !== 'music') stopTune();
    startMusic();
    paint();
  }
  const sync = () => { const to = setting(); if (to !== known) change(to); }; // changed in another tab

  const api = {
    // Call once, before anything is on screen.
    listen() {
      known = setting();
      sound.on = known !== 'off';
      const wake = () => {
        if (loading()) return;
        tapped = true;
        woken = now();
        try { sound.wake(); } catch { /* no sound at all */ }
      };
      // A new press. Where sound was taken away, what was still to be heard then is dropped before it comes back.
      const press = () => { if (!sound.running) { drop(); if (ran) attempt(() => sound.cut()); } wake(); };
      let repeats = false; // Enter held down presses a button again and again
      document.addEventListener('pointerdown', press, true);
      document.addEventListener('keydown', (e) => { repeats = e.repeat; press(); }, true);
      // On a touch screen browsers allow sound only once the finger is lifted.
      for (const up of ['pointerup', 'keyup']) document.addEventListener(up, () => {
        wake();
        // After the press has done its work, so that a tune does not begin on a poster that is going away.
        if (tapped && due) later(100, firstTap);
      }, true);

      // Around everything a press does. A press that has made no sound by then gets the one of its button.
      window.addEventListener('click', () => {
        tap = repeats ? 'done' : 'open';
        pressing = true;
        moved = repeats = false;
        setTimeout(() => { pressing = false; if (tap === 'open') tap = 'done'; });
      }, true);
      window.addEventListener('click', (e) => queueMicrotask(() => {
        if (tap !== 'open') return;
        tap = 'done';
        const b = (e.target as Element).closest('button');
        if (due === 'dare') firstTap();
        else if (!b || b.getAttribute('aria-disabled') === 'true') return;
        else if (moved && (b.matches('.mode-icon') || (isOver(document.documentElement.dataset.screen) && !isOver(left)))) moment('open');
        else if (moved || b.matches('.btn')) moment('tap');
      }));

      // The router sends "leave" to the screen that goes.
      window.addEventListener('leave', () => {
        const back = !pressing;
        left = document.documentElement.dataset.screen ?? '';
        cancel();
        stage = null;
        moved = true;
        if (due === 'tune') due = null;
        queueMicrotask(() => {
          if (!stage && !(isOver(document.documentElement.dataset.screen) && known === 'music')) stopTune(); // a poster's tune goes on over the wall and help
          if (back && isOver(left)) moment('close');
        });
      }, true);

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (sound.playing && typeof stage?.board !== 'function') heard = tune; cut(); }
        attempt(() => sound.setHidden(document.hidden));
        if (document.hidden) return;
        sync();
        if (typeof stage?.board === 'function') startMusic(); // the game is still there; a poster has had its turn
      });
      window.addEventListener('storage', sync);
    },

    // --- The setting and the buttons
    setting: () => known,
    // The speaker button: on to the next of the three.
    next(): SoundSetting {
      const to = SOUND_SETTINGS[(SOUND_SETTINGS.indexOf(known) + 1) % SOUND_SETTINGS.length]!;
      tap = 'done';
      due = null;
      heard = '';
      saved().update((d) => { d.sound = to; });
      if (now() > endAt + RINGS.mate!) cut(); // a mate just now is heard to its end
      change(to);
      if (to === 'sounds') moment('name'); // sound is back on
      return to;
    },
    // Shows the speaker button as it should be now and whenever that changes. The screen that comes takes this over.
    follow(show: () => void) { paint = show; show(); },
    // The name of the colour set on screen. Won and lost results keep the name of the set they come from.
    colours(name: string) { attempt(() => sound.setColours(name)); },

    // --- Screens. Call while building them.
    poster({ el, key, piece, n, board, dare }: Poster) {
      arrive({ el, key, board }, () => {
        const opens = dare && !dares.has(key), byTap = tap !== 'done', wait = dealt ? DEALT : 0;
        dealt = false;
        if (byTap) tap = 'done';
        if (opens) {
          dares.add(key);
          if (tapped) moment('dare'); else due = 'dare';
        } else if (byTap) later(wait, () => { if (known !== 'music' || !board) play(() => sound.poster(piece as Piece, n)); }); // or else its tune
      });
    },
    // A game of Beat my deal or The Run. The tune follows it; it never plays on the boards of the Daily.
    game: (el: HTMLElement, board: () => Board) => arrive({ el, key: `game ${++games}`, board }, () => undefined),

    // --- What is seen on a board
    select: (piece: string, square: number) => play(() => sound.select(piece.toLowerCase() as Piece, square)),
    // A piece has landed. before: 64 squares as they were. end: the game ends here; a mate as its king tips.
    landed(to: number, before: ArrayLike<string | null>, after: Board, theirs = false, end?: 'mate' | 'draw') {
      play(() => sound.move(after[to]!.toLowerCase() as Piece, to, theirs));
      if (before[to] && before[to] !== '.') moment('capture');
      if (end) stage = null; // no tune begins again
      if (end === 'mate') {
        endAt = now() + MATE;
        later(MATE, () => moment('mate'));
      } else if (end === 'draw') stopTune();
      else if (inCheck([...after], theirs)) later(CHECK, () => moment('check'));
    },
    undo() { cancel(); moment('undo'); },
    wrong: (wait = 0) => later(wait, () => moment('wrong')),

    // --- Results. Call once the poster is up.
    result: (how: 'won' | 'lost' | 'draw') => later(endAt + RESULT - now(), () => moment(how)),
    streak: () => later(endAt + RESULT - now(), () => moment('streak')),
    found(n: number) { endAt = now(); moment('found', n); },

    // --- Sundays
    opened: (n: number) => (n ? moment('number', n) : moment('nobody')),
    placed: () => moment('place'),
    // Land, from a poster to its board: the pieces come down ms after the press, unless a tap ended it first.
    // Only with Sounds chosen: under Music nothing new is heard.
    landing: (ms: number, still: () => boolean) => later(ms, () => { if (still() && known === 'sounds') moment('place'); }),
    picked: () => moment('pickup'),
    woke: () => moment('woke'),

    // --- Menus
    deal() { cut(); moment('deal'); dealt = true; tap = 'waiting'; },
    posterComes() { tap = 'waiting'; }, // a moment after this tap, so it needs no sound of its own
    take: (one: boolean) => moment(one ? 'take' : 'refuse'),
    open: () => moment('open'),
    close: () => moment('close'),
  };

  function firstTap() {
    const what = due;
    due = null;
    if (what === 'dare') moment('dare');
    if (what) startMusic();
  }
  return api;
}

export const sounds = createSounds(new Sound());
