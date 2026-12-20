import * as THREE from 'three';
import { CFG, ITEMS, ITEM_ODDS } from './config.js';
import { makeItemFlowerGeometry, glow } from './models.js';

const DEG = Math.PI / 180;
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const angDiff = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// Lưỡi, vật phẩm, đạn, bẫy và bông súng
export class Combat {
  constructor(game) {
    this.g = game;
    this.boxes = [];
    this.projectiles = [];
    this.bubbles = [];
    this.buildBoxes();
    this.seedGeo = new THREE.SphereGeometry(0.32, 16, 12);
    this.seedMat = new THREE.MeshPhysicalMaterial({ color: 0x6b4a2a, roughness: 0.3, clearcoat: 1 });
    this.bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xb8f0a0, transparent: true, opacity: 0.55, roughness: 0.05, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.4, depthWrite: false });
    this.bubbleGeo = new THREE.SphereGeometry(1.3, 24, 16);
  }

  buildBoxes() {
    const g = this.g, tr = g.track;
    const flowerGeo = makeItemFlowerGeometry();
    const petalMat = new THREE.MeshPhysicalMaterial({ color: 0xf7b6cf, roughness: 0.3, sheen: 1, sheenColor: new THREE.Color(0xffffff), iridescence: 0.6, emissive: 0x5a2040, emissiveIntensity: 0.35 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xf5c451, emissive: 0xf5a020, emissiveIntensity: 0.8, roughness: 0.3 });
    const qTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = '#fff6e0';
      x.strokeStyle = '#b8322a';
      x.lineWidth = 10;
      x.font = '800 104px "Baloo 2", sans-serif';
      x.textAlign = 'center';
      x.strokeText('?', 64, 100);
      x.fillText('?', 64, 100);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    for (const ri of tr.itemRows) {
      for (const d of [-4.8, -1.6, 1.6, 4.8]) {
        const p = tr.pos(ri, d);
        const grp = new THREE.Group();
        const fl = new THREE.Mesh(flowerGeo, petalMat);
        fl.scale.setScalar(2.2);
        fl.castShadow = true;
        grp.add(fl);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), coreMat);
        core.position.y = 0.15;
        grp.add(core);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xf7a0c8, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
        halo.scale.setScalar(3.6);
        halo.position.y = 0.3;
        grp.add(halo);
        const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: qTex, transparent: true, depthWrite: false }));
        q.scale.setScalar(1.1);
        q.position.y = 1.4;
        grp.add(q);
        grp.position.set(p.x, p.y + 1.0, p.z);
        g.scene.add(grp);
        this.boxes.push({ grp, x: p.x, y: p.y + 1.0, z: p.z, active: true, t: 0, phase: Math.random() * 6 });
      }
    }
  }

  // ---------- Lưỡi ----------
  findTarget(r, aimOff = 0, magic = false) {
    const range = magic ? ITEMS.magic.range : r.st.tongueRange;
    const half = CFG.tongue.coneHalf * DEG * (magic ? 1.6 : 1);
    let best = null, bestScore = Infinity;
    for (const o of this.g.racers) {
      if (o === r || o.state === 'respawn' || o.finished) continue;
      const dx = o.x - r.x, dz = o.z - r.z;
      const d = Math.hypot(dx, dz);
      if (d > range + 1 || d < 1) continue;
      const a = angDiff(Math.atan2(dx, dz) - r.yaw);
      if (Math.abs(a) > half) continue;
      const score = Math.abs(angDiff(a - aimOff)) * 30 + d * 0.3 + (o.immuneT > 0 || o.state !== 'ride' ? 40 : 0);
      if (score < bestScore) { bestScore = score; best = o; }
    }
    return best;
  }

  fireTongue(r, aimOff = 0) {
    const t = r.tongue;
    if (t.state !== 'idle' || t.cd > 0 || !r.controllable || !this.g.racing) return false;
    const magic = r.magicReady;
    r.magicReady = false;
    t.magic = magic;
    t.target = this.findTarget(r, aimOff, magic);
    t.state = 'windup';
    t.t = 0;
    t.hit = false;
    t.range = magic ? ITEMS.magic.range : r.st.tongueRange;
    const a = t.target ? Math.atan2(t.target.x - r.x, t.target.z - r.z) : r.yaw + aimOff;
    t.dirX = Math.sin(a); t.dirZ = Math.cos(a);
    if (t.target) t.target.incoming = r;
    this.g.audio.play('tongueWind', r);
    return true;
  }

  // thời gian còn lại tới khi lưỡi chạm mục tiêu
  eta(shooter) {
    const t = shooter.tongue;
    if (!t.target) return 99;
    const tgt = t.target;
    if (t.state === 'windup') {
      const d = Math.hypot(tgt.x - shooter.x, tgt.z - shooter.z);
      return CFG.tongue.windup - t.t + d / CFG.tongue.speed;
    }
    if (t.state === 'fly') return Math.hypot(tgt.x - t.tipX, tgt.z - t.tipZ) / CFG.tongue.speed;
    return 99;
  }

  bite(victim, shooter) {
    const t = shooter.tongue;
    if (shooter.remote) {
      // lưỡi của người ở máy khác: báo máy đó tự xử lý, ở đây chỉ hiện hiệu ứng
      this.g.net.emit({ k: 'bite', s: shooter.idx, v: victim.idx });
      victim.incoming = null;
      this.g.audio.play('bite', victim);
      this.g.fx.burst(t.tipX, t.tipY, t.tipZ, 0xf28fb0, 20, 6);
      if (victim.isPlayer) this.g.hud.big('CẮN LƯỠI!', 'pink');
      return;
    }
    shooter.stunT = CFG.tongue.biteStun;
    t.cd = shooter.st.tongueCd;
    t.cdMax = t.cd;
    this.endTongue(shooter);
    victim.incoming = null;
    this.g.audio.play('bite', victim);
    this.g.fx.burst(t.tipX, t.tipY, t.tipZ, 0xf28fb0, 20, 6);
    if (victim.isPlayer) this.g.hud.big('CẮN LƯỠI!', 'pink');
    if (shooter.isPlayer) this.g.hud.flash(`${victim.name} cắn lưỡi bạn! Choáng 0,8 giây`, 'red');
  }

  endTongue(r) {
    const t = r.tongue;
    if (t.target && t.target.incoming === r) t.target.incoming = null;
    t.state = 'retract';
    t.t = 0;
    t.retractFrom = Math.hypot(t.tipX - r.x, t.tipZ - r.z);
  }

  stepTongue(r, dt) {
    const t = r.tongue, g = this.g;
    if (t.state === 'idle') return;
    t.t += dt;
    r.mouth(v1);
    if (r.state !== 'ride' && t.state !== 'retract') { this.endTongue(r); t.cd = Math.max(t.cd, r.st.tongueCd * 0.5); t.cdMax = t.cd; }
    if (t.state === 'windup') {
      t.tipX = v1.x; t.tipY = v1.y; t.tipZ = v1.z;
      if (t.t >= CFG.tongue.windup) {
        t.state = 'fly';
        t.t = 0;
        g.audio.play('tongue', r);
      }
      return;
    }
    if (t.state === 'fly') {
      const tgt = t.target;
      if (tgt && tgt.state !== 'respawn') {
        const a = Math.atan2(tgt.x - t.tipX, tgt.z - t.tipZ);
        t.dirX = Math.sin(a); t.dirZ = Math.cos(a);
      }
      const step = CFG.tongue.speed * dt;
      t.tipX += t.dirX * step;
      t.tipZ += t.dirZ * step;
      t.tipY = v1.y; // lưỡi chỉ bám theo chiều ngang
      const len = Math.hypot(t.tipX - v1.x, t.tipZ - v1.z);
      // va chạm với mục tiêu (hoặc bất kỳ ai trên đường bay)
      for (const o of g.racers) {
        if (o === r || o.state === 'respawn') continue;
        const d = Math.hypot(o.x - t.tipX, o.z - t.tipZ);
        if (d > 1.4) continue;
        const above = o.y - (t.tipY - 1.15);
        if (above > CFG.tongue.dodgeHeight || t.tipY > o.y + 3) {
          if (o === tgt && !t.dodgeShown) {
            t.dodgeShown = true;
            if (o.isPlayer) g.hud.flash('Né lưỡi bằng cú nhảy!', 'lime');
          }
          continue;
        }
        this.resolveHit(r, o);
        if (t.magic) {
          // Lưỡi Thần kéo thêm một người đứng gần
          for (const o2 of g.racers) {
            if (o2 === r || o2 === o || o2.state !== 'ride') continue;
            if (Math.hypot(o2.x - o.x, o2.z - o.z) < 5) { this.resolveHit(r, o2, true); break; }
          }
        }
        return;
      }
      const maxLen = t.range;
      if (len >= maxLen || t.t > Math.max(CFG.tongue.maxFlight, maxLen / CFG.tongue.speed + 0.05)) {
        t.cd = r.st.tongueCd * 0.5;
        t.cdMax = t.cd;
        this.endTongue(r);
        if (r.isPlayer) g.hud.flash('Trượt rồi!', 'muted');
      }
      return;
    }
    if (t.state === 'retract') {
      const f = Math.min(1, t.t / CFG.tongue.retract);
      const k = 1 - f;
      t.tipX = v1.x + t.dirX * t.retractFrom * k;
      t.tipZ = v1.z + t.dirZ * t.retractFrom * k;
      t.tipY = v1.y + Math.sin(f * Math.PI) * 0.4;
      if (f >= 1) { t.state = 'idle'; t.target = null; t.dodgeShown = false; }
    }
  }

  resolveHit(r, o, second = false) {
    const g = this.g, t = r.tongue;
    if (!second) {
      t.cd = r.st.tongueCd;
      t.cdMax = t.cd;
      this.endTongue(r);
    }
    if (o.incoming === r) o.incoming = null;
    if (o.state !== 'ride' || o.immuneT > 0) {
      if (r.isPlayer) g.hud.flash(`${o.name} đang miễn nhiễm`, 'muted');
      return;
    }
    if (o.remote) {
      this.g.net.emit({ k: 'tongue', s: r.idx, v: o.idx });
      if (o.shieldT > 0) { g.fx.burst(o.x, o.y + 1.5, o.z, 0x7ccf6a, 26, 6); return; }
    } else {
      if (o.tryShield()) return;
      o.hitByTongue(r);
    }
    if (!second) r.setBoost(CFG.tongue.shooterBoost[0], CFG.tongue.shooterBoost[1], false);
    g.audio.play('slap', o);
    g.fx.burst(o.x, o.y + 1.6, o.z, 0xf28fb0, 22, 6);
    g.shake(o, 0.5);
    if (r.isPlayer) g.hud.big(o.grounded ? `KÉO NGÃ ${o.name.toUpperCase()}!` : `KÉO RƠI ${o.name.toUpperCase()}!`, 'pink', 1.1);
    if (o.isPlayer) g.hud.flash(`${r.name} kéo bạn ngã!`, 'red');
    g.stats.hits[r.idx] = (g.stats.hits[r.idx] || 0) + 1;
  }

  // ---------- Vật phẩm ----------
  rollItem(r) {
    const col = r.rank <= 2 ? 0 : r.rank <= 4 ? 1 : r.rank <= 6 ? 2 : 3;
    let sum = 0;
    for (const k in ITEM_ODDS) sum += ITEM_ODDS[k][col];
    let x = Math.random() * sum;
    for (const k in ITEM_ODDS) {
      x -= ITEM_ODDS[k][col];
      if (x <= 0) return k;
    }
    return 'mushroom';
  }

  useItem(r, back = false) {
    if (!r.item || r.rollT > 0 || !r.controllable || !this.g.racing) return false;
    const g = this.g, it = r.item;
    if (it === 'mushroom' || it === 'triple') {
      r.setBoost(ITEMS.mushroom.boost, ITEMS.mushroom.dur);
      g.audio.play('boost', r);
      g.fx.burst(r.x, r.y + 0.8, r.z, 0xe8692f, 16, 5);
      if (r.isPlayer) g.shakeAmt = Math.max(g.shakeAmt, 0.15);
    } else if (it === 'seed') {
      const a = r.yaw + (back ? Math.PI : 0);
      const sx = Math.sin(a), sz = Math.cos(a);
      this.addSeed(r, r.x + sx * 2.5, r.y + 1, r.z + sz * 2.5, sx, sz);
      if (g.net) g.net.emit({ k: 'seed', s: r.idx, x: r.x + sx * 2.5, y: r.y + 1, z: r.z + sz * 2.5, dx: sx, dz: sz });
      g.audio.play('shoot', r);
    } else if (it === 'bubble') {
      const a = r.yaw + (back ? 0 : Math.PI);
      const dist = back ? 9 : 3.5;
      const x = r.x + Math.sin(a) * dist, z = r.z + Math.cos(a) * dist;
      const s = g.track.surface(x, z, r.hint, {});
      if (s.kind !== 'deep') {
        const id = r.idx + '-' + (this.bubbleN = (this.bubbleN || 0) + 1);
        this.addBubble(r, x, s.h, z, id);
        if (g.net) g.net.emit({ k: 'bubble', s: r.idx, x, y: s.h, z, id });
      }
      g.audio.play('bubble', r);
    } else if (it === 'shield') {
      r.shieldT = ITEMS.shield.dur;
      g.audio.play('shield', r);
    } else if (it === 'magic') {
      r.tongue.cd = 0;
      r.magicReady = true;
      g.audio.play('magic', r);
      if (r.isPlayer) g.hud.flash('Lưỡi Thần: cú lưỡi kế tiếp tầm 30 m, kéo được 2 người', 'pink');
    }
    r.itemCount--;
    if (r.itemCount <= 0) { r.item = null; r.itemCount = 0; }
    return true;
  }

  step(dt) {
    const g = this.g;
    for (const r of g.racers) if (!r.remote) this.stepTongue(r, dt);
    // bông súng
    for (const b of this.boxes) {
      if (!b.active) {
        b.t -= dt;
        if (b.t <= 0) { b.active = true; b.grp.visible = true; b.grp.scale.setScalar(0.01); }
        continue;
      }
      for (const r of g.racers) {
        if (r.state === 'respawn' || r.remote) continue;
        const dx = r.x - b.x, dz = r.z - b.z;
        if (dx * dx + dz * dz < 2.6 * 2.6 && Math.abs(r.y + 1 - b.y) < 2.8) {
          this.takeBox(b);
          if (g.net) g.net.emit({ k: 'box', i: this.boxes.indexOf(b) });
          g.fx.burst(b.x, b.y, b.z, 0xf7a0c8, 18, 5);
          g.audio.play('box', r);
          if (!r.item && r.rollT <= 0) {
            r.rollItem = this.rollItem(r);
            r.rollT = CFG.roulette;
          }
          break;
        }
      }
    }
    // đạn hạt sen
    const tmp = {};
    for (let k = this.projectiles.length - 1; k >= 0; k--) {
      const p = this.projectiles[k];
      p.t += dt;
      const st = ITEMS.seed.speed * dt;
      p.x += p.dx * st; p.z += p.dz * st; p.dist += st;
      const s = g.track.surface(p.x, p.z, p.hint, tmp);
      p.hint = s.i;
      p.y += ((s.kind === 'deep' ? 1.0 : s.h + 1.0) - p.y) * Math.min(1, dt * 10);
      p.m.position.set(p.x, p.y, p.z);
      p.m.rotation.x += dt * 20;
      if (Math.random() < 0.6) g.fx.trail(p.x, p.y, p.z, 0xf5c451);
      let dead = p.dist > ITEMS.seed.range;
      for (const o of g.racers) {
        if ((o === p.owner && p.t < 0.6) || o.state === 'respawn') continue;
        if (Math.hypot(o.x - p.x, o.z - p.z) < 1.6 && p.y > o.y - 0.3 && p.y < o.y + 2.4) {
          dead = true;
          if (o.remote) break; // máy của người đó tự tính trúng
          if (o.state !== 'ride' || o.immuneT > 0) break;
          if (o.tryShield()) break;
          if (o.grounded) o.knock(ITEMS.seed.knock);
          else { o.vy = Math.min(o.vy, -12); o.staggerT = 0.8; }
          o.immuneT = Math.max(o.immuneT, 1.2);
          g.audio.play('slap', o);
          g.fx.burst(p.x, p.y, p.z, 0xc9a060, 16, 5);
          if (p.owner.isPlayer) g.hud.flash(`Hạt sen trúng ${o.name}!`, 'yellow');
          if (o.isPlayer) g.hud.flash(`Trúng hạt sen của ${p.owner.name}!`, 'red');
          break;
        }
      }
      if (dead) { g.scene.remove(p.m); this.projectiles.splice(k, 1); }
    }
    // bong bóng nhớt
    for (let k = this.bubbles.length - 1; k >= 0; k--) {
      const b = this.bubbles[k];
      b.t += dt;
      b.m.position.y = b.y + 1.1 + Math.sin(b.t * 3) * 0.12;
      b.m.scale.set(1 + Math.sin(b.t * 5) * 0.04, 1 - Math.sin(b.t * 5) * 0.04, 1);
      let pop = b.t > 45;
      for (const o of g.racers) {
        if ((o === b.owner && b.t < 1) || o.state !== 'ride' || o.remote) continue;
        if (Math.hypot(o.x - b.x, o.z - b.z) < 2.1 && o.y - b.y < 1.0) {
          pop = true;
          if (o.tryShield()) break;
          o.spin(ITEMS.bubble.spin);
          if (g.net && b.id) g.net.emit({ k: 'pop', id: b.id });
          if (o.isPlayer) g.hud.flash('Dính bong bóng nhớt!', 'red');
          if (b.owner.isPlayer && o !== b.owner) g.hud.flash(`${o.name} dính bẫy của bạn!`, 'yellow');
          break;
        }
      }
      if (pop) {
        g.fx.burst(b.x, b.y + 1, b.z, 0xb8f0a0, 20, 5);
        g.audio.play('pop', b.owner);
        g.scene.remove(b.m);
        this.bubbles.splice(k, 1);
      }
    }
  }

  takeBox(b) {
    b.active = false;
    b.t = CFG.itemRespawn;
    b.grp.visible = false;
  }
  addSeed(owner, x, y, z, dx, dz) {
    const m = new THREE.Mesh(this.seedGeo, this.seedMat);
    m.castShadow = true;
    this.g.scene.add(m);
    this.projectiles.push({ m, x, z, y, dx, dz, dist: 0, owner, t: 0, hint: owner.hint });
  }
  addBubble(owner, x, y, z, id) {
    const m = new THREE.Mesh(this.bubbleGeo, this.bubbleMat);
    m.position.set(x, y + 1.1, z);
    this.g.scene.add(m);
    this.bubbles.push({ m, x, z, y, t: 0, owner, id });
  }
  popBubble(id) {
    const k = this.bubbles.findIndex((b) => b.id === id);
    if (k < 0) return;
    const b = this.bubbles[k];
    this.g.fx.burst(b.x, b.y + 1, b.z, 0xb8f0a0, 20, 5);
    this.g.scene.remove(b.m);
    this.bubbles.splice(k, 1);
  }
  // sự kiện từ máy khác
  netEvent(e) {
    const g = this.g, R = g.racers;
    const s = R[e.s], v = R[e.v];
    if (e.k === 'tongue' && v && s && !v.remote) {
      if (v.incoming === s) v.incoming = null;
      if (v.state !== 'ride' || v.immuneT > 0 || v.tryShield()) return;
      v.hitByTongue(s);
      g.audio.play('slap', v);
      g.fx.burst(v.x, v.y + 1.6, v.z, 0xf28fb0, 22, 6);
      g.shake(v, 0.5);
      if (v.isPlayer) g.hud.flash(`${s.name} kéo bạn ngã!`, 'red');
    } else if (e.k === 'bite' && s && v && !s.remote) {
      const t = s.tongue;
      s.stunT = CFG.tongue.biteStun;
      t.cd = s.st.tongueCd;
      t.cdMax = t.cd;
      if (t.state !== 'idle') this.endTongue(s);
      if (s.isPlayer) g.hud.flash(`${v.name} cắn lưỡi bạn! Choáng 0,8 giây`, 'red');
    } else if (e.k === 'seed' && s && s.remote) this.addSeed(s, e.x, e.y, e.z, e.dx, e.dz);
    else if (e.k === 'bubble' && s && s.remote) this.addBubble(s, e.x, e.y, e.z, e.id);
    else if (e.k === 'pop') this.popBubble(e.id);
    else if (e.k === 'box' && this.boxes[e.i] && this.boxes[e.i].active) { const b = this.boxes[e.i]; this.takeBox(b); g.fx.burst(b.x, b.y, b.z, 0xf7a0c8, 18, 5); }
  }

  render(dt, time) {
    for (const b of this.boxes) {
      if (!b.active) continue;
      const s = b.grp.scale.x;
      if (s < 1) b.grp.scale.setScalar(Math.min(1, s + dt * 3));
      b.grp.position.y = b.y + Math.sin(time * 2 + b.phase) * 0.25;
      b.grp.rotation.y = time * 1.2 + b.phase;
    }
    // lưỡi
    for (const r of this.g.racers) {
      const t = r.tongue;
      const show = t.state === 'fly' || t.state === 'retract';
      const lick = !show && r.lickT > 0;
      if (lick) r.lickT -= dt;
      r.tongueMesh.visible = r.tongueTip.visible = show || lick;
      if (!show && !lick) continue;
      r.mouth(v1);
      if (lick) v2.set(r.lickX, r.lickY, r.lickZ);
      else v2.set(t.tipX, t.tipY, t.tipZ);
      const len = v1.distanceTo(v2);
      r.tongueMesh.position.copy(v1);
      r.tongueMesh.lookAt(v2);
      const wob = !lick && t.state === 'retract' ? 1 + Math.sin(t.t * 40) * 0.25 : lick ? 0.6 : 1;
      r.tongueMesh.scale.set(wob, wob, Math.max(0.01, len));
      r.tongueTip.position.copy(v2);
    }
  }

  clear() {
    for (const p of this.projectiles) this.g.scene.remove(p.m);
    for (const b of this.bubbles) this.g.scene.remove(b.m);
    this.projectiles = [];
    this.bubbles = [];
  }
}
