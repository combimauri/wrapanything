import { Injectable, signal } from '@angular/core';
import type { Theme } from '@wrapanything/core';

/**
 * Original, generative soundtrack built with the Web Audio API: no samples, no
 * recordings, nothing to license. Every theme has its own chord progression, tempo and
 * groove, and the arrangement grows as the Wrapped advances (pad → bass and hats →
 * kick and arpeggio → full band on the last stories).
 *
 * Also plays the UI sound effects (pops, ticks, swooshes, a drum roll for #1…).
 */

type Voicing = number[]; // MIDI notes of a chord

interface Song {
  bpm: number;
  chords: Voicing[];
  swing: number;
  /** 16-step patterns: 1 = hit. */
  kick: number[];
  hat: number[];
  clap: number[];
  /** Arpeggio order over the chord tones (-1 = rest). */
  arp: number[];
  wave: OscillatorType;
}

const P = (s: string) => s.split('').map((c) => (c === 'x' ? 1 : 0));

const SONGS: Record<Theme, Song> = {
  // C G Am F — sunny, hopeful
  sunset: { bpm: 112, swing: 0.08, chords: [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]], kick: P('x...x...x...x...'), hat: P('..x...x...x...x.'), clap: P('....x.......x...'), arp: [0, 1, 2, 3, 2, 1, 0, 2], wave: 'triangle' },
  // Am F C G — chiptune energy
  arcade: { bpm: 124, swing: 0, chords: [[57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [55, 59, 62, 67]], kick: P('x..x..x.x..x..x.'), hat: P('xxxxxxxxxxxxxxxx'), clap: P('....x.......x...'), arp: [0, 1, 2, 3, 3, 2, 1, 0], wave: 'square' },
  // Dm7 G7 Cmaj7 Am7 — funky
  jungle: { bpm: 104, swing: 0.16, chords: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]], kick: P('x.....x...x.....'), hat: P('x.xxx.xxx.xxx.xx'), clap: P('....x.......x..x'), arp: [0, 2, 1, 3, -1, 2, 0, 3], wave: 'sawtooth' },
  // F C Dm Bb — bubbly pop
  bubblegum: { bpm: 122, swing: 0.05, chords: [[65, 69, 72, 77], [60, 64, 67, 72], [62, 65, 69, 74], [58, 62, 65, 70]], kick: P('x...x...x...x...'), hat: P('..x.x.x...x.x.x.'), clap: P('....x.......x...'), arp: [3, 2, 1, 0, 1, 2, 3, 2], wave: 'triangle' },
  // G D Em C — bright and bouncy
  citrus: { bpm: 118, swing: 0.1, chords: [[55, 59, 62, 67], [62, 66, 69, 74], [64, 67, 71, 76], [60, 64, 67, 72]], kick: P('x..x....x..x....'), hat: P('..x...x...x...x.'), clap: P('....x.......x...'), arp: [0, 1, 2, 1, 3, 1, 2, 1], wave: 'triangle' },
  // Em C G D — chill, wide
  ocean: { bpm: 92, swing: 0.12, chords: [[64, 67, 71, 76], [60, 64, 67, 72], [55, 59, 62, 67], [62, 66, 69, 74]], kick: P('x.......x.......'), hat: P('..x...x...x...xx'), clap: P('....x.......x...'), arp: [0, 2, 3, 2, 1, 2, 3, 2], wave: 'sine' },
  // Am Em F G — dreamy synthwave
  cosmic: { bpm: 100, swing: 0, chords: [[57, 60, 64, 69], [52, 55, 59, 64], [53, 57, 60, 65], [55, 59, 62, 67]], kick: P('x...x...x...x...'), hat: P('..x...x...x...x.'), clap: P('....x.......x...'), arp: [0, 1, 2, 3, 2, 3, 1, 2], wave: 'sawtooth' },
  // C Am F G — candy pop
  candy: { bpm: 128, swing: 0, chords: [[60, 64, 67, 72], [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67]], kick: P('x...x...x...x...'), hat: P('.xx..xx..xx..xx.'), clap: P('....x.......x...'), arp: [0, 3, 1, 3, 2, 3, 1, 3], wave: 'square' },
};

const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const STORAGE_KEY = 'wa:muted';

export type Sfx = 'pop' | 'tick' | 'swoosh' | 'correct' | 'wrong' | 'reveal' | 'drumroll' | 'scratch' | 'sparkle';

@Injectable({ providedIn: 'root' })
export class Soundtrack {
  readonly muted = signal(readMuted());
  readonly playing = signal(false);

  private ctx?: AudioContext;
  private master?: GainNode;
  private musicBus?: GainNode;
  private filter?: BiquadFilterNode;
  private reverb?: ConvolverNode;
  private delay?: DelayNode;
  private noise?: AudioBuffer;
  private song: Song = SONGS.sunset;
  private intensity = 0;
  private step = 0;
  private nextTime = 0;
  private timer?: ReturnType<typeof setInterval>;

  /** Must run inside a user gesture (click / keydown) the first time. */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ctx) this.build();
    void this.ctx?.resume();
  }

  start(theme: Theme): void {
    this.unlock();
    if (!this.ctx) return;
    this.song = SONGS[theme] ?? SONGS.sunset;
    this.intensity = 0;
    if (!this.timer) {
      this.step = 0;
      this.nextTime = this.ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.schedule(), 25);
    }
    this.playing.set(true);
    this.fadeTo(this.muted() ? 0 : 0.9, 1.5);
  }

  stop(): void {
    if (!this.ctx) return;
    this.fadeTo(0, 0.6);
    const timer = this.timer;
    this.timer = undefined;
    setTimeout(() => timer && clearInterval(timer), 700);
    this.playing.set(false);
  }

  /** Arrangement follows the story: 0 = intro … 3 = finale. */
  setProgress(index: number, total: number): void {
    const ratio = total > 1 ? index / (total - 1) : 0;
    this.intensity = index === 0 ? 0 : ratio < 0.3 ? 1 : ratio < 0.85 ? 2 : 3;
    if (this.filter && this.ctx) {
      this.filter.frequency.setTargetAtTime(index === 0 ? 1400 : 2400 + ratio * 9000, this.ctx.currentTime, 0.4);
    }
  }

  toggleMute(): void {
    this.muted.update((m) => !m);
    try {
      localStorage.setItem(STORAGE_KEY, this.muted() ? '1' : '0');
    } catch {
      /* ignore */
    }
    this.unlock();
    this.fadeTo(this.muted() ? 0 : this.playing() ? 0.9 : 0, 0.3);
  }

  /** Pause the music while the tab is hidden or a dialog is open. */
  duck(on: boolean): void {
    if (!this.playing()) return;
    this.fadeTo(on || this.muted() ? 0 : 0.9, 0.4);
  }

  sfx(kind: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || this.muted() || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01;
    switch (kind) {
      case 'pop':
        this.blip(t, 620 + Math.random() * 500, 0.09, 'sine', 0.5, 2.2);
        break;
      case 'tick':
        this.blip(t, 1800, 0.04, 'square', 0.15);
        break;
      case 'swoosh':
        this.noiseHit(t, 0.35, 'bandpass', 600, 5000, 0.18);
        break;
      case 'correct':
        [0, 4, 7, 12].forEach((n, i) => this.blip(t + i * 0.07, midiToHz(72 + n), 0.22, 'triangle', 0.35));
        break;
      case 'wrong':
        this.blip(t, 220, 0.18, 'sawtooth', 0.25, 0.6);
        this.blip(t + 0.16, 165, 0.3, 'sawtooth', 0.25, 0.6);
        break;
      case 'reveal':
        [0, 7, 12, 16, 19, 24].forEach((n, i) => this.blip(t + i * 0.05, midiToHz(67 + n), 0.3, 'triangle', 0.25));
        this.noiseHit(t + 0.3, 1.2, 'highpass', 6000, 6000, 0.15);
        break;
      case 'drumroll':
        for (let i = 0; i < 18; i++) this.noiseHit(t + i * 0.045, 0.05, 'bandpass', 1800, 1800, 0.08 + i * 0.012);
        break;
      case 'scratch':
        this.noiseHit(t, 0.06, 'bandpass', 2500 + Math.random() * 2500, 3000, 0.06);
        break;
      case 'sparkle':
        [0, 5, 9, 12, 17].forEach((n, i) => this.blip(t + i * 0.04, midiToHz(84 + n), 0.15, 'sine', 0.18));
        break;
    }
  }

  // ------------------------------------------------------------------ engine

  private build(): void {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(comp).connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1400;
    this.filter.Q.value = 0.7;
    this.musicBus.connect(this.filter).connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.4);
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.reverb.connect(wet).connect(this.filter);

    this.delay = ctx.createDelay(1);
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.3;
    this.delay.connect(feedback).connect(this.delay);
    this.delay.connect(delayOut).connect(this.filter);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    document.addEventListener('visibilitychange', () => this.duck(document.hidden));
  }

  private fadeTo(value: number, seconds: number): void {
    if (!this.ctx || !this.musicBus) return;
    const g = this.musicBus.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setTargetAtTime(value * 0.55, this.ctx.currentTime, seconds / 3);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const sixteenth = 60 / this.song.bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.12) {
      const s = this.step % 16;
      const swing = s % 2 === 1 ? this.song.swing * sixteenth : 0;
      this.playStep(this.step, this.nextTime + swing, sixteenth);
      this.nextTime += sixteenth;
      this.step++;
    }
  }

  private playStep(step: number, t: number, sixteenth: number): void {
    const song = this.song;
    const s = step % 16;
    const bar = Math.floor(step / 16);
    const chord = song.chords[bar % song.chords.length];
    const lvl = this.intensity;

    if (s === 0) this.pad(t, chord, sixteenth * 16);
    if (lvl >= 1) {
      if (song.hat[s]) this.hat(t, s % 4 === 2 ? 0.07 : 0.04);
      if (s % 4 === 0 || (lvl >= 2 && s % 8 === 6)) this.bass(t, chord[0] - 24, sixteenth * (s % 8 === 6 ? 2 : 3.5));
    }
    if (lvl >= 2) {
      if (song.kick[s]) this.kick(t);
      if (s % 2 === 0) {
        const idx = song.arp[(s / 2) % song.arp.length];
        if (idx >= 0) this.pluck(t, chord[idx] + 12, sixteenth * 1.6, song.wave);
      }
    }
    if (lvl >= 3 && song.clap[s]) this.clap(t);
  }

  private voice(t: number, freq: number, dur: number, type: OscillatorType, gain: number, dest: AudioNode, attack = 0.005): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private pad(t: number, chord: Voicing, dur: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    lp.connect(this.musicBus!);
    lp.connect(this.reverb!);
    for (const note of chord) {
      for (const detune of [-7, 7]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = midiToHz(note);
        osc.detune.value = detune;
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.022, t + 0.6);
        env.gain.setValueAtTime(0.022, t + dur - 0.4);
        env.gain.linearRampToValueAtTime(0, t + dur + 0.2);
        osc.connect(env).connect(lp);
        osc.start(t);
        osc.stop(t + dur + 0.3);
      }
    }
  }

  private bass(t: number, note: number, dur: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + dur);
    lp.connect(this.musicBus!);
    this.voice(t, midiToHz(note), dur, 'sawtooth', 0.22, lp);
  }

  private pluck(t: number, note: number, dur: number, wave: OscillatorType): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = wave === 'square' ? 0.5 : 1;
    g.connect(this.musicBus!);
    g.connect(this.delay!);
    this.voice(t, midiToHz(note), dur, wave, 0.07, g);
  }

  private kick(t: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    env.gain.setValueAtTime(0.9, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(env).connect(this.musicBus!);
    osc.start(t);
    osc.stop(t + 0.35);
  }

  private hat(t: number, gain: number): void {
    this.noiseHit(t, 0.05, 'highpass', 7500, 7500, gain, this.musicBus);
  }

  private clap(t: number): void {
    this.noiseHit(t, 0.18, 'bandpass', 1500, 1200, 0.35, this.musicBus);
    this.noiseHit(t, 0.4, 'bandpass', 1500, 1200, 0.08, this.reverb);
  }

  private noiseHit(t: number, dur: number, type: BiquadFilterType, from: number, to: number, gain: number, dest?: AudioNode): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(env).connect(dest ?? this.master!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  /** UI blips go straight to the master (not filtered with the music). */
  private blip(t: number, freq: number, dur: number, type: OscillatorType, gain: number, bend = 1): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (bend !== 1) osc.frequency.exponentialRampToValueAtTime(freq * bend, t + dur);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    }
    return buffer;
  }
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
