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
  board: Board; // its tune
  dare?: boolean;
}
type Stage = Pick<Poster, 'el' | 'key'> & { board: Board | (() => Board) }; // a function: a game being played, which the tune follows

export function createSounds(sound: Sound, saved: () => Store = store) {
  let known: SoundSetting = 'sounds';
  let tapped = false; // the player has tapped or pressed a key: before that, nothing sounds
  let woken = 0;
  let stage: Stage | null = null; // the poster or the game on screen
  let tune = ''; // the key of the tune that plays, or played last
  // What the latest tap has done. open: no sound yet. waiting: its sound comes with the next poster. done: one sound a tap.
  let tap: 'open' | 'waiting' | 'done' = 'done';
  let moved = false, pressing = false; // whether this tap opened another screen, and whether it is still being dealt with
  let dealt = false; // the next poster comes from a reroll
  let due: 'dare' | 'tune' | null = null; // what the first poster has to play once the player has tapped
  let endAt = -RESULT, ringing = 0, games = 0; // endAt: when the last mate was heard, or a hunt was solved
  const dares = new Set<string>(), soon = new Set<ReturnType<typeof setTimeout>>(), painters = new Map<string, () => void>();

  const now = () => performance.now();
  const setting = (): SoundSetting => saved().get().sound;
  const loading = () => !!document.querySelector('#app[inert]');
  const refresh = () => { for (const paint of painters.values()) paint(); };
  function attempt(f: () => void) {
    try { f(); } catch { try { sound.stopTune(); } catch { /* no sound at all */ } }
    refresh();
  }
  function play(f: () => void) {
    tap = 'done';
    // In a hidden page, or where the browser still refuses, they would wait and then all play at once.
    if (tapped && !document.hidden && (sound.running || now() - woken < 1000)) attempt(f);
  }
  const moment = (m: Moment, n?: number) => play(() => {
    if (n === undefined) sound.moment(m); else sound.moment(m, n);
    ringing = Math.max(ringing, now() + (RINGS[m] ?? 0));
  });
  // Whatever is still to come is dropped when the screen goes.
  function later(ms: number, f: () => void) {
    if (ms <= 0) return f();
    const timer = setTimeout(() => { soon.delete(timer); f(); }, ms);
    soon.add(timer);
  }
  const cancel = () => { soon.forEach(clearTimeout); soon.clear(); };

  function startTune(loud: number) {
    if (!stage || !tapped || document.hidden || known === 'off' || (sound.playing && tune === stage.key)) return;
    const { board, key } = stage;
    tune = key;
    attempt(() => sound.playTune(board, { loops: typeof board === 'function' ? Infinity : 2, loud, onEnd: refresh }));
  }
  const stopTune = () => { if (sound.playing) attempt(() => sound.stopTune()); };
  // With Music chosen, the tune begins by itself.
  function startMusic() {
    if (known !== 'music' || !stage) return;
    if (tapped) later(ringing - now(), () => startTune(0.7)); else due ??= 'tune';
  }

  // Shows what is on screen once the router has put it there.
  function arrive(next: Stage, then: () => void) {
    queueMicrotask(() => {
      if (!next.el.isConnected) return;
      stage = next;
      if (due === 'tune') due = null;
      if (tune !== next.key) stopTune();
      then();
      startMusic();
      refresh(); // its tune may still be playing, from before the wall or help
    });
  }

  function change(to: SoundSetting, quietly: boolean) {
    const from = known;
    known = to;
    if (!tapped) sound.on = to !== 'off'; // setOn would wake it
    else attempt(() => sound.setOn(to !== 'off', quietly));
    if (to === 'off') cancel();
    if (from === 'music' && to !== 'music') stopTune();
    startMusic();
    refresh();
  }
  const sync = () => { const to = setting(); if (to !== known) change(to, true); }; // changed in another tab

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
      let held = false; // Enter held down presses a button again and again
      document.addEventListener('pointerdown', wake, true);
      document.addEventListener('keydown', (e) => { held = e.repeat; wake(); }, true);
      // On a touch screen browsers allow sound only once the finger is lifted.
      for (const up of ['pointerup', 'keyup']) document.addEventListener(up, () => {
        wake();
        // After the press has done its work, so that a tune does not begin on a poster that is going away.
        if (tapped && due) later(100, firstTap);
      }, true);

      // Around everything a press does. A press that has made no sound by then gets the one of its button.
      window.addEventListener('click', () => {
        tap = held ? 'done' : 'open';
        pressing = true;
        moved = held = false;
        setTimeout(() => { pressing = false; if (tap === 'open') tap = 'done'; });
      }, true);
      window.addEventListener('click', (e) => queueMicrotask(() => {
        if (tap !== 'open') return;
        tap = 'done';
        const b = (e.target as Element).closest('button');
        if (due === 'dare') firstTap();
        else if (!b || b.getAttribute('aria-disabled') === 'true') return;
        else if (moved && b.matches('.mode-icon')) moment('open');
        else if (moved || b.matches('.btn')) moment('tap');
      }));

      // The router sends "leave" to the screen that goes.
      window.addEventListener('leave', () => {
        const from = document.documentElement.dataset.screen, back = !pressing;
        cancel();
        stage = null;
        moved = true;
        if (due === 'tune') due = null;
        queueMicrotask(() => {
          const over = ['wall', 'help'].includes(document.documentElement.dataset.screen ?? '');
          if (!stage && !(over && known === 'music')) stopTune(); // a poster's tune goes on over the wall and help
          if (back && (from === 'wall' || from === 'help')) moment('close');
        });
      }, true);

      document.addEventListener('visibilitychange', () => {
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
      saved().update((d) => { d.sound = to; });
      change(to, to !== 'sounds'); // sound coming back on plays the name
      if (to === 'sounds' && tapped) ringing = now() + RINGS.name!;
      return to;
    },
    // The button on a poster's art.
    toggleTune() {
      tap = 'done';
      due = null;
      cancel();
      if (sound.playing) stopTune(); else startTune(1);
    },
    playing: () => sound.playing && stage !== null && tune === stage.key,
    // Shows a button as it should be now and whenever that changes. One for each name: the screen that comes takes it over.
    follow(name: 'speaker' | 'tune', paint: () => void) { painters.set(name, paint); paint(); },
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
        } else if (byTap && known !== 'music') later(wait, () => play(() => sound.poster(piece as Piece, n)));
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
    picked: () => moment('pickup'),
    woke: () => moment('woke'),

    // --- Menus
    deal() { moment('deal'); dealt = true; tap = 'waiting'; },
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
