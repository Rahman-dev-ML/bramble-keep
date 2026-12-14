// Punchy arcade sound made in code. Every hit is built from layers:
// a sharp click (contact), a mid "body", a low thump (weight) and a short tail.
// Music is a driving adventure groove that adds layers as a wave builds.

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (amt = 0.06) => 1 + (Math.random() - 0.5) * 2 * amt;

type O = { delay?: number; attack?: number; bus?: GainNode | null; lp?: number; lp1?: number; hp?: number; q?: number; det?: number };

export class Audio {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  sfxBus: GainNode | null = null;
  musicBus: GainNode | null = null;
  private duckG: GainNode | null = null;
  private verbIn: GainNode | null = null;
  sfxVol = 0.7;
  musicVol = 0.45;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<string, number>();
  private musicOn = false;
  private step = 0;
  private nextNote = 0;
  /** 0 calm between waves, 0.5 wave running, 1 boss on the field */
  intensity = 0;
  /** 0..1 how far into the current wave we are: adds layers */
  build = 0;
  /** an enemy is close to the keep */
  danger = false;

  unlock() {
    if (!this.ctx) {
      const AC = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext | undefined;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = 0.9;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
      this.master.connect(comp).connect(c.destination);
      const verb = c.createConvolver();
      const len = Math.floor(c.sampleRate * 1.2);
      const ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
      }
      verb.buffer = ir;
      this.verbIn = c.createGain();
      this.verbIn.gain.value = 0.16;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
      this.verbIn.connect(lp).connect(verb).connect(this.master);
      this.sfxBus = c.createGain();
      this.musicBus = c.createGain();
      this.duckG = c.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus.connect(this.duckG).connect(this.master);
      const s1 = c.createGain(); s1.gain.value = 0.55; this.sfxBus.connect(s1).connect(this.verbIn);
      const s2 = c.createGain(); s2.gain.value = 0.5; this.musicBus.connect(s2).connect(this.verbIn);
      this.setVolumes(this.sfxVol, this.musicVol);
      const nlen = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, nlen, c.sampleRate);
      const nd = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  /** App went to the background: stop all sound. */
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }

  /** App came back: start sound again if the player had already tapped once. */
  resumeIfUnlocked() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }

  setVolumes(sfx: number, music: number) {
    this.sfxVol = sfx; this.musicVol = music;
    if (this.sfxBus) this.sfxBus.gain.value = sfx;
    if (this.musicBus) this.musicBus.gain.value = music * 0.5;
  }

  private ok(key: string, gap: number) {
    if (!this.ctx || this.ctx.state !== 'running') return false;
    const t = this.ctx.currentTime;
    if ((this.last.get(key) ?? -9) + gap > t) return false;
    this.last.set(key, t);
    return true;
  }

  /** Briefly lower the music so a big hit cuts through. */
  private duck(depth: number, time: number) {
    if (!this.ctx || !this.duckG) return;
    const t = this.ctx.currentTime, g = this.duckG.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(1 - depth, t + 0.02);
    g.linearRampToValueAtTime(1, t + time);
  }

  // ------------------------------------------------ building blocks
  private osc(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, o: O = {}) {
    const c = this.ctx!;
    const t = c.currentTime + (o.delay || 0) + 0.004;
    const s = c.createOscillator();
    s.type = type;
    if (o.det) s.detune.value = o.det;
    s.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    const a = o.attack ?? 0.002;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    let node: AudioNode = s;
    if (o.lp) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q ?? 0.8;
      f.frequency.setValueAtTime(o.lp, t);
      if (o.lp1) f.frequency.exponentialRampToValueAtTime(o.lp1, t + dur);
      node = node.connect(f);
    }
    if (o.hp) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = o.hp; node = node.connect(f); }
    node.connect(g).connect(o.bus ?? this.sfxBus!);
    s.start(t); s.stop(t + a + dur + 0.05);
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, f0: number, f1 = f0, o: O = {}) {
    const c = this.ctx!;
    if (!this.noiseBuf) return;
    const t = c.currentTime + (o.delay || 0) + 0.004;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = c.createBiquadFilter();
    f.type = type; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    const a = o.attack ?? 0.001;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    s.connect(f).connect(g).connect(o.bus ?? this.sfxBus!);
    s.start(t, Math.random() * 0.5); s.stop(t + a + dur + 0.1);
  }

  /** contact + body + weight + tail: the shape of every satisfying impact */
  private impact(size: number, pitch = 1, delay = 0) {
    this.noise(0.018, 0.35 * size, 'highpass', 3000, 3000, { delay });                         // contact click
    this.noise(0.09 + size * 0.12, 0.3 * size, 'bandpass', 1300 * pitch, 400 * pitch, { delay, q: 1.2 }); // body
    this.osc('sine', 140 * pitch, 42, 0.12 + size * 0.25, 0.55 * size, { delay });            // weight
    if (size > 0.6) this.noise(0.4 + size * 0.5, 0.12 * size, 'lowpass', 900, 120, { delay: delay + 0.03 }); // tail rumble
  }

  private ding(freq: number, dur: number, vol: number, delay = 0, bus: GainNode | null = null) {
    this.osc('triangle', freq, freq, dur, vol, { delay, bus });
    this.osc('sine', freq * 2, freq * 2, dur * 0.6, vol * 0.4, { delay, bus });
    this.osc('sine', freq * 3.01, freq * 3.01, dur * 0.3, vol * 0.2, { delay, bus });
  }

  private brass(freq: number, dur: number, vol: number, delay = 0, bus: GainNode | null = null) {
    this.osc('sawtooth', freq, freq, dur, vol, { delay, bus, attack: 0.03, lp: 600, lp1: 2200, q: 2 });
    this.osc('sawtooth', freq, freq, dur, vol * 0.7, { delay, bus, attack: 0.03, lp: 700, lp1: 1800, det: 9 });
  }

  private drum(freq: number, vol: number, delay = 0, bus: GainNode | null = null) {
    this.osc('sine', freq * 1.8, freq * 0.55, 0.32, vol, { delay, bus });
    this.noise(0.08, vol * 0.4, 'bandpass', 600, 200, { delay, bus, q: 1 });
  }

  // ------------------------------------------------ sound effects
  play(name: string, n = 0) {
    if (!this.ctx || !this.sfxBus || this.sfxVol <= 0.001) return;
    const r = rnd;
    switch (name) {
      case 'pulse': // arrow release: twang + whip
        if (!this.ok(name, 0.045)) return;
        this.osc('triangle', 620 * r(), 240, 0.08, 0.16);
        this.noise(0.07, 0.18, 'bandpass', 4200 * r(), 1400, { q: 2.5 });
        break;
      case 'hit': // arrow and bolt landing on an enemy
        if (!this.ok(name, 0.035)) return;
        { const p = r(0.15) * (n ? 0.8 : 1);
          this.noise(0.014, 0.22, 'highpass', 2600);
          this.noise(0.05, 0.2, 'bandpass', 1500 * p, 700 * p, { q: 1.5 });
          this.osc('sine', 260 * p, 110, 0.06, 0.24); }
        break;
      case 'cryo': // ice shard: crack + shimmer
        if (!this.ok(name, 0.07)) return;
        this.noise(0.05, 0.2, 'highpass', 5000, 7000);
        this.ding(1760 * r(0.05), 0.28, 0.07);
        this.ding(2637 * r(0.05), 0.2, 0.04, 0.025);
        break;
      case 'arc': // zap
        if (!this.ok(name, 0.06)) return;
        this.osc('sawtooth', 1400 * r(), 220, 0.13, 0.12, { lp: 5000 });
        this.osc('square', 90, 60, 0.12, 0.08, { lp: 1200 });
        this.noise(0.15, 0.22, 'highpass', 3000, 6000, { q: 0.7 });
        break;
      case 'mortar': // cannon: big boomf
        if (!this.ok(name, 0.07)) return;
        this.noise(0.02, 0.4, 'highpass', 1800);
        this.osc('sine', 170 * r(), 38, 0.3, 0.7);
        this.noise(0.22, 0.35, 'lowpass', 2200, 250);
        this.duck(0.25, 0.25);
        break;
      case 'rail': // ballista: heavy thunk + whoosh
        if (!this.ok(name, 0.07)) return;
        this.osc('square', 180 * r(), 55, 0.1, 0.2, { lp: 1200 });
        this.osc('sine', 120, 45, 0.18, 0.45);
        this.noise(0.25, 0.25, 'bandpass', 2600, 500, { q: 1.6, delay: 0.015 });
        break;
      case 'boom': // explosion
        if (!this.ok(name, 0.05)) return;
        this.impact(1.0, r(0.1));
        this.duck(0.35, 0.4);
        break;
      case 'kill': { // pop! pitch climbs with the combo
        if (!this.ok(name, 0.03)) return;
        const step = Math.min(n, 14);
        const f = 520 * Math.pow(2, step / 12) * r(0.04);
        this.noise(0.02, 0.25, 'highpass', 3500);
        this.osc('square', f, f * 2.2, 0.07, 0.09, { lp: 4000 });
        this.osc('sine', f * 0.5, f * 1.1, 0.08, 0.22);
        this.ding(f * 3, 0.12, 0.05, 0.05);
        break;
      }
      case 'bigkill':
        if (!this.ok(name, 0.05)) return;
        this.impact(0.8, 1.3);
        { const f = 330 * Math.pow(2, Math.min(n, 14) / 12); this.osc('square', f, f * 2.5, 0.12, 0.1, { lp: 3000 }); this.ding(f * 4, 0.2, 0.05, 0.08); }
        break;
      case 'boss_kill':
        if (!this.ok(name, 0.5)) return;
        this.impact(1.6, 0.8);
        this.impact(1.2, 0.6, 0.18);
        this.duck(0.8, 1.6);
        [523, 659, 784, 1047].forEach((f, i) => this.brass(f, 0.5, 0.06, 0.35 + i * 0.09));
        this.brass(1047, 1.2, 0.07, 0.75); this.brass(1319, 1.2, 0.05, 0.75);
        this.noise(1.4, 0.12, 'highpass', 6000, 9000, { delay: 0.75, attack: 0.02 });
        break;
      case 'combo': { // n = combo count at a milestone: ka-ching and a rising chord
        if (!this.ok(name, 0.15)) return;
        const up = Math.min(4, Math.floor(n / 5) - 1);
        const base = 784 * Math.pow(2, (up * 2) / 12);
        this.noise(0.05, 0.25, 'highpass', 5000);
        [1, 1.26, 1.5, 2].forEach((m, i) => this.ding(base * m, 0.35, 0.07, i * 0.045));
        this.osc('square', base / 2, base / 2, 0.25, 0.05, { lp: 2500, delay: 0.18 });
        break;
      }
      case 'coin':
        if (!this.ok(name, 0.06)) return;
        this.ding(1976 * r(0.02), 0.1, 0.06); this.ding(2637 * r(0.02), 0.18, 0.06, 0.06);
        break;
      case 'close': // phew: killed right at the gate
        if (!this.ok(name, 0.4)) return;
        this.noise(0.3, 0.15, 'bandpass', 600, 3200, { q: 2, attack: 0.08 });
        this.ding(1319, 0.25, 0.06, 0.12); this.ding(1760, 0.3, 0.06, 0.2);
        break;
      case 'heart': // danger heartbeat
        if (!this.ok(name, 0.5)) return;
        this.osc('sine', 70, 45, 0.16, 0.45);
        this.osc('sine', 62, 40, 0.18, 0.35, { delay: 0.2 });
        break;
      case 'leak': // the keep is hit: alarm + crunch
        if (!this.ok(name, 0.2)) return;
        this.impact(0.9, 0.7);
        this.osc('square', 880, 880, 0.12, 0.08, { lp: 2200, delay: 0.02 });
        this.osc('square', 622, 622, 0.18, 0.08, { lp: 2200, delay: 0.15 });
        this.duck(0.5, 0.5);
        break;
      case 'build': // hammer, hammer, ding
        if (!this.ok(name, 0.08)) return;
        this.impact(0.45, 1.4);
        this.impact(0.55, 1.2, 0.1);
        this.ding(1568, 0.35, 0.08, 0.2); this.ding(2093, 0.4, 0.06, 0.26);
        break;
      case 'upgrade': // power-up riser then a bright shing
        if (!this.ok(name, 0.1)) return;
        this.osc('sawtooth', 220, 1760, 0.32, 0.07, { lp: 800, lp1: 6000, attack: 0.05 });
        this.noise(0.3, 0.1, 'bandpass', 800, 6000, { q: 2, attack: 0.1 });
        [1047, 1319, 1568, 2093].forEach((f) => this.ding(f, 0.6, 0.06, 0.32));
        this.noise(0.5, 0.12, 'highpass', 7000, 9000, { delay: 0.32 });
        this.osc('sine', 130, 50, 0.2, 0.4, { delay: 0.32 });
        break;
      case 'sell':
        if (!this.ok(name, 0.1)) return;
        for (let i = 0; i < 6; i++) this.ding((i % 2 ? 2637 : 1976) * r(0.03), 0.14, 0.05, i * 0.045);
        break;
      case 'error':
        if (!this.ok(name, 0.15)) return;
        this.osc('square', 180, 150, 0.09, 0.08, { lp: 1400 });
        this.osc('square', 140, 120, 0.12, 0.08, { lp: 1400, delay: 0.09 });
        break;
      case 'click':
        if (!this.ok(name, 0.03)) return;
        this.noise(0.012, 0.18, 'highpass', 3000);
        this.osc('sine', 900 * r(0.03), 500, 0.04, 0.12);
        break;
      case 'wave': // drums and a war horn
        if (!this.ok(name, 0.4)) return;
        this.drum(110, 0.6); this.drum(110, 0.5, 0.16); this.drum(90, 0.7, 0.32);
        this.brass(220, 0.5, 0.09, 0.32); this.brass(330, 0.7, 0.07, 0.5);
        break;
      case 'boss':
        if (!this.ok(name, 0.4)) return;
        for (let i = 0; i < 6; i++) this.drum(i < 4 ? 100 : 70, 0.4 + i * 0.07, i * 0.12);
        this.brass(110, 1.4, 0.12, 0.7); this.brass(131, 1.4, 0.08, 0.7); this.brass(165, 1.4, 0.06, 0.7);
        this.noise(2, 0.12, 'bandpass', 300, 1200, { delay: 0.7, q: 3, attack: 0.05 });
        this.duck(0.7, 2.2);
        break;
      case 'clear': // victory jingle
        if (!this.ok(name, 0.4)) return;
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.osc('square', f, f, 0.12, 0.06, { lp: 3200, delay: i * 0.08 }));
        this.ding(2093, 0.7, 0.06, 0.5);
        this.noise(0.8, 0.08, 'highpass', 7000, 9000, { delay: 0.5 });
        this.duck(0.5, 1);
        break;
      case 'new':
        if (!this.ok(name, 0.3)) return;
        this.osc('square', 988, 988, 0.1, 0.06, { lp: 3000 }); this.osc('square', 1319, 1319, 0.18, 0.06, { lp: 3000, delay: 0.1 });
        break;
      case 'strike_call': // meteor: falling whistle
        if (!this.ok(name, 0.3)) return;
        this.osc('sine', 2400, 350, 0.75, 0.09, { attack: 0.05 });
        this.noise(0.8, 0.2, 'bandpass', 5000, 400, { q: 3, attack: 0.2 });
        break;
      case 'emp': // thunder
        if (!this.ok(name, 0.3)) return;
        this.noise(0.05, 0.6, 'highpass', 2000);
        this.noise(0.12, 0.4, 'bandpass', 2500, 800, { delay: 0.03 });
        this.noise(1.8, 0.45, 'lowpass', 2000, 90, { attack: 0.03, delay: 0.05 });
        this.osc('sine', 80, 30, 1.2, 0.6);
        this.duck(0.75, 1.6);
        break;
      case 'shield': // glass shatter
        if (!this.ok(name, 0.1)) return;
        this.noise(0.15, 0.3, 'highpass', 4000, 8000);
        for (let i = 0; i < 4; i++) this.ding(2400 + Math.random() * 2400, 0.15, 0.04, i * 0.025);
        break;
      case 'win':
        this.duck(1, 3);
        [0, 0.15, 0.3].forEach((d) => this.drum(110, 0.6, d));
        [[523, 659, 784], [587, 740, 880], [659, 831, 988]].forEach((ch, i) => ch.forEach((f) => this.brass(f, i === 2 ? 1.6 : 0.4, 0.05, 0.45 + i * 0.35)));
        this.noise(1.8, 0.12, 'highpass', 6000, 9000, { delay: 1.15 });
        this.drum(80, 0.8, 1.15);
        break;
      case 'lose':
        this.duck(1, 3);
        [392, 370, 349, 294].forEach((f, i) => this.brass(f, i === 3 ? 1.4 : 0.42, 0.08, i * 0.42));
        this.drum(60, 0.7, 1.3);
        break;
    }
  }

  // ------------------------------------------------ music
  startMusic() { this.musicOn = true; if (this.ctx) { this.nextNote = this.ctx.currentTime + 0.1; this.step = 0; } }
  stopMusic() { this.musicOn = false; }

  tick(_dt: number) {
    if (!this.ctx || !this.musicOn || this.ctx.state !== 'running' || this.musicVol <= 0.001) return;
    const boss = this.intensity >= 0.9;
    const calm = this.intensity < 0.3;
    const bpm = boss ? 132 : calm ? 104 : 118 + this.build * 8;
    const s16 = 60 / bpm / 4;
    while (this.nextNote < this.ctx.currentTime + 0.25) {
      if (this.nextNote < this.ctx.currentTime - 0.5) this.nextNote = this.ctx.currentTime + 0.05;
      this.scheduleStep(this.step, this.nextNote - this.ctx.currentTime, s16, calm, boss);
      this.nextNote += s16;
      this.step++;
    }
  }

  private scheduleStep(step: number, d: number, s16: number, calm: boolean, boss: boolean) {
    const bus = this.musicBus!;
    const s = step % 16;           // position in the bar
    const bar = Math.floor(step / 16) % 4;
    const b = this.build;
    // Am F C G (heroic), boss: Am Am F E (darker)
    const roots = boss ? [45, 45, 41, 40] : [45, 41, 48, 43];
    const chords = boss
      ? [[57, 60, 64], [57, 60, 64], [53, 57, 60], [52, 56, 59]]
      : [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]];
    const root = roots[bar], ch = chords[bar];

    // --- drums
    const kick = (v: number) => { this.osc('sine', 150, 42, 0.18, v, { delay: d, bus }); this.noise(0.01, v * 0.3, 'highpass', 2500, 2500, { delay: d, bus }); };
    const snare = (v: number) => { this.noise(0.12, v, 'bandpass', 1900, 1200, { delay: d, bus, q: 0.8 }); this.osc('triangle', 210, 160, 0.07, v * 0.6, { delay: d, bus }); };
    const hat = (v: number, open = false) => this.noise(open ? 0.12 : 0.025, v, 'highpass', 8000, 8000, { delay: d, bus });
    if (calm) {
      if (s === 0 || s === 10) kick(0.32);
      if (s === 8) snare(0.1);
      if (s % 4 === 2) hat(0.035);
    } else {
      if (s % 4 === 0) kick(boss ? 0.5 : 0.42);
      if (boss && (s === 14 || s === 7)) kick(0.3);
      if (s === 4 || s === 12) snare(boss ? 0.26 : 0.2);
      if (b > 0.35 || boss ? true : s % 2 === 0) hat(s % 4 === 2 ? 0.06 : 0.03, s % 8 === 6 && b > 0.6);
      if (bar === 3 && s >= 12 && (b > 0.5 || boss)) snare(0.08 + (s - 12) * 0.04); // fill into the next phrase
      if (boss && s % 8 === 3) this.drum(80 + (s % 16 === 3 ? 0 : -15), 0.18, d, bus);
    }

    // --- bass
    if (calm) {
      if (s === 0 || s === 8) this.osc('triangle', mtof(root - 12), mtof(root - 12), s16 * 7, 0.22, { delay: d, bus, lp: 500 });
    } else {
      const pat = boss ? [0, 0, 12, 0, 0, 12, 0, 7] : [0, -1, 12, -1, 0, 7, -1, 12];
      const st = pat[(s >> 1) % 8];
      if (s % 2 === 0 && st >= 0) this.osc('sawtooth', mtof(root - 12 + st), mtof(root - 12 + st), s16 * 1.6, 0.14, { delay: d, bus, lp: 700, lp1: 220, q: 3 });
    }

    // --- chords: soft pad when calm, offbeat stabs in battle
    if (calm) {
      if (s === 0) for (const n of ch) this.osc('triangle', mtof(n), mtof(n), s16 * 15, 0.03, { delay: d, bus, attack: 0.3, lp: 1500 });
    } else if (s % 4 === 2) {
      const open = 900 + b * 2600 + (boss ? 1200 : 0);
      for (const n of ch) this.osc('sawtooth', mtof(n), mtof(n), s16 * 1.4, 0.028, { delay: d, bus, lp: open, lp1: 400, q: 2 });
    }

    // --- arpeggio: comes in as the wave builds
    if (!calm && (b > 0.55 || boss) && s % 2 === 1) {
      const n = ch[(s >> 1) % 3] + 12 + ((s >> 3) % 2) * 12;
      this.osc('square', mtof(n), mtof(n), s16 * 0.9, 0.022, { delay: d, bus, lp: 3200 });
    }

    // --- lead melody (8-bar call and answer)
    const MEL = boss ? [
      69, -1, 72, -1, 71, -1, 69, -1, 68, -1, -1, 64, -1, -1, -1, -1,
      69, -1, 72, -1, 76, -1, 74, -1, 72, -1, 71, -1, 69, -1, -1, -1,
    ] : [
      76, -1, -1, 74, 72, -1, 69, -1, 72, -1, 74, -1, 76, -1, -1, -1,
      77, -1, 76, -1, 74, -1, 72, -1, 74, -1, -1, -1, -1, -1, -1, -1,
      72, -1, -1, 74, 76, -1, 79, -1, 76, -1, 74, -1, 72, -1, -1, -1,
      74, -1, 72, -1, 71, -1, 67, -1, 71, -1, -1, -1, -1, -1, -1, -1,
    ];
    const phrase = Math.floor(step / 64);
    const playLead = calm ? phrase % 2 === 1 : !boss ? phrase % 2 === 0 || b > 0.5 : true;
    if (playLead && s % 2 === 0) {
      const idx = (step >> 1) % MEL.length;
      const m = MEL[idx];
      if (m > 0) {
        const f = mtof(m);
        if (calm) this.osc('triangle', f, f, s16 * 3.5, 0.05, { delay: d, bus, lp: 2600 });
        else { this.osc('square', f, f, s16 * 3, 0.035, { delay: d, bus, lp: 2800, attack: 0.01 }); this.osc('triangle', f * 2, f * 2, s16 * 2, 0.02, { delay: d, bus }); }
      }
    }

    // --- danger: a tense high pulse when something reaches the keep
    if (this.danger && !calm && s % 2 === 0) this.osc('square', mtof(81), mtof(81), s16 * 0.6, 0.018, { delay: d, bus, lp: 2500 });
  }
}
