import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { shade, glowTexture, toonSkinTexture } from './textures.js';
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

// Ếch kiểu hoạt hình: đầu to, mắt to long lanh, má hồng. Hướng mặt về +z. Trả về group và các phần để làm hoạt ảnh.
export function makeFrog(f, seed = 1, accent = '#f5c451') {
  const g = new THREE.Group();
  const rig = new THREE.Group(); // phần nhún nhảy
  g.add(rig);
  const bulk = f.bulky || 1;
  const slim = f.slim ? 0.93 : 1;
  const skin = toonMat({ map: toonSkinTexture(f, seed * 13 + 5), rim: 0.22 });
  const plainSkin = toonMat({ color: f.skin, rim: 0.22 });
  const belly = toonMat({ color: f.belly, rim: 0.2 });
  const dark = toonMat({ color: 0x3a1a1a, rim: 0 });
  dark.userData.noOutline = true;
  const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xfffdf6 });
  const iris = toonMat({ color: f.eye === '#111111' ? '#3b6fd8' : f.eye, emissive: new THREE.Color(f.eye), emissiveIntensity: 0.15, rim: 0 });
  iris.userData.noOutline = true;
  const pupil = new THREE.MeshBasicMaterial({ color: 0x120c0a });
  pupil.userData.noOutline = true;
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  shine.userData.noOutline = true;
  const blush = new THREE.MeshBasicMaterial({ color: 0xff8fa0, transparent: true, opacity: 0.7, depthWrite: false });
  blush.userData.noOutline = true;
  const HOOF = { zebra: '#3a3a42', deer: '#6a4428', giraffe: '#6a4428', buffalo: '#3a3440', lion: '#d9964a', tiger: '#fff3e2', rabbit: '#ffd0dc' };
  const foot = toonMat({ color: f.webbed ? '#f29a46' : HOOF[f.animal] || shade(f.skin, 26), rim: 0.3 });

  // thân tròn, đầu to gần bằng thân
  const body = mesh(sphere, skin, 0, 0.92, -0.25, 1.0 * bulk * slim, 0.8 * bulk, 1.08 * bulk);
  rig.add(body);
  rig.add(mesh(sphere, belly, 0, 0.74, 0.1, 0.86 * bulk * slim, 0.56 * bulk, 0.96 * bulk));
  const head = new THREE.Group();
  head.position.set(0, 1.3, 0.78 * bulk);
  rig.add(head);
  head.add(mesh(sphere, ['zebra', 'tiger', 'giraffe'].includes(f.animal) ? skin : plainSkin, 0, 0, 0, 1.02 * slim, 0.7, 0.86));
  const jaw = mesh(sphere, belly, 0, -0.2, 0.08, 0.94 * slim, 0.38, 0.76);
  head.add(jaw);
  // miệng cười: đường cong rộng hai bên má
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.034, 6, 36, Math.PI * 0.82), dark);
  mouth.rotation.set(Math.PI / 2 - 0.16, 0, Math.PI + Math.PI * 0.09);
  mouth.position.set(0, -0.08, 0.1);
  mouth.scale.set(slim * 1.03, 1.0, 1);
  head.add(mouth);
  // mũi
  for (const s of [-1, 1]) head.add(mesh(sphereLo, dark, s * 0.15, 0.24, 0.8, 0.04, 0.03, 0.03, false));
  // má hồng
  for (const s of [-1, 1]) {
    const b = mesh(sphereLo, blush, s * 0.66 * slim, -0.04, 0.6, 0.17, 0.09, 0.05, false);
    b.rotation.y = s * 0.75;
    b.renderOrder = 2;
    head.add(b);
  }
  // mắt to nhô trên đỉnh đầu, có mí để chớp
  const eyes = [];
  const lidGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const ER = 0.43;
  for (const s of [-1, 1]) {
    const ex = s * 0.44 * slim, ey = 0.4, ez = 0.26;
    head.add(mesh(sphere, plainSkin, ex, ey - 0.1, ez - 0.06, ER * 1.12, ER * 0.95, ER * 1.08));
    head.add(mesh(sphere, eyeWhite, ex, ey, ez, ER, ER * 1.04, ER));
    const d = new THREE.Vector3(s * 0.3, 0.04, 1).normalize();
    head.add(mesh(sphere, iris, ex + d.x * ER * 0.36, ey + d.y * ER * 0.36, ez + d.z * ER * 0.36, ER * 0.72, ER * 0.8, ER * 0.72, false));
    head.add(mesh(sphere, pupil, ex + d.x * ER * 0.62, ey + d.y * ER * 0.62, ez + d.z * ER * 0.62, ER * 0.48, ER * 0.56, ER * 0.46, false));
    head.add(mesh(sphereLo, shine, ex + d.x * ER * 0.9 - s * 0.08 - 0.04, ey + 0.13, ez + d.z * ER * 0.92, 0.1, 0.11, 0.06, false));
    head.add(mesh(sphereLo, shine, ex + d.x * ER * 0.98 + 0.06, ey - 0.1, ez + d.z * ER * 0.96, 0.045, 0.045, 0.035, false));
    const lid = new THREE.Mesh(lidGeo, plainSkin);
    lid.position.set(ex, ey, ez);
    lid.scale.set(ER * 1.07, ER * 1.1, ER * 1.07);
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
    hip.position.set(s * 0.86 * bulk * slim, 0.68, -0.72 * bulk);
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
    sh.position.set(s * 0.66 * bulk * slim, 0.66, 0.66 * bulk);
    rig.add(sh);
    sh.add(mesh(sphereLo, plainSkin, 0, -0.2, 0.05, 0.17, 0.34, 0.17));
    sh.add(mesh(sphereLo, foot, s * 0.05, -0.54, 0.16, 0.24, 0.07, 0.28));
    for (let t = -1; t <= 1; t++) sh.add(mesh(sphereLo, foot, s * 0.05 + t * 0.11, -0.52, 0.42 - Math.abs(t) * 0.04, 0.07, 0.065, 0.075, false));
    arms.push({ g: sh, side: s });
  }
  // yên bo tròn màu tươi, có cờ nhỏ phía sau
  const seat = new THREE.Group();
  seat.position.set(0, 1.6 * bulk, -0.3);
  rig.add(seat);
  const leather = toonMat({ color: 0x9a5a2e, rim: 0.2 });
  const pad = toonMat({ color: accent, rim: 0.25 });
  const gold = toonMat({ color: 0xffd25a, rim: 0.4, emissive: 0x3a2a00, emissiveIntensity: 1 });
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
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.98 * bulk, 0.045, 6, 36), leather);
  strap.rotation.y = Math.PI / 2;
  strap.position.set(0, 0.92, -0.3);
  strap.scale.set(1, 0.82, 1.08);
  rig.add(strap);
  // dây cương
  const rein = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.022, 4, 24, Math.PI), leather);
  rein.position.set(0, 1.5, 0.5);
  rein.rotation.set(-0.5, 0, 0);
  rig.add(rein);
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
  // tỉ lệ chibi: đầu to, thân và chân nhỏ lại
  head.scale.setScalar(1.24);
  head.position.set(0, 1.38, 0.86 * bulk);
  body.scale.multiplyScalar(0.9);
  for (const l of legs) l.hip.scale.setScalar(0.86);
  for (const a of arms) a.g.scale.setScalar(0.92);

  g.traverse((o) => { if (o.isMesh) o.frustumCulled = true; });
  return { group: g, rig, body, head, jaw, mouth, eyes, legs, arms, seat, flag, cheeks, bellyGlow, shield, ...extra, mouthLocal: new THREE.Vector3(0, 1.15, 2.0 * bulk) };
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
  const acc = toonMat({ color: f.acc, rim: 0.35 });
  const out = {};
  const backZ = -0.25 - 1.02 * bulk;
  // tai nhỏ hai bên đầu
  const ears = (inner, sx = 0.2, sy = 0.16, y = 0.36, tilt = 0.6) => {
    const inMat = toonMat({ color: inner, rim: 0 });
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
    const white = toonMat({ color: '#ffffff', rim: 0.3 });
    for (let i = 0; i < 7; i++) {
      const z = 0.12 - i * 0.14, y = 0.62 - i * i * 0.012;
      head.add(mesh(sphereLo, i % 2 ? white : acc, 0, y + 0.06, z, 0.08, 0.3 - i * 0.02, 0.1));
    }
    ears('#ff9fb4', 0.17, 0.17, 0.42, 0.35);
    tail(plainSkin, acc, 0.7, 0.16, 0.2);
  } else if (A === 'lion') {
    // bờm bồng bềnh quanh mặt, hai tông cam
    const mane2 = toonMat({ color: shade(f.acc, 30), rim: 0.35 });
    const n = 15;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = i % 2 ? 0.34 : 0.3;
      head.add(mesh(sphereLo, i % 2 ? acc : mane2, Math.cos(a) * 0.98 * slim, Math.sin(a) * 0.72 + 0.02, -0.3, r, r, r * 0.9));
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
    rig.add(mesh(sphereLo, toonMat({ color: '#fff8ec', rim: 0.3 }), 0, 1.05 * bulk, backZ + 0.02, 0.2, 0.24, 0.16));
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
    const pink = toonMat({ color: f.acc, rim: 0 });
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
    rig.add(mesh(sphereLo, toonMat({ color: '#ffffff', rim: 0.4 }), 0, 1.0 * bulk, backZ + 0.02, 0.28, 0.28, 0.24));
  } else if (A === 'buffalo') {
    // sừng trâu: chĩa ngang ra hai bên rồi cong vút lên
    for (const s of [-1, 1]) {
      const p0 = V(s * 0.5 * slim, 0.42, -0.05), p1 = V(s * 0.95, 0.5, -0.12), p2 = V(s * 1.28, 0.74, -0.18), p3 = V(s * 1.3, 1.08, -0.12);
      head.add(stick(acc, p0, p1, 0.13, 0.11), stick(acc, p1, p2, 0.11, 0.08), stick(acc, p2, p3, 0.08, 0.035));
      head.add(mesh(sphereLo, acc, p1.x, p1.y, p1.z, 0.11, 0.11, 0.11), mesh(sphereLo, acc, p2.x, p2.y, p2.z, 0.08, 0.08, 0.08));
    }
    ears(f.belly, 0.2, 0.13, 0.26, 1.2);
    // mũi to hơn và đuôi có chùm lông
    head.add(mesh(sphereLo, toonMat({ color: '#a99aa2', rim: 0.2 }), 0, 0.02, 0.72, 0.42 * slim, 0.24, 0.2));
    tail(plainSkin, toonMat({ color: '#3a3440', rim: 0.2 }), 0.7, 0.13, -0.2);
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

// Người cưỡi chibi: đầu to, mắt tròn, má hồng
export function makeRider(r) {
  const g = new THREE.Group();
  const shirt = toonMat({ color: r.shirt, rim: 0.3 });
  const pants = toonMat({ color: 0x34405a, rim: 0.2 });
  const skin = toonMat({ color: r.skin, rim: 0.3, rimColor: 0xffe8d8 });
  const helm = toonMat({ color: r.helmet, rim: 0.45 });
  const white = toonMat({ color: 0xffffff, rim: 0.2 });
  const boot = toonMat({ color: 0x5a3a26, rim: 0.2 });
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x1c1410 });
  eyeM.userData.noOutline = true;
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  shine.userData.noOutline = true;
  const blush = new THREE.MeshBasicMaterial({ color: 0xff8f9a, transparent: true, opacity: 0.7, depthWrite: false });
  blush.userData.noOutline = true;
  const mouthM = new THREE.MeshBasicMaterial({ color: 0x7a2a22 });
  mouthM.userData.noOutline = true;
  const cap = (rad, len) => new THREE.CapsuleGeometry(rad, len, 5, 12);
  const torso = new THREE.Mesh(cap(0.25, 0.26), shirt);
  torso.position.set(0, 0.48, 0.02);
  torso.rotation.x = 0.18;
  torso.castShadow = true;
  g.add(torso);
  // khăn quàng màu mũ bảo hiểm
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 6, 18), helm);
  scarf.rotation.x = Math.PI / 2 + 0.2;
  scarf.position.set(0, 0.74, 0.04);
  g.add(scarf);
  const hips = new THREE.Mesh(cap(0.24, 0.08), pants);
  hips.position.set(0, 0.22, -0.02);
  hips.castShadow = true;
  g.add(hips);
  const headG = new THREE.Group();
  headG.position.set(0, 1.16, 0.1);
  g.add(headG);
  const HR = 0.56;
  const head = new THREE.Mesh(new THREE.SphereGeometry(HR, 26, 18), skin);
  head.scale.set(1.04, 0.96, 1);
  head.castShadow = true;
  headG.add(head);
  for (const s of [-1, 1]) {
    // mắt to kiểu chibi: tròng đen bầu dục, hai đốm sáng
    const e = new THREE.Mesh(sphereLo, eyeM);
    e.scale.set(0.095, 0.13, 0.04);
    e.position.set(s * 0.19, -0.04, HR * 0.93);
    e.rotation.y = s * 0.36;
    headG.add(e);
    const sh = new THREE.Mesh(sphereLo, shine);
    sh.scale.setScalar(0.04);
    sh.position.set(s * 0.19 - 0.03, 0.01, HR * 0.97);
    headG.add(sh);
    const sh2 = new THREE.Mesh(sphereLo, shine);
    sh2.scale.setScalar(0.018);
    sh2.position.set(s * 0.19 + 0.03, -0.08, HR * 0.97);
    headG.add(sh2);
    const b = new THREE.Mesh(sphereLo, blush);
    b.scale.set(0.1, 0.05, 0.03);
    b.position.set(s * 0.33, -0.15, HR * 0.8);
    b.rotation.y = s * 0.6;
    b.renderOrder = 2;
    headG.add(b);
  }
  // tóc phía sau gáy cho đầu tròn nhìn từ sau không bị trọc
  const hairM = toonMat({ color: r.hair || '#4a2e24', rim: 0.25 });
  const backHair = new THREE.Mesh(new THREE.SphereGeometry(HR * 1.05, 20, 12, Math.PI, Math.PI, Math.PI * 0.2, Math.PI * 0.55), hairM);
  backHair.position.set(0, 0.01, -0.015);
  headG.add(backHair);
  const tuft = new THREE.Mesh(sphereLo, hairM);
  tuft.scale.set(0.16, 0.1, 0.12);
  tuft.position.set(0, -HR * 0.55, -HR * 0.82);
  headG.add(tuft);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.013, 4, 12, Math.PI), mouthM);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.17, HR * 0.95);
  headG.add(smile);
  if (r.hat === 'nonla') {
    const hatM = toonMat({ color: 0xf0e0aa, rim: 0.3, side: THREE.DoubleSide });
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.94, 0.48, 28, 1, true), hatM);
    hat.position.y = 0.48;
    hat.castShadow = true;
    headG.add(hat);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.035, 4, 24), toonMat({ color: r.shirt, rim: 0 }));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.45;
    headG.add(band);
    // tóc mái
    const hair = new THREE.Mesh(new THREE.SphereGeometry(HR * 1.03, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), toonMat({ color: 0x2a1c16, rim: 0.2 }));
    hair.position.y = 0.02;
    headG.add(hair);
  } else {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(HR * 1.1, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), helm);
    helmet.position.y = 0.06;
    helmet.castShadow = true;
    headG.add(helmet);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(HR * 1.06, 0.035, 6, 24, Math.PI), white);
    stripe.rotation.set(0, Math.PI / 2, 0);
    stripe.position.y = 0.08;
    headG.add(stripe);
    // kính bảo hộ đeo trên mũ
    const lens = toonMat({ color: 0x8fd8ff, emissive: 0x1a4a66, emissiveIntensity: 1, rim: 0.6 });
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(sphereLo, lens);
      l.scale.set(0.11, 0.09, 0.05);
      l.position.set(s * 0.17, HR * 0.76, HR * 0.74);
      l.rotation.x = -0.75;
      headG.add(l);
    }
    const strapG = new THREE.Mesh(new THREE.TorusGeometry(HR * 1.08, 0.025, 4, 28), toonMat({ color: 0x2a2a2a, rim: 0 }));
    strapG.rotation.x = Math.PI / 2 - 0.75;
    strapG.position.y = 0.2;
    headG.add(strapG);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(s * 0.28, 0.66, 0.06);
    g.add(a);
    const up = new THREE.Mesh(cap(0.085, 0.26), shirt);
    up.position.set(0, -0.1, 0.13);
    up.rotation.x = 1.1;
    up.castShadow = true;
    a.add(up);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), white);
    hand.position.set(-s * 0.05, -0.2, 0.33);
    a.add(hand);
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group();
    l.position.set(s * 0.3, 0.2, 0.05);
    l.rotation.z = s * 0.5;
    g.add(l);
    const th = new THREE.Mesh(cap(0.1, 0.2), pants);
    th.position.set(s * 0.08, -0.1, 0.1);
    th.rotation.x = 1.25;
    th.castShadow = true;
    l.add(th);
    const sh = new THREE.Mesh(cap(0.11, 0.16), boot);
    sh.position.set(s * 0.12, -0.32, 0.24);
    sh.castShadow = true;
    l.add(sh);
    legs.push(l);
  }
  g.scale.setScalar(0.95);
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
