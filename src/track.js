import * as THREE from 'three';

// Đầm Sen Bình Minh: vòng đường đất ven đầm, đường tắt là chuỗi lá sen cắt ngang vịnh ở khúc cua phải.
const RAW = [
  [-140, -3], [-60, -4], [20, 1], [100, 5], [180, 2], [250, -2],
  [300, -22], [326, -62], [318, -104], [282, -132], [230, -140],
  [160, -150], [90, -178], [20, -204], [-50, -210], [-120, -186],
  [-195, -172], [-258, -132], [-286, -78], [-262, -26], [-205, -6],
];
const SCALE = 1.3;

export const ROAD_HALF = 7;
export const VERGE_END = 11;
export const PAD_R = 3.8;
export const PAD_Y = 0.24;
export const WATER_Y = 0;

export class Track {
  constructor() {
    const pts = RAW.map(([x, z]) => new THREE.Vector3(x * SCALE, 0, z * SCALE));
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
    // Đường tắt: dây cung qua vịnh ở khúc cua phải
    this.sA = this.nearestIndex(280 * SCALE, -8 * SCALE);
    this.sB = this.nearestIndex(255 * SCALE, -137 * SCALE);
    this.pads = [];
    const ax = this.px[this.sA], az = this.pz[this.sA], bx = this.px[this.sB], bz = this.pz[this.sB];
    const chord = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / chord, uz = (bz - az) / chord;
    const start = 12.5, end = chord - 12.5;
    const n = Math.max(2, Math.round((end - start) / 13));
    for (let k = 0; k <= n; k++) {
      const t = start + ((end - start) * k) / n;
      this.pads.push({ x: ax + ux * t, z: az + uz * t, r: PAD_R, phase: k * 0.7 });
    }
    this.chord = { ax, az, bx, bz, ux, uz, len: chord };

    // Bố cục theo tỉ lệ quãng đường (0..1)
    const L = this.length;
    this.itemRows = [0.14, 0.47, 0.76].map((f) => Math.round((f * L) / this.step));
    this.bars = [0.55, 0.9].map((f) => Math.round((f * L) / this.step)); // cành tre ngang
    this.mud = [
      { i0: Math.round((0.62 * L) / this.step), i1: Math.round((0.62 * L + 26) / this.step), d0: -7, d1: -0.5 },
      { i0: Math.round((0.83 * L) / this.step), i1: Math.round((0.83 * L + 24) / this.step), d0: 0.5, d1: 7 },
    ];
    this.checkpoints = [0.2, 0.6, 0.85];
    this.flySpots = [0.09, 0.2, 0.42, 0.52, 0.68, 0.95].map((f) => Math.round((f * L) / this.step));
    this.mosquitoSpots = [0.58, 0.79];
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
