import * as THREE from 'three';

const SCALE = 1.3;

export const ROAD_HALF = 7;
export const VERGE_END = 11;
export const PAD_R = 3.8;
export const PAD_Y = 0.24;
export const WATER_Y = 0;

export class Track {
  constructor(def) {
    this.def = def;
    const S = SCALE * (def.scale || 1);
    const pts = def.raw.map(([x, z]) => new THREE.Vector3(x * S, 0, z * S));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    this.length = this.curve.getLength();
    const N = (this.N = Math.round(this.length / 0.8));
    const sp = this.curve.getSpacedPoints(N);
    this.step = this.length / N;
    this.px = new Float32Array(N);
    this.pz = new Float32Array(N);
    this.tx = new Float32Array(N);
    this.tz = new Float32Array(N);
    this.py = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this.px[i] = sp[i].x;
      this.pz[i] = sp[i].z;
    }
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      let dx = this.px[b] - this.px[a], dz = this.pz[b] - this.pz[a];
      const l = Math.hypot(dx, dz);
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
      const u = i / N;
      // dốc thoai thoải dọc đường
      this.py[i] = 0.75 + 0.55 * (1 - Math.cos(u * Math.PI * 2 * 3)) * 0.5 + 0.25 * Math.sin(u * Math.PI * 2 * 5 + 1);
    }
    // Đường tắt: dây cung lá sen cắt qua vịnh
    const [sa, sb] = def.shortcut;
    this.sA = this.nearestIndex(sa[0] * S, sa[1] * S);
    this.sB = this.nearestIndex(sb[0] * S, sb[1] * S);
    this.pads = [];
    const ax = this.px[this.sA], az = this.pz[this.sA], bx = this.px[this.sB], bz = this.pz[this.sB];
    const chord = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / chord, uz = (bz - az) / chord;
    // lá đầu và lá cuối sát mép cỏ để không có khe nước ở lối vào, lối ra
    const start = 9.5, end = chord - 9.5;
    const n = Math.max(2, Math.round((end - start) / 13));
    for (let k = 0; k <= n; k++) {
      const t = start + ((end - start) * k) / n;
      // lá đầu và lá cuối to hơn cho dễ nhảy vào, nhảy ra
      this.pads.push({ x: ax + ux * t, z: az + uz * t, r: k === 0 || k === n ? PAD_R * 1.6 : PAD_R, phase: k * 0.7 });
    }
    this.chord = { ax, az, bx, bz, ux, uz, len: chord };

    // Bố cục theo tỉ lệ quãng đường (0..1)
    const L = this.length;
    const Ly = def.layout;
    const at = (f) => Math.round((f * L) / this.step) % this.N;
    this.itemRows = Ly.itemRows.map(at);
    this.bars = Ly.bars.map(at); // cành tre ngang
    this.mud = Ly.mud.map(([f, len, d0, d1]) => ({ i0: at(f), i1: Math.round((f * L + len) / this.step) % this.N, d0, d1 }));
    this.checkpoints = Ly.checkpoints;
    this.flySpots = Ly.flySpots.map(at);
    this.mosquitoSpots = Ly.mosquitoSpots;
    // khung bao quanh đường (để rải cảnh vật)
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < this.N; i++) {
      x0 = Math.min(x0, this.px[i]); x1 = Math.max(x1, this.px[i]);
      z0 = Math.min(z0, this.pz[i]); z1 = Math.max(z1, this.pz[i]);
    }
    this.box = { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
  }

  nearestIndex(x, z) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < this.N; i++) {
      const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // Tìm điểm gần nhất trên tim đường. hint: chỉ số lần trước để tìm cục bộ cho nhanh.
  query(x, z, hint = -1, out = {}) {
    const N = this.N;
    let best = 0, bd = Infinity;
    if (hint >= 0) {
      for (let k = -60; k <= 60; k++) {
        const i = (hint + k + N) % N;
        const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    if (hint < 0 || bd > 30 * 30) {
      for (let i = 0; i < N; i += 6) {
        const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      for (let k = -6; k <= 6; k++) {
        const i = (best + k + N) % N;
        const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    const i = best;
    const tx = this.tx[i], tz = this.tz[i];
    const rx = -tz, rz = tx; // vector bên phải
    const ox = x - this.px[i], oz = z - this.pz[i];
    const along = ox * tx + oz * tz;
    out.i = i;
    out.s = (i * this.step + along + this.length) % this.length;
    out.d = ox * rx + oz * rz;
    out.tx = tx; out.tz = tz; out.rx = rx; out.rz = rz;
    const j = along >= 0 ? (i + 1) % N : (i - 1 + N) % N;
    const f = Math.min(1, Math.abs(along) / this.step);
    out.y = this.py[i] * (1 - f) + this.py[j] * f;
    return out;
  }

  // Điểm (x,z) có nằm trong dải nước của đường tắt lá sen không
  inShortcut(x, z) {
    const c = this.chord;
    const dx = x - c.ax, dz = z - c.az;
    const along = dx * c.ux + dz * c.uz;
    const lat = Math.abs(dx * c.uz - dz * c.ux);
    return along > -2 && along < c.len + 2 && lat < PAD_R * 1.6 + 3;
  }

  padAt(x, z, t) {
    for (const p of this.pads) {
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz < p.r * p.r) return p;
    }
    return null;
  }

  // Bề mặt tại (x,z): trả về độ cao và loại bề mặt
  surface(x, z, hint, out) {
    const q = this.query(x, z, hint, out);
    const ad = Math.abs(q.d);
    if (ad <= ROAD_HALF) {
      q.h = q.y;
      q.kind = 'road';
      for (const m of this.mud) {
        if (inRange(q.i, m.i0, m.i1, this.N) && q.d >= m.d0 && q.d <= m.d1) q.kind = 'mud';
      }
      return q;
    }
    if (ad <= VERGE_END) {
      const f = (ad - ROAD_HALF) / (VERGE_END - ROAD_HALF);
      q.h = q.y + (0.05 - q.y) * f * f;
      q.kind = 'grass';
      return q;
    }
    const pad = this.padAt(x, z);
    if (pad) {
      q.h = PAD_Y;
      q.kind = 'pad';
      q.pad = pad;
      return q;
    }
    q.h = -0.9;
    q.kind = 'deep';
    return q;
  }

  pos(i, d = 0, out = new THREE.Vector3()) {
    i = ((i % this.N) + this.N) % this.N;
    out.set(this.px[i] - this.tz[i] * d, this.py[i], this.pz[i] + this.tx[i] * d);
    return out;
  }
  heading(i) {
    i = ((i % this.N) + this.N) % this.N;
    return Math.atan2(this.tx[i], this.tz[i]);
  }
  // độ cong phía trước (để AI biết đoạn thẳng)
  curvature(i, ahead) {
    const j = (i + ahead) % this.N;
    const a = Math.atan2(this.tx[i], this.tz[i]), b = Math.atan2(this.tx[j], this.tz[j]);
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
}

export function inRange(i, a, b, N) {
  if (a <= b) return i >= a && i <= b;
  return i >= a || i <= b;
}
