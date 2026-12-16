import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { skinTexture, bumpNoise, shade, glowTexture } from './textures.js';

const sphere = new THREE.SphereGeometry(1, 30, 20);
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

// Ếch: hướng mặt về +z. Trả về group và các phần để làm hoạt ảnh.
export function makeFrog(f, seed = 1) {
  const g = new THREE.Group();
  const rig = new THREE.Group(); // phần nhún nhảy
  g.add(rig);
  const bulk = f.bulky || 1;
  const slim = f.slim ? 0.92 : 1;
  const skinMap = skinTexture(f, seed * 13 + 5);
  const skin = new THREE.MeshPhysicalMaterial({
    map: skinMap,
    roughness: f.warty ? 0.62 : 0.36,
    clearcoat: f.warty ? 0.25 : 0.85,
    clearcoatRoughness: 0.28,
    bumpMap: bumpNoise(seed, f.warty),
    bumpScale: f.warty ? 2.2 : 0.6,
    sheen: 0.3,
    sheenColor: new THREE.Color(shade(f.skin, 60)),
    // ếch thủy tinh: giả độ trong bằng ánh phát nhẹ, không dùng transmission vì nó vẽ lại cả cảnh thêm một lần
    emissive: f.glass ? new THREE.Color(shade(f.skin, 40)) : new THREE.Color(0x000000),
    emissiveIntensity: f.glass ? 0.18 : 0,
  });
  const belly = new THREE.MeshPhysicalMaterial({ color: f.belly, roughness: 0.5, clearcoat: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b140e, roughness: 0.4 });
  const eyeWhite = new THREE.MeshPhysicalMaterial({ color: 0xf6f0dc, roughness: 0.15, clearcoat: 1 });
  const iris = new THREE.MeshPhysicalMaterial({ color: f.eye, roughness: 0.2, clearcoat: 1, emissive: new THREE.Color(f.eye), emissiveIntensity: 0.08 });
  const pupil = new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.05, clearcoat: 1 });
  const foot = new THREE.MeshPhysicalMaterial({ color: f.webbed ? 0xe08a3a : shade(f.skin, 20), roughness: 0.45, clearcoat: 0.5 });

  const body = mesh(sphere, skin, 0, 0.95, -0.05, 1.12 * bulk * slim, 0.78 * bulk, 1.32 * bulk);
  rig.add(body);
  const bellyM = mesh(sphere, belly, 0, 0.72, 0.15, 1.0 * bulk * slim, 0.55 * bulk, 1.2 * bulk);
  rig.add(bellyM);
  const head = new THREE.Group();
  head.position.set(0, 1.18, 1.0 * bulk);
  rig.add(head);
  head.add(mesh(sphere, skin, 0, 0, 0.05, 1.0 * slim, 0.58, 0.86));
  const jaw = mesh(sphere, belly, 0, -0.16, 0.12, 0.92 * slim, 0.36, 0.78);
  head.add(jaw);
  // miệng
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.028, 6, 40, Math.PI), dark);
  mouth.rotation.set(Math.PI / 2, 0, Math.PI);
  mouth.position.set(0, -0.06, 0.12);
  mouth.scale.set(slim, 1.05, 1);
  head.add(mouth);
  // mũi
  for (const s of [-1, 1]) head.add(mesh(sphereLo, dark, s * 0.18, 0.2, 0.84, 0.045, 0.03, 0.03, false));
  // mắt
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(s * 0.52 * slim, 0.4, 0.08);
    head.add(e);
    e.add(mesh(sphere, skin, 0, -0.05, 0, 0.36, 0.3, 0.36));
    e.add(mesh(sphere, eyeWhite, 0, 0.06, 0.04, 0.3, 0.3, 0.3));
    e.add(mesh(sphere, iris, s * 0.07, 0.08, 0.2, 0.2, 0.22, 0.14, false));
    e.add(mesh(sphere, pupil, s * 0.1, 0.08, 0.27, 0.12, 0.08, 0.08, false));
    const lid = mesh(sphere, skin, 0, 0.12, -0.02, 0.33, 0.2, 0.34);
    e.add(lid);
    if (f.horns) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 12), skin);
      horn.position.set(0, 0.38, -0.05);
      horn.rotation.z = -s * 0.25;
      horn.castShadow = true;
      e.add(horn);
    }
    eyes.push({ g: e, lid });
  }
  // chân sau
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.95 * bulk * slim, 0.75, -0.7 * bulk);
    rig.add(hip);
    hip.add(mesh(sphere, skin, 0, 0, 0, 0.42, 0.42, 0.78));
    const knee = new THREE.Group();
    knee.position.set(s * 0.15, -0.28, 0.55);
    hip.add(knee);
    knee.add(mesh(sphere, skin, 0, -0.06, -0.35, 0.22, 0.2, 0.62));
    const ft = mesh(sphere, foot, s * 0.05, -0.38, -0.55, f.webbed ? 0.42 : 0.3, 0.06, f.webbed ? 0.62 : 0.5);
    knee.add(ft);
    legs.push({ hip, knee, side: s });
  }
  // chân trước
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 0.7 * bulk * slim, 0.62, 0.75 * bulk);
    rig.add(sh);
    sh.add(mesh(sphereLo, skin, 0, -0.22, 0.05, 0.16, 0.34, 0.16));
    sh.add(mesh(sphereLo, foot, s * 0.05, -0.56, 0.18, 0.24, 0.05, 0.3));
    arms.push({ g: sh, side: s });
  }
  // yên
  const seat = new THREE.Group();
  seat.position.set(0, 1.62 * bulk, -0.25);
  rig.add(seat);
  const leather = new THREE.MeshPhysicalMaterial({ color: 0x8a4a22, roughness: 0.55, clearcoat: 0.3 });
  const pad = new THREE.MeshPhysicalMaterial({ color: 0xc8402a, roughness: 0.7 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0b040, roughness: 0.3, metalness: 0.8 });
  const saddleBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 1.05), leather);
  saddleBase.position.y = -0.04;
  saddleBase.castShadow = true;
  seat.add(saddleBase);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.82), pad);
  cushion.position.y = 0.08;
  cushion.castShadow = true;
  seat.add(cushion);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.38, 0.1), leather);
  back.position.set(0, 0.2, -0.5);
  back.castShadow = true;
  seat.add(back);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(1.0 * bulk, 0.04, 6, 40), leather);
  strap.rotation.y = Math.PI / 2;
  strap.position.set(0, 0.95, -0.25);
  strap.scale.set(1, 0.78, 1.12);
  rig.add(strap);
  // dây cương
  const rein = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.018, 4, 24, Math.PI), leather);
  rein.position.set(0, 1.45, 0.55);
  rein.rotation.set(-0.5, 0, 0);
  rig.add(rein);
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), gold);
    b.position.set(s * 0.55, -0.02, 0.45);
    seat.add(b);
  }
  // má phồng khi đớp mồi
  const cheeks = [];
  for (const s of [-1, 1]) {
    const ch = mesh(sphereLo, belly, s * 0.62, -0.12, 0.3, 0.01, 0.01, 0.01, false);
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
    new THREE.MeshPhysicalMaterial({ color: 0x5cc060, transparent: true, opacity: 0.28, roughness: 0.2, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false })
  );
  shield.position.y = 1.4;
  shield.visible = false;
  g.add(shield);

  g.traverse((o) => { if (o.isMesh) o.frustumCulled = true; });
  return { group: g, rig, body, head, jaw, eyes, legs, arms, seat, cheeks, bellyGlow, shield, mouthLocal: new THREE.Vector3(0, 1.1, 1.85 * bulk) };
}

// Người cưỡi tỉ lệ chibi
export function makeRider(r) {
  const g = new THREE.Group();
  const shirt = new THREE.MeshPhysicalMaterial({ color: r.shirt, roughness: 0.75, sheen: 0.5, sheenColor: new THREE.Color(0xffffff) });
  const pants = new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.8 });
  const skin = new THREE.MeshPhysicalMaterial({ color: r.skin, roughness: 0.55, sheen: 0.2 });
  const helm = new THREE.MeshPhysicalMaterial({ color: r.helmet, roughness: 0.25, clearcoat: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d1d1d, roughness: 0.4 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 0.6 });
  const cap = (rad, len) => new THREE.CapsuleGeometry(rad, len, 6, 14);
  const torso = new THREE.Mesh(cap(0.26, 0.36), shirt);
  torso.position.set(0, 0.52, 0.02);
  torso.rotation.x = 0.2;
  torso.castShadow = true;
  g.add(torso);
  const hips = new THREE.Mesh(cap(0.25, 0.1), pants);
  hips.position.set(0, 0.25, -0.02);
  hips.castShadow = true;
  g.add(hips);
  const headG = new THREE.Group();
  headG.position.set(0, 1.05, 0.12);
  g.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 28, 20), skin);
  head.castShadow = true;
  headG.add(head);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), dark);
    e.position.set(s * 0.11, 0.02, 0.29);
    headG.add(e);
  }
  if (r.hat === 'nonla') {
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.36, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xe8d9a8, roughness: 0.8, side: THREE.DoubleSide }));
    hat.position.y = 0.3;
    hat.castShadow = true;
    headG.add(hat);
  } else {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.36, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), helm);
    helmet.position.y = 0.04;
    helmet.castShadow = true;
    headG.add(helmet);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 24, Math.PI), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    stripe.rotation.set(0, Math.PI / 2, 0);
    stripe.position.y = 0.12;
    headG.add(stripe);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.18), helm);
    visor.position.set(0, 0.08, 0.34);
    headG.add(visor);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(s * 0.3, 0.72, 0.06);
    g.add(a);
    const up = new THREE.Mesh(cap(0.09, 0.32), shirt);
    up.position.set(0, -0.12, 0.14);
    up.rotation.x = 1.1;
    up.castShadow = true;
    a.add(up);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), skin);
    hand.position.set(-s * 0.06, -0.22, 0.36);
    a.add(hand);
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group();
    l.position.set(s * 0.32, 0.22, 0.05);
    l.rotation.z = s * 0.5;
    g.add(l);
    const th = new THREE.Mesh(cap(0.11, 0.26), pants);
    th.position.set(s * 0.08, -0.12, 0.12);
    th.rotation.x = 1.25;
    th.castShadow = true;
    l.add(th);
    const sh = new THREE.Mesh(cap(0.1, 0.22), boot);
    sh.position.set(s * 0.12, -0.38, 0.28);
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
  g.add(halo);
  g.scale.setScalar(2.0);
  return { group: g, wings, halo };
}
