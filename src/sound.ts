// Every sound in Motley Chess. Made in code while the game runs: no audio files, no libraries.
// The browser only allows sound after a tap, so call wake() from the first tap or key press.

export type Piece = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Moment =
  | 'capture' | 'check' | 'mate' | 'wrong' | 'undo' | 'deal' | 'won' | 'lost' | 'draw' | 'dare' | 'name'
  | 'number' | 'nobody' | 'woke' | 'place' | 'pickup' | 'found' | 'streak' | 'take' | 'refuse'
  | 'tap' | 'open' | 'close';
/** 64 entries, a8 first. Capitals are the player. null or '.' is empty. The same board the kit uses. */
export type Board = readonly (string | null)[];

interface Key { root: number; mode: readonly number[]; bpm: number; swing: number; chords: readonly number[] }
const MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], MINOR = [0, 2, 3, 5, 7, 8, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11], MIXO = [0, 2, 4, 5, 7, 9, 10], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
/** Each colour set has its own key, speed and four chords. root is a MIDI note, chords are steps of the mode. */
export const KEYS: Record<string, Key> = {
  Cobalt: { root: 50, mode: DORIAN, bpm: 92, swing: 0.14, chords: [0, 3, 0, 4] },
  Yellow: { root: 55, mode: MAJOR, bpm: 110, swing: 0.1, chords: [0, 5, 3, 4] },
  Violet: { root: 51, mode: MINOR, bpm: 82, swing: 0.18, chords: [0, 5, 2, 6] },
  Vermilion: { root: 57, mode: DORIAN, bpm: 114, swing: 0.06, chords: [0, 0, 3, 6] },
  Green: { root: 53, mode: MIXO, bpm: 98, swing: 0.2, chords: [0, 6, 3, 0] },
  Black: { root: 48, mode: MINOR, bpm: 72, swing: 0.12, chords: [0, 5, 3, 0] },
  Pink: { root: 58, mode: MAJOR, bpm: 102, swing: 0.16, chords: [0, 2, 3, 4] },
  Sky: { root: 52, mode: LYDIAN, bpm: 86, swing: 0.1, chords: [0, 1, 5, 1] },
  Paper: { root: 48, mode: MAJOR, bpm: 78, swing: 0.2, chords: [0, 3, 1, 4] },
  // Step 10: pastels light and bright, deep sets low, slow and darker; each unlike the set before it.
  Lilac: { root: 56, mode: LYDIAN, bpm: 96, swing: 0.08, chords: [0, 4, 5, 1] },
  Mint: { root: 59, mode: MAJOR, bpm: 108, swing: 0.06, chords: [0, 3, 4, 0] },
  Maroon: { root: 46, mode: PHRYGIAN, bpm: 66, swing: 0.16, chords: [0, 1, 5, 0] },
  Peach: { root: 54, mode: MIXO, bpm: 100, swing: 0.22, chords: [0, 3, 6, 3] },
  Lemon: { root: 57, mode: MAJOR, bpm: 120, swing: 0.05, chords: [0, 4, 3, 4] },
  Ice: { root: 55, mode: DORIAN, bpm: 80, swing: 0.02, chords: [0, 4, 2, 4] },
  Olive: { root: 49, mode: MIXO, bpm: 84, swing: 0.24, chords: [0, 6, 0, 3] },
  Rust: { root: 53, mode: DORIAN, bpm: 94, swing: 0.14, chords: [0, 5, 6, 4] },
  Plum: { root: 54, mode: MINOR, bpm: 72, swing: 0.2, chords: [0, 5, 3, 6] },
  // Step 10c: bold sets, each in its own mood and unlike the set before it.
  Hero: { root: 50, mode: MAJOR, bpm: 112, swing: 0.04, chords: [0, 4, 5, 3] },
  Gamma: { root: 47, mode: PHRYGIAN, bpm: 118, swing: 0.03, chords: [0, 1, 0, 6] },
  Villain: { root: 52, mode: MINOR, bpm: 88, swing: 0.28, chords: [0, 1, 6, 4] },
  Armour: { root: 45, mode: MIXO, bpm: 104, swing: 0.1, chords: [0, 3, 6, 4] },
  Blockbuster: { root: 50, mode: MINOR, bpm: 76, swing: 0.06, chords: [0, 2, 5, 6] },
  Neon: { root: 57, mode: DORIAN, bpm: 106, swing: 0, chords: [0, 6, 3, 5] },
  Noir: { root: 49, mode: MINOR, bpm: 62, swing: 0.3, chords: [0, 3, 1, 4] },
};
const PENTA = [0, 1, 2, 4, 5]; // steps of the mode that never clash
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const at = (b: Board, i: number) => { const c = b[i]; return c && c !== '.' ? c : ''; };
/**
 * What one square of the tune plays. This keeps a full board from sounding like a drum roll:
 * - Neighbours of the same kind and side share a beat: the first and every third one play, the rest are a soft shaker.
 * - The more pieces in a bar, the quieter each one is.
 * - An empty row repeats the big pieces from two rows above, fainter, so the empty middle of an early game answers instead of stopping.
 * - Every second time through, pawns in a line only shake.
 */
export function heard(b: Board, i: number, pass = 0): { c: string; level: number; ghost: boolean } {
  const none = { c: '', level: 0, ghost: false }, row = i - (i % 8), bar = i - (i % 16);
  const crowd = (from: number, n: number) => { let k = 0; for (let j = 0; j < n; j++) if (at(b, from + j)) k++; return k; };
  const c = at(b, i);
  if (!c) {
    if (crowd(row, 8)) return none;
    for (const back of [16, 32]) {
      const e = i >= back ? at(b, i - back) : '';
      if (e && e.toLowerCase() !== 'p' && i % (back === 16 ? 2 : 4) === 0) return { c: e, level: back === 16 ? 0.42 : 0.24, ghost: false };
    }
    return none;
  }
  let start = i, end = i;
  while (start > row && at(b, start - 1) === c) start--;
  while (end < row + 7 && at(b, end + 1) === c) end++;
  const line = end - start + 1, pawn = c.toLowerCase() === 'p';
  const level = Math.min(1, Math.sqrt(7 / crowd(bar, 16)));
  return { c, level, ghost: line >= 3 && ((i - start) % 3 !== 0 || (pawn && pass % 2 === 1)) };
}

/** Plays into any audio context, so a test can render it without speakers. */
export class Voices {
  private noise: AudioBuffer;
  private bus: GainNode;
  private room: GainNode;
  readonly out: GainNode;
  private gates: [GainNode, GainNode]; // everything played goes through these, dry and to the room, so cut() can close them
  private live = new Map<AudioScheduledSourceNode, number>(); // everything planned, and when it starts
  key: Key = KEYS.Cobalt!;

  constructor(private ctx: BaseAudioContext) {
    const rate = ctx.sampleRate;
    let seed = 7;
    const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x3fffffff) - 1;
    this.noise = ctx.createBuffer(1, rate, rate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = rnd();
    // A small wooden room, so nothing sounds like a bare beep.
    const tail = ctx.createBuffer(2, Math.floor(rate * 0.7), rate);
    for (let c = 0; c < 2; c++) {
      const d = tail.getChannelData(c);
      let low = 0;
      for (let i = 0; i < d.length; i++) { low += (rnd() - low) * 0.35; d[i] = low * (1 - i / d.length) ** 3.2; }
    }
    this.bus = ctx.createGain();
    this.room = ctx.createGain();
    this.room.gain.value = 0.22;
    this.out = ctx.createGain();
    const verb = ctx.createConvolver(), squash = ctx.createDynamicsCompressor();
    verb.buffer = tail;
    squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = 0.004; squash.release.value = 0.16;
    this.bus.connect(squash);
    this.room.connect(verb).connect(squash);
    squash.connect(this.out).connect(ctx.destination);
    this.gates = this.gate();
  }
  private gate(): [GainNode, GainNode] {
    const dry = this.ctx.createGain(), wet = this.ctx.createGain();
    dry.connect(this.bus); wet.connect(this.room);
    return [dry, wet];
  }
  /** Drops everything planned so far, fading what is heard just now. What is played next is not touched. */
  cut() {
    const now = this.ctx.currentTime;
    for (const g of this.gates) g.gain.setTargetAtTime(0, now, 0.01);
    this.live.forEach((_, n) => n.stop(now + 0.06));
    this.live.clear();
    this.gates = this.gate();
  }
  /** Drops only what has not started yet. */
  hold() { const now = this.ctx.currentTime; this.live.forEach((at, n) => { if (at > now) n.stop(now); }); }
  private run(n: AudioScheduledSourceNode, at: number) { this.live.set(n, at); n.onended = () => this.live.delete(n); }

  /** The nth step of today's scale, as a frequency. Steps past 7 carry on into the next octave. */
  step(n: number, octave = 0): number {
    const m = this.key.mode, o = Math.floor(n / 7);
    return hz(this.key.root + m[n - o * 7]! + 12 * (o + octave));
  }
  /** Notes that suit any chord of the day. */
  safe(n: number, octave = 0): number { const o = Math.floor(n / 5); return this.step(PENTA[n - o * 5]! + 7 * o, octave); }

  private send(node: AudioNode, wet: number) {
    node.connect(this.gates[0]);
    if (wet > 0) { const g = this.ctx.createGain(); g.gain.value = wet; node.connect(g).connect(this.gates[1]); }
  }
  tone(f: number, at: number, o: { wave?: OscillatorType; hold: number; loud: number; to?: number; glide?: number; attack?: number; wet?: number }) {
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain(), a = o.attack ?? 0.003;
    osc.type = o.wave ?? 'sine';
    osc.frequency.setValueAtTime(f, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + (o.glide ?? o.hold));
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(o.loud, at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + o.hold);
    osc.connect(g);
    this.send(g, o.wet ?? 0.6);
    osc.start(at); osc.stop(at + a + o.hold + 0.02); this.run(osc, at);
  }
  hiss(at: number, o: { hold: number; loud: number; f: number; to?: number; q?: number; type?: BiquadFilterType; attack?: number; wet?: number }) {
    const src = this.ctx.createBufferSource(), flt = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), a = o.attack ?? 0.001;
    src.buffer = this.noise; src.loop = true;
    flt.type = o.type ?? 'bandpass'; flt.Q.value = o.q ?? 1;
    flt.frequency.setValueAtTime(o.f, at);
    if (o.to) flt.frequency.exponentialRampToValueAtTime(o.to, at + a + o.hold);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(o.loud, at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + o.hold);
    src.connect(flt).connect(g);
    this.send(g, o.wet ?? 0.3);
    src.start(at, (at * 0.37) % 0.9); src.stop(at + a + o.hold + 0.02); this.run(src, at);
  }
  /** A struck wooden bar. */
  private bar(f: number, at: number, loud: number, hold = 0.42) {
    this.tone(f, at, { hold, loud });
    this.tone(f * 3.98, at, { hold: hold * 0.28, loud: loud * 0.3, wet: 0.2 });
    this.hiss(at, { f: 2600, q: 0.8, hold: 0.014, loud: loud * 0.35 });
  }

  /** One piece, one instrument. n is a step of the safe scale. */
  piece(p: Piece, n: number, at: number, loud = 1) {
    const f = this.safe(n);
    if (p === 'p') { // a woodblock: short and dry
      this.tone(f * 4, at, { hold: 0.12, loud: 0.5 * loud, to: f * 3.7, wet: 0.5 });
      this.hiss(at, { f: 1900, q: 3, hold: 0.03, loud: 0.8 * loud });
    } else if (p === 'n') { // two hooves
      for (const [t, k, v] of [[0, 0, 1], [0.085, 2, 0.8]] as const) {
        const g = this.safe(n + k) * 2;
        this.tone(g * 1.25, at + t, { wave: 'triangle', hold: 0.2, loud: 0.55 * v * loud, to: g, glide: 0.03 });
        this.hiss(at + t, { f: 900, q: 2.2, hold: 0.04, loud: 0.8 * v * loud });
      }
    } else if (p === 'b') { // a marimba bar that slides, like a diagonal
      const top = this.safe(n + 3) * 2;
      this.tone(f * 2, at, { hold: 0.46, loud: 0.4 * loud, to: top, glide: 0.11 });
      this.tone(f * 8, at, { hold: 0.09, loud: 0.09 * loud, to: top * 4, glide: 0.08 });
      this.hiss(at, { f: 1200, to: 3800, q: 1.4, hold: 0.09, loud: 0.1 * loud });
    } else if (p === 'r') { // a heavy block set down: drum and bass
      this.tone(150, at, { hold: 0.16, loud: 0.62 * loud, to: 52, glide: 0.07, wet: 0.2 });
      this.tone(f, at + 0.004, { wave: 'triangle', hold: 0.42, loud: 0.4 * loud, wet: 0.3 });
      this.tone(f * 2, at + 0.004, { hold: 0.34, loud: 0.3 * loud, wet: 0.4 }); // small phone speakers only carry these upper notes
      this.tone(f * 5.9, at, { hold: 0.08, loud: 0.12 * loud, wet: 0.3 });
      this.hiss(at, { type: 'lowpass', f: 700, hold: 0.05, loud: 0.5 * loud });
    } else if (p === 'q') { // a chord, rolled upwards
      [0, 2, 3, 5].forEach((k, i) => this.bell(this.safe(n + k) * 2, at + i * 0.028, 0.2 * loud, 0.9));
    } else { // a low gong
      const g = f / 2;
      ([[1, 0.3, 1.3], [2.01, 0.26, 1.2], [4.02, 0.2, 1.1], [5.43, 0.13, 0.8], [8.1, 0.06, 0.5]] as const).forEach(([m, v, h]) => this.tone(g * m, at, { hold: h, loud: v * loud, attack: 0.012, wet: 0.9 }));
      this.hiss(at, { type: 'lowpass', f: 400, hold: 0.08, loud: 0.3 * loud });
    }
  }
  /** A soft metal bar that rings. */
  bell(f: number, at: number, loud: number, hold = 0.9) {
    this.tone(f, at, { hold, loud, attack: 0.004, wet: 0.9 });
    this.tone(f * 2.76, at, { hold: hold * 0.3, loud: loud * 0.22, wet: 0.7 });
  }
  /** Card on card: under every move. */
  private card(at: number, loud = 1) {
    this.hiss(at, { type: 'highpass', f: 2400, hold: 0.03, loud: 0.09 * loud, wet: 0.1 });
    this.tone(190, at, { hold: 0.05, loud: 0.22 * loud, to: 110, wet: 0.1 });
  }

  /** Higher files sound higher, so a game makes its own melody. */
  select(p: Piece, square: number, at: number) { this.piece(p, square % 8, at, 0.5); }
  move(p: Piece, square: number, at: number, theirs = false) {
    this.card(at);
    this.piece(p, (square % 8) - (theirs ? 5 : 0), at + 0.012, theirs ? 0.66 : 0.9);
  }

  moment(m: Moment, at: number, n = 0) {
    const s = (k: number, o = 0) => this.safe(k, o);
    switch (m) {
      case 'capture': // paper torn, then a drop
        this.hiss(at, { f: 3400, to: 700, q: 0.7, hold: 0.13, loud: 0.42, attack: 0.012 });
        this.tone(230, at + 0.03, { hold: 0.17, loud: 0.5, to: 58, wet: 0.3 });
        break;
      case 'check': // two bars that lean on each other and do not settle
        this.bar(this.step(4, 1), at, 0.34, 0.3); this.bar(this.step(4, 1) * 1.0595, at + 0.11, 0.34, 0.5);
        break;
      case 'mate': // the king rocks, falls, and the day's chord opens
        [0, 0.15, 0.26, 0.34].forEach((t, i) => this.bar(s(3 - i, 0), at + t, 0.34, 0.12));
        this.tone(170, at + 0.45, { hold: 0.5, loud: 0.85, to: 38, glide: 0.18, wet: 0.7 });
        this.hiss(at + 0.45, { type: 'lowpass', f: 900, hold: 0.16, loud: 0.6 });
        [0, 2, 4, 7, 9].forEach((k, i) => this.bell(this.step(k, 1), at + 0.68 + i * 0.06, 0.2, 1.7));
        break;
      case 'wrong': // slides home, never a buzzer
        this.hiss(at, { f: 2400, to: 800, q: 1, hold: 0.16, loud: 0.13, attack: 0.03 });
        this.bar(s(3), at + 0.03, 0.34, 0.18); this.bar(s(1), at + 0.17, 0.34, 0.3);
        break;
      case 'undo': this.hiss(at, { f: 900, to: 3600, q: 1, hold: 0.1, loud: 0.22, attack: 0.06 }); this.card(at + 0.13, 0.9); break;
      case 'deal': // sixteen cards
        for (let i = 0; i < 16; i++) { const t = at + i * 0.036 - i * i * 0.0004; this.card(t, 0.5 + i * 0.02); if (i % 3 === 0) this.tone(s(i / 3) * 4, t, { hold: 0.05, loud: 0.13 }); }
        this.piece('r', 0, at + 0.55, 0.8);
        break;
      case 'won': [0, 2, 4, 7].forEach((k, i) => this.bar(this.step(k, 1), at + i * 0.1, 0.4)); [7, 9, 11].forEach((k) => this.bell(this.step(k, 1), at + 0.44, 0.16, 1.5)); this.piece('r', 0, at + 0.44, 0.8); break;
      case 'lost': [4, 2, 1, 0].forEach((k, i) => this.bar(this.step(k), at + i * 0.19, 0.42, 0.5)); this.piece('k', 0, at + 0.76, 0.8); break;
      case 'draw': this.bar(s(2, 1), at, 0.34); this.bar(s(2, 1), at + 0.2, 0.34); break;
      case 'dare': this.piece('p', 4, at, 0.8); this.piece('p', 4, at + 0.12, 0.8); [4, 7].forEach((k) => this.bell(this.step(k, 1), at + 0.3, 0.24, 1.1)); break;
      case 'name': // M o t l e y: king, pawn, rook, bishop, queen, knight
        (['k', 'p', 'r', 'b', 'q', 'n'] as const).forEach((p, i) => this.piece(p, [0, 2, 0, 3, 2, 5][i]!, at + i * 0.17, 0.85));
        break;
      case 'number': // one soft tap for each attacker, climbing
        for (let i = 0; i < Math.min(n, 8); i++) this.bar(s(i, 1), at + i * 0.055, 0.26, 0.16);
        break;
      case 'nobody': this.hiss(at, { f: 900, to: 400, q: 0.8, hold: 0.32, loud: 0.6, attack: 0.05 }); break;
      case 'woke': this.piece('k', 0, at, 0.8); this.bar(this.step(0, 1) * 1.0595, at + 0.02, 0.32, 0.6); break;
      case 'place': this.card(at, 1.2); this.bar(s(2, 1), at + 0.01, 0.3, 0.2); break;
      case 'pickup': this.bar(s(3, 1), at, 0.34, 0.16); break;
      case 'found': for (let i = 0; i < Math.max(n, 3); i++) this.bar(s(i, 1), at + i * 0.13, 0.36); [0, 4, 7].forEach((k) => this.bell(this.step(k, 1), at + Math.max(n, 3) * 0.13, 0.22, 1.8)); break;
      case 'tap': this.card(at, 1.5); this.tone(s(2) * 2, at, { hold: 0.06, loud: 0.12, wet: 0.2 }); break;
      case 'open': this.hiss(at, { f: 700, to: 3200, q: 0.9, hold: 0.14, loud: 0.3, attack: 0.05 }); this.card(at + 0.15); break; // a sheet slid out
      case 'close': this.hiss(at, { f: 3000, to: 600, q: 0.9, hold: 0.14, loud: 0.26, attack: 0.03 }); this.card(at + 0.13, 0.8); break;
      case 'streak': this.bell(s(4, 1), at, 0.18, 0.5); this.bell(s(6, 1), at + 0.08, 0.2, 0.9); break;
      case 'take': this.bar(s(0, 1), at, 0.36, 0.2); this.bar(s(3, 1), at + 0.09, 0.4); break;
      case 'refuse': this.tone(90, at, { hold: 0.5, loud: 0.6, to: 45, wet: 0.5 }); this.bar(s(5, 1), at + 0.16, 0.32); this.bar(s(5, 1), at + 0.28, 0.4); break;
    }
  }

  /** A poster arriving: one soft note for each piece in the picture, the front one last and loudest. Fits the 450 ms slide. */
  poster(p: Piece, n: number, at: number) {
    this.hiss(at, { f: 900, to: 2600, q: 0.8, hold: 0.2, loud: 0.16, attack: 0.08 });
    for (let i = 0; i < n; i++) {
      const t = at + (n > 1 ? (i * 0.4) / (n - 1) : 0.2), last = i === n - 1;
      if (last) this.piece(p, 2, t, 0.75);
      else if (p === 'r') { this.tone(140, t, { hold: 0.08, loud: 0.22, to: 60, wet: 0.2 }); this.bar(this.safe(i % 5), t, 0.2, 0.14); }
      else if (p === 'p') this.tone(this.safe(i % 5, 1) * 2, t, { hold: 0.07, loud: 0.2, wet: 0.4 });
      else this.bar(this.safe(i % 5, 1), t, 0.2, 0.12);
    }
  }
  /** The loading screen, in time with its animation: six cards, the six pieces, the colour growing, the day's chord. */
  opening(at: number) {
    for (let i = 0; i < 6; i++) this.card(at + 0.3 + i * 0.07, 0.9);
    (['k', 'p', 'r', 'b', 'q', 'n'] as const).forEach((p, i) => this.piece(p, [0, 2, 0, 3, 2, 5][i]!, at + 1.18 + i * 0.08, 0.5));
    this.hiss(at + 2.36, { f: 300, to: 2400, q: 0.7, hold: 0.28, loud: 0.34, attack: 0.16 });
    this.tone(120, at + 2.78, { hold: 0.3, loud: 0.5, to: 50, glide: 0.1, wet: 0.3 });
    [0, 2, 4, 7].forEach((k, i) => this.bell(this.step(k, 1), at + 2.8 + i * 0.05, 0.17, 1.2));
  }

  /** Length of one square of the tune, in seconds. */
  get beat(): number { return 60 / this.key.bpm / 4; }
  /** One square of the tune. The board is read like a page: a8 first, h1 last, then round again. */
  square(board: Board, i: number, at: number, pass = 0) {
    const k = this.key, bar = i >> 4, s = i & 15, root = k.chords[bar]!;
    at += i & 1 ? this.beat * k.swing : 0;
    // The band underneath: bass, brush and one quiet chord a bar. It holds the tune together when the board is empty.
    if (s === 0 || s === 6 || s === 10) this.tone(this.step(root, -1), at, { wave: 'triangle', hold: s === 0 ? 0.5 : 0.26, loud: s === 0 ? 0.36 : 0.24, wet: 0.15 });
    if (s % 4 === 2) this.hiss(at, { type: 'highpass', f: 6500, hold: 0.035, loud: 0.07, wet: 0.1 });
    if (s === 4 || s === 12) this.hiss(at, { f: 1700, q: 0.8, hold: 0.08, loud: 0.12, wet: 0.5 });
    if (s === 0) [0, 2, 4].forEach((d, j) => this.tone(this.step(root + d), at + j * 0.02, { hold: this.beat * 13, loud: 0.05, attack: 0.05, wet: 1 }));
    const { c, level, ghost } = heard(board, i, pass);
    if (!c) return;
    const p = c.toLowerCase() as Piece, mine = c !== p, loud = (mine ? 0.6 : 0.4) * (s % 4 ? 0.85 : 1) * level;
    if (ghost) { this.hiss(at, { type: 'highpass', f: 5200, hold: 0.045, loud: 0.4 * loud, wet: 0.1 }); return; } // a shaker
    // Notes come from the chord, climbing from left to right.
    const f = this.step(root + [0, 2, 4, 7][(i % 8) >> 1]!, mine ? 1 : 0);
    if (p === 'p') { this.tone(f * 2, at, { hold: 0.13, loud: 0.42 * loud, wet: 0.4 }); this.hiss(at, { f: 2100, q: 3, hold: 0.025, loud: 0.8 * loud }); }
    else if (p === 'n') { this.bar(f, at, 0.42 * loud, 0.14); this.bar(f * 1.5, at + this.beat / 2, 0.3 * loud, 0.14); }
    else if (p === 'b') this.tone(f * 0.94, at, { hold: 0.34, loud: 0.42 * loud, to: f, glide: 0.06 });
    else if (p === 'r') { this.tone(140, at, { hold: 0.13, loud: 0.62 * loud, to: 50, glide: 0.06, wet: 0.1 }); this.bar(f / 2, at, 0.4 * loud, 0.3); }
    else if (p === 'q') [0, 2, 4].forEach((d, j) => this.bell(this.step(root + d, mine ? 1 : 0), at + j * 0.018, 0.2 * loud, 0.7));
    else { this.tone(this.step(root, -1), at, { hold: 0.9, loud: 0.42 * loud, attack: 0.01, wet: 0.8 }); this.bell(this.step(root, 1), at, 0.12 * loud, 0.8); }
  }
}

/** Heard only when no tune is playing. Every other moment stops the tune first, then plays. */
export const QUIET_UNDER_MUSIC: readonly Moment[] = ['capture', 'check', 'wrong', 'undo', 'number', 'nobody', 'woke', 'place', 'pickup', 'take', 'refuse', 'streak', 'tap', 'open', 'close'];

/** What the game talks to. Sounds and the tune never play together. Every call is safe before wake(), with sound off, and where sound is missing. */
export class Sound {
  private ctx?: AudioContext;
  private v?: Voices;
  private day = 'Cobalt';
  private timer = 0;
  private hush?: GainNode;
  private band?: Voices; // those of the tune
  private busy = false;
  private hushedAt = 0;
  constructor(public on = true) {}

  /** Call from every tap and key press. It costs nothing once sound is running. */
  wake(): void {
    if (!this.on || typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); this.v = new Voices(this.ctx); this.v.key = KEYS[this.day] ?? KEYS.Cobalt!; }
      catch { this.ctx = undefined; this.v = undefined; return; }
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }
  /** The name of the colour set on screen. A dare uses the sender's, not today's. */
  setColours(name: string): void { this.day = name; if (this.v) this.v.key = KEYS[name] ?? KEYS.Cobalt!; }
  /** Turning sound on plays the name, unless quietly is true. */
  setOn(on: boolean, quietly = false): void { this.on = on; if (on) { this.wake(); if (!quietly) this.moment('name'); } else { this.stopTune(); this.fade(0); } if (on) this.fade(1); }
  /** Drops what is left of the sounds so far. A tune has its own voices and plays on. */
  cut(): void { this.v?.cut(); }
  /** Call when the page is hidden or shown again. */
  setHidden(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) { this.stopTune(); void this.ctx.suspend().catch(() => undefined); } else if (this.on) void this.ctx.resume().catch(() => undefined);
  }
  private fade(to: number) { if (this.v && this.ctx) this.v.out.gain.setTargetAtTime(to, this.ctx.currentTime, 0.02); }
  private go(f: (v: Voices, at: number) => void) {
    if (this.on && this.v && this.ctx) f(this.v, this.ctx.currentTime + 0.01);
  }
  select(p: Piece, square: number): void { if (!this.busy) this.go((v, t) => v.select(p, square, t)); }
  move(p: Piece, square: number, theirs = false): void { if (!this.busy) this.go((v, t) => v.move(p, square, t, theirs)); }
  /** A poster arrives, except the first one, which the loading screen brings in. */
  poster(p: Piece, n: number): void { if (!this.busy) this.go((v, t) => v.poster(p, n, t)); }
  /** Call as the loading screen starts. Not used on the web: a page may not make a sound before the first tap. */
  opening(): void { if (this.running) this.go((v, t) => v.opening(t)); }
  moment(m: Moment, n = 0): void {
    if (this.busy) { if (QUIET_UNDER_MUSIC.includes(m)) return; this.stopTune(); }
    this.go((v, t) => v.moment(m, t + (this.hushedAt && t - this.hushedAt < 0.15 ? 0.15 : 0), n)); // let the tune fade first
  }

  /** True once the browser has allowed sound. */
  get running(): boolean { return this.ctx?.state === 'running'; }
  get playing(): boolean { return this.busy; }
  /**
   * Plays the board like a page. Pass a function to follow a game: the tune changes with every move.
   * loops: how many times through, Infinity for a game. loud: 1 on a poster, 0.7 for a whole game. onSquare lights squares up.
   */
  playTune(board: Board | (() => Board), o: { loops?: number; loud?: number; onSquare?: (i: number) => void; onEnd?: () => void } = {}): void {
    this.stopTune();
    this.wake();
    const ctx = this.ctx, shared = this.v;
    if (!this.on || !ctx || !shared) return;
    const v = new Voices(ctx); // its own voices, so stopping the tune leaves other sounds alone
    v.key = shared.key;
    v.out.gain.value = o.loud ?? 1;
    this.hush = v.out;
    this.band = v;
    this.busy = true;
    const now64 = typeof board === 'function' ? board : () => board;
    const total = 64 * (o.loops ?? 1), start = ctx.currentTime + 0.08;
    let next = 0, shown = -1;
    const run = () => {
      const now = ctx.currentTime;
      if (start + next * v.beat < now) next = Math.min(total, Math.ceil((now - start) / v.beat)); // the page was busy: skip, never bunch up
      while (next < total && start + next * v.beat < now + 0.25) { v.square(now64(), next % 64, start + next * v.beat, Math.floor(next / 64)); next++; }
      const at = Math.floor((now - start) / v.beat);
      if (at !== shown && at >= 0 && at < total) { shown = at; o.onSquare?.(at % 64); }
      if (at >= total + 16) { this.stopTune(); o.onEnd?.(); } // a moment more, so the last note rings
    };
    this.timer = setInterval(run, 25) as unknown as number;
    run();
  }
  stopTune(): void {
    clearInterval(this.timer);
    if (this.busy && this.ctx) this.hushedAt = this.ctx.currentTime;
    this.busy = false;
    const h = this.hush;
    if (h && this.ctx) { h.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); setTimeout(() => h.disconnect(), 400); }
    this.hush = undefined;
    this.band?.hold();
    this.band = undefined;
  }
}
