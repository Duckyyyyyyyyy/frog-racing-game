import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function rnd(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function tex(c, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Da ếch: màu nền + đốm + sọc lưng, dùng UV của khối cầu
export function skinTexture(f, seed = 7) {
  const [c, g] = canvas(512, 256);
  const r = rnd(seed);
  g.fillStyle = f.skin;
  g.fillRect(0, 0, 512, 256);
  // sáng dần về phía bụng (v lớn = phía dưới)
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, 'rgba(0,0,0,0.18)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0)');
  grd.addColorStop(0.8, 'rgba(255,250,210,0.35)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 256);
  // vân nhỏ
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`;
    g.fillRect(r() * 512, r() * 256, 2 + r() * 3, 2 + r() * 3);
  }
  if (!f.glass) {
    const n = f.dots ? 70 : f.warty ? 120 : 34;
    for (let i = 0; i < n; i++) {
      const x = r() * 512, y = 20 + r() * 150;
      const rad = f.dots ? 3 + r() * 6 : f.warty ? 3 + r() * 5 : 8 + r() * 16;
      g.fillStyle = f.spot;
      g.globalAlpha = f.warty ? 0.55 : 0.85;
      g.beginPath();
      if (f.dots || f.warty) g.arc(x, y, rad, 0, Math.PI * 2);
      else g.ellipse(x, y, rad * (1 + r()), rad * (0.6 + r() * 0.5), r() * 3, 0, Math.PI * 2);
      g.fill();
      if (!f.dots && !f.warty) {
        g.globalAlpha = 0.5;
        g.strokeStyle = shade(f.spot, -40);
        g.lineWidth = 2;
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }
  // sọc sống lưng
  g.fillStyle = 'rgba(255,255,200,0.10)';
  g.fillRect(0, 0, 512, 10);
  return tex(c, 1);
}

export function bumpNoise(seed = 3, warty = false) {
  const [c, g] = canvas(256, 128);
  const r = rnd(seed);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 128);
  const n = warty ? 500 : 180;
  for (let i = 0; i < n; i++) {
    const x = r() * 256, y = r() * 128, rad = warty ? 1.5 + r() * 3.5 : 1 + r() * 2;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(1, 'rgba(128,128,128,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  }
  return tex(c, 1, false);
}

export function dirtTexture() {
  const [c, g] = canvas(512, 512);
  const r = rnd(11);
  g.fillStyle = '#8a6440';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = r();
    g.fillStyle = v < 0.5 ? `rgba(60,38,20,${0.05 + r() * 0.12})` : `rgba(190,150,105,${0.04 + r() * 0.1})`;
    const s = 1 + r() * 4;
    g.fillRect(r() * 512, r() * 512, s, s);
  }
  // vết ếch chạy (hai rãnh dọc)
  for (const x of [150, 362]) {
    for (let y = 0; y < 512; y += 2) {
      g.fillStyle = `rgba(70,45,25,${0.10 + r() * 0.08})`;
      g.fillRect(x + Math.sin(y * 0.05) * 6 - 18, y, 36 + r() * 6, 2);
    }
  }
  // vũng nước nhỏ
  for (let i = 0; i < 5; i++) {
    const x = r() * 512, y = r() * 512;
    const grd = g.createRadialGradient(x, y, 2, x, y, 30 + r() * 30);
    grd.addColorStop(0, 'rgba(95,70,48,0.55)');
    grd.addColorStop(1, 'rgba(95,70,48,0)');
    g.fillStyle = grd;
    g.fillRect(x - 70, y - 70, 140, 140);
  }
  return tex(c, 1);
}

export function grassTexture() {
  const [c, g] = canvas(512, 512);
  const r = rnd(5);
  g.fillStyle = '#4f7d2c';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const v = r();
    g.strokeStyle = v < 0.4 ? `rgba(40,70,20,0.35)` : v < 0.8 ? `rgba(110,160,60,0.35)` : 'rgba(170,190,90,0.3)';
    g.lineWidth = 1 + r();
    const x = r() * 512, y = r() * 512;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 4 - r() * 8); g.stroke();
  }
  return tex(c, 1);
}

export function mudTexture() {
  const [c, g] = canvas(256, 256);
  const r = rnd(21);
  const grd = g.createRadialGradient(128, 128, 20, 128, 128, 128);
  grd.addColorStop(0, 'rgba(58,38,22,1)');
  grd.addColorStop(0.75, 'rgba(66,44,26,0.95)');
  grd.addColorStop(1, 'rgba(66,44,26,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(150,120,90,${0.2 + r() * 0.2})`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(30 + r() * 196, 30 + r() * 196, 3 + r() * 10, 0, Math.PI * 2);
    g.stroke();
  }
  const t = tex(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Bản đồ pháp tuyến cho mặt nước, lặp liền mạch
export function waterNormals(size = 256) {
  const N = size;
  const h = new Float32Array(N * N);
  const r = rnd(99);
  const waves = [];
  for (let k = 0; k < 18; k++) {
    const fx = Math.round((r() - 0.5) * 16), fy = Math.round((r() - 0.5) * 16);
    if (!fx && !fy) continue;
    waves.push([fx, fy, r() * 6.28, 1 / Math.hypot(fx, fy)]);
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let v = 0;
      for (const [fx, fy, p, a] of waves) v += a * Math.sin(((fx * x + fy * y) / N) * Math.PI * 2 + p);
      h[y * N + x] = v;
    }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)];
      const dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
      const nx = -dx * 2.2, ny = -dy * 2.2, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const o = (y * N + x) * 4;
      data[o] = ((nx / l) * 0.5 + 0.5) * 255;
      data[o + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      data[o + 2] = ((nz / l) * 0.5 + 0.5) * 255;
      data[o + 3] = 255;
    }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function glowTexture() {
  const [c, g] = canvas(64, 64);
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function checkerTexture() {
  const [c, g] = canvas(256, 64);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 16; x++) {
      g.fillStyle = (x + y) % 2 ? '#1a1a1a' : '#f2eee4';
      g.fillRect(x * 16, y * 16, 16, 16);
    }
  return tex(c, 1);
}

export function bannerTexture(text, sub) {
  const [c, g] = canvas(1024, 192);
  g.fillStyle = '#b8322a';
  g.fillRect(0, 0, 1024, 192);
  g.fillStyle = '#f5c451';
  g.fillRect(0, 0, 1024, 14);
  g.fillRect(0, 178, 1024, 14);
  g.fillStyle = '#fff6e0';
  g.textAlign = 'center';
  g.font = '800 84px "Baloo 2", "Be Vietnam Pro", sans-serif';
  g.fillText(text, 512, 112);
  if (sub) {
    g.font = '600 34px "Be Vietnam Pro", sans-serif';
    g.fillStyle = '#f5c451';
    g.fillText(sub, 512, 160);
  }
  return tex(c, 1);
}

export function signTexture(lines, bg = '#2d5a2a') {
  const [c, g] = canvas(256, 160);
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 160);
  g.strokeStyle = '#f5c451';
  g.lineWidth = 8;
  g.strokeRect(6, 6, 244, 148);
  g.fillStyle = '#fff6e0';
  g.textAlign = 'center';
  g.font = '800 40px "Baloo 2", sans-serif';
  lines.forEach((l, i) => g.fillText(l, 128, 62 + i * 46));
  return tex(c, 1);
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const gg = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return '#' + ((r << 16) | (gg << 8) | b).toString(16).padStart(6, '0');
}

// Da ếch kiểu hoạt hình: màu phẳng, đốm tròn gọn, bụng sáng dần (không vân nhiễu)
export function toonSkinTexture(f, seed = 7) {
  // u chạy vòng quanh thân, v = 1 ở lưng (đầu ảnh), v = 0 ở bụng
  const W = 256, H = 128;
  const [c, g] = canvas(W, H);
  const r = rnd(seed);
  const A = f.animal;
  g.fillStyle = f.skin;
  g.fillRect(0, 0, W, H);
  const wrap = (fn) => { for (const dx of [-W, 0, W]) fn(dx); };
  if (A === 'zebra' || A === 'tiger') {
    // sọc dọc lượn sóng, đậm ở lưng rồi nhỏ dần xuống hông
    const n = A === 'zebra' ? 18 : 12;
    g.fillStyle = f.spot;
    for (let k = 0; k < n; k++) {
      const x0 = (k + r() * 0.3) * (W / n), w0 = (A === 'zebra' ? 6 : 4) + r() * 3;
      const len = (A === 'zebra' ? 66 : 50) + r() * 18, ph = r() * 6.28, amp = 3 + r() * 3;
      wrap((dx) => {
        g.beginPath();
        for (let y = 0; y <= len; y += 4) { const t = y / len, x = x0 + dx + Math.sin(y * 0.09 + ph) * amp; g.lineTo(x - w0 * (1 - t * 0.85), y); }
        for (let y = len; y >= 0; y -= 4) { const t = y / len, x = x0 + dx + Math.sin(y * 0.09 + ph) * amp; g.lineTo(x + w0 * (1 - t * 0.85), y); }
        g.closePath();
        g.fill();
      });
      if (A === 'tiger' && r() < 0.6) {
        // vạch ngắn xen giữa
        const x1 = x0 + W / n / 2;
        wrap((dx) => { g.beginPath(); g.ellipse(x1 + dx, 18 + r() * 20, 2.5, 10 + r() * 6, 0, 0, Math.PI * 2); g.fill(); });
      }
    }
  } else if (A === 'giraffe') {
    // mảng nâu bo góc, cách nhau bởi đường kem
    g.fillStyle = f.belly;
    g.fillRect(0, 0, W, H);
    g.fillStyle = f.spot;
    const cols = 10, rows = 3;
    for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
      const cw = W / cols, ch = 26;
      const cx = (k + 0.5 + (j % 2) * 0.5) * cw + (r() - 0.5) * 5, cy = 8 + j * ch + ch / 2 + (r() - 0.5) * 4;
      const pts = 7, rx = cw * 0.4, ry = ch * 0.4;
      wrap((dx) => {
        g.beginPath();
        for (let q = 0; q < pts; q++) { const a = (q / pts) * Math.PI * 2 + 0.3, w = 0.85 + r() * 0.3; g.lineTo(cx + dx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w); }
        g.closePath();
        g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = f.spot; g.stroke(); g.fill();
      });
    }
  } else if (A === 'deer') {
    // hai hàng chấm trắng dọc sống lưng như nai con
    g.fillStyle = f.spot;
    for (const [y0, n] of [[22, 14], [38, 18], [52, 12]]) for (let k = 0; k < n; k++) {
      const x = (k + 0.5) * (W / n) + (r() - 0.5) * 5, y = y0 + (r() - 0.5) * 5, rr = 2.6 + r() * 1.6;
      wrap((dx) => { g.beginPath(); g.ellipse(x + dx, y, rr * 1.2, rr, 0, 0, Math.PI * 2); g.fill(); });
    }
  } else if (A === 'bird') {
    // lông vảy cá xếp lớp
    g.fillStyle = f.spot;
    for (let j = 0; j < 5; j++) for (let k = 0; k < 16; k++) {
      const x = (k + (j % 2) * 0.5) * 16, y = 6 + j * 13;
      wrap((dx) => { g.beginPath(); g.arc(x + dx, y, 7.5, 0, Math.PI); g.fill(); });
    }
    g.fillStyle = f.skin;
    for (let j = 0; j < 5; j++) for (let k = 0; k < 16; k++) {
      const x = (k + (j % 2) * 0.5) * 16, y = 6 + j * 13 - 2.5;
      wrap((dx) => { g.beginPath(); g.arc(x + dx, y, 6, 0, Math.PI); g.fill(); });
    }
  } else {
    // sư tử, thỏ, trâu: lưng đậm hơn một chút, lông mịn
    const grd = g.createLinearGradient(0, 0, 0, 60);
    grd.addColorStop(0, f.spot);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = A === 'rabbit' ? 0.25 : 0.7;
    g.fillStyle = grd;
    g.fillRect(0, 0, W, 60);
    g.globalAlpha = 1;
  }
  // nửa dưới chuyển dần sang màu bụng
  const grd = g.createLinearGradient(0, 72, 0, 108);
  grd.addColorStop(0, 'rgba(0,0,0,0)');
  grd.addColorStop(1, f.belly);
  g.fillStyle = grd;
  g.fillRect(0, 72, W, H - 72);
  const t = tex(c, 1);
  t.anisotropy = 4;
  return t;
}

// ---------- Kiểu hoạt hình cho cảnh vật ----------
// Đất đường đua: màu phẳng, vài mảng loang mềm và sỏi tròn
export function toonRoadTexture(base, dark, speck, seed = 11) {
  const [c, g] = canvas(256, 256);
  const r = rnd(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  const blob = (x, y, rad, col, a) => {
    g.globalAlpha = a;
    g.fillStyle = col;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
      g.beginPath();
      g.ellipse(x + ox, y + oy, rad, rad * (0.5 + r() * 0.4), r() * 3, 0, 7);
      g.fill();
    }
  };
  for (let i = 0; i < 14; i++) blob(r() * 256, r() * 256, 18 + r() * 30, dark, 0.22);
  for (let i = 0; i < 10; i++) blob(r() * 256, r() * 256, 10 + r() * 22, speck, 0.25);
  for (let i = 0; i < 70; i++) blob(r() * 256, r() * 256, 1.5 + r() * 3, r() < 0.5 ? dark : speck, 0.7);
  g.globalAlpha = 1;
  return tex(c, 1);
}
// Cỏ: màu phẳng với nét cỏ nhỏ
export function toonGrassTexture(base, dark, seed = 5) {
  const [c, g] = canvas(256, 256);
  const r = rnd(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = dark;
  g.lineCap = 'round';
  for (let i = 0; i < 160; i++) {
    const x = r() * 256, y = r() * 256;
    g.globalAlpha = 0.35 + r() * 0.35;
    g.lineWidth = 2 + r() * 2;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 2, y - 5, x + (r() - 0.5) * 6, y - 9 - r() * 6);
    g.stroke();
  }
  g.globalAlpha = 1;
  return tex(c, 1);
}
// Bọt sóng ven bờ: dải trắng gợn, mờ dần ra phía nước
export function foamTexture() {
  const [c, g] = canvas(256, 64);
  const r = rnd(9);
  g.clearRect(0, 0, 256, 64);
  for (let band = 0; band < 3; band++) {
    g.fillStyle = `rgba(255,255,255,${[0.95, 0.55, 0.3][band]})`;
    g.beginPath();
    const base = 8 + band * 16;
    g.moveTo(0, 0);
    for (let x = 0; x <= 256; x += 8) g.lineTo(x, base + Math.sin((x / 256) * Math.PI * 2 * (3 + band) + band) * 4 + r() * 2);
    g.lineTo(256, 0);
    g.closePath();
    if (band === 0) g.fill();
    else { g.lineWidth = 3; g.strokeStyle = g.fillStyle; g.stroke(); }
  }
  const t = tex(c, 1);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
// Viền đường xen kẽ hai màu
export function curbTexture(a, b) {
  const [c, g] = canvas(64, 16);
  g.fillStyle = a;
  g.fillRect(0, 0, 64, 16);
  g.fillStyle = b;
  g.fillRect(32, 0, 32, 16);
  return tex(c, 1);
}

// Vũng bùn kiểu hoạt hình: viền gợn rõ, vài bong bóng sáng
export function toonMudTexture(base = '#8a5a34', dark = '#6a4226', hi = '#c9925e', seed = 31) {
  const [c, g] = canvas(256, 512);
  const r = rnd(seed);
  const blob = (cx, cy, rx, ry, n, amp) => {
    g.beginPath();
    const ph = r() * 6.28;
    for (let k = 0; k <= 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      const w = 1 + amp * (Math.sin(a * n + ph) * 0.6 + Math.sin(a * (n + 3) + ph * 2) * 0.4);
      const x = cx + Math.cos(a) * rx * w, y = cy + Math.sin(a) * ry * w;
      k ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
  };
  g.fillStyle = hi; blob(128, 256, 112, 236, 5, 0.06); g.fill();
  g.fillStyle = base; blob(128, 256, 102, 224, 5, 0.06); g.fill();
  g.fillStyle = dark;
  for (let i = 0; i < 7; i++) { blob(60 + r() * 136, 70 + r() * 372, 14 + r() * 22, 16 + r() * 30, 4, 0.12); g.fill(); }
  for (let i = 0; i < 16; i++) {
    const x = 50 + r() * 156, y = 60 + r() * 392, rr = 4 + r() * 8;
    g.fillStyle = hi; g.beginPath(); g.arc(x, y, rr, 0, 6.29); g.fill();
    g.fillStyle = 'rgba(255,240,220,.85)'; g.beginPath(); g.arc(x - rr * 0.35, y - rr * 0.35, rr * 0.3, 0, 6.29); g.fill();
  }
  const t = tex(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Mặt nước kiểu hoạt hình: nền trong xanh, các gợn sóng trắng ngắn, lặp liền mạch
export function toonWaterTexture(base, deep, seed = 41) {
  const S = 256;
  const [c, g] = canvas(S, S);
  const r = rnd(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  // mảng đậm nhạt mềm
  for (let k = 0; k < 7; k++) {
    const x = r() * S, y = r() * S, rad = 40 + r() * 50;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const grd = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      grd.addColorStop(0, deep + '55');
      grd.addColorStop(1, deep + '00');
      g.fillStyle = grd;
      g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  g.lineCap = 'round';
  for (let k = 0; k < 16; k++) {
    const x = r() * S, y = r() * S, w = 18 + r() * 26;
    g.strokeStyle = `rgba(255,255,255,${0.55 + r() * 0.35})`;
    g.lineWidth = 2.2 + r() * 1.6;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      g.beginPath();
      for (let t = 0; t <= 1.0001; t += 0.1) {
        const px = x + dx + (t - 0.5) * w, py = y + dy + Math.sin(t * Math.PI * 2) * 2.6;
        t ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.stroke();
    }
  }
  const t = tex(c, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// ---------- Nét vẽ mặt nhân vật chibi (vẽ phẳng lên đầu thay cho khối 3D) ----------
const INK = '#3a2238';
// Mắt ếch kiểu anime: tròng to, đồng tử, hai đốm sáng, viền mi trên đậm
export function chibiEyeTexture(iris = '#6a4a2a') {
  const [c, g] = canvas(128, 128);
  const cx = 64, cy = 68;
  g.fillStyle = INK;
  g.beginPath(); g.ellipse(cx, cy, 44, 52, 0, 0, Math.PI * 2); g.fill();
  const grd = g.createLinearGradient(0, cy - 40, 0, cy + 46);
  grd.addColorStop(0, shade(iris, -55));
  grd.addColorStop(0.55, iris);
  grd.addColorStop(1, shade(iris, 60));
  g.fillStyle = grd;
  g.beginPath(); g.ellipse(cx, cy + 4, 36, 43, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = INK;
  g.beginPath(); g.ellipse(cx, cy + 6, 19, 25, 0, 0, Math.PI * 2); g.fill();
  // ánh phản chiếu dưới đáy mắt
  g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.ellipse(cx, cy + 8, 26, 30, 0, 0.35 * Math.PI, 0.65 * Math.PI); g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.ellipse(cx - 15, cy - 18, 13, 15, -0.3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx + 16, cy + 22, 6, 0, Math.PI * 2); g.fill();
  // mi trên
  g.strokeStyle = INK; g.lineWidth = 9;
  g.beginPath(); g.ellipse(cx, cy + 2, 46, 54, 0, 1.12 * Math.PI, 1.88 * Math.PI); g.stroke();
  const t = tex(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

// Miệng cười "ω", mũi chấm, má hồng cho ếch
export function chibiFrogFaceTexture(style = 'omega') {
  const [c, g] = canvas(256, 128);
  g.lineCap = g.lineJoin = 'round';
  // má hồng
  for (const x of [34, 222]) {
    g.fillStyle = 'rgba(255,128,160,.75)';
    g.beginPath(); g.ellipse(x, 40, 26, 15, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3;
    for (const dx of [-10, 0, 10]) { g.beginPath(); g.moveTo(x + dx - 3, 46); g.lineTo(x + dx + 3, 34); g.stroke(); }
  }
  // mũi
  g.fillStyle = INK;
  for (const x of [118, 138]) { g.beginPath(); g.ellipse(x, 10, 3.2, 2.4, 0, 0, Math.PI * 2); g.fill(); }
  if (style === 'grin') {
    // miệng cười rộng kiểu ếch hoạt hình, hé mở có lưỡi hồng ở giữa
    g.strokeStyle = INK; g.lineWidth = 6;
    g.beginPath(); g.moveTo(52, 20); g.quadraticCurveTo(128, 62, 204, 20); g.stroke();
    g.fillStyle = INK;
    g.beginPath(); g.moveTo(104, 32); g.quadraticCurveTo(128, 78, 152, 32); g.quadraticCurveTo(128, 44, 104, 32); g.fill();
    g.fillStyle = '#ff7f9e';
    g.beginPath(); g.ellipse(128, 52, 13, 8, 0, 0, Math.PI * 2); g.fill();
    // khóe miệng
    g.lineWidth = 5;
    for (const [x, d] of [[52, 1], [204, -1]]) { g.beginPath(); g.moveTo(x - d * 6, 14); g.lineTo(x + d * 2, 22); g.stroke(); }
  } else {
    // miệng ω
    g.strokeStyle = INK; g.lineWidth = 6;
    g.beginPath();
    g.arc(110, 26, 18, 0.1 * Math.PI, 0.95 * Math.PI);
    g.moveTo(164, 29);
    g.arc(146, 26, 18, 0.05 * Math.PI, 0.9 * Math.PI);
    g.stroke();
  }
  const t = tex(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

// Mặt người cưỡi: hai mắt to long lanh, má hồng, miệng nhỏ
export function chibiRiderFaceTexture(iris = '#5a3a2a') {
  const [c, g] = canvas(256, 160);
  g.lineCap = g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const cx = 128 + s * 44, cy = 70;
    g.fillStyle = INK;
    g.beginPath(); g.ellipse(cx, cy, 21, 28, 0, 0, Math.PI * 2); g.fill();
    const grd = g.createLinearGradient(0, cy - 24, 0, cy + 26);
    grd.addColorStop(0, INK);
    grd.addColorStop(0.5, iris);
    grd.addColorStop(1, shade(iris, 70));
    g.fillStyle = grd;
    g.beginPath(); g.ellipse(cx, cy + 4, 16, 21, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(cx - 7, cy - 9, 7.5, 9, -0.3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + 8, cy + 12, 3.4, 0, Math.PI * 2); g.fill();
    // lông mi nhỏ ở đuôi mắt
    g.strokeStyle = INK; g.lineWidth = 5;
    g.beginPath(); g.ellipse(cx, cy + 1, 22, 29, 0, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke();
    g.beginPath(); g.moveTo(cx + s * 19, cy - 16); g.lineTo(cx + s * 28, cy - 22); g.stroke();
    // má hồng
    g.fillStyle = 'rgba(255,120,150,.6)';
    g.beginPath(); g.ellipse(128 + s * 80, 108, 19, 11, 0, 0, Math.PI * 2); g.fill();
  }
  // miệng cười nhỏ
  g.strokeStyle = INK; g.lineWidth = 4.5;
  g.beginPath(); g.arc(128, 108, 9, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  const t = tex(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

// Mặt kawaii đơn giản: hai mắt chấm đen cách xa, má hồng tròn, miệng cười tí xíu
export function kawaiiFaceTexture() {
  const [c, g] = canvas(256, 160);
  g.lineCap = g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const cx = 128 + s * 50, cy = 74;
    g.fillStyle = INK;
    g.beginPath(); g.ellipse(cx, cy, 12, 15, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(cx - 4, cy - 6, 4.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,135,165,.75)';
    g.beginPath(); g.ellipse(128 + s * 82, 100, 19, 11, 0, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = INK; g.lineWidth = 4.5;
  g.beginPath(); g.arc(120, 92, 8, 0.05 * Math.PI, 0.95 * Math.PI); g.stroke();
  g.beginPath(); g.arc(136, 92, 8, 0.05 * Math.PI, 0.95 * Math.PI); g.stroke();
  const t = tex(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}
