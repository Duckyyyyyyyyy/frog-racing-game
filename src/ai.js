import { CFG } from './config.js';
import { ROAD_HALF, inRange } from './track.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
const PERSONAS = [
  { name: 'hunghang', tongue: 1.35, shortcut: 0.9, trap: 0.8 },
  { name: 'thichtat', tongue: 0.9, shortcut: 1.5, trap: 0.9 },
  { name: 'gaibay', tongue: 0.9, shortcut: 0.9, trap: 1.5 },
  { name: 'binhtinh', tongue: 0.8, shortcut: 1.0, trap: 1.0 },
];

// Bộ não AI: nhìn trước một điểm trên tim đường cộng độ lệch làn riêng
export class AIBrain {
  constructor(r, diff, k) {
    this.r = r;
    this.d = diff;
    this.p = PERSONAS[k % PERSONAS.length];
    this.lane = (Math.random() - 0.5) * 6;
    this.laneTarget = this.lane;
    this.laneT = 0;
    this.useShortcut = false;
    this.shortcutLap = -9;
    this.padK = 0;
    this.jumpHold = 0;
    this.itemHold = 1 + Math.random() * 3;
    this.tongueWait = 0;
    this.reaction = 0;
    this.mudDecision = null;
    this.biteChecked = null;
    this.steerS = 0;
  }

  update(dt) {
    const r = this.r, g = r.game, tr = g.track, inp = r.input, d = this.d;
    inp.jumpDown = false;
    inp.tongue = false;
    inp.item = false;
    if (!g.racing || r.finished) { inp.throttle = g.racing ? 0.6 : 0; inp.steer = 0; inp.jump = false; inp.drift = false; return; }
    const i = r.hint;
    const sp = Math.max(0, r.speed);

    // ---- chọn làn ----
    this.laneT -= dt;
    if (this.laneT <= 0) {
      this.laneT = 3 + Math.random() * 4;
      this.laneTarget = (Math.random() - 0.5) * 8;
    }
    let lane = this.laneTarget;
    // tránh bùn (theo kỹ năng)
    for (const m of tr.mud) {
      const ahead = (m.i0 - i + tr.N) % tr.N;
      if (ahead < 70 || inRange(i, m.i0, m.i1, tr.N)) {
        if (this.mudDecision !== m) { this.mudDecision = m; this.avoidMud = Math.random() < 0.3 + d.skill * 0.7; }
        if (this.avoidMud) lane = m.d0 < 0 ? 3.8 : -3.8;
      }
    }
    // tránh bong bóng
    for (const b of g.combat.bubbles) {
      const q = tr.query(b.x, b.z, i, {});
      const ahead = (q.i - i + tr.N) % tr.N;
      if (ahead > 0 && ahead < 40 && Math.abs(q.d - lane) < 3 && Math.random() < 0.5 + d.skill) lane = q.d > 0 ? q.d - 4 : q.d + 4;
    }
    // né người phía trước
    for (const o of g.racers) {
      if (o === r) continue;
      const dx = o.x - r.x, dz = o.z - r.z;
      const fwd = dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw);
      const lat = dx * Math.cos(r.yaw) - dz * Math.sin(r.yaw);
      if (fwd > 0 && fwd < 8 && Math.abs(lat) < 2 && o.speed < r.speed) lane += lat > 0 ? 2.5 : -2.5;
    }
    lane = clamp(lane, -ROAD_HALF + 1.5, ROAD_HALF - 1.5);
    this.lane += (lane - this.lane) * Math.min(1, dt * 1.5);

    // ---- đường tắt ----
    const lapNow = r.laps;
    const distToA = (tr.sA - i + tr.N) % tr.N;
    if (distToA < 160 && distToA > 30 && this.shortcutLap !== lapNow) {
      this.shortcutLap = lapNow;
      this.useShortcut = Math.random() < d.shortcut * this.p.shortcut;
      this.padK = 0;
    }
    let tx, tz;
    const pads = tr.pads;
    if (this.useShortcut && !this.scActive && distToA < 40 && distToA > 2) { this.scActive = true; this.padK = 0; }
    if (this.scActive && (r.state === 'respawn' || r.state === 'knocked')) { this.scActive = false; this.useShortcut = false; }
    const inShortcut = this.scActive;
    if (inShortcut) {
      const c = tr.chord;
      const along = (r.x - c.ax) * c.ux + (r.z - c.az) * c.uz;
      while (this.padK < pads.length) {
        const pa = (pads[this.padK].x - c.ax) * c.ux + (pads[this.padK].z - c.az) * c.uz;
        if (along > pa - 1.5) this.padK++;
        else break;
      }
      if (this.padK < pads.length) { tx = pads[this.padK].x; tz = pads[this.padK].z; }
      else {
        const p = tr.pos(tr.sB + 30, 0);
        tx = p.x; tz = p.z;
      }
      if (along > c.len + 2) { this.scActive = false; this.useShortcut = false; }
    } else {
      const look = clamp(10 + sp * 0.55, 10, 25);
      const j = (i + Math.round(look / tr.step)) % tr.N;
      const p = tr.pos(j, this.lane);
      tx = p.x; tz = p.z;
    }
    const a = angDiff(Math.atan2(tx - r.x, tz - r.z) - r.yaw);
    let steer = clamp(-a * 2.6, -1, 1);
    this.steerS += (steer - this.steerS) * Math.min(1, dt * (6 + d.skill * 8));
    inp.steer = this.steerS;
    inp.throttle = Math.abs(a) > 0.7 && sp > 14 ? 0 : 1;

    // ---- trượt bụng ở cua dài ----
    const curv = tr.curvature(i, Math.round(35 / tr.step));
    const off = r.q && isFinite(r.q.d) ? r.q.d : 0;
    if (!inShortcut && d.skill > 0.3 && Math.abs(curv) > 0.45 && sp > 18 && r.grounded && Math.abs(off) < 3.5) {
      if (!r.drifting && Math.random() < d.skill * dt * 3) inp.drift = true;
    }
    if (r.drifting) {
      const want = d.skill > 0.7 ? CFG.drift2 + 0.05 : CFG.drift1 + 0.05;
      inp.drift = !(r.driftT > want && Math.abs(curv) < 0.5) && r.driftT < 2.4;
      if (Math.abs(tr.curvature(i, 8)) < 0.05 && r.driftT > CFG.drift1) inp.drift = false;
      // trôi ra sát mép thì thôi trượt
      if (Math.abs(off) > ROAD_HALF - 2) inp.drift = false;
    } else if (Math.abs(curv) <= 0.45) inp.drift = false;

    // ---- nhảy ----
    if (this.jumpHold > 0) {
      this.jumpHold -= dt;
      inp.jump = this.jumpHold > 0;
    } else inp.jump = false;
    const wantJump = (hold) => {
      if (r.grounded && !r.charging && this.jumpHold <= 0) {
        inp.jumpDown = true;
        inp.jump = true;
        this.jumpHold = hold;
      }
    };
    // cành tre
    for (const b of g.world.bars) {
      const ahead = ((b.i - i + tr.N) % tr.N) * tr.step;
      if (ahead > sp * 0.12 && ahead < sp * 0.2 + 1) {
        if (this.barDecided !== b.i) { this.barDecided = b.i; this.barOk = Math.random() < 0.55 + d.skill * 0.45; }
        if (this.barOk) wantJump(0.05);
      }
    }
    // côn trùng
    const ins = g.insects.ahead(r, 12);
    if (ins && ins.fwd > sp * 0.2 && ins.fwd < sp * 0.32 + 1 && Math.random() < 0.25 + d.skill * 0.6) wantJump(ins.b.type === 'mosq' ? 0.45 : 0.15);
    // nhảy đôi khi đang bay thấp trên đường tắt
    if (!r.grounded && r.doubleJump && inShortcut && r.y < 0.4 && r.vy < 0) inp.jumpDown = true;

    // ---- né / cắn lưỡi ----
    const sh = r.incoming;
    if (sh) {
      const eta = g.combat.eta(sh);
      if (this.biteChecked !== sh.tongue) {
        if (eta < CFG.tongue.biteWindow && eta > 0.02) {
          this.biteChecked = sh.tongue;
          if (r.tongue.state === 'idle' && r.tongue.cd <= 0 && Math.random() < d.bite) g.combat.bite(r, sh);
          else if (Math.random() < d.dodge) wantJump(0.35);
        }
      }
    } else this.biteChecked = null;

    // ---- phóng lưỡi ----
    if (r.tongue.state === 'idle' && r.tongue.cd <= 0) {
      const tgt = g.combat.findTarget(r, 0, r.magicReady);
      if (tgt && tgt.state === 'ride' && tgt.immuneT <= 0) {
        this.tongueWait += dt;
        if (this.tongueWait > d.delay && Math.random() < d.tongueChance * this.p.tongue * dt * 1.6) {
          inp.tongue = true;
          this.tongueWait = 0;
        }
      } else this.tongueWait = 0;
    }

    // ---- vật phẩm ----
    if (r.item && r.rollT <= 0) {
      this.itemHold -= dt;
      const it = r.item;
      let use = false, back = false;
      if (it === 'shield') use = this.itemHold < 0 || !!r.incoming;
      else if (it === 'magic') use = this.itemHold < 0;
      else if (it === 'mushroom' || it === 'triple') use = (this.itemHold < 0 && Math.abs(curv) < 0.3) || r.surface === 'mud';
      else if (it === 'seed') {
        for (const o of g.racers) {
          if (o === r || o.state !== 'ride') continue;
          const dx = o.x - r.x, dz = o.z - r.z, dd = Math.hypot(dx, dz);
          const aa = Math.abs(angDiff(Math.atan2(dx, dz) - r.yaw));
          if (dd < 45 && aa < 0.1) use = true;
          if (dd < 25 && Math.abs(Math.PI - aa) < 0.08 && Math.random() < 0.3) { use = true; back = true; }
        }
        if (this.itemHold < -8) use = true;
      } else if (it === 'bubble') {
        for (const o of g.racers) {
          if (o === r) continue;
          const dx = o.x - r.x, dz = o.z - r.z, dd = Math.hypot(dx, dz);
          const aa = Math.abs(angDiff(Math.atan2(dx, dz) - r.yaw));
          if (dd < 18 && aa > 2.4 && Math.random() < dt * 2 * this.p.trap) use = true;
        }
        if (this.itemHold < -10) use = true;
      }
      if (use) {
        inp.item = true;
        inp.back = back;
        this.itemHold = 1 + Math.random() * 3;
      }
    }
  }
}
