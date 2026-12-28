import type { GameEvent, Theme } from '../sim/types.ts';
import { type Song, SONGS } from './songs.ts';

type Voice = 'box' | 'pad' | 'bass' | 'pluck' | 'reed';

const NAMES: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11
};

/** "F#4" to hertz. */
export function pitch(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`Unknown note "${name}"`);
  const semi =
    NAMES[m[1]!]! +
    (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) +
    (Number(m[3]) - 4) * 12;
  return 440 * 2 ** ((semi - 9) / 12);
}

/**
 * All sound is synthesised. Music is scheduled a little ahead of time. While
 * the flame is away, the music sinks behind a filter, as if it left with the
 * light.
 */
export class Audio {
  private ctx: AudioContext | null = null;
  private musicBus!: GainNode;
  private soundBus!: GainNode;
  private filter!: BiquadFilterNode;
  private tenseBus!: GainNode;
  private echo!: GainNode;
  private songEcho!: GainNode;
  private noise!: AudioBuffer;
  private song: Song | null = null;
  private wanted: Song | null = null;
  private step = 0;
  private nextAt = 0;
  private songBus: GainNode | null = null;
  private music = 0.7;
  private sound = 0.8;
  private combo = 0;
  private comboAt = 0;
  private lastStep = 0;

  /** Browsers allow sound only after a key press or touch. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state !== 'running') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext;
    if (!Ctor) return;
    const c = new Ctor({ latencyHint: 'interactive' });
    this.ctx = c;
    const out = c.createDynamicsCompressor();
    out.threshold.value = -14;
    out.ratio.value = 5;
    out.connect(c.destination);
    this.musicBus = c.createGain();
    this.soundBus = c.createGain();
    this.filter = c.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 9000;
    this.filter.Q.value = 0.4;
    this.filter.connect(this.musicBus);
    this.tenseBus = c.createGain();
    this.tenseBus.gain.value = 0;
    this.tenseBus.connect(this.filter);
    this.musicBus.connect(out);
    this.soundBus.connect(out);

    const len = Math.floor(c.sampleRate * 2.4);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++)
        d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
    }
    const reverb = (to: AudioNode): GainNode => {
      const verb = c.createConvolver();
      verb.buffer = ir;
      const send = c.createGain();
      send.gain.value = 0.32;
      send.connect(verb);
      verb.connect(to);
      return send;
    };
    this.echo = reverb(this.soundBus);
    // Before the filter and the volume, so that both also change the echo.
    this.songEcho = reverb(this.filter);

    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

    this.volumes(this.music, this.sound);
    setInterval(() => this.schedule(), 60);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void c.suspend();
      else void c.resume();
    });
    if (this.wanted) this.start(this.wanted);
  }

  volumes(music: number, sound: number): void {
    this.music = music;
    this.sound = sound;
    if (!this.ctx) return;
    this.musicBus.gain.value = music ** 1.6 * 0.95;
    this.soundBus.gain.value = sound ** 1.6 * 0.9;
  }

  // --- Music ---------------------------------------------------------------

  play(name: Theme | 'title' | 'boss' | 'end' | null): void {
    const s = name ? SONGS[name] : null;
    if (s === this.wanted) return;
    this.wanted = s;
    if (this.ctx) this.start(s);
  }

  private start(s: Song | null): void {
    const c = this.ctx!;
    if (this.songBus) {
      const old = this.songBus;
      old.gain.setTargetAtTime(0, c.currentTime, 0.35);
      setTimeout(() => old.disconnect(), 2500);
    }
    this.song = s;
    this.step = 0;
    this.nextAt = c.currentTime + 0.25;
    this.songBus = c.createGain();
    this.songBus.connect(this.filter);
  }

  /** `dim` sinks the music, `tense` from 0 to 1 brings in drums and bass. */
  mood(dim: boolean, tense: number): void {
    const c = this.ctx;
    if (!c) return;
    this.filter.frequency.setTargetAtTime(
      dim ? 620 : 9000,
      c.currentTime,
      dim ? 0.12 : 0.08
    );
    this.tenseBus.gain.setTargetAtTime(tense, c.currentTime, 0.5);
  }

  private schedule(): void {
    const c = this.ctx!;
    const s = this.song;
    if (!s || c.state !== 'running') return;
    // After a long stall start again from now instead of catching up.
    if (this.nextAt < c.currentTime - 0.3) this.nextAt = c.currentTime + 0.1;
    const dur = 30 / s.bpm;
    while (this.nextAt < c.currentTime + 0.3) {
      const bars = s.chords.length;
      const n = s.steps;
      const bar = Math.floor(this.step / n) % bars;
      const i = this.step % n;
      const t = this.nextAt + (i % 2 ? dur * (s.swing ?? 0) : 0);
      const chord = s.chords[bar]!;
      const bus = this.songBus!;
      if (i === 0 && s.pad)
        for (const p of chord)
          this.note('pad', pitch(p), t, dur * n * 1.05, s.pad, bus);
      const a = s.arp[i % s.arp.length]!;
      if (a >= 0 && s.arpVol) {
        const p = chord[a % chord.length]!;
        const up = a >= chord.length ? 2 : 1;
        this.note(
          s.arpVoice ?? 'box',
          pitch(p) * 2 * up,
          t,
          dur * 1.8,
          s.arpVol,
          bus
        );
      }
      if (s.bass[i % s.bass.length])
        this.note(
          'bass',
          pitch(chord[0]!) / 2,
          t,
          dur * 1.7,
          0.3,
          s.bassAlways ? bus : this.tenseBus
        );
      for (const m of s.melody) {
        const total = m.notes.length;
        const loop = Math.floor(this.step / total);
        if (m.every && loop % m.every !== m.every - 1) continue;
        const name = m.notes[this.step % total]!;
        if (name === '.' || name === '-') continue;
        let hold = 1;
        while (m.notes[(this.step + hold) % total] === '-' && hold < 12) hold++;
        this.note(m.voice, pitch(name), t, dur * hold * 1.25, m.vol, bus);
      }
      const drum = s.drums[i % s.drums.length];
      const db = s.bassAlways ? bus : this.tenseBus;
      if (drum === 'k') this.kick(t, db);
      else if (drum === 's') this.hiss(t, 0.09, 1800, 0.14, db);
      else if (drum === 'h') this.hiss(t, 0.03, 7000, 0.06, db);
      this.step++;
      this.nextAt += dur;
    }
  }

  private note(
    v: Voice,
    f: number,
    t: number,
    dur: number,
    vol: number,
    bus: AudioNode
  ): void {
    const c = this.ctx!;
    const g = c.createGain();
    g.connect(bus);
    const parts: [OscillatorType, number, number][] =
      v === 'box'
        ? [
            ['sine', 1, 1],
            ['sine', 3.01, 0.22],
            ['sine', 5.4, 0.07]
          ]
        : v === 'pad'
          ? [
              ['triangle', 1.003, 0.5],
              ['triangle', 0.997, 0.5],
              ['sine', 2, 0.12]
            ]
          : v === 'bass'
            ? [
                ['triangle', 1, 1],
                ['sine', 2, 0.25]
              ]
            : v === 'pluck'
              ? [
                  ['triangle', 1, 0.8],
                  ['square', 1, 0.1]
                ]
              : [
                  ['triangle', 1, 0.7],
                  ['sine', 2, 0.3],
                  ['square', 1, 0.06]
                ];
    const end =
      v === 'box'
        ? 1.4
        : v === 'pluck'
          ? 0.45
          : v === 'pad'
            ? dur + 0.9
            : dur + 0.15;
    const p = g.gain;
    p.setValueAtTime(0, t);
    if (v === 'pad') {
      p.linearRampToValueAtTime(vol, t + Math.min(0.7, dur * 0.4));
      p.setValueAtTime(vol, t + dur);
      p.linearRampToValueAtTime(0, t + end);
    } else if (v === 'reed') {
      p.linearRampToValueAtTime(vol, t + 0.06);
      p.setTargetAtTime(vol * 0.7, t + 0.1, 0.2);
      p.setTargetAtTime(0, t + dur, 0.07);
    } else {
      p.linearRampToValueAtTime(vol, t + 0.006);
      p.exponentialRampToValueAtTime(0.0004, t + end);
    }
    if (v !== 'bass') {
      const send = c.createGain();
      send.gain.value = v === 'pad' ? 0.35 : 0.6;
      g.connect(send);
      send.connect(this.songEcho);
      setTimeout(
        () => send.disconnect(),
        (t - c.currentTime + end + 0.6) * 1000
      );
    }
    for (const [type, mult, amp] of parts) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      if (v === 'reed') {
        o.frequency.setValueAtTime(f * mult * 0.985, t);
        o.frequency.linearRampToValueAtTime(f * mult, t + 0.05);
      }
      const q = c.createGain();
      q.gain.value = amp;
      o.connect(q);
      q.connect(g);
      o.start(t);
      o.stop(t + end + 0.4);
    }
  }

  private kick(t: number, bus: AudioNode): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + 0.22);
  }

  private hiss(
    t: number,
    dur: number,
    freq: number,
    vol: number,
    bus: AudioNode,
    sweep = 1,
    q = 0.8
  ): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(bus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  // --- Sounds --------------------------------------------------------------

  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    dur: number,
    vol: number,
    delay = 0,
    wet = 0
  ): void {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g);
    g.connect(this.soundBus);
    if (wet) {
      const s = c.createGain();
      s.gain.value = wet;
      g.connect(s);
      s.connect(this.echo);
    }
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  private air(
    freq: number,
    sweep: number,
    dur: number,
    vol: number,
    delay = 0,
    q = 0.8
  ): void {
    this.hiss(
      this.ctx!.currentTime + delay,
      dur,
      freq,
      vol,
      this.soundBus,
      sweep,
      q
    );
  }
  private bell(f: number, vol: number, dur: number, delay = 0): void {
    for (const [m, a, d] of [
      [1, 1, 1],
      [2.01, 0.5, 0.7],
      [2.74, 0.4, 0.5],
      [5.4, 0.2, 0.25]
    ] as const)
      this.tone('sine', f * m, f * m * 0.995, dur * d, vol * a, delay, 0.5);
  }

  click(): void {
    if (this.ctx) this.tone('sine', 660, 880, 0.08, 0.16, 0, 0.3);
  }

  /** `tick` spaces out the footsteps; it starts over with each stage. */
  steps(running: boolean, tick: number): void {
    if (tick < this.lastStep) this.lastStep = 0;
    if (!this.ctx || !running || tick - this.lastStep < 14) return;
    this.lastStep = tick;
    this.air(520 + Math.random() * 260, 0.6, 0.05, 0.09);
  }

  react(e: GameEvent): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    switch (e.type) {
      case 'jump':
        this.tone('triangle', 250, 470, 0.14, 0.2);
        this.air(900, 1.8, 0.08, 0.06);
        break;
      case 'land':
        this.tone('sine', 150, 70, 0.09, 0.05 + e.n * 0.03);
        this.air(420, 0.5, 0.07, 0.03 + e.n * 0.016);
        break;
      case 'throw':
        this.air(700, 3.4, 0.24, 0.24);
        this.tone('sine', 420, 940, 0.2, 0.12, 0, 0.3);
        break;
      case 'hover':
        this.bell(1180, 0.05, 0.5);
        break;
      case 'leap':
        this.air(1500, 0.3, 0.26, 0.34, 0, 0.5);
        this.tone('sawtooth', 190, 620, 0.18, 0.07);
        break;
      case 'catch':
        this.tone('triangle', 620, 1240, 0.12, 0.17, 0, 0.4);
        this.air(2400, 0.5, 0.12, 0.09);
        break;
      case 'return':
        this.tone('sine', 900, 480, 0.2, 0.09, 0, 0.3);
        break;
      case 'fizzle':
        this.air(2600, 0.4, 0.2, 0.1);
        break;
      case 'spark': {
        this.combo =
          now - this.comboAt < 1.1 ? Math.min(this.combo + 1, 11) : 0;
        this.comboAt = now;
        const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 28];
        const f = 880 * 2 ** (scale[this.combo]! / 12);
        this.tone('sine', f, f, 0.22, 0.16, 0, 0.4);
        this.tone('sine', f * 2, f * 2, 0.12, 0.06, 0.03, 0.4);
        break;
      }
      case 'firefly':
        [0, 4, 7, 12, 16, 19].forEach((n, i) =>
          this.tone(
            'sine',
            660 * 2 ** (n / 12),
            660 * 2 ** (n / 12),
            0.35,
            0.13,
            i * 0.07,
            0.7
          )
        );
        break;
      case 'lily':
        this.tone('triangle', 500, 1000, 0.18, 0.16, 0, 0.5);
        this.tone('triangle', 750, 1500, 0.2, 0.11, 0.06, 0.5);
        break;
      case 'wax':
        [0, 5, 9].forEach((n, i) =>
          this.tone(
            'triangle',
            520 * 2 ** (n / 12),
            520 * 2 ** (n / 12),
            0.2,
            0.14,
            i * 0.08,
            0.4
          )
        );
        break;
      case 'lamp':
      case 'brazier':
        this.air(500, 3, 0.45, 0.24);
        [0, 7, 12].forEach((n, i) =>
          this.bell(392 * 2 ** (n / 12), 0.1, 1.3, i * 0.09)
        );
        break;
      case 'gate':
        for (let i = 0; i < 6; i++)
          this.air(240 + i * 30, 0.8, 0.08, 0.26, i * 0.08, 2);
        this.tone('sawtooth', 70, 110, 0.5, 0.09);
        break;
      case 'beacon':
        [0, 4, 7, 12, 16, 19, 24].forEach((n, i) =>
          this.bell(293.7 * 2 ** (n / 12), 0.12, 2.2, i * 0.11)
        );
        break;
      case 'stomp':
      case 'knock':
        this.tone('square', 320, 90, 0.12, 0.11);
        this.air(1300, 0.4, 0.09, 0.26);
        if (e.n === 1) this.bell(1450, 0.07, 0.5, 0.05);
        break;
      case 'spring':
        this.tone('triangle', 210, 840, 0.26, 0.24);
        this.bell(990, 0.09, 0.5);
        break;
      case 'hide':
        this.bell(1720, 0.035, 0.25);
        break;
      case 'hurt':
        this.tone('sawtooth', 420, 110, 0.26, 0.17);
        this.air(800, 0.4, 0.2, 0.26);
        break;
      case 'out':
        this.air(3200, 0.2, 0.9, 0.24);
        [12, 7, 3, 0].forEach((n, i) =>
          this.tone(
            'triangle',
            220 * 2 ** (n / 12),
            216 * 2 ** (n / 12),
            0.4,
            0.14,
            i * 0.14,
            0.5
          )
        );
        break;
      case 'respawn':
        this.tone('sine', 330, 660, 0.3, 0.12, 0, 0.5);
        break;
      case 'drip':
        this.tone('sine', 900, 320, 0.07, 0.03);
        break;
      case 'bossWake':
        this.tone('sawtooth', 58, 46, 1.6, 0.3, 0, 0.4);
        this.bell(98, 0.35, 3);
        break;
      case 'bossWarn':
        this.tone('sawtooth', 90, 190, 0.45, 0.13);
        break;
      case 'bossSlam':
        this.tone('sine', 110, 30, 0.5, 0.7);
        this.air(260, 0.3, 0.4, 0.6);
        this.bell(147, 0.26, 2);
        break;
      case 'bossHit':
        this.bell(220, 0.42, 3);
        this.bell(331, 0.28, 2.4, 0.02);
        this.air(3000, 0.3, 0.2, 0.3);
        break;
      case 'bossDown':
        [0, 0.18, 0.4].forEach((d, i) =>
          this.bell(196 / 2 ** (i / 4), 0.36, 3.4, d)
        );
        this.tone('sine', 90, 24, 1.4, 0.6, 0.2);
        break;
    }
  }
}
