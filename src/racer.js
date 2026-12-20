import * as THREE from 'three';
import { CFG, frogStats } from './config.js';
import { makeFrog, makeRider, glow } from './models.js';
import { ROAD_HALF, VERGE_END, PAD_Y, inRange } from './track.js';
import { mergeSiblings, collectRefs } from './merge.js';
import { toonMat, outlineMat, addOutlines } from './toon.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export class Racer {
  constructor(game, idx, frog, rider, isPlayer, diff) {
    this.game = game;
    this.idx = idx;
    this.frog = frog;
    this.rider = rider;
    this.name = rider.name;
    this.isPlayer = isPlayer;
    this.diff = diff;
    this.st = frogStats(frog);
    this.q = {};
    this.hint = -1;
    // trạng thái chuyển động
    this.x = 0; this.z = 0; this.y = 0; this.vy = 0; this.yaw = 0; this.speed = 0;
    this.kx = 0; this.kz = 0; // đẩy ngang do va chạm
    this.grounded = true;
    this.surface = 'road';
    this.coyoteT = 0; this.bufferT = 0;
    this.charging = false; this.chargeT = 0;
    this.drifting = false; this.driftDir = 0; this.driftT = 0;
    this.boostT = 0; this.boostAmt = 0;
    this.state = 'ride'; // ride | knocked | respawn
    this.knockT = 0; this.knockDur = 1; this.remountUsed = false;
    this.staggerT = 0; this.spinT = 0; this.stunT = 0; this.slipT = 0;
    this.immuneT = 0; this.lastHitT = -99;
    this.shieldT = 0;
    this.flyStacks = 0; this.flyT = 0;
    this.doubleJump = false; this.mosqT = 0;
    this.lastPad = null;
    this.airT = 0;
    this.lastSafeI = 0;
    this.respT = 0;
    // đua
    this.laps = -1; this.cps = [true, true, true]; this.dist = 0; this.prevS = 0;
    this.finished = false; this.finishTime = 0; this.lapTimes = [];
    this.rank = idx + 1;
    // lưỡi
    this.tongue = { state: 'idle', t: 0, cd: 0, cdMax: 1, target: null, tipX: 0, tipY: 0, tipZ: 0, dirX: 0, dirZ: 1, len: 0, hit: false, magic: false };
    this.incoming = null; // lưỡi của ai đang bay tới mình
    this.remote = false; // tay đua do máy khác điều khiển (chơi cùng bạn bè)
    this.snaps = [];
    this.magicReady = false;
    // vật phẩm
    this.item = null; this.itemCount = 0; this.rollT = 0; this.rollItem = null;
    // hình
    this.buildVisual(idx);
    this.prev = { x: 0, y: 0, z: 0, yaw: 0 };
    this.anim = { phase: Math.random() * 6, squash: 0, lean: 0, driftVis: 0, blinkT: 2 + Math.random() * 3, spin: 0, pitch: 0, cheek: 0 };
    this.input = { throttle: 0, steer: 0, jump: false, jumpDown: false, drift: false, tongue: false, item: false, back: false };
  }

  buildVisual(idx) {
    const frog = makeFrog(this.frog, idx * 7 + 3, this.rider.dot);
    this.vis = frog;
    this.root = new THREE.Group();
    this.root.add(frog.group);
    frog.group.scale.setScalar(0.92);
    const rider = makeRider(this.rider);
    this.riderVis = rider;
    frog.seat.add(rider.group);
    rider.group.position.set(0, 0.2, -0.05);
    rider.group.scale.setScalar(1.1);
    // lưỡi
    const tmat = toonMat({ color: 0xff7d9c, emissive: 0x3a0a14, emissiveIntensity: 1, rim: 0.4 });
    const tg = new THREE.CylinderGeometry(0.11, 0.11, 1, 10, 1, true);
    tg.translate(0, 0.5, 0);
    tg.rotateX(Math.PI / 2);
    this.tongueMesh = new THREE.Mesh(tg, tmat);
    this.tongueMesh.visible = false;
    this.tongueTip = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), tmat);
    this.tongueTip.visible = false;
    // bóng tròn dưới chân cho mức đồ họa Thấp (khi tắt bóng đổ thật)
    const bg = new THREE.CircleGeometry(1.5, 20);
    bg.rotateX(-Math.PI / 2);
    this.blob = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ map: glow(), color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }));
    this.blob.renderOrder = 1;
    // gộp các mảnh tĩnh cùng chất liệu của ếch và người cưỡi
    const keep = collectRefs(frog, collectRefs(rider));
    // viền đậm kiểu hoạt hình, màu sẫm theo màu da ếch
    const olMat = outlineMat(0x3a2238, 1.6);
    addOutlines(this.root, olMat, keep);
    this.merged = mergeSiblings(this.root, keep);
    this.outlines = [];
    this.root.traverse((o) => { if (o.isMesh && o.material === olMat) this.outlines.push(o); });
    this.olOn = true;
    // chi tiết nhỏ: không đổ bóng, và ẩn khi ở xa camera để đỡ lệnh vẽ
    this.root.updateMatrixWorld(true);
    this.detail = [];
    const ws = new THREE.Vector3();
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      o.getWorldScale(ws);
      const rad = o.geometry.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z);
      if (rad < 0.3 && !this.outlines.includes(o)) { o.castShadow = false; this.detail.push(o); }
    });
    this.lodFar = false;
    this.game.scene.add(this.root, this.tongueMesh, this.tongueTip, this.blob);
  }

  // điểm miệng trên thế giới (theo vị trí vật lý)
  mouth(out) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    out.set(this.x + s * 1.7, this.y + 1.15, this.z + c * 1.7);
    return out;
  }

  get controllable() {
    return this.state === 'ride' && this.stunT <= 0 && this.spinT <= 0 && this.slipT <= 0 && !this.finishedLocked;
  }

  setBoost(amt, dur, kick = true) {
    if (this.boostT <= 0 || amt >= this.boostAmt) this.boostAmt = amt;
    this.boostT = Math.max(this.boostT, dur);
    if (kick) this.speed = Math.max(this.speed, this.st.maxSpeed * (1 + amt * 0.85));
  }

  place(i, d) {
    const tr = this.game.track;
    const p = tr.pos(i, d);
    this.x = p.x; this.z = p.z; this.y = p.y;
    this.yaw = tr.heading(i);
    this.hint = i;
    tr.query(this.x, this.z, i, this.q);
    this.prevS = this.q.s;
    this.lastSafeI = i;
    this.savePrev();
  }

  savePrev() {
    this.prev.x = this.x; this.prev.y = this.y; this.prev.z = this.z; this.prev.yaw = this.yaw;
  }

  // ---------- Bị trúng ----------
  canBeHit() {
    return this.state === 'ride' && this.immuneT <= 0 && !this.finished;
  }
  tryShield() {
    if (this.shieldT > 0) {
      this.shieldT = 0;
      this.game.fx.burst(this.x, this.y + 1.5, this.z, 0x7ccf6a, 26, 6);
      this.game.audio.play('shieldBreak', this);
      if (this.isPlayer) this.game.hud.flash('Lá sen đỡ được một đòn!', 'lime');
      return true;
    }
    return false;
  }
  hitByTongue(shooter) {
    const repeat = this.game.time - this.lastHitT < CFG.tongue.repeatWindow;
    const k = (repeat ? 0.5 : 1) * (1 + this.st.knockMod);
    this.lastHitT = this.game.time;
    this.immuneT = CFG.tongue.immune;
    if (this.grounded) {
      this.knock(CFG.tongue.knockGround * k);
      // giật về phía người bắn
      const dx = shooter.x - this.x, dz = shooter.z - this.z, l = Math.hypot(dx, dz) || 1;
      this.kx += (dx / l) * 6; this.kz += (dz / l) * 6;
    } else {
      this.vy = Math.min(this.vy, -20);
      this.staggerT = CFG.tongue.knockAir * k;
      this.charging = false;
    }
  }
  knock(dur) {
    this.state = 'knocked';
    this.knockT = dur;
    this.knockDur = dur;
    this.remountUsed = false;
    this.speed *= 0.2;
    this.drifting = false;
    this.charging = false;
    this.game.audio.play('knock', this);
    this.game.fx.burst(this.x, this.y + 0.5, this.z, 0xb08a5a, 16, 4);
  }
  spin(dur) {
    this.spinT = dur;
    this.drifting = false;
    this.charging = false;
    this.speed *= 0.6;
    this.game.audio.play('slip', this);
  }

  // Tay đua ở máy khác: chỉ nội suy vị trí từ các gói trạng thái nhận được, trễ khoảng 0,1 giây cho mượt
  netStep(dt) {
    this.savePrev();
    const S = this.snaps;
    if (!S.length) return;
    const T = performance.now() - 110;
    let a = S[0], b = S[S.length - 1];
    if (T >= b.t) { a = b; }
    else if (T <= a.t) { b = a; }
    else for (let k = 0; k < S.length - 1; k++) if (S[k].t <= T && S[k + 1].t >= T) { a = S[k]; b = S[k + 1]; break; }
    const f = b.t > a.t ? (T - a.t) / (b.t - a.t) : 1;
    this.x = lerp(a.x, b.x, f); this.y = lerp(a.y, b.y, f); this.z = lerp(a.z, b.z, f);
    let dy = b.yaw - a.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw = a.yaw + dy * f;
    if (this.tongue.cd > 0) this.tongue.cd = Math.max(0, this.tongue.cd - dt);
  }

  // ---------- Một bước mô phỏng ----------
  step(dt) {
    const g = this.game, tr = g.track, inp = this.input;
    this.savePrev();
    const T = (k) => { if (this[k] > 0) this[k] = Math.max(0, this[k] - dt); };
    T('boostT'); T('staggerT'); T('spinT'); T('stunT'); T('slipT'); T('immuneT'); T('shieldT'); T('coyoteT'); T('bufferT');
    if (this.flyT > 0) { this.flyT -= dt; if (this.flyT <= 0) this.flyStacks = 0; }
    if (this.mosqT > 0) { this.mosqT -= dt; if (this.mosqT <= 0) this.doubleJump = false; }
    if (this.tongue.cd > 0) this.tongue.cd = Math.max(0, this.tongue.cd - dt);
    if (this.rollT > 0) {
      this.rollT -= dt;
      if (this.rollT <= 0) { this.item = this.rollItem; this.itemCount = this.item === 'triple' ? 3 : 1; g.audio.play('itemGet', this); }
    }

    if (this.state === 'respawn') return this.stepRespawn(dt);

    const st = this.st;
    const surf = tr.surface(this.x, this.z, this.hint, this.q);
    this.hint = surf.i;
    this.groundY = Math.max(surf.h, 0.02);
    const ctrl = this.controllable && g.racing;
    const knocked = this.state === 'knocked';

    // --- tốc độ mục tiêu ---
    let mult = 1;
    const kind = this.grounded ? surf.kind : 'air';
    this.surface = kind;
    if (kind === 'mud') mult = CFG.mudMult;
    else if (kind === 'grass') mult = CFG.grassMult;
    else if (kind === 'pad') mult = CFG.padMult;
    let maxV = st.maxSpeed * mult * (this.diff ? this.diff.speed * (this.rubber || 1) : 1) * (this.catchup || 1);
    if (this.boostT > 0) maxV *= 1 + this.boostAmt;
    if (this.charging) maxV *= CFG.chargeSlow;
    if (this.staggerT > 0) maxV *= 0.7;

    let throttle = ctrl ? inp.throttle : 0;
    let steer = ctrl ? inp.steer : 0;
    if (this.finished) { throttle = 0.6; steer = this.autoSteer(); maxV = st.maxSpeed * 0.6; }
    if (knocked) {
      // ếch tự chạy chậm theo đường chờ người cưỡi leo lại
      steer = this.autoSteer();
      throttle = 1;
      maxV = st.maxSpeed * lerp(0.2, 0.6, 1 - this.knockT / this.knockDur);
      if (this.isPlayer && inp.jumpDown && !this.remountUsed && this.knockT < this.knockDur * 0.6 && this.knockT > 0.1) {
        this.remountUsed = true;
        this.knockT = Math.max(0, this.knockT - 0.4);
        g.hud.flash('Leo lên nhanh!', 'lime');
      }
      this.knockT -= dt;
      if (this.knockT <= 0) { this.state = 'ride'; this.immuneT = Math.max(this.immuneT, 0.6); }
    }
    if (this.spinT > 0) { maxV *= 0.5; this.anim.spin += dt * 14; }
    if (this.stunT > 0) maxV *= 0.6;

    const accel = st.maxSpeed / st.accelTime;
    if (throttle > 0) {
      if (this.speed < maxV) this.speed = Math.min(maxV, this.speed + accel * throttle * dt * (this.speed < 0 ? 2.5 : 1));
    } else if (throttle < 0) {
      if (this.grounded) {
        if (this.speed > 0) this.speed = Math.max(0, this.speed - 34 * dt);
        else this.speed = Math.max(-8, this.speed - 10 * dt);
      }
    } else if (this.grounded) {
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 6 * dt);
    }
    if (this.speed > maxV) this.speed -= Math.min(this.speed - maxV, (this.grounded ? 20 : 3) * dt);

    // --- lái ---
    const sp = Math.abs(this.speed);
    let rate = lerp(CFG.turnLow, CFG.turnHigh, clamp(sp / 28, 0, 1)) * DEG * st.turnMult;
    const auth = Math.min(1, sp / 5);
    if (!this.grounded) rate *= CFG.airSteer + (this.drifting ? 0.4 : 0);
    let effSteer = steer;
    if (this.drifting) {
      // vẫn bẻ thẳng lại được khi đang trượt
      effSteer = this.driftDir * 0.5 + steer * 0.62;
      rate *= 1.18;
    }
    if (this.staggerT > 0) effSteer += Math.sin(g.time * 13) * 0.25;
    this.yaw -= effSteer * rate * auth * dt * (this.speed >= 0 ? 1 : -1);

    // --- trượt bụng ---
    if (ctrl && inp.drift && this.grounded && !this.drifting && Math.abs(steer) > 0.3 && this.speed > 12 && !this.charging) {
      this.drifting = true; this.driftDir = Math.sign(steer); this.driftT = 0;
      g.audio.play('driftStart', this);
    }
    if (this.drifting) {
      if (this.grounded) this.driftT += dt;
      if (!inp.drift || this.speed < 8 || !ctrl) {
        const lvl = this.driftT >= CFG.drift2 ? 2 : this.driftT >= CFG.drift1 ? 1 : 0;
        if (lvl && ctrl) {
          const [a, d] = lvl === 2 ? CFG.drift2Boost : CFG.drift1Boost;
          this.setBoost(a, d);
          g.audio.play('boost', this);
          g.fx.burst(this.x, this.y + 0.4, this.z, lvl === 2 ? 0xf28fb0 : 0xf5c451, 18, 5);
        }
        this.drifting = false;
      }
    }

    // --- nhảy ---
    const jm = Math.sqrt(st.jumpMult * (1 + CFG.fly.jumpPerStack * this.flyStacks));
    if (ctrl && inp.jumpDown) {
      if (this.grounded || this.coyoteT > 0) {
        this.charging = true; this.chargeT = 0;
        g.audio.play('charge', this);
      } else if (this.doubleJump) {
        this.doubleJump = false; this.mosqT = 0;
        this.vy = Math.max(this.vy, CFG.jumpTap * 1.2 * jm);
        g.fx.burst(this.x, this.y, this.z, 0x7fd8ff, 14, 4);
        g.audio.play('jump2', this);
        if (this.isPlayer) g.hud.flash('Nhảy đôi!', 'cyan');
      } else {
        this.bufferT = CFG.perfectWindow;
      }
    }
    if (this.charging) {
      if (!ctrl) this.charging = false;
      else {
        this.chargeT += dt;
        if (!this.grounded && this.coyoteT <= 0) this.charging = false;
        else if (!inp.jump) this.doJump(jm);
      }
    }

    // --- di chuyển ngang ---
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.x += (s * this.speed + this.kx) * dt;
    this.z += (c * this.speed + this.kz) * dt;
    const kd = Math.exp(-dt * 5);
    this.kx *= kd; this.kz *= kd;

    // --- di chuyển dọc ---
    let s2 = tr.surface(this.x, this.z, this.hint, this.q);
    this.hint = s2.i;
    // bờ đầm giữ ếch lại: chạy sát mép chỉ bị chậm, không rơi (trừ lối vào đường tắt lá sen)
    if (s2.kind === 'deep' && !tr.inShortcut(this.x, this.z) && (this.grounded || (this.y > -0.3 && Math.abs(s2.d) < VERGE_END + 2.5))) {
      s2 = this.bank(s2, dt);
    }
    if (this.grounded) {
      if (s2.kind === 'deep' || s2.h < this.y - 0.4) {
        this.grounded = false;
        this.coyoteT = CFG.coyote;
        this.vy = 0;
      } else {
        this.y = s2.h;
        if (s2.kind === 'pad' && s2.pad !== this.lastPad) this.padBounce(s2.pad);
        else if (s2.kind === 'road' || s2.kind === 'grass' || s2.kind === 'mud') { this.lastPad = null; this.lastSafeI = s2.i; this.respawnedOnPad = false; }
      }
    }
    if (!this.grounded) {
      this.airT += dt;
      let grav = CFG.gravity * (this.vy < 0 ? st.gravityMult : 1);
      if (ctrl && inp.throttle < 0 && this.vy < 4) grav *= 2;
      this.vy -= grav * dt;
      this.y += this.vy * dt;
      if (this.y <= s2.h && this.vy <= 0 && s2.kind !== 'deep') this.land(s2);
      else if (s2.kind === 'deep' && this.y < -0.55) this.fallInWater();
    }

    // --- cành tre ---
    const prevI = this.prevI ?? s2.i;
    for (const b of g.world.bars) {
      if (prevI !== s2.i && inRange(b.i, prevI + 1, s2.i, tr.N) && Math.abs(s2.d) < ROAD_HALF + 2 && this.y < b.y + 0.15 && this.state !== 'respawn') {
        this.speed *= 1 - CFG.barLoss;
        this.vy = Math.max(this.vy, 4);
        if (this.grounded) { this.grounded = false; }
        this.staggerT = Math.max(this.staggerT, 0.5);
        g.audio.play('thunk', this);
        g.fx.burst(this.x, this.y + 0.6, this.z, 0xc9b25a, 10, 4);
        if (this.isPlayer) g.hud.flash('Vấp cành tre!', 'red');
      }
    }
    this.prevI = s2.i;

    // --- tiến độ vòng ---
    this.updateProgress(s2.s);
  }

  // Chạm bờ đầm: đẩy về mép cỏ, quay mũi theo đường và mất chút tốc độ
  bank(s2, dt) {
    const tr = this.game.track;
    const side = Math.sign(s2.d) || 1;
    const p = tr.pos(s2.i, side * (VERGE_END - 0.25));
    this.x = p.x; this.z = p.z;
    const head = tr.heading(s2.i);
    let da = head - this.yaw;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    // chỉ xoay phần mũi đang chĩa ra ngoài nước
    this.yaw += da * Math.min(1, dt * 6);
    this.speed *= 1 - Math.min(0.5, dt * 1.6);
    this.kx *= 0.5; this.kz *= 0.5;
    if (!this.grounded && this.vy <= 0 && this.y < 0.4) { this.grounded = true; this.vy = 0; }
    if (this.isPlayer && (this.game.time - (this.bankFx || -9)) > 0.4) {
      this.bankFx = this.game.time;
      this.game.fx.splash(this.x + Math.sin(this.yaw + side * 1.2) * 1.5, 0.1, this.z + Math.cos(this.yaw + side * 1.2) * 1.5, 6);
    }
    const s = tr.surface(this.x, this.z, s2.i, this.q);
    this.hint = s.i;
    return s;
  }

  autoSteer() {
    const tr = this.game.track;
    const j = (this.hint + 14) % tr.N;
    const tx = tr.px[j] - this.x, tz = tr.pz[j] - this.z;
    let a = Math.atan2(tx, tz) - this.yaw;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return clamp(-a * 2.5, -1, 1);
  }

  doJump(jm) {
    const f = clamp(this.chargeT / CFG.chargeTime, 0, 1);
    this.charging = false;
    this.grounded = false;
    this.coyoteT = 0;
    this.vy = lerp(CFG.jumpTap, CFG.jumpFull, f) * jm;
    this.speed = Math.min(this.speed + CFG.jumpFwd * (0.4 + 0.6 * f), Math.max(this.speed, this.st.maxSpeed * (this.diff ? this.diff.speed : 1)));
    this.anim.squash = -0.6;
    this.airT = 0;
    this.game.audio.play(f > 0.6 ? 'jumpBig' : 'jump', this);
    this.game.fx.dust(this.x, this.y, this.z, 8);
  }

  padBounce(pad) {
    // lá sen nảy vừa đủ để tới lá kế tiếp ở tốc độ hiện tại
    const g = CFG.gravity * this.st.gravityMult;
    // nhắm sẵn lá kế tiếp (hoặc bờ bên kia) để chuỗi lá sen dễ đi như game arcade
    const tr = this.game.track, pads = tr.pads, k = pads.indexOf(pad);
    let nx, nz;
    if (k >= 0 && k < pads.length - 1) { nx = pads[k + 1].x; nz = pads[k + 1].z; }
    else { const c = tr.chord; nx = c.bx + c.ux * 4; nz = c.bz + c.uz * 4; }
    const want = Math.atan2(nx - pad.x, nz - pad.z);
    let da = want - this.yaw;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < 1.1) this.yaw += da;
    if (this.speed < 14) this.speed = 14;
    const dist = Math.hypot(nx - this.x, nz - this.z);
    const T = clamp(dist, 8, 18) / Math.max(this.speed, 8);
    this.vy = clamp((g * T) / 2 + 0.4, 6.5, 13);
    this.grounded = false;
    this.lastPad = pad;
    this.airT = 0;
    this.anim.squash = 0.7;
    this.game.world.squashPad(pad);
    this.game.audio.play('pad', this);
    this.game.fx.splash(pad.x, 0.2, pad.z, 10);
  }

  land(surf) {
    const impact = -this.vy;
    this.y = surf.h;
    this.vy = 0;
    this.grounded = true;
    this.anim.squash = Math.min(1, impact / 16);
    // đáp chuẩn chỉ tính khi bay đủ lâu và không quá dày, để nhảy liên tục không thành cách nhanh nhất
    const t = this.game.time;
    if (this.bufferT > 0 && this.state === 'ride' && this.airT >= 0.45 && t - (this.lastPerfect ?? -9) > 2.5) {
      this.bufferT = 0;
      this.lastPerfect = t;
      this.setBoost(CFG.perfectBoost, CFG.perfectDur, false);
      this.game.audio.play('perfect', this);
      this.game.fx.burst(this.x, this.y + 0.3, this.z, 0xa8e05f, 16, 5);
      if (this.isPlayer) this.game.hud.big('ĐÁP CHUẨN!', 'lime');
    } else if (impact > 6) {
      this.game.audio.play('land', this);
    }
    if (impact > 5) this.game.fx.dust(this.x, this.y, this.z, Math.min(14, impact | 0));
    if (surf.kind === 'pad') this.padBounce(surf.pad);
    else { this.lastPad = null; if (surf.kind !== 'deep') { this.lastSafeI = surf.i; this.respawnedOnPad = false; } }
  }

  fallInWater() {
    const g = this.game;
    this.falls = (this.falls || 0) + 1;
    this.state = 'respawn';
    this.respT = 0;
    this.speed = 0;
    this.charging = false;
    this.drifting = false;
    this.splashX = this.x; this.splashZ = this.z;
    g.fx.splash(this.x, 0.1, this.z, 30);
    g.audio.play('splash', this);
    const tr = g.track;
    let i = this.lastSafeI;
    // nếu rơi ở đường tắt thì đặt lại đầu đường tắt
    // rơi giữa đường tắt: cò thả lại lên lá sen vừa chạm
    // rơi hai lần liền từ cùng một chỗ thì cò đưa về đầu đường tắt như cũ
    this.padFalls = this.respawnedOnPad ? (this.padFalls || 0) + 1 : 0;
    this.respPad = this.lastPad && tr.inShortcut(this.x, this.z) && this.padFalls < 2 ? this.lastPad : null;
    this.respawnedOnPad = false;
    if (inRange(i, tr.sA - 10, tr.sB + 5, tr.N) && this.lastPad && !this.respPad) i = tr.sA - 12;
    this.respI = (i - 4 + tr.N) % tr.N;
    g.spawnStork(this);
    if (this.isPlayer) g.hud.flash('Rơi xuống đầm! Cò đang tha bạn về…', 'cyan');
  }

  stepRespawn(dt) {
    const tr = this.game.track;
    this.respT += dt;
    const t = this.respT;
    const rp = this.respPad;
    const p = rp ? { x: rp.x, y: PAD_Y, z: rp.z } : tr.pos(this.respI, 0);
    const head = rp ? Math.atan2(tr.chord.ux, tr.chord.uz) : tr.heading(this.respI);
    if (t < 0.5) {
      this.y = lerp(this.y, -1.2, dt * 6);
    } else if (t < 1.6) {
      const f = (t - 0.5) / 1.1;
      const e = f * f * (3 - 2 * f);
      this.x = lerp(this.splashX, p.x, e);
      this.z = lerp(this.splashZ, p.z, e);
      this.y = lerp(-0.6, p.y + 2, Math.min(1, f * 2.5)) + Math.sin(f * Math.PI) * 6;
      let dy = head - this.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.yaw += dy * Math.min(1, dt * 4);
    } else {
      this.x = p.x; this.z = p.z;
      this.y = lerp(this.y, p.y, Math.min(1, dt * 10));
    }
    if (t >= CFG.respawnTime) {
      this.state = 'ride';
      this.grounded = true;
      this.y = p.y;
      this.vy = 0;
      this.yaw = head;
      if (!rp) this.hint = this.respI;
      else {
        this.respawnedOnPad = true;
        // ếch máy đi tiếp các lá sen còn lại
        if (this.ai) { this.ai.scActive = true; this.ai.useShortcut = true; this.ai.padK = tr.pads.indexOf(rp) + 1; }
      }
      this.respPad = null;
      this.speed = 4;
      this.immuneT = 1.5;
      this.lastPad = null;
      tr.query(this.x, this.z, this.hint, this.q);
    }
    this.updateProgress(tr.query(this.x, this.z, this.hint, this.q).s);
  }

  updateProgress(s) {
    const g = this.game, L = g.track.length;
    const ds = s - this.prevS;
    if (ds < -L / 2) {
      // qua vạch đích theo chiều tiến
      if (this.cps.every(Boolean)) {
        this.laps++;
        this.cps = [false, false, false];
        if (this.laps >= 1) this.lapTimes.push(g.raceTime);
        g.onLap(this);
      }
    } else if (ds > L / 2) {
      // chạy lùi qua vạch
      this.laps--;
      this.cps = [true, true, true];
    } else {
      const cpS = g.cpS;
      for (let k = 0; k < cpS.length; k++) {
        if (!this.cps[k] && (k === 0 || this.cps[k - 1]) && this.prevS < cpS[k] && s >= cpS[k]) this.cps[k] = true;
      }
    }
    this.prevS = s;
    this.dist = this.laps * L + s;
  }

  // ---------- Hình ảnh ----------
  render(alpha, dt, time) {
    const a = this.anim, v = this.vis;
    const x = lerp(this.prev.x, this.x, alpha), y = lerp(this.prev.y, this.y, alpha), z = lerp(this.prev.z, this.z, alpha);
    let yaw = this.prev.yaw + (((this.yaw - this.prev.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * alpha;
    this.root.position.set(x, y, z);
    const cam = this.game.camera.position;
    const far = (cam.x - x) ** 2 + (cam.z - z) ** 2 > 55 * 55;
    if (far !== this.lodFar) {
      this.lodFar = far;
      for (const o of this.detail) o.layers.set(far ? 1 : 0);
    }
    const olDist = this.game.level === 'low' ? 26 : this.game.level === 'medium' ? 60 : 90;
    const olOn = (cam.x - x) ** 2 + (cam.z - z) ** 2 < olDist * olDist;
    if (olOn !== this.olOn) {
      this.olOn = olOn;
      for (const o of this.outlines) o.visible = olOn;
    }
    const blobOn = this.game.level === 'low' && this.state !== 'respawn';
    this.blob.visible = blobOn;
    if (blobOn) {
      const gy = this.groundY ?? y;
      const hgt = Math.max(0, y - gy);
      this.blob.position.set(x, gy + 0.05, z);
      this.blob.scale.setScalar(Math.max(0.4, 1 - hgt * 0.12));
      this.blob.material.opacity = Math.max(0.12, 0.5 - hgt * 0.06);
    }
    a.driftVis = lerp(a.driftVis, this.drifting ? -this.driftDir * 0.42 : 0, Math.min(1, dt * 8));
    const steer = this.state === 'ride' ? this.input.steer : 0;
    a.lean = lerp(a.lean, steer * Math.min(1, Math.abs(this.speed) / 20) * 0.16, Math.min(1, dt * 6));
    this.root.rotation.set(0, yaw + a.driftVis + a.spin, 0);
    if (this.spinT <= 0) a.spin = a.spin % (Math.PI * 2) * Math.exp(-dt * 8);
    // nghiêng theo vận tốc dọc
    const targetPitch = this.grounded ? 0 : clamp(-this.vy * 0.03, -0.4, 0.35);
    a.pitch = lerp(a.pitch, targetPitch, Math.min(1, dt * 8));
    v.group.rotation.set(a.pitch, 0, a.lean);
    // nhịp chạy: nảy, co giãn kiểu hoạt hình
    const sp = Math.abs(this.speed);
    const moving = this.grounded && sp > 1 && this.state !== 'respawn';
    a.phase += dt * (moving ? 4 + sp * 0.32 : 2.2);
    a.t = (a.t || 0) + dt;
    const hop = moving ? Math.abs(Math.sin(a.phase)) : 0;
    a.squash = lerp(a.squash, 0, Math.min(1, dt * 9));
    const charge = this.charging ? clamp(this.chargeT / CFG.chargeTime, 0, 1) : 0;
    // bay lên thì dài ra, rơi xuống hơi tròn lại
    const airStretch = this.grounded ? 0 : clamp(this.vy * 0.022, -0.1, 0.24);
    a.stretch = lerp(a.stretch || 0, airStretch, Math.min(1, dt * 10));
    const contact = moving ? Math.pow(1 - hop, 4) * Math.min(1, sp / 14) * 0.35 : 0;
    const breathe = moving || !this.grounded ? 0 : Math.sin(a.t * 2.6) * 0.06;
    const sq = a.squash + charge * 0.42 + contact - a.stretch * 1.6 - breathe;
    v.rig.position.y = hop * Math.min(0.45, sp * 0.02) - charge * 0.25;
    v.rig.scale.set(1 + sq * 0.13, 1 - sq * 0.2, 1 + sq * 0.08);
    // đầu lắc theo nhịp, nghiêng vào khúc cua, ngẩng lên khi bay
    const hd = v.head.rotation;
    hd.x = lerp(hd.x, moving ? -Math.cos(a.phase * 2) * 0.07 : this.grounded ? Math.sin(a.t * 1.3) * 0.05 : -0.18 + a.stretch * -0.4, Math.min(1, dt * 10));
    hd.z = lerp(hd.z, -a.lean * 1.2 + (moving ? 0 : Math.sin(a.t * 0.9) * 0.07), Math.min(1, dt * 8));
    hd.y = lerp(hd.y, steer * 0.22, Math.min(1, dt * 6));
    // chân
    const airPose = this.grounded ? 0 : 1;
    for (const l of v.legs) {
      const stride = moving ? Math.sin(a.phase) * 0.55 : 0;
      l.hip.rotation.x = lerp(-0.15 + stride * 0.6 - charge * 0.3, 0.95, airPose);
      l.knee.rotation.x = lerp(0.2 - stride * 0.8 + charge * 0.5, -1.0, airPose);
      l.hip.rotation.z = lerp(0, l.side * 0.25, airPose);
    }
    for (const ar of v.arms) {
      ar.g.rotation.x = moving ? Math.sin(a.phase + Math.PI) * 0.55 : lerp(Math.sin(a.t * 2.6 + ar.side) * 0.05, -0.9, airPose);
      ar.g.rotation.z = lerp(0, -ar.side * 0.35, airPose);
    }
    // mắt: chớp, nheo cười khi đang tăng tốc
    a.blinkT -= dt;
    const blink = a.blinkT < 0.12;
    if (a.blinkT < 0) a.blinkT = 2 + Math.random() * 4;
    const happy = this.boostT > 0 || this.finished;
    const lidTarget = blink ? 1.5 : happy ? 0.45 : this.stunT > 0 || this.spinT > 0 ? 0.9 : -1.3;
    a.lid = lerp(a.lid ?? -1.3, lidTarget, Math.min(1, dt * (blink ? 40 : 12)));
    for (const e of v.eyes) e.lid.rotation.x = a.lid;
    // đuôi đung đưa, tai thỏ phập phồng, cánh chim xòe khi bay
    if (v.tail) { v.tail.rotation.y = Math.sin(a.t * (moving ? 9 : 3)) * (moving ? 0.35 : 0.2); v.tail.rotation.x = -airPose * 0.3; }
    if (v.ears) for (const e of v.ears) e.g.rotation.x = -0.35 - airPose * 0.5 + (moving ? Math.sin(a.phase * 2) * 0.12 : 0);
    if (v.wings) {
      a.wing = lerp(a.wing || 0, airPose, Math.min(1, dt * 7));
      const flap = a.wing * Math.sin(a.t * 11) * 0.45;
      for (const w of v.wings) {
        w.g.rotation.z = w.side * lerp(-1.1, 0.4 + flap, a.wing);
        w.g.rotation.y = w.side * lerp(0.55, 0.1, a.wing);
      }
    }
    // cờ phía sau yên bay phần phật
    if (v.flag) v.flag.rotation.y = Math.sin(a.t * (7 + sp * 0.25)) * (0.18 + Math.min(0.4, sp * 0.012));
    // má phồng khi ăn
    a.cheek = Math.max(0, a.cheek - dt * 1.6);
    for (const ch of v.cheeks) ch.scale.setScalar(0.01 + a.cheek * 0.32);
    // há miệng khi lưỡi bay
    const open = this.tongue.state === 'idle' ? 0 : this.tongue.state === 'windup' ? this.tongue.t / CFG.tongue.windup : 1;
    v.jaw.rotation.x = open * 0.35;
    v.jaw.position.y = -0.16 - open * 0.1;
    // vầng sáng buff nhảy
    v.bellyGlow.material.opacity = this.flyStacks ? 0.25 + 0.15 * this.flyStacks + Math.sin(time * 6) * 0.08 : this.doubleJump ? 0.35 : 0;
    v.bellyGlow.material.color.set(this.doubleJump && !this.flyStacks ? 0x7fd8ff : 0xa8e05f);
    v.shield.visible = this.shieldT > 0;
    if (v.shield.visible) v.shield.rotation.y = time * 0.8;
    // người cưỡi
    const r = this.riderVis;
    if (this.state === 'knocked') {
      const f = 1 - this.knockT / this.knockDur;
      // văng ra sau, lăn, rồi nhảy lại lên yên
      if (f < 0.35) {
        const u = f / 0.35;
        r.group.position.set(u * 1.6, 0.12 + Math.sin(u * Math.PI) * 2.2 - u * 2.1, -0.05 - u * 3.2);
        r.group.rotation.set(-u * Math.PI * 2, 0, u * 0.8);
      } else if (f < 0.75) {
        const u = (f - 0.35) / 0.4;
        r.group.position.set(1.6 + Math.sin(u * 6) * 0.1, -1.98, -3.25 + u * 0.4);
        r.group.rotation.set(-Math.PI / 2 + Math.sin(u * 10) * 0.1, 0, 0.8);
      } else {
        const u = (f - 0.75) / 0.25;
        r.group.position.set(lerp(1.6, 0, u), lerp(-1.98, 0.12, u) + Math.sin(u * Math.PI) * 2, lerp(-2.85, -0.05, u));
        r.group.rotation.set(lerp(-Math.PI / 2, 0, u), 0, lerp(0.8, 0, u));
      }
    } else {
      // người cưỡi nảy theo ếch (trễ nhịp một chút), nghiêng người khi chạy nhanh
      const rb = moving ? Math.abs(Math.sin(a.phase - 0.7)) * Math.min(0.14, sp * 0.007) : Math.sin(a.t * 2.6 + 0.6) * 0.015;
      r.group.position.set(0, 0.12 + rb, -0.05);
      r.group.rotation.set(this.grounded ? 0.06 + Math.min(0.14, sp * 0.005) : -0.18, 0, -a.lean * 1.5 - a.driftVis * 0.3);
      r.head.rotation.set(moving ? Math.sin(a.phase * 2 - 1) * 0.06 : Math.sin(a.t * 1.1) * 0.05, steer * 0.35, -a.lean * 0.8);
      const flick = this.immuneT > 0 && Math.floor(time * 12) % 2 === 0;
      r.group.visible = !flick;
      // giơ tay reo khi tăng tốc, về đích hoặc bay cao
      const cheer = happy || (!this.grounded && this.vy > 6) ? 1 : 0;
      a.cheer = lerp(a.cheer || 0, cheer, Math.min(1, dt * 8));
      let k = 0;
      for (const arm of r.arms) {
        const s2 = k++ ? 1 : -1;
        arm.rotation.x = lerp(-0.1 + Math.sin(a.phase) * 0.06, -2.3 + Math.sin(a.t * 14 + s2) * 0.15, a.cheer);
        arm.rotation.z = lerp(0, s2 * 0.5, a.cheer);
      }
    }
    if (this.state !== 'knocked') r.group.visible = !(this.immuneT > 0 && this.immuneT < 1.9 && Math.floor(time * 12) % 2 === 0);
    else r.group.visible = true;
  }
}
