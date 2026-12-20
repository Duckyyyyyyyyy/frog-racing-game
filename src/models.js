import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { shade, glowTexture, toonSkinTexture, chibiEyeTexture, chibiFrogFaceTexture, kawaiiFaceTexture } from './textures.js';
import { toonMat, outlineMat, addOutlines, toonify } from './toon.js';

const sphere = new THREE.SphereGeometry(1, 26, 18);
const sphereLo = new THREE.SphereGeometry(1, 16, 10);
let glowTex;
export function glow() {
  return glowTex || (glowTex = glowTexture());
}

function mesh(geo, mat, x, y, z, sx, sy, sz, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz ?? sx);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

// Ếch chibi: đầu tròn rất to, thân nhỏ, mắt và miệng vẽ phẳng kiểu anime, tô màu hai bậc. Hướng mặt về +z.
const eyeTexCache = new Map();
let frogFaceTex;
// mảnh cầu nhỏ ôm sát bề mặt để dán hình vẽ (mắt, miệng)
const decalMats = new Map();
function decal(tex, phiW, th0, th1, r = 1.012) {
  const geo = new THREE.SphereGeometry(r, 24, 14, Math.PI / 2 - phiW / 2, phiW, th0, th1 - th0);
  if (!decalMats.has(tex)) {
    const mm = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45 });
    mm.userData.noOutline = true;
    mm.userData.keepShared = true;
    decalMats.set(tex, mm);
  }
  const mat = decalMats.get(tex);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false;
  return m;
}
const cel = (o) => toonMat({ fill: 0.32, ...o, rim: 0, cel: true });

// Các phương án tỉ lệ: hs đầu, bs thân, ls chân; C (đầu nhỏ, dáng ếch hoạt hình) là mặc định Ducky chọn
export const FROG_STYLES = {
  A: { hs: 1.12, hy: 1.36, hz: 0.66, bs: 1.12, by: 0.92, ls: 1.0, as: 0.95, sy: 1.72, sz: -0.66, face: 'grin' },
  B: { hs: 1.24, hy: 1.42, hz: 0.62, bs: 1.02, by: 0.9, ls: 0.92, as: 0.9, sy: 1.68, sz: -0.7, face: 'grin' },
  C: { hs: 1.0, hy: 1.3, hz: 0.72, bs: 1.2, by: 0.94, ls: 1.08, as: 1.0, sy: 1.78, sz: -0.62, face: 'grin', wide: 1.1 },
  chibi: { hs: 1.38, hy: 1.45, hz: 0.56, bs: 1.0, by: 0.86, ls: 0.82, as: 0.85, sy: 1.6, sz: -0.74, face: 'omega' },
};
export function makeFrog(f, seed = 1, accent = '#f5c451') {
  const P = FROG_STYLES[(typeof window !== 'undefined' && window.__frogStyle) || 'C'];
  const g = new THREE.Group();
  const rig = new THREE.Group(); // phần nhún nhảy
  g.add(rig);
  const bulk = f.bulky || 1;
  const slim = f.slim ? 0.94 : 1;
  const skin = cel({ map: toonSkinTexture(f, seed * 13 + 5) });
  const plainSkin = cel({ color: f.skin });
  const belly = cel({ color: f.belly });
  const dark = cel({ color: 0x3a1a1a });
  dark.userData.noOutline = true;
  const blush = new THREE.MeshBasicMaterial({ color: 0xff8fa0, transparent: true, opacity: 0.7, depthWrite: false });
  blush.userData.noOutline = true;
  const HOOF = { zebra: '#3a3a42', deer: '#6a4428', giraffe: '#6a4428', buffalo: '#3a3440', lion: '#d9964a', tiger: '#fff3e2', rabbit: '#ffd0dc' };
  const foot = cel({ color: f.webbed ? '#f29a46' : HOOF[f.animal] || shade(f.skin, 26) });

  // thân nhỏ tròn như viên bánh
  const body = mesh(sphere, skin, 0, P.by, -0.36, 0.84 * bulk * slim * P.bs, 0.74 * bulk * P.bs, 0.9 * bulk * P.bs);
  rig.add(body);
  rig.add(mesh(sphere, belly, 0, P.by - 0.2 * P.bs, -0.05, 0.7 * bulk * slim * P.bs, 0.48 * bulk * P.bs, 0.76 * bulk * P.bs));
  // đầu tròn rất to (tọa độ bên trong đầu giữ như cũ, cả nhóm phóng to)
  const head = new THREE.Group();
  head.position.set(0, P.hy, P.hz * bulk);
  rig.add(head);
  const headMesh = mesh(sphere, ['zebra', 'tiger', 'giraffe'].includes(f.animal) ? skin : plainSkin, 0, 0, 0, 1.04 * slim, 0.76, 0.9);
  head.add(headMesh);
  // mặt vẽ: miệng ω, mũi, má hồng
  frogFaceTex = frogFaceTex || {};
  frogFaceTex[P.face] = frogFaceTex[P.face] || chibiFrogFaceTexture(P.face);
  const face = decal(frogFaceTex[P.face], 2.1, Math.PI * 0.5, Math.PI * 0.84);
  face.scale.copy(headMesh.scale);
  head.add(face);
  const jaw = mesh(sphere, belly, 0, -0.24, 0.06, 0.9 * slim, 0.34, 0.74);
  head.add(jaw);
  const mouth = jaw;
  // mắt to trên đỉnh đầu, vẽ kiểu anime, có mí để chớp
  const eyes = [];
  const lidGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const ER = 0.44;
  const irisCol = f.eye === '#111111' ? '#3b6fd8' : f.eye;
  if (!eyeTexCache.has(irisCol)) eyeTexCache.set(irisCol, chibiEyeTexture(irisCol));
  const eyeTex = eyeTexCache.get(irisCol);
  for (const s of [-1, 1]) {
    const ex = s * 0.45 * slim, ey = 0.44, ez = 0.2;
    const bump = mesh(sphere, plainSkin, ex, ey, ez, ER * 1.08, ER, ER * 1.02);
    head.add(bump);
    const eye = decal(eyeTex, 1.7, Math.PI * 0.12, Math.PI * 0.74, 1.015);
    eye.position.copy(bump.position);
    eye.scale.copy(bump.scale);
    eye.rotation.y = s * 0.3;
    head.add(eye);
    const lid = new THREE.Mesh(lidGeo, plainSkin);
    lid.position.set(ex, ey, ez);
    lid.scale.set(ER * 1.13, ER * 1.07, ER * 1.08);
    lid.rotation.x = -1.3;
    lid.castShadow = false;
    lid.userData.noOutline = true;
    head.add(lid);
    eyes.push({ g: null, lid });
  }
  // chân sau tròn mập
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.68 * bulk * slim * P.bs, 0.56, -0.66 * bulk * P.bs);
    hip.scale.setScalar(0.82 * P.ls);
    rig.add(hip);
    hip.add(mesh(sphere, skin, 0, 0, 0, 0.46, 0.44, 0.7));
    const knee = new THREE.Group();
    knee.position.set(s * 0.14, -0.28, 0.48);
    hip.add(knee);
    knee.add(mesh(sphereLo, plainSkin, 0, -0.08, -0.26, 0.22, 0.2, 0.46));
    knee.add(mesh(sphereLo, foot, s * 0.05, -0.36, -0.42, f.webbed ? 0.4 : 0.3, 0.08, f.webbed ? 0.5 : 0.4));
    for (let t = -1; t <= 1; t++) knee.add(mesh(sphereLo, foot, s * 0.05 + t * 0.15, -0.34, -0.1 + Math.abs(t) * -0.04, 0.09, 0.08, 0.1, false));
    legs.push({ hip, knee, side: s });
  }
  // chân trước ngắn
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 0.56 * bulk * slim * P.bs, 0.62, 0.4 * bulk * P.bs);
    sh.scale.setScalar(0.85 * P.as);
    rig.add(sh);
    sh.add(mesh(sphereLo, plainSkin, 0, -0.2, 0.05, 0.17, 0.34, 0.17));
    sh.add(mesh(sphereLo, foot, s * 0.05, -0.54, 0.16, 0.24, 0.07, 0.28));
    for (let t = -1; t <= 1; t++) sh.add(mesh(sphereLo, foot, s * 0.05 + t * 0.11, -0.52, 0.42 - Math.abs(t) * 0.04, 0.07, 0.065, 0.075, false));
    arms.push({ g: sh, side: s });
  }
  // yên bo tròn màu tươi, có cờ nhỏ phía sau
  const seat = new THREE.Group();
  seat.position.set(0, P.sy * bulk, P.sz);
  rig.add(seat);
  const leather = cel({ color: 0x9a5a2e });
  const pad = cel({ color: accent });
  const gold = cel({ color: 0xffd25a });
  const saddleBase = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.16, 1.05, 2, 0.07), leather);
  saddleBase.position.y = -0.04;
  saddleBase.castShadow = true;
  seat.add(saddleBase);
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.16, 0.82, 2, 0.075), pad);
  cushion.position.y = 0.1;
  cushion.castShadow = true;
  seat.add(cushion);
  const back = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.42, 0.14, 2, 0.06), pad);
  back.position.set(0, 0.24, -0.48);
  back.castShadow = true;
  seat.add(back);
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(sphereLo, gold);
    b.scale.setScalar(0.075);
    b.position.set(s * 0.55, 0.0, 0.45);
    seat.add(b);
  }
  const flag = null;
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.86 * bulk, 0.045, 6, 36), leather);
  strap.rotation.y = Math.PI / 2;
  strap.position.set(0, P.by, -0.6);
  strap.scale.multiplyScalar(P.bs);
  strap.scale.set(1, 0.8, 1.0);
  rig.add(strap);
  // má phồng khi đớp mồi
  const cheeks = [];
  for (const s of [-1, 1]) {
    const ch = mesh(sphereLo, belly, s * 0.62, -0.16, 0.3, 0.01, 0.01, 0.01, false);
    head.add(ch);
    cheeks.push(ch);
  }
  // vầng sáng bụng khi có buff nhảy cao
  const bellyGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xa8e05f, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  bellyGlow.scale.set(3.2, 2, 1);
  bellyGlow.position.set(0, 0.5, 0.1);
  rig.add(bellyGlow);
  // lá sen khiên
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 24, 16),
    new THREE.MeshToonMaterial({ color: 0x7fe08a, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })
  );
  shield.position.y = 1.4;
  shield.visible = false;
  g.add(shield);

  const extra = animalParts(f, rig, head, { bulk, slim, skin, plainSkin, belly, foot, dark });
  // tỉ lệ chibi: đầu rất to so với thân
  head.scale.setScalar(P.hs);
  // nhân vật tô phẳng: không tự đổ bóng lên mình để khỏi loang lổ
  g.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });

  g.traverse((o) => { if (o.isMesh) o.frustumCulled = true; });
  return { group: g, rig, body, head, jaw, mouth, eyes, legs, arms, seat, flag, cheeks, bellyGlow, shield, ...extra, mouthLocal: new THREE.Vector3(0, P.hy - 0.25, (P.hz + 0.95 * P.hs) * bulk) };
}

// Que tròn nối hai điểm (sừng, nhánh gạc, đuôi)
const stickGeo = new THREE.CylinderGeometry(1, 1, 1, 7);
function stick(mat, a, b, r0, r1 = r0) {
  const geo = r1 === r0 ? stickGeo : new THREE.CylinderGeometry(r1, r0, 1, 7);
  const m = new THREE.Mesh(geo, mat);
  const d = new THREE.Vector3().subVectors(b, a);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  if (geo === stickGeo) m.scale.set(r0, d.length(), r0);
  else m.scale.set(1, d.length(), 1);
  m.castShadow = true;
  return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Phụ kiện bắt chước thú khác: bờm, sừng, gạc, tai, cánh, đuôi. Trả về các phần có hoạt ảnh.
function animalParts(f, rig, head, k) {
  const A = f.animal;
  if (!A) return {};
  const { bulk, slim, plainSkin, belly } = k;
  const acc = cel({ color: f.acc, rim: 0.35 });
  const out = {};
  const backZ = -0.25 - 1.02 * bulk;
  // tai nhỏ hai bên đầu
  const ears = (inner, sx = 0.2, sy = 0.16, y = 0.36, tilt = 0.6) => {
    const inMat = cel({ color: inner, rim: 0 });
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(s * 0.8 * slim, y, -0.22);
      e.rotation.set(-0.2, s * 0.5, -s * tilt);
      e.add(mesh(sphereLo, plainSkin, 0, 0, 0, sx, sy * 1.6, sy * 0.6));
      e.add(mesh(sphereLo, inMat, 0, 0, sy * 0.35, sx * 0.62, sy * 1.1, sy * 0.3, false));
      head.add(e);
    }
  };
  // đuôi sau thân, đung đưa
  const tail = (mat, tipMat, len = 0.7, tipR = 0.18, up = 0.5) => {
    const t = new THREE.Group();
    t.position.set(0, 0.95 * bulk, backZ + 0.1);
    t.add(stick(mat, V(0, 0, 0), V(0, len * up, -len), 0.06, 0.04));
    if (tipMat) t.add(mesh(sphereLo, tipMat, 0, len * up, -len, tipR, tipR * 1.2, tipR));
    rig.add(t);
    out.tail = t;
  };
  if (A === 'zebra') {
    // bờm dựng sọc đen trắng chạy từ giữa hai mắt ra sau gáy
    const white = cel({ color: '#ffffff', rim: 0.3 });
    for (let i = 0; i < 7; i++) {
      const z = 0.12 - i * 0.14, y = 0.62 - i * i * 0.012;
      head.add(mesh(sphereLo, i % 2 ? white : acc, 0, y + 0.12, z - 0.12, 0.08, 0.3 - i * 0.02, 0.1));
    }
    ears('#ff9fb4', 0.17, 0.17, 0.42, 0.35);
    tail(plainSkin, acc, 0.7, 0.16, 0.2);
  } else if (A === 'lion') {
    // bờm bồng bềnh quanh mặt, hai tông cam
    const mane2 = cel({ color: shade(f.acc, 30), rim: 0.35 });
    const n = 15;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = i % 2 ? 0.34 : 0.3;
      head.add(mesh(sphereLo, i % 2 ? acc : mane2, Math.cos(a) * 1.0 * slim, Math.sin(a) * 0.78 + 0.02, -0.32, r, r, r * 0.9));
    }
    head.add(mesh(sphereLo, acc, 0, 0.05, -0.55, 0.95 * slim, 0.72, 0.42));
    ears(f.belly, 0.18, 0.15, 0.62, 0.3);
    tail(plainSkin, acc, 0.85, 0.2, 0.35);
  } else if (A === 'deer') {
    // gạc hươu chia nhánh mọc sau mắt
    for (const s of [-1, 1]) {
      const b = V(s * 0.32 * slim, 0.62, -0.12);
      const m1 = V(s * 0.62, 1.0, -0.16), m2 = V(s * 0.92, 1.36, -0.2), tip = V(s * 1.05, 1.68, -0.28);
      head.add(stick(acc, b, m1, 0.07, 0.06), stick(acc, m1, m2, 0.06, 0.05), stick(acc, m2, tip, 0.05, 0.035));
      head.add(stick(acc, m1, V(s * 0.5, 1.34, 0.08), 0.045, 0.03));
      head.add(stick(acc, m2, V(s * 1.28, 1.5, -0.1), 0.04, 0.028));
      head.add(mesh(sphereLo, acc, b.x, b.y, b.z, 0.09, 0.07, 0.09));
    }
    ears('#ffd9c8', 0.2, 0.14, 0.32, 0.9);
    // đuôi trắng ngắn
    rig.add(mesh(sphereLo, cel({ color: '#fff8ec', rim: 0.3 }), 0, 1.05 * bulk, backZ + 0.02, 0.2, 0.24, 0.16));
  } else if (A === 'tiger') {
    // tai tròn có lòng trắng, chóp đuôi đen
    ears('#fff3e2', 0.2, 0.15, 0.48, 0.45);
    tail(plainSkin, acc, 0.8, 0.13, 0.55);
    for (const z of [0.42, 0.6]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.022, 4, 10), acc);
      ring.position.set(0, 0.55 * z / 0.6 * 0.8, -0.8 * z / 0.6);
      ring.rotation.x = 0.5;
      out.tail.add(ring);
    }
  } else if (A === 'giraffe') {
    // hai sừng nhung nhỏ có núm tròn
    for (const s of [-1, 1]) {
      const b = V(s * 0.22, 0.58, -0.22), t = V(s * 0.3, 1.0, -0.3);
      head.add(stick(plainSkin, b, t, 0.07, 0.06));
      head.add(mesh(sphereLo, acc, t.x, t.y, t.z, 0.1, 0.1, 0.1));
    }
    ears(f.belly, 0.2, 0.13, 0.34, 1.0);
    tail(plainSkin, acc, 0.75, 0.14, 0.1);
  } else if (A === 'rabbit') {
    // tai thỏ dài, lòng hồng, hơi cụp về sau
    const pink = cel({ color: f.acc, rim: 0 });
    out.ears = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(s * 0.26, 0.6, -0.3);
      e.rotation.set(-0.35, 0, -s * 0.22);
      e.add(mesh(sphereLo, plainSkin, 0, 0.55, 0, 0.15, 0.6, 0.09));
      e.add(mesh(sphereLo, pink, 0, 0.55, 0.05, 0.085, 0.46, 0.05, false));
      head.add(e);
      out.ears.push({ g: e, side: s });
    }
    // đuôi bông tròn
    rig.add(mesh(sphereLo, cel({ color: '#ffffff', rim: 0.4 }), 0, 1.0 * bulk, backZ + 0.02, 0.28, 0.28, 0.24));
  } else if (A === 'buffalo') {
    // sừng trâu: chĩa ngang ra hai bên rồi cong vút lên
    for (const s of [-1, 1]) {
      const p0 = V(s * 0.5 * slim, 0.42, -0.05), p1 = V(s * 0.95, 0.5, -0.12), p2 = V(s * 1.28, 0.74, -0.18), p3 = V(s * 1.3, 1.08, -0.12);
      head.add(stick(acc, p0, p1, 0.13, 0.11), stick(acc, p1, p2, 0.11, 0.08), stick(acc, p2, p3, 0.08, 0.035));
      head.add(mesh(sphereLo, acc, p1.x, p1.y, p1.z, 0.11, 0.11, 0.11), mesh(sphereLo, acc, p2.x, p2.y, p2.z, 0.08, 0.08, 0.08));
    }
    ears(f.belly, 0.2, 0.13, 0.26, 1.2);
    // mũi to hơn và đuôi có chùm lông
    head.add(mesh(sphereLo, cel({ color: '#a99aa2', rim: 0.2 }), 0, 0.02, 0.72, 0.42 * slim, 0.24, 0.2));
    tail(plainSkin, cel({ color: '#3a3440', rim: 0.2 }), 0.7, 0.13, -0.2);
  } else if (A === 'bird') {
    // cánh chim lông xếp lớp, xòe ra khi bay
    const tipMat = acc;
    out.wings = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(s * 0.8 * bulk, 1.25 * bulk, -0.3);
      for (let i = 0; i < 5; i++) {
        const len = 1.3 - i * 0.13, a = -0.2 - i * 0.24;
        const fx = Math.cos(a) * len * 0.5, fz = Math.sin(a) * len * 0.5;
        const fm = mesh(sphereLo, i < 3 ? plainSkin : k.skin, s * (0.2 + fx), 0, fz, len * 0.55, 0.07, 0.17);
        fm.rotation.y = -s * a;
        w.add(fm);
        const tp = mesh(sphereLo, tipMat, s * (0.2 + fx * 1.8), 0.005, fz * 1.8, 0.2, 0.06, 0.13, false);
        tp.rotation.y = -s * a;
        w.add(tp);
      }
      rig.add(w);
      out.wings.push({ g: w, side: s });
    }
    // mào lông trên đầu
    for (let i = 0; i < 3; i++) {
      const c = stick(i === 1 ? acc : plainSkin, V(0, 0.6, -0.05 - i * 0.12), V(0, 1.0 - i * 0.06, -0.25 - i * 0.2), 0.055, 0.03);
      head.add(c);
    }
    // đuôi lông xòe
    const t = new THREE.Group();
    t.position.set(0, 1.0 * bulk, backZ + 0.15);
    for (let i = -2; i <= 2; i++) {
      const fm = mesh(sphereLo, Math.abs(i) === 2 ? acc : plainSkin, i * 0.14, 0.12 + Math.abs(i) * -0.03, -0.42, 0.1, 0.05, 0.42);
      fm.rotation.set(-0.45, i * 0.22, 0);
      t.add(fm);
    }
    rig.add(t);
    out.tail = t;
  }
  return out;
}

// Người cưỡi kawaii: đầu tròn bầu, mắt chấm, má hồng, mũ len pastel có món trang trí riêng
let kawaiiFace;
const pastel = (hex, k = 0.38) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), k).getHexString();
const TOPPERS = ['sprout', 'flower', 'star', 'cherry', 'pompom', 'heart', 'leaf', 'cloud'];
const TOPPER_OF = { 'Ba Lúa': 'star', 'Mèo Sen': 'flower', 'Gió Nồm': 'cloud', 'Mây Chiều': 'sprout', 'Đậu Đỏ': 'cherry', 'Bạn': 'heart' };
function topper(kind, mat2) {
  const t = new THREE.Group();
  const add = (geo, m, x, y, z, sx, sy, sz, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy ?? sx, sz ?? sx); o.rotation.z = rz; o.castShadow = true; t.add(o); return o; };
  const green = cel({ color: '#7fd46a' }), pink = cel({ color: '#ff9ec2' }), yellow = cel({ color: '#ffd84d' }), red = cel({ color: '#ff6f7f' }), white = cel({ color: '#ffffff' }), stem = cel({ color: '#8a5a3a' });
  if (kind === 'sprout' || kind === 'leaf') {
    add(stickGeo, green, 0, 0.1, 0, 0.03, 0.22, 0.03);
    add(sphereLo, green, -0.1, 0.24, 0, 0.13, 0.06, 0.08, 0.6);
    if (kind === 'sprout') add(sphereLo, green, 0.1, 0.26, 0, 0.13, 0.06, 0.08, -0.6);
  } else if (kind === 'flower') {
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; add(sphereLo, pink, Math.cos(a) * 0.11, 0.1, Math.sin(a) * 0.11, 0.08, 0.05, 0.08); }
    add(sphereLo, yellow, 0, 0.12, 0, 0.07, 0.05, 0.07);
  } else if (kind === 'star') {
    const sh = new THREE.Shape();
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.07 : 0.16; k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
    g.translate(0, 0, -0.03);
    add(g, yellow, 0, 0.18, 0, 1, 1, 1);
  } else if (kind === 'cherry') {
    add(stickGeo, stem, -0.05, 0.16, 0, 0.015, 0.2, 0.015, 0.35);
    add(stickGeo, stem, 0.05, 0.16, 0, 0.015, 0.2, 0.015, -0.35);
    add(sphereLo, red, -0.1, 0.06, 0, 0.08);
    add(sphereLo, red, 0.1, 0.06, 0, 0.08);
  } else if (kind === 'pompom') {
    add(sphereLo, mat2, 0, 0.1, 0, 0.14);
  } else if (kind === 'heart') {
    add(sphereLo, red, -0.06, 0.18, 0, 0.08, 0.08, 0.06);
    add(sphereLo, red, 0.06, 0.18, 0, 0.08, 0.08, 0.06);
    add(new THREE.ConeGeometry(0.11, 0.15, 12), red, 0, 0.08, 0, 1, 1, 0.55).rotation.z = Math.PI;
  } else if (kind === 'cloud') {
    add(sphereLo, white, 0, 0.14, 0, 0.11);
    add(sphereLo, white, -0.11, 0.1, 0, 0.08);
    add(sphereLo, white, 0.11, 0.1, 0, 0.08);
  }
  return t;
}
export function makeRider(r) {
  const g = new THREE.Group();
  const shirt = cel({ color: pastel(r.shirt, 0.3) });
  const pants = cel({ color: pastel('#6a7ab8', 0.35) });
  const skin = cel({ color: pastel(r.skin, 0.25), fill: 0.6 });
  const hatCol = pastel(r.helmet === '#2a2a2a' ? '#8a7ac8' : r.helmet, 0.35);
  const hatM = cel({ color: hatCol });
  const hatTrim = cel({ color: pastel(hatCol, 0.5) });
  const white = cel({ color: 0xffffff });
  const shoe = cel({ color: pastel(r.shirt, 0.15) });
  // thân tròn như hạt đậu
  const torso = new THREE.Mesh(sphere, shirt);
  torso.scale.set(0.27, 0.27, 0.25);
  torso.position.set(0, 0.36, 0.02);
  torso.castShadow = true;
  g.add(torso);
  // đầu tròn bầu, rộng hơn cao
  const headG = new THREE.Group();
  headG.position.set(0, 0.9, 0.05);
  g.add(headG);
  const HR = 0.58;
  const head = new THREE.Mesh(sphere, skin);
  head.scale.set(HR * 1.2, HR * 0.94, HR * 1.02);
  head.castShadow = true;
  headG.add(head);
  kawaiiFace = kawaiiFace || kawaiiFaceTexture();
  const face = decal(kawaiiFace, 2.0, Math.PI * 0.4, Math.PI * 0.74);
  face.scale.copy(head.scale);
  headG.add(face);
  // tóc ngắn ôm sau gáy và hai bên, để nhìn từ sau lưng vẫn ra người
  const hairM = cel({ color: pastel(r.hair || '#4a3428', 0.3) });
  const hair = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 12, Math.PI / 2 + 1.2, Math.PI * 2 - 2.4, Math.PI * 0.2, Math.PI * 0.44), hairM);
  hair.scale.set(HR * 1.22, HR * 0.96, HR * 1.05);
  hair.castShadow = true;
  headG.add(hair);
  // nơ nhỏ sau gáy cùng màu áo
  const bowM = cel({ color: pastel(r.shirt, 0.2) });
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(sphereLo, bowM);
    w.scale.set(0.11, 0.08, 0.05);
    w.position.set(sx * 0.1, -0.08, -HR * 1.02);
    w.rotation.z = sx * 0.35;
    headG.add(w);
  }
  const knot = new THREE.Mesh(sphereLo, bowM);
  knot.scale.set(0.05, 0.05, 0.05);
  knot.position.set(0, -0.08, -HR * 1.05);
  headG.add(knot);
  if (r.hat === 'nonla') {
    // nón lá tròn trịa màu kem
    const nl = cel({ color: '#f8e8b0', side: THREE.DoubleSide });
    const hat = new THREE.Mesh(new THREE.ConeGeometry(1.02, 0.46, 28, 1, true), nl);
    hat.position.y = HR * 0.86;
    hat.castShadow = true;
    headG.add(hat);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.045, 6, 28), hatM);
    band.rotation.x = Math.PI / 2;
    band.position.y = HR * 0.66;
    headG.add(band);
  } else {
    // mũ len tròn ôm đầu, viền cuộn, có món trang trí riêng trên đỉnh
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.34), hatM);
    beanie.scale.set(HR * 1.25, HR * 1.0, HR * 1.07);
    beanie.position.y = 0.02;
    beanie.castShadow = true;
    headG.add(beanie);
    const roll = new THREE.Mesh(new THREE.TorusGeometry(1, 0.11, 8, 32), hatTrim);
    roll.rotation.x = Math.PI / 2;
    roll.scale.set(HR * 1.08, HR * 0.94, 1);
    roll.position.y = HR * 0.48;
    headG.add(roll);
    let h = 2166136261;
    for (const ch of r.name || '') { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    h = (h * 131) >>> 0;
    const tp = topper(TOPPER_OF[r.name] || TOPPERS[(h >>> 3) % TOPPERS.length], hatTrim);
    tp.position.y = HR * 0.94;
    headG.add(tp);
  }
  // tay tròn ngắn, găng trắng
  const arms = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(s * 0.24, 0.44, 0.06);
    g.add(a);
    const up = new THREE.Mesh(sphereLo, shirt);
    up.scale.set(0.09, 0.09, 0.14);
    up.position.set(0, -0.04, 0.1);
    a.add(up);
    const hand = new THREE.Mesh(sphereLo, white);
    hand.scale.setScalar(0.1);
    hand.position.set(-s * 0.02, -0.08, 0.24);
    a.add(hand);
    arms.push(a);
  }
  // chân tròn ngắn
  const legs = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group();
    l.position.set(s * 0.17, 0.14, 0.08);
    g.add(l);
    const th = new THREE.Mesh(sphereLo, pants);
    th.scale.set(0.1, 0.09, 0.14);
    th.position.set(s * 0.03, -0.02, 0.08);
    l.add(th);
    const sh = new THREE.Mesh(sphereLo, shoe);
    sh.scale.set(0.11, 0.09, 0.13);
    sh.position.set(s * 0.05, -0.12, 0.2);
    l.add(sh);
    legs.push(l);
  }
  g.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  return { group: g, head: headG, arms, legs, torso };
}

// Cò trắng đưa tay đua về đường
export function makeStork() {
  const g = new THREE.Group();
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf6f3ea, roughness: 0.6, sheen: 0.5 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 });
  const beak = new THREE.MeshStandardMaterial({ color: 0xe8a23a, roughness: 0.4 });
  const body = new THREE.Mesh(sphere, white);
  body.scale.set(0.7, 0.6, 1.3);
  g.add(body);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.2, 1), new THREE.Vector3(0, 0.9, 1.4), new THREE.Vector3(0, 1.0, 2.0)]), 16, 0.13, 8), white);
  g.add(neck);
  const head = new THREE.Mesh(sphereLo, white);
  head.scale.setScalar(0.25);
  head.position.set(0, 1.0, 2.05);
  g.add(head);
  const bk = new THREE.Mesh(new THREE.ConeGeometry(0.08, 1.1, 8), beak);
  bk.rotation.x = Math.PI / 2 + 0.6;
  bk.position.set(0, 0.7, 2.5);
  g.add(bk);
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(s * 0.5, 0.2, 0.1);
    g.add(w);
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 1.1), white);
    m.position.x = s * 1.3;
    w.add(m);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 1.0), black);
    tip.position.x = s * 2.9;
    w.add(tip);
    wings.push(w);
  }
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 6), beak);
    leg.position.set(s * 0.15, -0.9, -0.8);
    leg.rotation.x = 0.9;
    g.add(leg);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  toonify(g);
  addOutlines(g, outlineMat(0x2a2620), new Set(wings), 0.05);
  g.scale.setScalar(1.4);
  return { group: g, wings };
}

// Bông Súng Bí Ẩn (hộp vật phẩm)
export function makeItemFlowerGeometry() {
  const parts = [];
  const petal = new THREE.SphereGeometry(1, 12, 8);
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 8 : 10;
    for (let k = 0; k < n; k++) {
      const p = petal.clone();
      p.scale(0.16, 0.05, 0.42);
      p.translate(0, 0, 0.36);
      p.rotateX(-0.5 - ring * 0.45);
      p.rotateY((k / n) * Math.PI * 2 + ring * 0.3);
      p.translate(0, 0.02 + ring * 0.05, 0);
      parts.push(p);
    }
  }
  const g = mergeGeometries(parts);
  return g;
}

// Côn trùng
export function makeFly() {
  const g = new THREE.Group();
  const bodyM = new THREE.MeshPhysicalMaterial({ color: 0x1f8c7d, roughness: 0.2, metalness: 0.6, clearcoat: 1, emissive: 0x0b3a33, emissiveIntensity: 0.6 });
  const wingM = new THREE.MeshPhysicalMaterial({ color: 0xdff7f2, transparent: true, opacity: 0.55, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const eye = new THREE.MeshStandardMaterial({ color: 0xa8231c, roughness: 0.3 });
  const b = new THREE.Mesh(sphereLo, bodyM);
  b.scale.set(0.16, 0.14, 0.26);
  g.add(b);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(sphereLo, eye);
    e.scale.setScalar(0.08);
    e.position.set(s * 0.08, 0.05, 0.2);
    g.add(e);
  }
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(s * 0.06, 0.1, 0);
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.24, 12), wingM);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(0.6, 1, 1);
    m.position.set(s * 0.2, 0, -0.08);
    w.add(m);
    g.add(w);
    wings.push(w);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xa8e05f, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.6);
  toonify(g);
  g.add(halo);
  g.scale.setScalar(1.5);
  return { group: g, wings, halo };
}

export function makeMosquito() {
  const g = new THREE.Group();
  const stripe = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.4 });
  const wingM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  for (let k = 0; k < 4; k++) {
    const seg = new THREE.Mesh(sphereLo, k % 2 ? white : stripe);
    seg.scale.set(0.07, 0.07, 0.1);
    seg.position.z = -0.08 * k;
    g.add(seg);
  }
  const head = new THREE.Mesh(sphereLo, stripe);
  head.scale.setScalar(0.07);
  head.position.z = 0.1;
  g.add(head);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 4), stripe);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.24;
  g.add(nose);
  for (let k = 0; k < 6; k++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.45, 3), stripe);
    const s = k % 2 ? 1 : -1;
    l.position.set(s * 0.15, -0.12, -0.08 * Math.floor(k / 2) + 0.05);
    l.rotation.z = s * 0.9;
    g.add(l);
  }
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(s * 0.03, 0.05, 0);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.1), wingM);
    m.position.x = s * 0.17;
    m.rotation.x = -Math.PI / 2;
    w.add(m);
    g.add(w);
    wings.push(w);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0x7fd8ff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.5);
  toonify(g);
  g.add(halo);
  g.scale.setScalar(2.0);
  return { group: g, wings, halo };
}
