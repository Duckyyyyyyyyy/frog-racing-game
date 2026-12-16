// Âm thanh tổng hợp bằng WebAudio, không cần tệp âm thanh.
export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.listener = null; // tay đua của người chơi, để giảm âm theo khoảng cách
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.22;
    this.musicGain.connect(this.master);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.startAmbience();
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05);
  }
  tone(type, f0, f1, dur, vol, out, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    const gn = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn);
    gn.connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  noiseHit(freq, q, dur, vol, out, type = 'bandpass', f1, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    f.Q.value = q;
    const gn = c.createGain();
    gn.gain.setValueAtTime(vol, t);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(gn);
    gn.connect(out);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }
  play(name, src) {
    if (!this.ctx || this.muted) return;
    let vol = 1;
    const L = this.listener;
    if (src && L && src !== L) {
      const d = Math.hypot(src.x - L.x, src.z - L.z);
      vol = Math.max(0, 1 - d / 60) * 0.7;
      if (vol < 0.03) return;
    }
    const o = this.ctx.createGain();
    o.gain.value = vol;
    o.connect(this.sfx);
    const T = (...a) => this.tone(...a.slice(0, 5), o, a[5] || 0);
    const N = (...a) => this.noiseHit(a[0], a[1], a[2], a[3], o, a[4], a[5], a[6] || 0);
    switch (name) {
      case 'jump': T('sine', 260, 520, 0.16, 0.35); break;
      case 'jumpBig': T('sine', 200, 700, 0.3, 0.4); T('triangle', 400, 900, 0.2, 0.12); break;
      case 'jump2': T('sine', 500, 1100, 0.2, 0.3); T('sine', 750, 1500, 0.15, 0.15, 0.05); break;
      case 'charge': T('triangle', 180, 340, 0.45, 0.08); break;
      case 'land': N(300, 0.8, 0.18, 0.5, 'lowpass'); T('sine', 120, 60, 0.15, 0.3); break;
      case 'pad': T('sine', 160, 420, 0.22, 0.45); T('sine', 420, 180, 0.25, 0.15, 0.08); N(1500, 2, 0.12, 0.15); break;
      case 'splash': N(1200, 0.6, 0.6, 0.8, 'lowpass', 300); N(3000, 1, 0.3, 0.3); break;
      case 'tongueWind': T('sine', 300, 180, 0.15, 0.12); break;
      case 'tongue': N(2500, 1.5, 0.18, 0.5, 'bandpass', 600); T('sine', 900, 300, 0.15, 0.2); break;
      case 'slap': N(1800, 0.7, 0.15, 0.9, 'bandpass'); T('sine', 180, 80, 0.2, 0.5); break;
      case 'knock': T('sine', 140, 50, 0.35, 0.6); N(400, 0.6, 0.3, 0.4, 'lowpass'); T('square', 330, 160, 0.25, 0.05, 0.05); break;
      case 'bite': N(3500, 2, 0.12, 0.6); N(2200, 2, 0.12, 0.6, 'bandpass', null, 0.08); T('square', 600, 300, 0.1, 0.1); break;
      case 'boost': T('sawtooth', 200, 900, 0.5, 0.12); N(800, 0.5, 0.5, 0.25, 'bandpass', 3000); break;
      case 'perfect': [660, 880, 1320].forEach((f, k) => T('triangle', f, f, 0.22, 0.2, k * 0.06)); break;
      case 'box': T('triangle', 880, 1760, 0.12, 0.25); break;
      case 'itemGet': T('triangle', 1046, 1046, 0.12, 0.25); T('triangle', 1568, 1568, 0.2, 0.25, 0.08); break;
      case 'tick': T('square', 1200, 1200, 0.03, 0.05); break;
      case 'gulp': T('sine', 500, 140, 0.18, 0.45); T('sine', 300, 120, 0.12, 0.3, 0.1); break;
      case 'slip': T('sine', 600, 150, 0.7, 0.25); N(900, 1, 0.5, 0.2); break;
      case 'thunk': T('sine', 220, 90, 0.18, 0.6); N(900, 3, 0.1, 0.4); break;
      case 'shield': [523, 659, 784].forEach((f, k) => T('sine', f, f * 1.01, 0.3, 0.15, k * 0.05)); break;
      case 'shieldBreak': N(4000, 1, 0.4, 0.5, 'highpass'); T('triangle', 900, 300, 0.3, 0.2); break;
      case 'shoot': T('square', 500, 200, 0.12, 0.12); N(1500, 1, 0.1, 0.3); break;
      case 'bubble': T('sine', 300, 600, 0.25, 0.25); T('sine', 500, 900, 0.2, 0.15, 0.1); break;
      case 'pop': N(2500, 2, 0.08, 0.5); T('sine', 900, 400, 0.08, 0.2); break;
      case 'magic': [784, 988, 1175, 1568].forEach((f, k) => T('sine', f, f, 0.2, 0.15, k * 0.05)); break;
      case 'driftStart': N(1200, 0.8, 0.25, 0.25, 'bandpass', 500); break;
      case 'count': T('square', 440, 440, 0.18, 0.2); break;
      case 'go': T('square', 880, 880, 0.45, 0.25); T('square', 1320, 1320, 0.45, 0.12); break;
      case 'lap': [784, 988, 1175].forEach((f, k) => T('triangle', f, f, 0.25, 0.22, k * 0.09)); break;
      case 'finish': [523, 659, 784, 1046, 784, 1046].forEach((f, k) => T('triangle', f, f, 0.3, 0.22, k * 0.12)); break;
      case 'warn': T('square', 980, 980, 0.07, 0.08); T('square', 980, 980, 0.07, 0.08, 0.12); break;
      case 'croak': T('sawtooth', 110, 90, 0.18, 0.12); T('sawtooth', 115, 95, 0.18, 0.1, 0.22); break;
    }
  }
  // tiếng đầm lầy buổi sớm: dế, ếch kêu xa
  startAmbience() {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 5200;
    f.Q.value = 8;
    const g = c.createGain();
    g.gain.value = 0.02;
    const lfo = c.createOscillator();
    lfo.frequency.value = 14;
    const lg = c.createGain();
    lg.gain.value = 0.015;
    lfo.connect(lg);
    lg.connect(g.gain);
    s.connect(f);
    f.connect(g);
    g.connect(this.master);
    s.start();
    lfo.start();
    const croak = () => {
      if (!this.muted && this.ctx.state === 'running') {
        const o = c.createGain();
        o.gain.value = 0.25;
        o.connect(this.sfx);
        const base = 90 + Math.random() * 60;
        for (let k = 0; k < 2 + Math.floor(Math.random() * 3); k++) this.tone('sawtooth', base, base * 0.85, 0.12, 0.05, o, k * 0.2);
      }
      setTimeout(croak, 2500 + Math.random() * 5000);
    };
    setTimeout(croak, 3000);
  }
  // nhạc nền ngũ cung, lặp lại
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    const c = this.ctx;
    const scale = [0, 2, 5, 7, 9, 12, 14, 17];
    const root = 220;
    const bpm = 112;
    const beat = 60 / bpm / 2;
    let next = c.currentTime + 0.1;
    let step = 0;
    const melody = [0, 2, 3, 2, 4, 3, 2, 1, 0, 2, 4, 5, 4, 3, 2, -1, 5, 4, 3, 2, 3, 4, 6, 4, 3, 2, 1, 2, 0, -1, 0, -1];
    const bass = [0, -1, 3, -1, 2, -1, 3, -1];
    const pluck = (f, t, vol, dur) => {
      const o = c.createOscillator();
      const o2 = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o2.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      o2.frequency.setValueAtTime(f * 2, t);
      // luyến nhẹ kiểu đàn bầu
      o.frequency.linearRampToValueAtTime(f * 1.012, t + dur * 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      o2.connect(g);
      g.connect(this.musicGain);
      o.start(t); o2.start(t);
      o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    };
    const tick = () => {
      if (!this.musicOn) return;
      while (next < c.currentTime + 0.3) {
        const m = melody[step % melody.length];
        if (m >= 0) pluck(root * Math.pow(2, scale[m] / 12), next, 0.18, beat * 1.8);
        if (step % 4 === 0) {
          const b = bass[(step / 4) % bass.length];
          if (b >= 0) pluck((root / 2) * Math.pow(2, scale[b] / 12), next, 0.22, beat * 3.5);
        }
        if (step % 2 === 1) this.noiseHit(6000, 1, 0.04, 0.05, this.musicGain, 'highpass', null, next - c.currentTime);
        if (step % 8 === 0) this.tone('sine', 120, 50, 0.15, 0.25, this.musicGain, next - c.currentTime);
        next += beat;
        step++;
      }
      setTimeout(tick, 100);
    };
    tick();
  }
  stopMusic() { this.musicOn = false; }
}
