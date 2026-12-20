import * as THREE from 'three';
import { CFG } from './config.js';
import { makeFly, makeMosquito } from './models.js';
import { ROAD_HALF } from './track.js';

const v = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);

// Ruồi Xanh (đàn 3–5 con trên đoạn thẳng) và Muỗi Vằn (gần mép nước, né khi bị áp sát)
export class Insects {
  constructor(game) {
    this.g = game;
    this.list = [];
    const tr = game.track;
    for (const i of tr.flySpots) {
      const n = 3 + Math.floor(Math.random() * 3);
      const lane = rand(-3.5, 3.5);
      for (let k = 0; k < n; k++) {
        const vis = makeFly();
        game.scene.add(vis.group);
        const p = tr.pos(i + Math.round(rand(-4, 4)), lane + rand(-1.6, 1.6));
        this.list.push({ type: 'fly', vis, bx: p.x, bz: p.z, by: p.y + rand(1.5, 2.5), x: p.x, y: p.y + 2, z: p.z, ph: Math.random() * 6, alive: true, t: 0, ox: 0, oz: 0 });
      }
    }
    for (const f of tr.mosquitoSpots) {
      const i = Math.round((f * tr.length) / tr.step);
      const n = 1 + Math.floor(Math.random() * 2);
      for (let k = 0; k < n; k++) {
        const vis = makeMosquito();
        game.scene.add(vis.group);
        const side = Math.random() < 0.5 ? -1 : 1;
        const ii = i + k * 25;
        const p = tr.pos(ii, side * rand(ROAD_HALF - 2, ROAD_HALF + 1.5));
        const tx = tr.tx[ii % tr.N], tz = tr.tz[ii % tr.N];
        this.list.push({ type: 'mosq', vis, bx: p.x, bz: p.z, by: p.y + rand(2.5, 3.5), x: p.x, y: p.y + 3, z: p.z, ph: Math.random() * 6, alive: true, t: 0, ox: 0, oz: 0, rx: -tz, rz: tx, side });
      }
    }
  }

  step(dt) {
    const g = this.g;
    for (const b of this.list) {
      if (!b.alive) {
        b.t -= dt;
        if (b.t <= 0) { b.alive = true; b.vis.group.visible = true; b.ox = b.oz = 0; }
        continue;
      }
      b.ph += dt;
      if (b.type === 'fly') {
        b.x = b.bx + Math.sin(b.ph * 1.7) * 0.9 + Math.sin(b.ph * 3.1) * 0.3;
        b.z = b.bz + Math.cos(b.ph * 1.3) * 0.9;
        b.y = b.by + Math.sin(b.ph * 2.3) * 0.3;
      } else {
        // bay zíc zắc, né người đến gần
        let push = 0;
        for (const r of g.racers) {
          const d = Math.hypot(r.x - b.x, r.z - b.z);
          if (d < CFG.mosquito.dodgeDist && r.state === 'ride') {
            const lat = (r.x - b.bx) * b.rx + (r.z - b.bz) * b.rz;
            push += lat > b.ox * b.rx + b.oz * b.rz ? -1 : 1;
          }
        }
        const cur = b.ox * b.rx + b.oz * b.rz;
        const target = Math.max(-2.5, Math.min(2.5, cur + push * dt * 9));
        const back = push ? target : cur * (1 - dt * 0.5);
        b.ox = b.rx * back; b.oz = b.rz * back;
        b.x = b.bx + b.ox + Math.sin(b.ph * 4) * 1.4 * -b.rz;
        b.z = b.bz + b.oz + Math.sin(b.ph * 4) * 1.4 * b.rx;
        b.y = b.by + Math.sin(b.ph * 6) * 0.5;
      }
      // bị ăn
      for (const r of g.racers) {
        if (r.state !== 'ride' || r.remote) continue;
        r.mouth(v);
        const rad = r.grounded ? CFG.eatRadiusGround + 0.3 : CFG.eatRadiusAir;
        const my = r.grounded ? v.y + 0.45 : v.y + 0.3;
        const dx = b.x - v.x, dy = b.y - my, dz = b.z - v.z;
        if (dx * dx + dy * dy + dz * dz < rad * rad) {
          b.alive = false;
          b.vis.group.visible = false;
          b.t = rand(CFG.insectRespawn[0], CFG.insectRespawn[1]);
          r.anim.cheek = 1;
          r.lickT = 0.15;
          r.lickX = b.x; r.lickY = b.y; r.lickZ = b.z;
          g.audio.play('gulp', r);
          if (b.type === 'fly') {
            r.flyStacks = Math.min(CFG.fly.maxStacks, r.flyStacks + 1);
            r.flyT = CFG.fly.dur;
            g.fx.burst(b.x, b.y, b.z, 0xa8e05f, 12, 3);
            if (r.isPlayer) g.hud.flash(`Ăn ruồi! Nhảy cao +${r.flyStacks * 25}%`, 'lime');
          } else {
            r.doubleJump = true;
            r.mosqT = CFG.mosquito.dur;
            g.fx.burst(b.x, b.y, b.z, 0x7fd8ff, 14, 3);
            if (r.isPlayer) g.hud.flash(g.touch && g.touch.on ? 'Ăn muỗi! Bấm Nhảy trên không để nhảy đôi' : 'Ăn muỗi! Bấm Space trên không để nhảy đôi', 'cyan');
          }
          break;
        }
      }
    }
  }

  render(dt, time) {
    const cam = this.g.camera.position;
    for (const b of this.list) {
      if (!b.alive) continue;
      // ở xa thì không vẽ (côn trùng rất nhỏ, khuất trong sương)
      const far = (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2 > 85 * 85;
      if (far !== b.far) {
        b.far = far;
        b.vis.group.traverse((o) => o.layers.set(far ? 1 : 0));
      }
      if (far) continue;
      b.vis.group.position.set(b.x, b.y, b.z);
      const flap = Math.sin(time * 60 + b.ph * 10) * 0.9;
      b.vis.wings[0].rotation.z = flap;
      b.vis.wings[1].rotation.z = -flap;
      b.vis.group.rotation.y = b.ph * 2;
      b.vis.halo.material.opacity = 0.55 + Math.sin(time * 5 + b.ph) * 0.25;
    }
  }

  // côn trùng gần phía trước để AI cân nhắc nhảy
  ahead(r, maxD) {
    let best = null, bd = maxD;
    const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
    for (const b of this.list) {
      if (!b.alive) continue;
      const dx = b.x - r.x, dz = b.z - r.z;
      const fwd = dx * s + dz * c;
      const lat = dx * c - dz * s;
      if (fwd > 3 && fwd < bd && Math.abs(lat) < 2.2) { bd = fwd; best = { b, fwd, lat }; }
    }
    return best;
  }
}
