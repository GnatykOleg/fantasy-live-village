import type { Simulation } from '../sim/sim';
import type { Renderer } from '../render/renderer';

type Mood = 'day' | 'night' | 'tense' | 'festive' | 'storm';

const SCALES: Record<Mood, number[]> = {
  day: [0, 2, 4, 7, 9],
  festive: [0, 2, 4, 7, 9],
  night: [0, 3, 5, 7, 10],
  storm: [0, 3, 5, 7, 10],
  tense: [0, 1, 3, 5, 7, 8, 10],
};
const ROOT: Record<Mood, number> = { day: 60, festive: 67, night: 57, storm: 57, tense: 50 };
const TEMPO: Record<Mood, number> = { day: 84, festive: 118, night: 64, storm: 58, tense: 104 };
// [root midi (bass register), minor?]
const PROG: Record<Mood, [number, boolean][]> = {
  day: [[48, false], [45, true], [41, false], [43, false]],
  festive: [[43, false], [40, true], [36, false], [38, false]],
  night: [[45, true], [41, false], [48, false], [43, false]],
  storm: [[45, true], [43, false], [41, false], [40, true]],
  tense: [[38, true], [39, false], [38, true], [37, false]],
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  ctx: AudioContext | null = null;
  musicVol = 0.5;
  sfxVol = 0.7;
  muted = false;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private ambBus!: GainNode;
  private noise!: AudioBuffer;
  private wind!: GainNode;
  private rain!: GainNode;
  private river!: GainNode;
  private crickets!: GainNode;
  private drone!: GainNode;
  private mood: Mood = 'day';
  private nextBeat = 0;
  private beat = 0;
  private melodyIdx = 5;
  private lastFlash = 0;
  private rate: Record<string, number> = {};
  private birdT = 0;
  private crackleT = 0;

  get started() {
    return !!this.ctx;
  }

  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.ambBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.ambBus.connect(this.master);
    // reverb for music
    const conv = ctx.createConvolver();
    const len = ctx.sampleRate * 2.4;
    const imp = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = imp.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    conv.buffer = imp;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.musicBus.connect(this.master);
    this.musicBus.connect(conv);
    conv.connect(wet);
    wet.connect(this.master);
    // noise buffer
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.setVolumes();
    // ambient loops
    this.wind = this.loop(380, 'lowpass', 0.9);
    this.rain = this.loop(1400, 'highpass', 0.7);
    this.river = this.loop(650, 'bandpass', 0.6);
    // crickets
    const co = ctx.createOscillator();
    co.frequency.value = 4300;
    const am = ctx.createOscillator();
    am.frequency.value = 26;
    const amg = ctx.createGain();
    amg.gain.value = 0.5;
    const cg = ctx.createGain();
    cg.gain.value = 0.5;
    am.connect(amg);
    amg.connect(cg.gain);
    co.connect(cg);
    this.crickets = ctx.createGain();
    this.crickets.gain.value = 0;
    cg.connect(this.crickets);
    this.crickets.connect(this.ambBus);
    co.start();
    am.start();
    // low drone for tense moods
    const dr = ctx.createOscillator();
    dr.type = 'sawtooth';
    dr.frequency.value = 49;
    const drf = ctx.createBiquadFilter();
    drf.type = 'lowpass';
    drf.frequency.value = 180;
    this.drone = ctx.createGain();
    this.drone.gain.value = 0;
    dr.connect(drf);
    drf.connect(this.drone);
    this.drone.connect(this.musicBus);
    dr.start();
    this.nextBeat = ctx.currentTime + 0.3;
  }

  private loop(freq: number, type: BiquadFilterType, q: number): GainNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f);
    f.connect(g);
    g.connect(this.ambBus);
    src.start(0, Math.random());
    return g;
  }

  setVolumes() {
    if (!this.ctx) return;
    this.musicBus.gain.value = 0.38 * this.musicVol;
    this.sfxBus.gain.value = 0.9 * this.sfxVol;
    this.ambBus.gain.value = 0.9 * this.sfxVol;
    this.master.gain.value = this.muted ? 0 : 1;
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.setVolumes();
  }

  // ------------------------------------------------------------------ per frame
  update(sim: Simulation, rend: Renderer, dt: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      sim.sfx.length = 0;
      return;
    }
    const now = ctx.currentTime;
    const w = sim.weather;
    const night = this.isNight(sim);
    const camX = (rend.camX + rend.viewW / 2) / 16;
    const camY = (rend.camY + rend.viewH / 2) / 16;
    const viewTiles = rend.viewW / 16;
    const set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, now, 0.4);

    set(this.wind, 0.05 + (w.kind === 'storm' ? 0.14 : w.kind === 'rain' ? 0.05 : 0) + (night ? 0.02 : 0));
    set(this.rain, w.kind === 'rain' || w.kind === 'storm' ? w.amount * (w.kind === 'storm' ? 0.4 : 0.26) : 0);
    const dRiver = Math.abs(camX - 46);
    set(this.river, 0.16 * Math.max(0, 1 - dRiver / (14 + viewTiles * 0.3)) * Math.min(1, rend.zoom / 1.8));
    set(this.crickets, night && w.kind === 'clear' ? 0.022 : 0);

    // mood
    const mood = this.pickMood(sim, night);
    if (mood !== this.mood) {
      this.mood = mood;
      this.melodyIdx = 5;
    }
    set(this.drone, mood === 'tense' ? 0.16 : mood === 'storm' ? 0.07 : 0);
    this.scheduleMusic(sim);

    // random ambience
    this.birdT -= dt;
    if (!night && (w.kind === 'clear' || w.kind === 'fog') && this.birdT <= 0 && !sim.paused) {
      this.birdT = 1.2 + Math.random() * 3.5;
      this.chirp(now);
    }
    const dFire = Math.hypot(camX - sim.world.campfire.x, camY - sim.world.campfire.y);
    this.crackleT -= dt;
    if (dFire < 16 && this.crackleT <= 0 && !sim.paused) {
      this.crackleT = 0.05 + Math.random() * 0.25;
      this.crackle(now, 0.07 * Math.max(0, 1 - dFire / 16) * (sim.ev.festival || sim.fireBoost > 0 ? 1.6 : 1));
    }
    if (sim.ev.fire && !sim.paused && Math.random() < dt * 6) {
      const b = sim.world.buildings[sim.ev.fire.building];
      const d = Math.hypot(camX - b.x, camY - b.y);
      this.crackle(now, 0.16 * Math.max(0, 1 - d / 26));
    }
    // lightning -> thunder handled via sfx queue; drain it
    const q = sim.sfx.splice(0, sim.sfx.length);
    for (const e of q) this.play(e.type, e.x, e.y, camX, camY, viewTiles);
    this.lastFlash = w.flash;
  }

  private isNight(sim: Simulation) {
    const h = sim.hour;
    return h >= 20.5 || h < 5.2;
  }

  private pickMood(sim: Simulation, night: boolean): Mood {
    if (sim.ev.fire || sim.ev.wolf || sim.magic?.kind === 'eclipse') return 'tense';
    if (sim.ev.festival || sim.ev.fair || sim.unicorn || sim.treasure || sim.magic?.kind === 'fairies' || sim.magic?.kind === 'rainbow') return 'festive';
    if (sim.weather.kind === 'storm') return 'storm';
    return night ? 'night' : 'day';
  }

  // ------------------------------------------------------------------ music
  private scheduleMusic(sim: Simulation) {
    const ctx = this.ctx!;
    if (sim.paused) {
      this.nextBeat = Math.max(this.nextBeat, ctx.currentTime + 0.1);
      return;
    }
    const mood = this.mood;
    const spb = 60 / TEMPO[mood];
    while (this.nextBeat < ctx.currentTime + 0.35) {
      const t = this.nextBeat;
      const bar = Math.floor(this.beat / 4) % 4;
      const inBar = this.beat % 4;
      const [root, minor] = PROG[mood][bar];
      if (inBar === 0) {
        this.pad(t, root, minor, spb * 4);
        this.pluck(t, root - 12 + 12, 0.16, 0.9, 'sine');
      }
      // arpeggiated lute
      if (Math.random() < (mood === 'night' || mood === 'storm' ? 0.5 : 0.8)) {
        const tones = [0, minor ? 3 : 4, 7, 12];
        const n = root + 12 + tones[(inBar + (Math.random() < 0.3 ? 1 : 0)) % 4];
        this.pluck(t, n, 0.07, 0.7, 'triangle');
      }
      // melody on 8ths
      for (let h = 0; h < 2; h++) {
        const pm = mood === 'festive' ? 0.78 : mood === 'day' ? 0.5 : mood === 'tense' ? 0.32 : 0.28;
        if (Math.random() < pm) {
          const sc = SCALES[mood];
          this.melodyIdx = Math.max(0, Math.min(sc.length * 2 - 1, this.melodyIdx + (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.25 ? 2 : 1)));
          const deg = sc[this.melodyIdx % sc.length] + 12 * Math.floor(this.melodyIdx / sc.length);
          const tt = t + h * spb * 0.5;
          this.pluck(tt, ROOT[mood] + deg, mood === 'festive' ? 0.13 : 0.1, 0.55, 'triangle');
          if (mood === 'festive' && Math.random() < 0.3) this.pluck(tt, ROOT[mood] + deg + 12, 0.05, 0.4, 'sine');
        }
      }
      if (mood === 'festive') {
        this.drum(t, inBar % 2 === 0);
        this.shaker(t + spb * 0.5);
      }
      if (mood === 'tense') this.drum(t, true, 0.5);
      this.nextBeat += spb;
      this.beat++;
    }
  }

  private env(g: GainNode, t: number, a: number, peak: number, dec: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  private pluck(t: number, note: number, vol: number, dec: number, type: OscillatorType) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = midi(note);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(500, t + dec);
    const g = ctx.createGain();
    this.env(g, t, 0.004, vol, dec);
    o.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    o.start(t);
    o.stop(t + dec + 0.1);
  }

  private pad(t: number, root: number, minor: boolean, dur: number) {
    const ctx = this.ctx!;
    for (const iv of [0, minor ? 3 : 4, 7]) {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = midi(root + 12 + iv);
        o.detune.value = det;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.028, t + dur * 0.35);
        g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.15);
        o.connect(g);
        g.connect(this.musicBus);
        o.start(t);
        o.stop(t + dur * 1.2);
      }
    }
  }

  private drum(t: number, strong: boolean, vol = 1) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(strong ? 130 : 100, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    const g = ctx.createGain();
    this.env(g, t, 0.002, (strong ? 0.38 : 0.2) * vol, 0.2);
    o.connect(g);
    g.connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.3);
  }

  private shaker(t: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = ctx.createGain();
    this.env(g, t, 0.003, 0.07, 0.06);
    s.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    s.start(t, Math.random());
    s.stop(t + 0.1);
  }

  // ------------------------------------------------------------------ sfx
  private chirp(t: number) {
    const ctx = this.ctx!;
    const n = 2 + ((Math.random() * 3) | 0);
    const base = 2400 + Math.random() * 1800;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      const tt = t + i * 0.11;
      o.frequency.setValueAtTime(base, tt);
      o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.5), tt + 0.07);
      const g = ctx.createGain();
      this.env(g, tt, 0.01, 0.035, 0.07);
      const p = ctx.createStereoPanner();
      p.pan.value = Math.random() * 1.6 - 0.8;
      o.connect(g);
      g.connect(p);
      p.connect(this.ambBus);
      o.start(tt);
      o.stop(tt + 0.12);
    }
  }

  private crackle(t: number, vol: number) {
    if (vol <= 0.002) return;
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1500 + Math.random() * 3500;
    const g = ctx.createGain();
    this.env(g, t, 0.001, vol, 0.03 + Math.random() * 0.04);
    s.connect(f);
    f.connect(g);
    g.connect(this.ambBus);
    s.start(t, Math.random());
    s.stop(t + 0.12);
  }

  private tone(t: number, f0: number, f1: number, vol: number, dur: number, type: OscillatorType, out: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    this.env(g, t, 0.004, vol, dur);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(t: number, type: BiquadFilterType, freq: number, vol: number, dur: number, out: AudioNode) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    this.env(g, t, 0.003, vol, dur);
    s.connect(f);
    f.connect(g);
    g.connect(out);
    s.start(t, Math.random());
    s.stop(t + dur + 0.1);
  }

  private play(type: string, x: number, y: number, cx: number, cy: number, viewTiles: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + 0.01;
    const dist = Math.hypot(x - cx, y - cy);
    const loud = ['bell', 'howl', 'horn', 'fanfare', 'thunder', 'roar', 'ghost'].includes(type);
    const maxD = Math.max(9, viewTiles * 0.8) * (loud ? 3 : 1);
    let vol = Math.pow(Math.max(0, 1 - dist / maxD), 1.4);
    if (loud) vol = Math.max(0.35, vol);
    if (vol < 0.03) return;
    const last = this.rate[type] ?? 0;
    if (ctx.currentTime - last < (type === 'chat' ? 0.12 : 0.05)) return;
    this.rate[type] = ctx.currentTime;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.8, Math.min(0.8, (x - cx) / Math.max(6, viewTiles / 2)));
    pan.connect(this.sfxBus);
    const out = ctx.createGain();
    out.gain.value = vol;
    out.connect(pan);
    switch (type) {
      case 'clang':
        this.tone(t, 1250, 1240, 0.16, 0.35, 'sine', out);
        this.tone(t, 1880, 1870, 0.08, 0.22, 'sine', out);
        this.burst(t, 'highpass', 3000, 0.08, 0.03, out);
        break;
      case 'chop':
        this.tone(t, 170, 70, 0.4, 0.09, 'sine', out);
        this.burst(t, 'bandpass', 1000, 0.15, 0.05, out);
        break;
      case 'hoe':
        this.burst(t, 'lowpass', 500, 0.14, 0.08, out);
        break;
      case 'chat': {
        const f = 260 + Math.random() * 260;
        this.tone(t, f, f * (0.85 + Math.random() * 0.4), 0.05, 0.08, 'triangle', out);
        this.tone(t + 0.1, f * 1.2, f, 0.04, 0.07, 'triangle', out);
        break;
      }
      case 'coin':
        this.tone(t, 1568, 1568, 0.09, 0.1, 'sine', out);
        this.tone(t + 0.07, 2093, 2093, 0.09, 0.22, 'sine', out);
        break;
      case 'splash':
        this.burst(t, 'lowpass', 1800, 0.2, 0.3, out);
        break;
      case 'door':
        this.tone(t, 110, 60, 0.18, 0.12, 'sine', out);
        this.burst(t, 'lowpass', 400, 0.1, 0.08, out);
        break;
      case 'clash':
        this.burst(t, 'highpass', 2500, 0.18, 0.18, out);
        this.tone(t, 900, 880, 0.1, 0.3, 'square', out);
        break;
      case 'fire':
        this.burst(t, 'bandpass', 800, 0.35, 0.6, out);
        break;
      case 'bell':
        for (let i = 0; i < 5; i++) {
          this.tone(t + i * 0.55, 660, 658, 0.2, 1.4, 'sine', out);
          this.tone(t + i * 0.55, 1320, 1316, 0.08, 0.9, 'sine', out);
        }
        break;
      case 'howl': {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        const lf = ctx.createBiquadFilter();
        lf.type = 'lowpass';
        lf.frequency.value = 900;
        o.frequency.setValueAtTime(260, t);
        o.frequency.exponentialRampToValueAtTime(620, t + 0.9);
        o.frequency.setValueAtTime(620, t + 1.4);
        o.frequency.exponentialRampToValueAtTime(300, t + 2.8);
        const vib = ctx.createOscillator();
        vib.frequency.value = 6;
        const vg = ctx.createGain();
        vg.gain.value = 9;
        vib.connect(vg);
        vg.connect(o.frequency);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.5);
        g.gain.setValueAtTime(0.16, t + 1.9);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
        o.connect(lf);
        lf.connect(g);
        g.connect(out);
        o.start(t);
        vib.start(t);
        o.stop(t + 3.1);
        vib.stop(t + 3.1);
        break;
      }
      case 'horn':
        this.tone(t, 196, 196, 0.16, 0.45, 'sawtooth', out);
        this.tone(t + 0.5, 262, 262, 0.16, 0.7, 'sawtooth', out);
        break;
      case 'fanfare':
        [392, 392, 523, 659].forEach((f, i) => this.tone(t + i * 0.17, f, f, 0.12, 0.28, 'triangle', out));
        break;
      case 'roar': {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        const lf = ctx.createBiquadFilter();
        lf.type = 'lowpass';
        lf.frequency.value = 500;
        o.frequency.setValueAtTime(90, t);
        o.frequency.exponentialRampToValueAtTime(190, t + 0.5);
        o.frequency.exponentialRampToValueAtTime(55, t + 2);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.35, t + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
        o.connect(lf);
        lf.connect(g);
        g.connect(out);
        o.start(t);
        o.stop(t + 2.3);
        this.burst(t, 'bandpass', 700, 0.3, 1.8, out);
        break;
      }
      case 'spell':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(t + i * 0.06, f, f * 1.01, 0.05, 0.5, 'sine', out));
        break;
      case 'ghost': {
        this.tone(t, 520, 260, 0.1, 2.4, 'sine', out);
        this.tone(t + 0.1, 525, 255, 0.07, 2.4, 'triangle', out);
        break;
      }
      case 'pick':
        this.tone(t, 2200, 2100, 0.07, 0.12, 'square', out);
        this.burst(t, 'highpass', 4000, 0.07, 0.04, out);
        break;
      case 'arrow':
        this.burst(t, 'bandpass', 2500, 0.07, 0.12, out);
        this.tone(t + 0.3, 130, 90, 0.2, 0.08, 'sine', out);
        break;
      case 'thunder':
        this.burst(t + 0.25, 'lowpass', 180, 0.9, 2.6, out);
        this.burst(t + 0.9, 'lowpass', 120, 0.6, 2.2, out);
        break;
    }
  }
}
