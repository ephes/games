/** All sound is synthesised here; there are no audio files. */

import { bar, type Hit, type Song } from './band.ts';

export type { Song } from './band.ts';

const hz = (semi: number): number => 220 * 2 ** (semi / 12);

/** Loudness of the music next to the sounds. */
const MUSIC = 0.2;

export class Audio {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  private song: Song | null = null;
  private bar = 0;
  private nextAt = 0;
  /** What the current song plays into. */
  private band!: GainNode;
  private paused = false;
  music = true;
  sound = true;

  /** Browsers allow sound only after a key press or touch. */
  unlock = (): void => {
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !document.hidden)
        void this.ctx.resume();
      return;
    }
    if (!window.AudioContext) return;
    const c = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = c;
    const press = c.createDynamicsCompressor();
    press.threshold.value = -14;
    press.connect(c.destination);
    this.out = c.createGain();
    this.out.gain.value = 0.5;
    this.out.connect(press);
    this.musicBus = c.createGain();
    this.musicBus.connect(press);
    this.band = this.branch(this.musicBus);
    this.level();
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    setInterval(() => this.schedule(), 60);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void c.suspend();
      else void c.resume();
    });
  };

  /** Lets what is already planned on a bus fade away unheard. */
  private quit(bus: GainNode): void {
    bus.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.04);
    setTimeout(() => bus.disconnect(), 400);
  }
  private branch(to: AudioNode): GainNode {
    const g = this.ctx!.createGain();
    g.connect(to);
    return g;
  }

  /** Applies `music` and `paused`. */
  private level(): void {
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(
      !this.music ? 0 : this.paused ? 0.05 : MUSIC,
      this.ctx.currentTime,
      0.1
    );
  }

  set(music: boolean, sound: boolean): void {
    this.music = music;
    this.sound = sound;
    this.level();
  }

  hush(paused: boolean): void {
    this.paused = paused;
    this.level();
  }

  play(song: Song | null): void {
    if (this.song === song) return;
    this.song = song;
    if (this.ctx) {
      this.quit(this.band);
      this.band = this.branch(this.musicBus);
    }
    this.paused = false;
    this.bar = 0;
    this.nextAt = (this.ctx?.currentTime ?? 0) + 0.15;
    this.level();
  }

  /** Plans bar by bar, a little ahead of time. */
  private schedule(): void {
    const c = this.ctx!;
    const s = this.song;
    if (!s || !this.music || c.state !== 'running') return;
    const step = 15 / s.bpm;
    // After a break, start again now instead of catching up.
    if (this.nextAt < c.currentTime - 0.2) this.nextAt = c.currentTime + 0.05;
    while (this.nextAt < c.currentTime + 0.25) {
      for (const h of bar(s, this.bar)) this.hit(h, s, step);
      this.bar++;
      this.nextAt += step * 16;
    }
  }

  private hit(h: Hit, s: Song, step: number): void {
    const at = this.nextAt + h.at * step;
    const len = h.len * step;
    const bus = this.band;
    const f = hz(h.note ?? 0);
    switch (h.is) {
      case 'kick':
        this.tone(160, at, 0.17, 'sine', h.gain * 1.5, 45);
        this.hiss(at, 0.02, 3000, h.gain * 0.5, bus);
        break;
      case 'snare':
        this.hiss(at, 0.13, 1900, h.gain * 4, bus);
        this.tone(210, at, 0.08, 'triangle', h.gain * 0.6, 140);
        break;
      case 'hat':
        this.hiss(at, 0.04, 8200, h.gain * 5, bus);
        break;
      case 'snap':
        this.hiss(at, 0.06, 2600, h.gain * 6, bus);
        break;
      case 'bass':
        this.held(f, at, len, 'sawtooth', h.gain, 420, h.from);
        this.held(f, at, len, 'sine', h.gain * 0.6, 0, h.from);
        break;
      case 'pad':
        this.held(f, at, len, 'triangle', h.gain, 900);
        break;
      case 'pluck':
        this.tone(f, at, Math.max(0.12, len), 'triangle', h.gain);
        break;
      default:
        this.held(f, at, len * 0.92, s.voice, h.gain * 0.5, 2200);
        this.tone(f, at, len * 1.2, 'triangle', h.gain * 0.6);
    }
  }

  /** A note that keeps its loudness, darker the lower `dark` (Hz) is. */
  private held(
    f: number,
    at: number,
    len: number,
    type: OscillatorType,
    gain: number,
    dark: number,
    from?: number
  ): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    const soft = Math.min(0.12, len * 0.25);
    o.type = type;
    o.frequency.setValueAtTime(from === undefined ? f : hz(from), at);
    if (from !== undefined)
      o.frequency.exponentialRampToValueAtTime(f, at + Math.min(0.12, len / 2));
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + Math.min(0.02, soft));
    g.gain.setValueAtTime(gain, at + len - soft);
    g.gain.linearRampToValueAtTime(0, at + len);
    if (dark) {
      const b = c.createBiquadFilter();
      b.type = 'lowpass';
      b.frequency.value = dark;
      o.connect(b).connect(g);
    } else o.connect(g);
    g.connect(this.band);
    o.start(at);
    o.stop(at + len + 0.02);
  }

  private tone(
    f: number,
    at: number,
    len: number,
    type: OscillatorType,
    gain: number,
    to = f,
    bus = this.band
  ): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + len + 0.02);
  }

  private hiss(
    at: number,
    len: number,
    f: number,
    gain: number,
    bus = this.out
  ): void {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const b = c.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + len);
    src.connect(b).connect(g).connect(bus);
    src.start(at, Math.random() * 0.5);
    src.stop(at + len + 0.02);
  }

  private fx(
    f: number,
    len: number,
    type: OscillatorType = 'triangle',
    gain = 0.4,
    to = f,
    wait = 0
  ): void {
    this.tone(f, this.ctx!.currentTime + wait, len, type, gain, to, this.out);
  }

  private get on(): boolean {
    return this.sound && this.ctx?.state === 'running';
  }

  /** Climbs with every right answer in a row. */
  right(streak = 0): void {
    if (!this.on) return;
    const up = [0, 2, 4, 5, 7, 9, 11, 12][Math.max(0, Math.min(streak, 7))]!;
    [0, 4, 7, 12].forEach((n, i) =>
      this.fx(hz(15 + up + n), 0.28, 'triangle', 0.35, undefined, i * 0.055)
    );
  }
  wrong(): void {
    if (!this.on) return;
    this.fx(hz(3), 0.25, 'triangle', 0.5, hz(1));
    this.fx(hz(-2), 0.45, 'triangle', 0.5, hz(-7), 0.16);
  }
  coin(step = 0): void {
    if (this.on) this.fx(hz(27 + (step % 8)), 0.09, 'sine', 0.22);
  }
  jump(): void {
    if (this.on) this.fx(260, 0.2, 'sine', 0.35, 620);
  }
  squash(): void {
    if (this.on) this.fx(300, 0.18, 'sine', 0.4, 110);
  }
  bump(): void {
    if (!this.on) return;
    this.fx(150, 0.25, 'triangle', 0.8, 50);
    this.hiss(this.ctx!.currentTime, 0.18, 1400, 0.6);
  }
  clink(): void {
    if (!this.on) return;
    for (const f of [2100, 3170, 4400]) this.fx(f, 0.3, 'sine', 0.09);
  }
  meow(): void {
    if (!this.on) return;
    this.fx(520, 0.16, 'triangle', 0.3, 880);
    this.fx(880, 0.4, 'triangle', 0.3, 430, 0.15);
  }
  whoosh(): void {
    if (this.on) this.hiss(this.ctx!.currentTime, 0.4, 900, 0.5);
  }
  /** A shower of some seconds; returns what ends it early. */
  rain(secs: number): () => void {
    if (!this.on) return () => {};
    const bus = this.branch(this.out);
    const t = this.ctx!.currentTime;
    for (let i = 0; i < secs * 2; i++)
      this.hiss(t + i / 2, 1.1, 2600 + (i % 3) * 700, 0.13, bus);
    return () => this.quit(bus);
  }
  pop(): void {
    if (this.on) this.fx(420, 0.07, 'sine', 0.35, 900);
  }
  tick(): void {
    if (this.on) this.fx(1300, 0.03, 'square', 0.06);
  }
  fanfare(): void {
    if (!this.on) return;
    [3, 3, 3, 8, 12, 15].forEach((n, i) =>
      this.fx(
        hz(n + 12),
        i > 4 ? 0.7 : 0.18,
        'triangle',
        0.4,
        undefined,
        i * 0.13
      )
    );
  }
}
