import * as THREE from 'three';
import { CFG, FROGS, RIDERS, DIFFICULTY } from './config.js';
import { Track, ROAD_HALF } from './track.js';
import { buildWorld } from './world.js';
import { MAPS } from './maps.js';
import { Racer } from './racer.js';
import { Combat } from './combat.js';
import { Insects } from './insects.js';
import { AIBrain } from './ai.js';
import { Audio } from './audio.js';
import { FX } from './fx.js';
import { HUD, fmtTime } from './hud.js';
import { makeStork, makeFrog, makeRider } from './models.js';
import { Touch } from './touch.js';
import { Net, cleanCode, unpack } from './net.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const LEVEL_NAME = { low: 'Thấp', medium: 'Vừa', high: 'Cao' };

class Game {
  constructor() {
    this.canvas = document.getElementById('c');
    this.audio = new Audio();
    let savedMap = 0;
    try { savedMap = MAPS.findIndex((m) => m.id === localStorage.getItem('dua-ech-map')); } catch (e) {}
    this.mapIdx = Math.max(0, savedMap);
    this.track = new Track(MAPS[this.mapIdx]);
    this.cpS = this.track.checkpoints.map((f) => f * this.track.length);
    this.keys = {};
    this.edges = {};
    this.aimOff = 0;
    let saved = null;
    try { saved = localStorage.getItem('dua-ech-quality'); } catch (e) {}
    this.cfg = { frog: 0, diff: 'thuong', quality: ['auto', 'low', 'medium', 'high'].includes(saved) ? saved : 'auto' };
    this.level = this.cfg.quality === 'auto' ? this.guessQuality() : this.cfg.quality;
    this.auto = { slow: 0, fast: 0, noUp: false, upTried: false, t: 0, frames: 0, hitch: false };
    this.fpsShow = { on: false, t: 0, frames: 0, value: 0 };
    this.phase = 'menu';
    this.racing = false;
    this.time = 0;
    this.raceTime = 0;
    this.shakeAmt = 0;
    this.stats = { hits: {} };
    this.net = null; // chơi cùng bạn bè
    this.mpPhase = null; // lobby | loading | race
    this.mpRoster = null;
    this.pixelRatio = 1;
    this.initRenderer();
    this.buildScene();
    this.newRace();
    this.bindInput();
    this.bindUI();
    this.last = performance.now();
    this.acc = 0;
    this.frameTimes = [];
    this.warmup();
    requestAnimationFrame((t) => this.frame(t));
    document.getElementById('loading').classList.add('hide');
  }

  // Biên dịch sẵn mọi shader khi còn màn hình chờ, tránh giật lúc vật thể đầu tiên xuất hiện
  warmup() {
    const hidden = [];
    this.root.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    try { this.renderer.compile(this.root, this.camera); } catch (e) {}
    for (const o of hidden) o.visible = false;
  }

  guessQuality() {
    const mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    if (mobile) return 'low';
    let gpu = '';
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    } catch (e) {}
    if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low';
    if ((navigator.hardwareConcurrency || 8) <= 4) return 'low';
    // máy bàn: bắt đầu ở mức Vừa, tự nâng lên Cao nếu khung hình dư
    return 'medium';
  }

  // Đổi mức đồ họa ngay trong game
  applyLevel(level, quiet) {
    const changedShadow = (level === 'low') !== (this.level === 'low') || (level === 'high') !== (this.level === 'high');
    this.level = level;
    this.world.setQuality(level);
    const r = this.renderer;
    r.shadowMap.enabled = level !== 'low';
    r.shadowMap.type = level === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (changedShadow) this.root.traverse((o) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true)); });
    const dpr = window.devicePixelRatio || 1;
    this.maxPR = level === 'low' ? Math.min(dpr, 1) : level === 'medium' ? Math.min(dpr, 1.25) : Math.min(dpr, 1.6);
    this.minPR = level === 'low' ? 0.6 : level === 'medium' ? 0.7 : 0.85;
    this.pixelRatio = this.maxPR;
    this.resize();
    if (changedShadow) this.warmup();
    this.frameTimes = [];
    this.updateQualUI();
    if (!quiet && this.hud && this.phase !== 'menu') this.hud.flash('Đồ họa: ' + LEVEL_NAME[level]);
  }

  updateQualUI() {
    document.querySelectorAll('#qual button').forEach((x) => x.classList.toggle('sel', x.dataset.v === this.cfg.quality));
    const a = document.querySelector('#qual button[data-v=auto]');
    if (a) a.textContent = this.cfg.quality === 'auto' && innerWidth > 520 ? 'Tự động · ' + LEVEL_NAME[this.level] : 'Tự động';
  }

  // Tự hạ mức khi khung hình thấp, nâng một lần nếu dư sức
  autoTick(dt) {
    const A = this.auto;
    if (this.phase === 'paused' || document.hidden) { A.t = 0; A.frames = 0; return; }
    if (dt > 0.25) A.hitch = true;
    A.t += dt; A.frames++;
    if (A.t < 2) return;
    const fps = A.frames / A.t;
    const hitch = A.hitch;
    A.t = 0; A.frames = 0; A.hitch = false;
    if (this.cfg.quality !== 'auto' || hitch) return;
    A.slow = fps < 42 ? A.slow + 1 : 0;
    A.fast = fps >= 57 ? A.fast + 1 : 0;
    const order = ['low', 'medium', 'high'];
    const k = order.indexOf(this.level);
    if (k > 0 && ((A.slow >= 2 && this.pixelRatio <= this.minPR + 0.05) || A.slow >= 4)) {
      A.slow = 0; A.fast = 0; A.noUp = true;
      this.applyLevel(order[k - 1]);
    } else if (!A.noUp && !A.upTried && this.level === 'medium' && A.fast >= 3) {
      A.upTried = true; A.fast = 0;
      this.applyLevel('high');
    }
  }

  fpsTick(dt) {
    const F = this.fpsShow;
    F.t += dt; F.frames++;
    if (F.t < 0.5) return;
    F.value = Math.round(F.frames / F.t);
    F.t = 0; F.frames = 0;
    if (!F.on) return;
    const el = document.getElementById('fps');
    el.textContent = `${F.value} FPS · ${LEVEL_NAME[this.level]}${this.cfg.quality === 'auto' ? ' (tự động)' : ''} · độ nét ${Math.round(this.pixelRatio * 100)}%`;
    el.className = 'show ' + (F.value >= 50 ? 'ok' : F.value >= 30 ? 'mid' : 'bad');
  }

  toggleFps(on) {
    const F = this.fpsShow;
    F.on = on ?? !F.on;
    document.getElementById('fps').classList.toggle('show', F.on);
    if (!F.on) document.getElementById('fps').className = '';
    document.querySelectorAll('.fps-btn').forEach((b) => (b.innerHTML = (F.on ? 'Ẩn FPS' : 'Hiện FPS') + ' <span class="desk-only">(F)</span>'));
  }

  initRenderer() {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: this.level !== 'low', powerPreference: 'high-performance' }));
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.2, 6000);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.w = w; this.h = h;
    this.maxPR = this.maxPR || 1;
    this.pixelRatio = Math.min(this.pixelRatio || 1, this.maxPR) || 1;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // màn hình dọc: mở rộng góc nhìn để vẫn thấy hai bên đường (tối đa 100 độ)
    const a = w / h;
    this.fovBase = clamp((2 * Math.atan(Math.tan((88 * Math.PI) / 360) / a) * 180) / Math.PI, 70, a < 0.9 ? 92 : 100);
    document.body.classList.toggle('portrait', a < 0.9);
    // màn hình dọc: đẩy hình xuống để ếch nằm thấp hơn, thấy đường phía trước nhiều hơn
    if (a < 0.9) this.camera.setViewOffset(w, h, 0, -Math.round(h * 0.1), w, h);
    else this.camera.clearViewOffset();
    if (this.fx) this.fx.setScale(h * this.pixelRatio);
    const s = Math.min(w / 1280, h / 720);
    document.documentElement.style.setProperty('--ui', String(clamp(s, 0.6, 1.4)));
  }

  buildScene() {
    this.root = new THREE.Scene();
    this.scene = new THREE.Group();
    this.root.add(this.scene);
    this.world = buildWorld(this.root, this.renderer, this.track, this.level);
    this.fx = new FX(this.root);
    this.fx.setScale(this.h * this.pixelRatio);
    this.applyLevel(this.level, true);
  }

  // Đổi đường đua: dựng lại cảnh vật, bản đồ nhỏ và trận đua
  setMap(k) {
    if (k === this.mapIdx) return;
    this.mapIdx = k;
    try { localStorage.setItem('dua-ech-map', MAPS[k].id); } catch (e) {}
    this.world.dispose();
    this.track = new Track(MAPS[k]);
    this.cpS = this.track.checkpoints.map((f) => f * this.track.length);
    this.world = buildWorld(this.root, this.renderer, this.track, this.level);
    this.applyLevel(this.level, true);
    if (this.hud) this.hud.prepMap();
    this.updateMapUI();
    this.newRace();
    this.warmup();
  }

  updateMapUI() {
    const m = MAPS[this.mapIdx];
    document.querySelectorAll('#map button').forEach((x) => x.classList.toggle('sel', +x.dataset.v === this.mapIdx));
    const sub = document.querySelector('#menu .sub');
    if (sub) sub.textContent = `Bản chơi thử 1.1 · ${m.name} · 3 vòng · 8 tay đua`;
    const d = document.getElementById('map-desc');
    if (d) d.textContent = m.desc;
  }

  // ---------- Dựng một trận đua ----------
  newRace() {
    if (this.combat) this.combat.clear();
    this.root.remove(this.scene);
    // giải phóng bộ nhớ đồ họa của trận trước (ếch, người cưỡi, hiệu ứng)
    if (this.scene) {
      const geos = new Set(), mats = new Set();
      this.scene.traverse((o) => {
        if (o.geometry) geos.add(o.geometry);
        const m = o.material;
        for (const mm of Array.isArray(m) ? m : m ? [m] : []) mats.add(mm);
      });
      for (const g of geos) g.dispose();
      for (const m of mats) { if (m.map && !m.map.userData.keep) m.map.dispose(); m.dispose(); }
    }
    this.scene = new THREE.Group();
    this.root.add(this.scene);
    const diff = DIFFICULTY[this.cfg.diff];
    const others = FROGS.map((f, k) => k).filter((k) => k !== this.cfg.frog);
    for (let k = others.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [others[k], others[j]] = [others[j], others[k]]; }
    this.racers = [];
    const tr = this.track;
    if (this.mpRoster && this.net) {
      // trận chơi cùng bạn bè: mỗi chỗ do một máy điều khiển, ếch máy chạy trên máy chủ phòng
      this.mpRoster.forEach((s, k) => {
        const own = s.owner === this.net.myId, isAI = s.owner === 'ai';
        const local = own || (isAI && this.net.isHost);
        const base = RIDERS[s.rider] || RIDERS[1];
        const rider = { ...base, name: isAI ? base.name : s.name };
        const r = new Racer(this, k, FROGS[s.frog] || FROGS[0], rider, own, isAI ? diff : null);
        r.remote = !local;
        r.owner = s.owner;
        const row = Math.floor(k / 2), col = k % 2;
        r.place(tr.N - Math.round((9 + row * 7.5 + col * 2.5) / tr.step), col ? 3.2 : -3.2);
        if (isAI && local) r.ai = new AIBrain(r, diff, k);
        this.racers.push(r);
      });
    }
    const nSolo = this.racers.length ? 0 : 8;
    for (let k = 0; k < nSolo; k++) {
      const isP = k === 7; // người chơi ở hàng cuối như kiểu arcade
      const frog = FROGS[isP ? this.cfg.frog : others[k]];
      const rider = isP ? RIDERS[0] : RIDERS[k + 1];
      const r = new Racer(this, k, frog, rider, isP, isP ? null : diff);
      const row = Math.floor(k / 2), col = k % 2;
      const back = 9 + row * 7.5 + col * 2.5;
      r.place(tr.N - Math.round(back / tr.step), col ? 3.2 : -3.2);
      if (!isP) r.ai = new AIBrain(r, diff, k);
      this.racers.push(r);
    }
    this.player = this.racers.find((r) => r.isPlayer) || this.racers[this.racers.length - 1];
    this.audio.listener = this.player;
    this.order = [...this.racers];
    this.combat = new Combat(this);
    this.insects = new Insects(this);
    this.hud = this.hud || new HUD(this);
    this.touch = this.touch || new Touch(this);
    this.storks = [];
    this.raceTime = 0;
    this.cdT = 0;
    this.firstPress = null;
    this.winnerTime = null;
    this.racing = false;
    this.stats = { hits: {} };
    this.resultsShown = false;
    this.camInit = false;
    this.finishT = 0;
    for (const r of this.racers) r.render(1, 0.016, 0);
  }

  startRace(fresh = true) {
    if (fresh) this.newRace();
    this.phase = 'countdown';
    this.cdT = 0;
    this.lastCount = -1;
    this.showOverlay(null);
    document.body.classList.add('racing');
    this.audio.init();
    this.audio.startMusic();
  }

  spawnStork(r) {
    let s = this.storks.find((x) => x.r === r);
    if (!s) {
      const vis = makeStork();
      this.scene.add(vis.group);
      s = { r, vis, t: 0 };
      this.storks.push(s);
    }
    s.t = 0;
    s.vis.group.visible = true;
  }

  shake(r, amt) {
    if (r === this.player) this.shakeAmt = Math.max(this.shakeAmt, amt);
    else if (Math.hypot(r.x - this.player.x, r.z - this.player.z) < 20) this.shakeAmt = Math.max(this.shakeAmt, amt * 0.3);
  }

  onLap(r) {
    if (r.laps >= CFG.laps && !r.finished) {
      r.finished = true;
      r.finishTime = this.raceTime;
      if (this.winnerTime === null) this.winnerTime = this.raceTime;
      if (r === this.player) {
        const pos = this.racers.filter((o) => o.finished).length;
        this.hud.big(pos === 1 ? 'VỀ NHẤT!' : `VỀ ĐÍCH HẠNG ${pos}!`, 'yellow', 3);
        this.audio.play('finish');
        this.finishT = 0;
      }
      return;
    }
    if (r === this.player && r.laps >= 1) {
      if (r.laps === CFG.laps - 1) { this.hud.big('VÒNG CUỐI', 'yellow', 1.6); this.audio.play('lap'); }
      else { this.hud.flash(`Vòng ${r.laps + 1}/${CFG.laps}`, 'yellow'); this.audio.play('lap'); }
    }
  }

  syncMute() {
    document.querySelectorAll('.mute-btn').forEach((b) => (b.innerHTML = (this.audio.muted ? 'Bật tiếng' : 'Tắt tiếng') + ' <span class="desk-only">(M)</span>'));
  }

  // ---------- Điều khiển ----------
  bindInput() {
    const map = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'drift', ShiftRight: 'drift', KeyE: 'item', KeyR: 'look', KeyQ: 'item' };
    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.code === 'Escape' || e.code === 'KeyP') { this.togglePause(); return; }
      if (e.code === 'KeyF') { this.toggleFps(); return; }
      if (e.code === 'KeyM') { this.audio.setMuted(!this.audio.muted); this.syncMute(); this.hud.flash(this.audio.muted ? 'Đã tắt tiếng' : 'Đã bật tiếng'); return; }
      const k = map[e.code];
      if (!k) return;
      if (!this.keys[k]) this.edges[k] = true;
      this.keys[k] = true;
      if (k === 'up' && this.phase === 'countdown' && this.firstPress === null) this.firstPress = this.cdT;
    });
    window.addEventListener('keyup', (e) => {
      const k = map[e.code];
      if (k) this.keys[k] = false;
    });
    window.addEventListener('blur', () => { this.keys = {}; if (this.phase === 'race' && !this.mpRoster) this.togglePause(true); });
    this.canvas.addEventListener('mousedown', (e) => {
      // trên màn cảm ứng trình duyệt có thể giả lập thêm cú bấm chuột sau mỗi lần chạm: bỏ qua
      if (this.touch && (this.touch.on || performance.now() - this.touch.lastTouch < 1200)) return;
      this.audio.init();
      if (e.button === 0) this.edges.tongue = true;
      if (e.button === 2) this.edges.item = true;
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      const nx = clamp((e.clientX - this.w / 2) / (this.w * 0.35), -1, 1);
      this.aimOff = -nx * CFG.tongue.coneHalf * (Math.PI / 180);
    });
  }

  playerInput() {
    const P = this.player, k = this.keys, e = this.edges, inp = P.input;
    inp.throttle = (k.up ? 1 : 0) - (k.down ? 1 : 0);
    inp.steer = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    inp.jump = !!k.jump;
    inp.jumpDown = !!e.jump;
    inp.drift = !!k.drift;
    inp.back = !!k.down;
    const T = this.touch;
    if (T && T.on) {
      // cảm ứng: ếch tự chạy, kéo cần lái xuống để phanh hoặc lùi
      inp.throttle = T.brake ? -1 : 1;
      if (T.steer) inp.steer = T.steer;
      inp.back = inp.back || T.brake;
      this.aimOff = -T.steer * 0.6 * CFG.tongue.coneHalf * (Math.PI / 180);
      T.go = false;
    }
    if (this.racing && P.finished) { this.edges = {}; return; }
    if (e.tongue && this.racing) {
      const sh = P.incoming;
      if (sh && this.combat.eta(sh) <= CFG.tongue.biteWindow && P.tongue.state === 'idle' && P.tongue.cd <= 0) this.combat.bite(P, sh);
      else this.combat.fireTongue(P, this.aimOff);
    }
    if (e.item) this.combat.useItem(P, inp.back);
    this.edges = {};
  }

  bgTick() {
    const now = performance.now();
    const dt = Math.min(1.5, (now - this.bgLast) / 1000);
    this.bgLast = now;
    if (!(this.phase === 'race' || this.phase === 'finished')) return;
    let n = Math.min(90, Math.round(dt / CFG.dt));
    while (n-- > 0) this.step(CFG.dt);
    if (this.net && this.mpPhase === 'race') { this.net.sendT = 1; this.net.tick(dt); }
  }

  // ---------- Vòng lặp ----------
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    let dt = (now - this.last) / 1000;
    this.last = now;
    this.autoTick(dt);
    this.fpsTick(dt);
    if (this.touch) this.touch.update();
    if (dt > 0.1) dt = 0.1;
    this.adaptResolution(dt);
    if (this.phase === 'paused') { this.renderer.render(this.root, this.camera); return; }
    this.time += dt;
    if (this.phase === 'countdown' || this.phase === 'race' || this.phase === 'finished') {
      this.acc += dt;
      let n = 0;
      while (this.acc >= CFG.dt && n < 6) {
        this.step(CFG.dt);
        this.acc -= CFG.dt;
        n++;
      }
      if (n >= 6) this.acc = 0;
      if (this.net && this.mpPhase === 'race') this.net.tick(dt);
    }
    const alpha = this.acc / CFG.dt;
    for (const r of this.racers) r.render(this.phase === 'menu' ? 1 : alpha, dt, this.time);
    this.combat.render(dt, this.time);
    this.insects.render(dt, this.time);
    this.renderStorks(dt);
    this.effects(dt);
    this.world.update(this.time, dt);
    this.fx.update(dt);
    this.updateCamera(dt, alpha);
    this.world.followSun(this.player.root.position);
    if (this.phase !== 'menu') this.hud.update(dt);
    this.world.cull(this.camera.position);
    this.renderer.render(this.root, this.camera);
  }

  adaptResolution(dt) {
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    let pr = this.pixelRatio;
    if (avg > 1 / 40) pr = Math.max(this.minPR, pr - 0.15);
    else if (avg < 1 / 58) pr = Math.min(this.maxPR, pr + 0.1);
    if (Math.abs(pr - this.pixelRatio) > 0.01) {
      this.pixelRatio = pr;
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(this.w, this.h, false);
      this.fx.setScale(this.h * pr);
    }
  }

  step(dt) {
    if (this.phase === 'countdown') {
      this.cdT += dt;
      const c = Math.floor(this.cdT);
      if (c !== this.lastCount && c < 3) {
        this.lastCount = c;
        this.hud.big(String(3 - c), 'yellow', 0.9);
        this.audio.play('count');
      }
      this.playerInput();
      if (this.cdT >= 3) {
        this.phase = 'race';
        this.racing = true;
        this.raceTime = 0;
        this.hud.big('ĐUA!', 'lime', 0.9);
        this.audio.play('go');
        const P = this.player;
        if (this.firstPress !== null) {
          if (this.firstPress >= 2.7) { P.setBoost(CFG.startBoost[0], CFG.startBoost[1]); this.hud.flash('Xuất phát vọt!', 'lime'); this.audio.play('boost', P); }
          // giữ ga từ lúc số 3 là xuất phát thường, chỉ bấm vội lúc số 2 hoặc 1 mới bị trượt
          else if (this.firstPress < 1) { /* xuất phát thường */ }
          else { P.slipT = CFG.startSlip; this.hud.flash(this.touch && this.touch.on ? 'Chạm sớm quá, ếch trượt chân!' : 'Bấm sớm quá, ếch trượt chân!', 'red'); }
          this.startJudged = true;
        } else this.startJudged = false;
        for (const r of this.racers) {
          if (!r.ai) continue;
          const x = Math.random();
          if (x < r.diff.skill * 0.7) r.setBoost(CFG.startBoost[0], CFG.startBoost[1]);
          else if (x > 1 - (1 - r.diff.skill) * 0.15) r.slipT = CFG.startSlip;
        }
      }
      return;
    }
    this.raceTime += dt;
    if (!this.startJudged && this.raceTime < 0.15 && (this.keys.up || (this.touch && this.touch.go))) {
      this.startJudged = true;
      this.player.setBoost(CFG.startBoost[0], CFG.startBoost[1]);
      this.hud.flash('Xuất phát vọt!', 'lime');
    }
    if (this.raceTime >= 0.15) this.startJudged = true;
    this.playerInput();
    const P = this.player;
    if (P.finished) {
      P.input.throttle = 0.6;
      this.finishT += dt;
    }
    // bắt kịp
    const leader = this.order[0];
    for (const r of this.racers) {
      // bắt kịp tăng dần theo khoảng cách, tối đa +4%
      r.catchup = 1 + clamp(((leader.dist - r.dist) / 25 - CFG.catchupGap) / 100, 0, 0.04);
      if (r.ai && !r.remote) {
        const gap = P.dist - r.dist;
        // ếch máy bám theo người chơi nhẹ nhàng; ở mức Khó không bao giờ tự chậm lại
        r.rubber = gap > 40 ? 1 + clamp((gap - 40) / 1200, 0, 0.05) : gap < -90 && this.cfg.diff !== 'kho' ? 1 - clamp((-gap - 90) / 1500, 0, 0.04) : 1;
        r.ai.update(dt);
        const inp = r.input;
        if (inp.tongue) this.combat.fireTongue(r, 0);
        if (inp.item) this.combat.useItem(r, inp.back);
      }
    }
    for (const r of this.racers) { if (r.left) continue; if (r.remote) r.netStep(dt); else r.step(dt); }
    if (this.net && this.mpRoster) this.mpStep(dt);
    this.collide();
    this.combat.step(dt);
    this.insects.step(dt);
    // xếp hạng
    this.order = [...this.racers].sort((a, b) => {
      if (!!a.left !== !!b.left) return a.left ? 1 : -1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.dist - a.dist;
    });
    this.order.forEach((r, k) => (r.rank = k + 1));
    // kết thúc
    const timeUp = this.winnerTime !== null && this.raceTime - this.winnerTime > CFG.finishGrace;
    if (!this.resultsShown && ((P.finished && this.finishT > 3.2) || timeUp)) this.showResults(timeUp && !P.finished);
    else if (this.resultsShown && this.net) {
      // chơi cùng bạn bè: cập nhật bảng khi những người khác lần lượt về đích
      this.resT = (this.resT || 0) + dt;
      if (this.resT > 1) { this.resT = 0; this.fillResults(); this.updateLobbyBtn(); }
    }
  }

  collide() {
    const R = this.racers;
    for (let a = 0; a < R.length; a++)
      for (let b = a + 1; b < R.length; b++) {
        const A = R[a], B = R[b];
        if (A.state === 'respawn' || B.state === 'respawn' || A.left || B.left || (A.remote && B.remote)) continue;
        const dx = B.x - A.x, dz = B.z - A.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.3 || d < 1e-4 || Math.abs(A.y - B.y) > 1.6) continue;
        const nx = dx / d, nz = dz / d;
        const over = 2.3 - d;
        const wa = A.st.weight, wb = B.st.weight;
        let fa = wb / (wa + wb), fb = wa / (wa + wb);
        if (A.remote) { fa = 0; fb = 1; } else if (B.remote) { fa = 1; fb = 0; }
        A.x -= nx * over * fa; A.z -= nz * over * fa;
        B.x += nx * over * fb; B.z += nz * over * fb;
        A.kx -= nx * 3 * fa; A.kz -= nz * 3 * fa;
        B.kx += nx * 3 * fb; B.kz += nz * 3 * fb;
        if (A === this.player || B === this.player) {
          if (!this.bumpCd || this.time - this.bumpCd > 0.4) { this.audio.play('land'); this.bumpCd = this.time; }
        }
      }
  }

  effects(dt) {
    for (const r of this.racers) {
      if (r.state === 'respawn') continue;
      const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
      if (r.drifting && r.grounded) {
        const col = r.driftT >= CFG.drift2 ? 0xf28fb0 : r.driftT >= CFG.drift1 ? 0xf5c451 : 0xd8c8a8;
        for (const sd of [-1, 1]) if (Math.random() < 0.7) this.fx.spark(r.x - s * 1.2 + c * sd * 0.9, r.y + 0.15, r.z - c * 1.2 - s * sd * 0.9, col);
        if (Math.random() < 0.3) this.fx.dust(r.x - s * 1.5, r.y, r.z - c * 1.5, 1);
      }
      if (r.boostT > 0 && Math.random() < 0.8) this.fx.trail(r.x - s * 1.6 + (Math.random() - 0.5), r.y + 0.6 + Math.random() * 0.5, r.z - c * 1.6, r.boostAmt >= 0.3 ? 0xe8692f : 0xf5c451);
      if (r.grounded && Math.abs(r.speed) > 18 && Math.random() < (r.surface === 'mud' ? 0.6 : r.surface === 'grass' ? 0.1 : 0.15)) this.fx.dust(r.x - s * 1.2, r.y, r.z - c * 1.2, 1);
      if (r.surface === 'pad' || (!r.grounded && r.y < 0.6 && r.lastPad)) { if (Math.random() < 0.3) this.fx.splash(r.x, 0.1, r.z, 2); }
    }
  }

  renderStorks(dt) {
    for (const s of this.storks) {
      if (!s.vis.group.visible) continue;
      s.t += dt;
      const r = s.r, g = s.vis.group;
      const flap = Math.sin(s.t * 9);
      s.vis.wings[0].rotation.z = flap * 0.6;
      s.vis.wings[1].rotation.z = -flap * 0.6;
      const p = r.root.position;
      if (s.t < 0.5) {
        const f = s.t / 0.5;
        g.position.set(r.splashX - 25 * (1 - f), 3 + 25 * (1 - f) * (1 - f), r.splashZ);
        g.rotation.set(0, Math.PI / 2, 0);
      } else if (s.t < CFG.respawnTime) {
        g.position.set(p.x, p.y + 3.6, p.z);
        g.rotation.set(0, r.root.rotation.y, 0);
      } else {
        const f = s.t - CFG.respawnTime;
        g.position.y += dt * 12;
        g.position.x += Math.sin(g.rotation.y) * dt * 20;
        g.position.z += Math.cos(g.rotation.y) * dt * 20;
        if (f > 1.5) g.visible = false;
      }
    }
  }

  // ---------- Camera ----------
  updateCamera(dt, alpha) {
    const cam = this.camera, P = this.player;
    const p = P.root.position;
    if (this.phase === 'menu') {
      const a = this.time * 0.25;
      const fw = new THREE.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
      cam.position.set(p.x + Math.sin(a + P.yaw) * 8.6, p.y + 2.7 + Math.sin(this.time * 0.4) * 0.4, p.z + Math.cos(a + P.yaw) * 8.6);
      // đặt ếch lệch sang phải màn hình để khỏi bị bảng menu che
      const rx = -(p.z - cam.position.z), rz = p.x - cam.position.x;
      const rl = Math.hypot(rx, rz) || 1;
      cam.lookAt(p.x + fw.x * 0.5 - (rx / rl) * 2.6, p.y + 1.5, p.z + fw.z * 0.5 - (rz / rl) * 2.6);
      cam.fov = 50;
      cam.updateProjectionMatrix();
      this.camInit = false;
      return;
    }
    const yaw = P.state === 'respawn' ? P.yaw : P.prev.yaw + (((P.yaw - P.prev.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * alpha;
    const look = this.keys.look ? Math.PI : 0;
    this.lookBack = !!this.keys.look;
    const driftRot = P.drifting ? -P.driftDir * 0.22 : 0;
    this.camYaw = this.camInit ? this.camYaw + (((yaw + driftRot - this.camYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 5) : yaw;
    const cy = this.camYaw + look;
    const fx = Math.sin(cy), fz = Math.cos(cy);
    // camera cao và lùi xa hơn một chút để đầu người cưỡi không che đường; màn dọc còn lùi xa hơn nữa
    const portrait = this.w / this.h < 0.9;
    let dist = portrait ? 8.4 : 6.8, height = portrait ? 4.1 : 3.15;
    const lookAhead = portrait ? 9 : 6.5, lookUp = portrait ? 0.7 : 1.25;
    if (this.phase === 'countdown') {
      // lia từ trước mặt ra sau lưng
      const f = clamp(this.cdT / 2.6, 0, 1);
      const e = f * f * (3 - 2 * f);
      const ang = lerp(Math.PI * 0.85, 0, e);
      const cx = p.x - Math.sin(cy + ang) * lerp(9, dist, e);
      const cz = p.z - Math.cos(cy + ang) * lerp(9, dist, e);
      cam.position.set(cx, p.y + lerp(2.2, height, e), cz);
      cam.lookAt(p.x + fx * lookAhead * e, p.y + lerp(1.6, lookUp, e), p.z + fz * lookAhead * e);
      cam.fov = this.fovBase;
      cam.updateProjectionMatrix();
      this.camInit = true;
      this.camPos = cam.position.clone();
      return;
    }
    if (this.phase === 'finished' || P.finished) {
      const a = this.time * 0.3;
      cam.position.lerp(new THREE.Vector3(p.x + Math.sin(a) * 9, p.y + 3.5, p.z + Math.cos(a) * 9), Math.min(1, dt * 2));
      cam.lookAt(p.x, p.y + 1.5, p.z);
      return;
    }
    const tx = p.x - fx * dist, tz = p.z - fz * dist;
    const ty = Math.max(p.y, 0.3) + height + (P.grounded ? 0 : Math.min(2, Math.max(0, p.y - 1)) * 0.3);
    if (!this.camPos) this.camPos = new THREE.Vector3(tx, ty, tz);
    const k = 1 - Math.exp(-dt * 10);
    this.camPos.x += (tx - this.camPos.x) * k;
    this.camPos.z += (tz - this.camPos.z) * k;
    this.camPos.y += (ty - this.camPos.y) * (1 - Math.exp(-dt * 5));
    this.camPos.y = Math.max(this.camPos.y, 1.2);
    cam.position.copy(this.camPos);
    if (this.shakeAmt > 0) {
      cam.position.x += (Math.random() - 0.5) * this.shakeAmt;
      cam.position.y += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.5);
    }
    cam.lookAt(p.x + fx * lookAhead, Math.max(p.y, 0.3) + lookUp, p.z + fz * lookAhead);
    const sp = Math.max(0, P.speed) / P.st.maxSpeed;
    const fov = this.fovBase + clamp(sp - 0.6, 0, 0.8) * 12 + (P.boostT > 0 ? 5 : 0);
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
    cam.updateProjectionMatrix();
  }

  // ---------- Giao diện ----------
  bindUI() {
    const grid = document.getElementById('frogs');
    const labels = ['Tốc độ', 'Tăng tốc', 'Lái', 'Nhảy', 'Lưỡi', 'Cân nặng'];
    FROGS.forEach((f, k) => {
      const b = document.createElement('button');
      b.className = 'frog' + (k === this.cfg.frog ? ' sel' : '');
      const sw = f.animal === 'zebra' || f.animal === 'tiger' ? `repeating-linear-gradient(100deg,${f.skin} 0 4px,${f.spot} 4px 7px)` : f.animal === 'giraffe' || f.animal === 'deer' ? `radial-gradient(circle at 34% 36%,${f.spot} 0 3px,transparent 3.5px),radial-gradient(circle at 68% 62%,${f.spot} 0 3px,${f.skin} 3.5px)` : `linear-gradient(135deg,${f.skin} 55%,${f.acc || f.spot} 56%)`;
      b.innerHTML = `<i style="background:${sw}"></i><b>${f.name}</b><span>${f.role}</span><div class="stats">${f.s
        .map((v, j) => `<div><label>${labels[j]}</label><em><u style="width:${v * 10}%"></u></em></div>`)
        .join('')}</div>`;
      b.onclick = () => {
        this.cfg.frog = k;
        grid.querySelectorAll('.frog').forEach((x, j) => x.classList.toggle('sel', j === k));
        this.newRace();
      };
      grid.appendChild(b);
    });
    const seg = (id, key, onChange) => {
      document.querySelectorAll(`#${id} button`).forEach((b) => {
        b.classList.toggle('sel', b.dataset.v === this.cfg[key]);
        b.onclick = () => {
          this.cfg[key] = b.dataset.v;
          document.querySelectorAll(`#${id} button`).forEach((x) => x.classList.toggle('sel', x === b));
          onChange && onChange();
        };
      });
    };
    const mapSeg = document.getElementById('map');
    mapSeg.innerHTML = MAPS.map((m, k) => `<button data-v="${k}">${m.short}</button>`).join('');
    mapSeg.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      const k = +b.dataset.v;
      if (k === this.mapIdx) return;
      const ld = document.getElementById('loading');
      ld.querySelector('div').firstChild.textContent = 'Đang dựng ' + MAPS[k].name + ' ';
      ld.classList.remove('hide');
      // để màn chờ kịp hiện rồi mới dựng
      setTimeout(() => { try { this.setMap(k); } finally { ld.classList.add('hide'); } }, 140);
    }));
    this.updateMapUI();
    seg('diff', 'diff');
    seg('qual', 'quality', () => {
      try { localStorage.setItem('dua-ech-quality', this.cfg.quality); } catch (e) {}
      if (this.cfg.quality === 'auto') { Object.assign(this.auto, { slow: 0, fast: 0, noUp: false, upTried: false }); this.updateQualUI(); }
      else this.applyLevel(this.cfg.quality);
    });
    this.updateQualUI();
    document.querySelectorAll('.fps-btn').forEach((b) => (b.onclick = () => this.toggleFps()));
    document.getElementById('play').onclick = () => this.startRace();
    document.getElementById('p-resume').onclick = () => this.togglePause(false);
    document.getElementById('p-restart').onclick = () => this.startRace();
    document.getElementById('p-menu').onclick = () => this.toMenu();
    document.getElementById('r-again').onclick = () => { if (this.net && this.mpRoster) { if (this.net.isHost) this.net.backToLobby(); } else this.startRace(); };
    document.getElementById('r-menu').onclick = () => this.toMenu();
    document.querySelectorAll('.mute-btn').forEach((b) => (b.onclick = () => { this.audio.init(); this.audio.setMuted(!this.audio.muted); this.syncMute(); }));
    document.addEventListener('visibilitychange', () => {
      clearInterval(this.bgTimer);
      this.bgTimer = null;
      // chủ phòng chuyển tab: vẫn chạy trận ở chế độ nền để cả phòng không bị đứng hình
      if (document.hidden && this.net && this.net.isHost && this.mpRoster && this.mpPhase === 'race') {
        this.bgLast = performance.now();
        this.bgTimer = setInterval(() => this.bgTick(), 100);
        return;
      }
      if (document.hidden && this.phase === 'race') this.togglePause(true);
    });
    this.bindMP();
  }

  // ---------- Chơi cùng bạn bè ----------
  bindMP() {
    const $ = (id) => document.getElementById(id);
    let name = '';
    try { name = localStorage.getItem('dua-ech-name') || ''; } catch (e) {}
    $('mp-name').value = name || 'Ếch ' + (10 + Math.floor(Math.random() * 90));
    $('mp-frog').innerHTML = FROGS.map((f, k) => `<option value="${k}">${f.name}</option>`).join('');
    $('mp-map').innerHTML = MAPS.map((m, k) => `<button data-v="${k}">${m.short}</button>`).join('');
    const myName = () => {
      const v = $('mp-name').value.trim().slice(0, 14) || 'Ếch';
      try { localStorage.setItem('dua-ech-name', v); } catch (e) {}
      return v;
    };
    const status = (t) => ($('mp-status').textContent = t || '');
    const busy = (b) => { for (const id of ['mp-create', 'mp-join']) $(id).disabled = b; $('mp-start').style.opacity = b ? 0.6 : 1; };
    $('mp-open').onclick = () => this.openMP();
    $('mp-back').onclick = () => { clearTimeout(this.retryT); if (this.net) this.leaveMP(); this.showOverlay('menu'); };
    $('mp-create').onclick = async () => {
      busy(true); status('Đang tạo phòng…');
      const net = new Net(this);
      this.attachNet(net);
      net.settings = { map: this.mapIdx, diff: this.cfg.diff, ai: true };
      try {
        await net.host(myName(), this.cfg.frog);
        this.mpPhase = 'lobby';
        status('');
        this.renderLobby();
      } catch (e) {
        status(net.onStatusText || 'Không tạo được phòng. Kiểm tra mạng rồi thử lại.');
        this.leaveMP(true);
      }
      busy(false);
    };
    const join = async (auto) => {
      clearTimeout(this.retryT);
      const code = cleanCode($('mp-code').value);
      if (code.length !== 5) { status('Mã phòng có 5 ký tự, ví dụ K7QX2.'); return; }
      busy(true); if (!auto) status('Đang vào phòng ' + code + '…');
      const net = new Net(this);
      this.attachNet(net);
      try {
        await net.join(code, myName(), this.cfg.frog);
        this.mpPhase = 'lobby';
        status('');
        this.renderLobby();
      } catch (e) {
        const racing = net.rejectedRacing;
        this.leaveMP(true);
        if (racing) {
          // phòng đang đua: tự thử vào lại khi trận xong
          status('Phòng đang đua. Mình sẽ tự vào lại khi trận này xong, bạn cứ để màn hình này mở nhé…');
          this.retryN = auto ? (this.retryN || 0) + 1 : 0;
          if (this.retryN < 40) this.retryT = setTimeout(() => { if (!this.net && document.getElementById('mp').classList.contains('show')) join(true); }, 8000);
        } else status(e.message || 'Không vào được phòng.');
      }
      busy(false);
    };
    $('mp-join').onclick = () => join(false);
    for (const id of ['mp-name', 'mp-code']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter' && cleanCode($('mp-code').value).length === 5) join(false); });
    $('mp-code').addEventListener('input', () => ($('mp-code').value = cleanCode($('mp-code').value)));
    $('mp-frog').onchange = () => { this.cfg.frog = +$('mp-frog').value; if (this.net) this.net.setFrog(this.cfg.frog); };
    $('mp-map').querySelectorAll('button').forEach((b) => (b.onclick = () => { if (this.net && this.net.isHost) { this.net.settings.map = +b.dataset.v; this.net.pushLobby(); } }));
    $('mp-diff').querySelectorAll('button').forEach((b) => (b.onclick = () => { if (this.net && this.net.isHost) { this.net.settings.diff = b.dataset.v; this.net.pushLobby(); } }));
    $('mp-ai').onchange = () => { if (this.net && this.net.isHost) { this.net.settings.ai = $('mp-ai').checked; this.net.pushLobby(); } };
    $('mp-go').onclick = () => { if (this.net && this.net.isHost && this.mpPhase === 'lobby') this.net.startRace(); };
    $('mp-leave').onclick = () => { this.leaveMP(); this.openMP(); };
    $('mp-copy').onclick = async () => {
      const url = this.inviteLink();
      try { await navigator.clipboard.writeText(url); status('Đã sao chép link mời.'); }
      catch (e) { status(url); }
    };
    $('mp-share').onclick = async () => {
      const url = this.inviteLink();
      if (navigator.share) { try { await navigator.share({ title: 'Đua Ếch Đầm Lầy', text: 'Vào đua ếch với mình, mã phòng ' + this.net.code, url }); } catch (e) {} }
      else { try { await navigator.clipboard.writeText(url); status('Đã sao chép link mời.'); } catch (e) { status(url); } }
    };
    // mở thẳng bằng link mời
    const code = cleanCode(new URLSearchParams(location.search).get('phong'));
    if (code.length === 5) {
      $('mp-code').value = code;
      // mở bằng link mời: Vào phòng là nút chính
      $('mp-join').classList.add('primary');
      $('mp-create').classList.remove('primary');
      this.openMP();
      status('Bạn được mời vào phòng ' + code + '. Nhập tên rồi bấm Vào phòng.');
    }
  }

  inviteLink() {
    const u = new URL(location.href);
    u.search = '';
    u.hash = '';
    u.searchParams.set('phong', this.net.code);
    const peer = new URLSearchParams(location.search).get('peer');
    if (peer) u.searchParams.set('peer', peer);
    return u.toString();
  }

  attachNet(net) {
    this.net = net;
    net.onLobby = () => this.renderLobby();
    net.onStatus = (t) => { net.onStatusText = t; document.getElementById('mp-status').textContent = t; };
  }

  openMP() {
    this.showOverlay('mp');
    this.renderLobby();
  }

  renderLobby() {
    const $ = (id) => document.getElementById(id);
    const net = this.net, inLobby = !!(net && net.myId && this.mpPhase === 'lobby');
    $('mp-start').style.display = inLobby ? 'none' : '';
    $('mp-lobby').style.display = inLobby ? '' : 'none';
    $('mp-back').style.display = inLobby ? 'none' : '';
    if (!inLobby) return;
    $('mp-codeview').textContent = net.code;
    const S = net.settings;
    $('mp-players').innerHTML = net.players.map((p, k) => `<li><i style="background:${RIDERS[k % 8].dot}"></i><b>${p.name}</b><span>${(FROGS[p.frog] || FROGS[0]).name}</span>${p.id === 'host' ? (p.id === net.myId ? '<em>chủ phòng (bạn)</em>' : '<em>chủ phòng</em>') : p.id === net.myId ? '<em>bạn</em>' : ''}</li>`).join('');
    const me = net.players.find((p) => p.id === net.myId);
    if (me) $('mp-frog').value = me.frog;
    $('mp-hostopts').style.display = net.isHost ? '' : 'none';
    $('mp-go').style.display = net.isHost ? '' : 'none';
    $('mp-map').querySelectorAll('button').forEach((b) => b.classList.toggle('sel', +b.dataset.v === S.map));
    $('mp-diff').querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === S.diff));
    $('mp-ai').checked = !!S.ai;
    const dn = { de: 'Dễ', thuong: 'Thường', kho: 'Khó' }[S.diff];
    $('mp-guestinfo').textContent = net.isHost
      ? `${net.players.length}/8 người. Gửi mã hoặc link cho bạn bè, rồi bấm Bắt đầu đua khi đủ người. Lúc đang đua, đừng chuyển sang ứng dụng khác lâu vì cả phòng sẽ phải chờ.`
      : `Đường đua ${(MAPS[S.map] || MAPS[0]).name} · ếch máy ${S.ai ? 'mức ' + dn : 'không có'}. Chờ chủ phòng bấm bắt đầu…`;
  }

  leaveMP(keepPanel) {
    const net = this.net;
    this.net = null;
    this.mpRoster = null;
    this.mpPhase = null;
    if (net) net.close();
    if (!keepPanel && this.phase !== 'menu') {
      this.audio.stopMusic();
      this.phase = 'menu';
      this.racing = false;
      document.body.classList.remove('racing');
      this.newRace();
      this.showOverlay('menu');
    }
  }

  netStart(m) {
    this.mpPhase = 'loading';
    this.mpRoster = m.roster;
    this.cfg.diff = m.diff;
    const ld = document.getElementById('loading');
    ld.querySelector('div').firstChild.textContent = 'Đang chuẩn bị ' + (MAPS[m.map] || MAPS[0]).name + ' ';
    ld.classList.remove('hide');
    this.showOverlay(null);
    setTimeout(() => {
      try {
        if (m.map !== this.mapIdx) this.setMap(m.map);
        else { this.newRace(); this.warmup(); }
      } catch (e) { console.error(e); }
      ld.querySelector('div').firstChild.textContent = 'Chờ mọi người vào vạch xuất phát ';
      if (this.net) this.net.markReady();
    }, 80);
  }

  netGo() {
    document.getElementById('loading').classList.add('hide');
    if (!this.net) return;
    this.mpPhase = 'race';
    this.startRace(false);
  }

  netSnap(a) {
    const r = this.racers[a[0]];
    if (!r || !r.remote || !this.mpRoster) return;
    unpack(a, r, this);
  }

  netEvent(e) {
    if (this.combat && this.mpRoster) this.combat.netEvent(e);
  }

  netLeft(id, pl) {
    const r = this.racers.find((x) => x.owner === id);
    if (r && this.mpPhase === 'race') {
      // người rời giữa trận: ẩn ếch, không va chạm, xếp cuối bảng với chữ Bỏ cuộc
      r.left = true;
      r.root.visible = false;
      if (r.blob) r.blob.visible = false;
      if (this.hud) this.hud.flash(`${r.name} (${r.frog.name}) đã rời phòng`, 'muted');
    }
    this.renderLobby();
  }

  // máy chủ phòng chốt thời gian về đích của từng người, để mọi máy xếp hạng giống nhau
  mpStep(dt) {
    const net = this.net;
    if (net.isHost) {
      for (const r of this.racers) {
        if (r.owner && r.owner !== 'ai' && r.finished && !r.ftFixed && !r.left) {
          r.ftFixed = true;
          if (r.remote) r.finishTime = this.raceTime;
          net.broadcast({ t: 'fin', idx: r.idx, ft: Math.round(r.finishTime * 100) / 100 });
        }
      }
    } else if (this.phase === 'race' && this.mpPhase === 'race') {
      const quiet = performance.now() - (this.lastHostSnap || performance.now());
      this.awayT = (this.awayT || 0) - dt;
      if (quiet > 2500 && this.awayT <= 0) { this.awayT = 3; this.hud.flash('Chủ phòng đang tạm vắng, chờ chút nhé…', 'muted'); }
    }
  }

  netClock(rt) {
    this.lastHostSnap = performance.now();
    if (this.mpPhase === 'race' && Math.abs(this.raceTime - rt) > 0.25) this.raceTime = rt;
  }

  netFin(idx, ft) {
    const r = this.racers[idx];
    if (!r) return;
    r.finishTime = ft;
    r.ftFixed = true;
    if (!r.finished) { r.finished = true; if (this.winnerTime === null) this.winnerTime = this.raceTime; }
  }

  netReadyList(n, of) {
    const ld = document.getElementById('loading');
    if (this.mpPhase === 'loading') ld.querySelector('div').firstChild.textContent = `Chờ mọi người vào vạch xuất phát · ${n}/${of} sẵn sàng `;
  }

  // chủ phòng chỉ đưa cả phòng về phòng chờ khi mọi người đã về đích hoặc hết giờ
  updateLobbyBtn() {
    if (!this.net || !this.net.isHost || !this.resultsShown) return;
    const left = this.racers.filter((r) => r.owner && r.owner !== 'ai' && !r.left && !r.finished).length;
    const timeUp = this.winnerTime !== null && this.raceTime - this.winnerTime > CFG.finishGrace;
    const again = document.getElementById('r-again');
    const ok = left === 0 || timeUp;
    again.disabled = !ok;
    again.style.opacity = ok ? '' : '0.6';
    again.textContent = ok ? 'Về phòng chờ' : `Còn ${left} bạn đang đua…`;
  }

  netHostGone() {
    const racing = this.mpPhase === 'race';
    this.leaveMP();
    this.openMP();
    document.getElementById('mp-status').textContent = racing ? 'Chủ phòng đã rời nên trận đua kết thúc.' : 'Chủ phòng đã đóng phòng.';
  }

  netBackToLobby() {
    this.audio.stopMusic();
    this.phase = 'menu';
    this.racing = false;
    this.resultsShown = false;
    document.body.classList.remove('racing');
    this.mpPhase = 'lobby';
    this.newRace();
    this.openMP();
  }

  showOverlay(id) {
    for (const o of ['menu', 'pause', 'results', 'mp']) document.getElementById(o).classList.toggle('show', o === id);
    const mp = !!(this.net && this.mpRoster);
    document.getElementById('p-restart').style.display = mp ? 'none' : '';
    document.getElementById('p-menu').textContent = mp ? 'Rời phòng' : 'Về menu';
    document.querySelector('#pause h2').textContent = mp ? 'Đang đua cùng bạn bè' : 'Tạm dừng';
    document.getElementById('p-resume').textContent = mp ? 'Đua tiếp' : 'Tiếp tục';
  }

  toMenu() {
    if (this.net) this.leaveMP();
    this.audio.stopMusic();
    this.phase = 'menu';
    this.racing = false;
    document.body.classList.remove('racing');
    this.newRace();
    this.showOverlay('menu');
  }

  togglePause(force) {
    if (this.net && this.mpRoster) {
      // chơi cùng bạn bè thì không dừng được trận, chỉ mở bảng để rời phòng
      if (force === true) return;
      const open = document.getElementById('pause').classList.contains('show');
      if (open || force === false) this.showOverlay(this.resultsShown ? 'results' : null);
      else if (this.phase === 'race' || this.phase === 'countdown') this.showOverlay('pause');
      return;
    }
    if (this.phase === 'race' || this.phase === 'countdown') {
      if (force === false) return;
      this.prevPhase = this.phase;
      this.phase = 'paused';
      this.showOverlay('pause');
    } else if (this.phase === 'paused' && force !== true) {
      this.phase = this.prevPhase;
      this.last = performance.now();
      this.keys = {};
      this.showOverlay(null);
    }
  }

  showResults(timeUp) {
    this.resultsShown = true;
    this.timeUp = timeUp;
    this.fillResults();
    const again = document.getElementById('r-again'), menu = document.getElementById('r-menu');
    if (this.net && this.mpRoster) {
      again.textContent = this.net.isHost ? 'Về phòng chờ' : 'Chờ chủ phòng…';
      again.disabled = !this.net.isHost;
      again.style.opacity = this.net.isHost ? '' : '0.6';
      menu.textContent = 'Rời phòng';
      this.resultsShown = true;
      this.updateLobbyBtn();
    } else {
      again.textContent = 'Đua lại';
      again.disabled = false;
      again.style.opacity = '';
      menu.textContent = 'Về menu';
    }
    this.showOverlay('results');
    this.phase = 'finished';
  }

  fillResults() {
    const timeUp = this.timeUp;
    const P = this.player, n = this.racers.length;
    const bestLap = (r) => {
      const t = r.lapTimes || [];
      let best = Infinity;
      for (let k = 0; k < t.length; k++) best = Math.min(best, t[k] - (k ? t[k - 1] : 0));
      return best;
    };
    let est = false;
    const rows = this.order.map((r, k) => {
      let t;
      if (r.left) t = 'Bỏ cuộc';
      else if (r.finished) t = fmtTime(r.finishTime);
      else { t = '~' + fmtTime(this.raceTime + (CFG.laps * this.track.length - r.dist) / 24); est = true; }
      const bl = bestLap(r);
      return `<tr class="${r === P ? 'me' : ''}${r.left ? ' gone' : ''}"><td>${k + 1}</td><td class="nm"><i style="background:${r.rider.dot}"></i>${r.name}</td><td class="fg">${r.frog.name}</td><td>${t}</td><td>${isFinite(bl) ? fmtTime(bl) : '–'}</td><td>${this.stats.hits[r.idx] || 0}</td></tr>`;
    });
    // kỷ lục riêng theo đường đua và độ khó (chỉ khi đua một mình)
    let rec = '';
    if (!this.mpRoster && P.finished && !timeUp) {
      const key = `duaech-best-${this.track.def ? this.track.def.id : this.mapIdx}-${this.cfg.diff}`;
      let old = Infinity;
      try { old = parseFloat(localStorage.getItem(key)) || Infinity; } catch (e) {}
      if (P.finishTime < old) {
        try { localStorage.setItem(key, String(P.finishTime)); } catch (e) {}
        rec = isFinite(old) ? ` · Kỷ lục mới! (cũ ${fmtTime(old)})` : ' · Kỷ lục đầu tiên của bạn ở đường này';
      } else rec = ` · Kỷ lục ${fmtTime(old)}`;
    }
    document.getElementById('r-title').textContent = timeUp ? 'Hết giờ!' : P.rank === 1 ? 'Bạn về nhất!' : `Bạn về hạng ${P.rank}/${n}`;
    document.getElementById('r-sub').textContent = timeUp
      ? 'Người về nhất đã về đích quá 30 giây, các tay đua còn lại xếp theo quãng đường.'
      : `Thời gian ${fmtTime(P.finishTime)}${rec}`;
    document.getElementById('r-table').innerHTML = `<tr><th>Hạng</th><th>Tay đua</th><th class="fg">Ếch</th><th>Thời gian</th><th>Vòng nhanh</th><th>Kéo trúng</th></tr>${rows.join('')}`;
    document.getElementById('r-note').textContent = est ? 'Dấu ~ là thời gian ước tính cho tay đua chưa về đích.' : '';
  }
}

function boot() {
  const c = document.createElement('canvas');
  const ok = !!(c.getContext('webgl2') || c.getContext('webgl'));
  if (!ok) {
    document.getElementById('loading').innerHTML = '<div>Trình duyệt này không chạy được WebGL nên chưa chơi được game.</div>';
    return;
  }
  window.__game = new Game();
  window.__AIBrain = AIBrain;
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(boot, 20));
else window.addEventListener('load', boot);
