import * as THREE from 'three';
import { mergeSiblings } from './merge.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_HALF, VERGE_END, PAD_Y } from './track.js';
import { dirtTexture, grassTexture, mudTexture, waterNormals, checkerTexture, bannerTexture, signTexture } from './textures.js';

function rnd(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export const SUN_DIR = new THREE.Vector3();

export function buildWorld(scene, renderer, track, quality) {
  const R = rnd(2024);
  const world = { update: () => {}, padMeshes: [], veg: [], flat: [], level: null };

  // ---------- Bầu trời, mặt trời lúc bình minh ----------
  const sky = new Sky();
  sky.scale.setScalar(4500);
  const su = sky.material.uniforms;
  su.turbidity.value = 7;
  su.rayleigh.value = 2.2;
  su.mieCoefficient.value = 0.006;
  su.mieDirectionalG.value = 0.86;
  const elevation = 7, azimuth = 96;
  const phi = THREE.MathUtils.degToRad(90 - elevation);
  const theta = THREE.MathUtils.degToRad(azimuth);
  SUN_DIR.setFromSphericalCoords(1, phi, theta);
  su.sunPosition.value.copy(SUN_DIR);
  scene.add(sky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const sky2 = new Sky();
  sky2.scale.setScalar(4500);
  for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) sky2.material.uniforms[k].value = su[k].value;
  sky2.material.uniforms.sunPosition.value.copy(SUN_DIR);
  envScene.add(sky2);
  const envRT = pmrem.fromScene(envScene, 0, 1, 5000);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;

  scene.fog = new THREE.Fog(0xcdb9b0, 160, 1300);

  // ---------- Ánh sáng ----------
  const hemi = new THREE.HemisphereLight(0xffe2c8, 0x4b5a3a, 0.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc89a, 2.6);
  sun.castShadow = true;
  const S = 55;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -S;
  sun.shadow.camera.right = S;
  sun.shadow.camera.top = S;
  sun.shadow.camera.bottom = -S;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 400;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);
  world.sun = sun;
  world.followSun = (p) => {
    sun.target.position.set(p.x, 0, p.z);
    sun.position.set(p.x + SUN_DIR.x * 200, Math.max(60, SUN_DIR.y * 200 + 40), p.z + SUN_DIR.z * 200);
  };

  // ---------- Mặt nước ----------
  const wn = waterNormals(256);
  const waterGeo = new THREE.PlaneGeometry(5000, 5000);
  const wnLo = wn.clone();
  wnLo.wrapS = wnLo.wrapT = THREE.RepeatWrapping;
  wnLo.repeat.set(300, 300);
  wnLo.needsUpdate = true;
  const waterLo = new THREE.Mesh(
    waterGeo,
    new THREE.MeshStandardMaterial({ color: 0x3a463c, roughness: 0.06, metalness: 0.35, normalMap: wnLo, normalScale: new THREE.Vector2(0.35, 0.35) })
  );
  waterLo.rotation.x = -Math.PI / 2;
  waterLo.receiveShadow = true;
  scene.add(waterLo);
  let waterHi = null;
  // mặt nước phản chiếu thật chỉ tạo khi dùng mức Cao
  function makeWaterHi() {
    const w = new Water(waterGeo, {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals: wn,
      sunDirection: SUN_DIR.clone(),
      sunColor: 0xffd2a8,
      waterColor: 0x2f3d33,
      distortionScale: 1.6,
      fog: true,
      alpha: 1,
    });
    w.material.uniforms.size.value = 6;
    w.rotation.x = -Math.PI / 2;
    // trong ảnh phản chiếu bỏ những thứ nằm sát mặt nước (không thấy được trong gương)
    const orig = w.onBeforeRender.bind(w);
    w.onBeforeRender = (...args) => {
      const saved = [];
      for (const o of world.flat) { saved.push(o.visible); o.visible = false; }
      for (const v of world.veg) if (v.flat) { saved.push(v.mesh.visible); v.mesh.visible = false; }
      orig(...args);
      let k = 0;
      for (const o of world.flat) o.visible = saved[k++];
      for (const v of world.veg) if (v.flat) v.mesh.visible = saved[k++];
    };
    scene.add(w);
    return w;
  }
  world.water = waterLo;

  // Đáy đầm (nhìn thấy qua chỗ nước nông quanh bờ)
  // ---------- Đường đất và bờ cỏ ----------
  const N = track.N;
  const dirt = dirtTexture();
  const grass = grassTexture();
  const roadD = [-ROAD_HALF - 0.6, -5, -2.5, 0, 2.5, 5, ROAD_HALF + 0.6];
  const bankD = [ROAD_HALF - 0.4, 8.5, VERGE_END, VERGE_END + 1.6, VERGE_END + 4, VERGE_END + 9];
  function bankH(d, y) {
    if (d <= ROAD_HALF) return y + 0.02;
    if (d <= VERGE_END) {
      const f = (d - ROAD_HALF) / (VERGE_END - ROAD_HALF);
      return y + (0.05 - y) * f * f;
    }
    if (d <= VERGE_END + 1.6) return 0.05 - ((d - VERGE_END) / 1.6) * 0.65;
    if (d <= VERGE_END + 4) return -0.6 - ((d - VERGE_END - 1.6) / 2.4) * 0.9;
    return -2.2;
  }
  function ribbon(ds, hf, colf, uvScaleU) {
    const cols = ds.length;
    const pos = new Float32Array((N + 1) * cols * 3);
    const uv = new Float32Array((N + 1) * cols * 2);
    const col = new Float32Array((N + 1) * cols * 3);
    const idx = [];
    let vlen = 0;
    for (let k = 0; k <= N; k++) {
      const i = k % N;
      for (let c = 0; c < cols; c++) {
        const d = ds[c];
        const o = k * cols + c;
        pos[o * 3] = track.px[i] - track.tz[i] * d;
        pos[o * 3 + 1] = hf(Math.abs(d), track.py[i], d);
        pos[o * 3 + 2] = track.pz[i] + track.tx[i] * d;
        uv[o * 2] = d / uvScaleU;
        uv[o * 2 + 1] = vlen / 12;
        const cc = colf(Math.abs(d), pos[o * 3 + 1], i);
        col[o * 3] = cc[0];
        col[o * 3 + 1] = cc[1];
        col[o * 3 + 2] = cc[2];
      }
      vlen += track.step;
      if (k < N)
        for (let c = 0; c < cols - 1; c++) {
          const a = k * cols + c, b = a + 1, d2 = a + cols, e = d2 + 1;
          idx.push(a, b, d2, b, e, d2);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const roadGeo = ribbon(
    roadD,
    (ad, y) => y + 0.04 - 0.05 * (ad / ROAD_HALF) ** 2,
    (ad) => { const e = ad > ROAD_HALF - 0.5 ? 0.85 : 1; return [e, e, e]; },
    15
  );
  const roadMat = new THREE.MeshStandardMaterial({ map: dirt, vertexColors: true, roughness: 0.95 });
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.receiveShadow = true;
  scene.add(road);
  world.flat.push(road);
  for (const side of [-1, 1]) {
    const ds = side > 0 ? bankD : bankD.map((d) => -d).reverse();
    const g = ribbon(
      ds,
      (ad, y) => bankH(ad, y),
      (ad, h) => {
        if (h < -0.05) { const k = Math.max(0.25, 0.75 + h * 0.3); return [0.55 * k, 0.48 * k, 0.36 * k]; }
        if (ad < ROAD_HALF + 0.6) return [0.95, 0.85, 0.7];
        return [1, 1, 1];
      },
      6
    );
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: grass, vertexColors: true, roughness: 0.9 }));
    m.receiveShadow = true;
    scene.add(m);
    world.flat.push(m);
  }

  // Bùn
  const mudMat = new THREE.MeshStandardMaterial({ map: mudTexture(), transparent: true, roughness: 0.35, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  for (const m of track.mud) {
    const ds = [m.d0, (m.d0 + m.d1) / 2, m.d1];
    const pos = [], uv = [], idx = [];
    let k = 0;
    const cnt = (m.i1 - m.i0 + N) % N;
    for (let s = 0; s <= cnt; s++) {
      const i = (m.i0 + s) % N;
      for (let c = 0; c < 3; c++) {
        const d = ds[c];
        pos.push(track.px[i] - track.tz[i] * d, track.py[i] + 0.07, track.pz[i] + track.tx[i] * d);
        uv.push(c / 2, s / cnt);
      }
      if (s < cnt) for (let c = 0; c < 2; c++) { const a = k + c; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
      k += 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mm = new THREE.Mesh(g, mudMat);
    mm.receiveShadow = true;
    scene.add(mm);
    world.flat.push(mm);
  }

  // ---------- Vạch xuất phát và cổng chào ----------
  const ck = checkerTexture();
  const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 1.6), new THREE.MeshStandardMaterial({ map: ck, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 }));
  line.rotation.x = -Math.PI / 2;
  line.rotation.z = track.heading(0) + Math.PI / 2;
  const p0 = track.pos(0);
  line.position.set(p0.x, p0.y + 0.08, p0.z);
  line.receiveShadow = true;
  scene.add(line);
  const bamboo = new THREE.MeshStandardMaterial({ color: 0xb5a04a, roughness: 0.6 });
  const bambooDark = new THREE.MeshStandardMaterial({ color: 0x7d6a2a, roughness: 0.7 });
  const arch = new THREE.Group();
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 8.5, 12), bamboo);
    post.position.set(s * (ROAD_HALF + 1.6), 4.25, 0);
    post.castShadow = true;
    arch.add(post);
    for (let k = 1; k < 5; k++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.05, 6, 16), bambooDark);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(s * (ROAD_HALF + 1.6), k * 1.7, 0);
      arch.add(ring);
    }
  }
  // Băng rôn hai mặt: mỗi mặt là một tấm riêng quay ra ngoài, nên chữ đọc xuôi từ cả hai phía
  // (tay đua tiến tới từ phía -z của cổng, nên mặt chính quay về -z)
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTexture('ĐẦM SEN BÌNH MINH', 'Giải Đua Ếch Đầm Lầy'), roughness: 0.8 });
  const bannerGeo = new THREE.PlaneGeometry(ROAD_HALF * 2 + 2.4, 2.4);
  for (const side of [-1, 1]) {
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 7.1, side * 0.03);
    banner.rotation.y = side < 0 ? Math.PI : 0;
    banner.castShadow = side < 0;
    banner.receiveShadow = true;
    arch.add(banner);
  }
  // dây cờ đuôi nheo
  const flagColors = [0xf5c451, 0xc2452d, 0x3f8f4a, 0x2e5a88, 0xf28fb0];
  for (let k = 0; k < 16; k++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 3), new THREE.MeshStandardMaterial({ color: flagColors[k % 5], roughness: 0.8, side: THREE.DoubleSide }));
    const t = k / 15;
    f.position.set(-ROAD_HALF - 1.2 + t * (ROAD_HALF * 2 + 2.4), 5.4 - Math.sin(t * Math.PI) * 0.6, 0);
    f.rotation.x = Math.PI;
    arch.add(f);
  }
  arch.position.copy(p0);
  arch.rotation.y = track.heading(0);
  scene.add(arch);

  // ---------- Cành tre ngang (phải nhảy qua) ----------
  world.bars = [];
  for (const bi of track.bars) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, ROAD_HALF * 2 + 4, 10), bamboo);
    pole.rotation.z = Math.PI / 2;
    pole.position.y = 0.62;
    pole.castShadow = true;
    g.add(pole);
    for (let k = -4; k <= 4; k++) {
      const n = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 5, 12), bambooDark);
      n.rotation.y = Math.PI / 2;
      n.position.set(k * 2, 0.62, 0);
      g.add(n);
    }
    for (const s of [-1, 1]) {
      const x = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.6, 8), bambooDark);
      x.position.set(s * (ROAD_HALF + 1.6), 0.5, 0);
      x.rotation.z = s * 0.3;
      x.castShadow = true;
      g.add(x);
      const x2 = x.clone();
      x2.rotation.z = -s * 0.3;
      g.add(x2);
    }
    const p = track.pos(bi);
    g.position.copy(p);
    g.rotation.y = track.heading(bi);
    scene.add(g);
    world.bars.push({ i: bi, y: p.y + 0.62 });
    addSign(bi - 40, ROAD_HALF + 3, ['NHẢY QUA', 'CÀNH TRE'], '#8a3a1e');
  }

  // ---------- Biển báo ----------
  function addSign(i, d, lines, bg) {
    i = (i + N) % N;
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.4, 6), bambooDark);
    post.position.y = 1.2;
    post.castShadow = true;
    g.add(post);
    // Chỉ mặt +z (quay về phía người đang chạy tới) có chữ; các mặt khác trơn để không lộ chữ bị ngược
    const face = new THREE.MeshStandardMaterial({ map: signTexture(lines, bg), roughness: 0.8 });
    const plain = new THREE.MeshStandardMaterial({ color: bg, roughness: 0.85 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 0.08), [plain, plain, plain, plain, face, plain]);
    board.position.y = 2.6;
    board.castShadow = true;
    g.add(board);
    const p = track.pos(i, d);
    p.y = Math.max(p.y, 0.1);
    g.position.copy(p);
    g.rotation.y = track.heading(i) + Math.PI;
    scene.add(g);
  }
  addSign(track.sA - 70, ROAD_HALF + 2.8, ['ĐƯỜNG TẮT', 'LÁ SEN ►'], '#2d5a2a');
  addSign(track.mud[0].i0 - 35, -ROAD_HALF - 2.8, ['COI CHỪNG', 'BÙN'], '#6b4a22');
  addSign(track.mud[1].i0 - 35, ROAD_HALF + 2.8, ['COI CHỪNG', 'BÙN'], '#6b4a22');

  // ---------- Lá sen đường tắt (bật nảy) ----------
  const padGeo = (() => {
    const g = new THREE.CylinderGeometry(1, 1, 0.12, 40, 1, false, 0.25, Math.PI * 2 - 0.5);
    return g;
  })();
  const padMat = new THREE.MeshPhysicalMaterial({ color: 0x4f9b3a, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.4, sheen: 0.3, sheenColor: new THREE.Color(0xb8e08a) });
  const veinMat = new THREE.MeshStandardMaterial({ color: 0x8cc463, roughness: 0.5 });
  for (const p of track.pads) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(padGeo, padMat);
    m.scale.set(p.r, 1, p.r);
    m.receiveShadow = true;
    m.castShadow = true;
    g.add(m);
    for (let k = 0; k < 8; k++) {
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, p.r * 0.95), veinMat);
      const a = 0.25 + 0.3 + (k / 8) * (Math.PI * 2 - 0.9);
      v.position.set(Math.sin(a) * p.r * 0.47, 0.07, Math.cos(a) * p.r * 0.47);
      v.rotation.y = a;
      g.add(v);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(p.r * 0.92, 0.07, 6, 48), new THREE.MeshBasicMaterial({ color: 0xf5c451, transparent: true, opacity: 0.55 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    g.add(ring);
    g.position.set(p.x, PAD_Y - 0.06, p.z);
    g.rotation.y = p.phase * 2.3;
    scene.add(g);
    world.padMeshes.push({ g, p, squash: 0 });
  }

  // ---------- Cây cỏ trang trí (instanced) ----------
  function farFromTrack(x, z, minD) {
    const q = track.query(x, z, -1, {});
    if (Math.abs(q.d) < minD) return false;
    const c = track.chord;
    const t = (x - c.ax) * c.ux + (z - c.az) * c.uz;
    if (t > -6 && t < c.len + 6) {
      const perp = Math.abs((x - c.ax) * -c.uz + (z - c.az) * c.ux);
      if (perp < 7) return false;
    }
    return true;
  }
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  // Rải vật thể theo ô lưới để máy chỉ vẽ những ô trong tầm nhìn và trong khoảng cách cho phép
  const CELL = 110;
  function scatter(geo, mat, items, kind, opts = {}) {
    const cells = new Map();
    const v = new THREE.Vector3();
    for (const it of items) {
      v.setFromMatrixPosition(it.m);
      const key = Math.floor(v.x / CELL) + ',' + Math.floor(v.z / CELL);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(it);
    }
    for (const [key, arr] of cells) {
      for (let k = arr.length - 1; k > 0; k--) { const j = Math.floor(R() * (k + 1)); [arr[k], arr[j]] = [arr[j], arr[k]]; }
      const im = new THREE.InstancedMesh(geo, mat, arr.length);
      arr.forEach((it, k) => { im.setMatrixAt(k, it.m); if (it.c) im.setColorAt(k, it.c); });
      im.computeBoundingSphere();
      im.receiveShadow = !!opts.receive;
      im.castShadow = false;
      scene.add(im);
      const [cx, cz] = key.split(',').map(Number);
      world.veg.push({ mesh: im, full: arr.length, x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL, kind, flat: !!opts.flat });
    }
  }
  const take = () => { dummy.updateMatrix(); return dummy.matrix.clone(); };
  // lá súng/lá sen trôi
  const lilyGeo = new THREE.CircleGeometry(1, 20, 0.3, Math.PI * 2 - 0.6);
  lilyGeo.rotateX(-Math.PI / 2);
  const lilyCount = 2600;
  const lilyItems = [];
  const lilyPos = [];
  let n = 0;
  const bx0 = -420, bx1 = 470, bz0 = -330, bz1 = 70;
  while (n < lilyCount) {
    // cụm lá
    const cx = bx0 - 80 + R() * (bx1 - bx0 + 160), cz = bz0 - 80 + R() * (bz1 - bz0 + 160);
    const csize = 3 + R() * 9;
    const cn = 4 + Math.floor(R() * 14);
    for (let k = 0; k < cn && n < lilyCount; k++) {
      const x = cx + (R() - 0.5) * csize * 2, z = cz + (R() - 0.5) * csize * 2;
      if (!farFromTrack(x, z, VERGE_END + 2.2)) continue;
      const s = 0.5 + R() * 1.3;
      dummy.position.set(x, 0.03 + R() * 0.02, z);
      dummy.rotation.set(0, R() * 6.28, 0);
      dummy.scale.set(s, 1, s);
      color.setHSL(0.26 + R() * 0.06, 0.45 + R() * 0.2, 0.22 + R() * 0.12);
      lilyItems.push({ m: take(), c: color.clone() });
      lilyPos.push([x, z, s]);
      n++;
    }
  }
  scatter(lilyGeo, new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide }), lilyItems, 'lily', { receive: true, flat: true });

  // hoa sen hồng
  const petal = new THREE.SphereGeometry(1, 7, 5);
  const petals = [];
  for (let ring = 0; ring < 3; ring++) {
    const cnt = [5, 7, 9][ring];
    for (let k = 0; k < cnt; k++) {
      const p = petal.clone();
      p.scale(0.13, 0.05, 0.3);
      p.translate(0, 0, 0.24);
      p.rotateX(-1.25 + ring * 0.35);
      p.rotateY((k / cnt) * Math.PI * 2 + ring * 0.4);
      petals.push(p);
    }
  }
  const core = new THREE.CylinderGeometry(0.1, 0.08, 0.12, 10);
  core.translate(0, 0.1, 0);
  const lotusGeo = mergeGeometries([...petals.map((p) => { p.deleteAttribute('uv'); return p; }), (() => { core.deleteAttribute('uv'); return core; })()]);
  const lotusN = 260;
  const lotusItems = [];
  for (let k = 0; k < lotusN; k++) {
    const [x, z, s] = lilyPos[Math.floor(R() * lilyPos.length)];
    dummy.position.set(x, 0.25 + R() * 0.5, z);
    dummy.rotation.set(0, R() * 6.28, 0);
    dummy.scale.setScalar(1.2 + R() * 1.1);
    color.setHSL(0.93 + R() * 0.05, 0.7, 0.72 + R() * 0.1);
    lotusItems.push({ m: take(), c: color.clone() });
  }
  scatter(lotusGeo, new THREE.MeshStandardMaterial({ color: 0xf6a0bf, roughness: 0.45, emissive: 0x401020, emissiveIntensity: 0.25 }), lotusItems, 'lotus');
  // hoa sen lớn ở hai bên đường tắt cho người chơi nhìn thấy
  // bồn bông cỏ nến (cattail)
  const stalk = new THREE.CylinderGeometry(0.025, 0.035, 2.2, 5);
  stalk.translate(0, 1.1, 0);
  const head = new THREE.CapsuleGeometry(0.07, 0.38, 3, 6);
  head.translate(0, 2.05, 0);
  const leafA = new THREE.PlaneGeometry(0.09, 1.8, 1, 3);
  leafA.translate(0, 0.9, 0);
  const lp = leafA.attributes.position;
  for (let v = 0; v < lp.count; v++) { const y = lp.getY(v); lp.setZ(v, (y * y) * 0.12); }
  const leafB = leafA.clone(); leafB.rotateY(2.1);
  const leafC = leafA.clone(); leafC.rotateY(-2.0); leafC.scale(1, 0.8, 1);
  function colorize(g, c) {
    const cnt = g.attributes.position.count;
    const arr = new Float32Array(cnt * 3);
    for (let v = 0; v < cnt; v++) { arr[v * 3] = c[0]; arr[v * 3 + 1] = c[1]; arr[v * 3 + 2] = c[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  }
  const cattailGeo = mergeGeometries([
    colorize(stalk, [0.42, 0.55, 0.25]),
    colorize(head, [0.36, 0.2, 0.1]),
    colorize(leafA, [0.35, 0.5, 0.2]),
    colorize(leafB, [0.4, 0.55, 0.22]),
    colorize(leafC, [0.46, 0.55, 0.25]),
  ]);
  const ctN = 1600;
  const ctItems = [];
  for (let k = 0; k < ctN; k++) {
    let i = Math.floor(R() * N);
    // không mọc ở chỗ ra vào đường tắt
    const side = R() < 0.5 ? -1 : 1;
    const nearShort = side > 0 && (Math.abs(i - track.sA) < 30 || Math.abs(i - track.sB) < 30);
    const d = side * (VERGE_END + 0.6 + R() * 3.5);
    const p = track.pos(i, d);
    let skip = nearShort;
    const cc = track.chord;
    const t = (p.x - cc.ax) * cc.ux + (p.z - cc.az) * cc.uz;
    if (t > -4 && t < cc.len + 4 && Math.abs((p.x - cc.ax) * -cc.uz + (p.z - cc.az) * cc.ux) < 6) skip = true;
    dummy.position.set(p.x, -0.4, p.z);
    dummy.rotation.set((R() - 0.5) * 0.2, R() * 6.28, (R() - 0.5) * 0.2);
    dummy.scale.setScalar(0.8 + R() * 0.7);
    if (!skip) ctItems.push({ m: take() });
  }
  scatter(cattailGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), ctItems, 'cattail');

  // bụi cỏ trên lề
  const blade = new THREE.ConeGeometry(0.05, 0.7, 3, 1);
  blade.translate(0, 0.35, 0);
  const blades = [];
  for (let k = 0; k < 7; k++) {
    const b = blade.clone();
    b.rotateZ((R() - 0.5) * 0.6);
    b.rotateY((k / 7) * 6.28);
    b.translate((R() - 0.5) * 0.25, 0, (R() - 0.5) * 0.25);
    b.scale(1, 0.6 + R() * 0.7, 1);
    blades.push(colorize(b, [0.42 + R() * 0.1, 0.55 + R() * 0.1, 0.22]));
  }
  const tuftGeo = mergeGeometries(blades);
  const tfN = 2600;
  const tfItems = [];
  const tmp = {};
  for (let k = 0; k < tfN; k++) {
    const i = Math.floor(R() * N);
    const side = R() < 0.5 ? -1 : 1;
    const d = side * (ROAD_HALF + 0.8 + R() * (VERGE_END - ROAD_HALF - 0.6));
    const p = track.pos(i, d);
    track.surface(p.x, p.z, i, tmp);
    dummy.position.set(p.x, tmp.h - 0.02, p.z);
    dummy.rotation.set(0, R() * 6.28, 0);
    dummy.scale.setScalar(0.7 + R() * 0.9);
    color.setHSL(0.2 + R() * 0.08, 0.4, 0.75 + R() * 0.3);
    tfItems.push({ m: take(), c: color.clone() });
  }
  scatter(tuftGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), tfItems, 'tuft', { flat: true });

  // ---------- Đảo nhỏ, dừa, tre ----------
  const islandMat = new THREE.MeshStandardMaterial({ map: grass, color: 0xbfc79a, roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a6248, roughness: 0.9 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x4e7a32, roughness: 0.7, side: THREE.DoubleSide });
  function palmGeos(h, lean) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.4, h * 0.55, 0), new THREE.Vector3(lean, h, 0));
    const trunk = new THREE.TubeGeometry(curve, 10, 0.22, 7);
    const fr = [];
    for (let k = 0; k < 9; k++) {
      const f = new THREE.PlaneGeometry(0.7, 4.2, 1, 6);
      const pp = f.attributes.position;
      for (let v = 0; v < pp.count; v++) {
        const y = pp.getY(v) + 2.1;
        pp.setY(v, y);
        pp.setZ(v, -(y * y) * 0.09);
        pp.setX(v, pp.getX(v) * Math.sin((y / 4.2) * Math.PI) * 1.4);
      }
      f.rotateX(-1.2);
      f.rotateY((k / 9) * 6.28);
      f.translate(lean, h, 0);
      fr.push(f);
    }
    return [trunk, mergeGeometries(fr)];
  }
  const palmVariants = [palmGeos(7, 1.2), palmGeos(9, -1.6), palmGeos(6, 0.4)];
  const islands = [
    [-40, -120, 38], [120, -95, 30], [-200, -90, 26], [60, -60, 16], [230, -70, 12],
    [-300, 40, 40], [80, 90, 46], [400, 40, 30], [-120, -300, 50], [200, -270, 40], [470, -180, 34], [-420, -180, 40],
  ];
  const palmsByVar = [[], [], []];
  for (const [x, z, r] of islands) {
    const isl = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), islandMat);
    isl.scale.set(r, 2.2 + r * 0.05, r * (0.7 + R() * 0.4));
    isl.position.set(x, -0.9, z);
    isl.rotation.y = R() * 6;
    isl.receiveShadow = true;
    scene.add(isl);
    const pn = Math.round(r / 5);
    for (let k = 0; k < pn; k++) {
      const a = R() * 6.28, rr = Math.sqrt(R()) * r * 0.6;
      palmsByVar[k % 3].push([x + Math.cos(a) * rr, 0.6 + (1 - rr / r) * 1.2, z + Math.sin(a) * rr * 0.8, R() * 6.28, 0.8 + R() * 0.5]);
    }
  }
  palmVariants.forEach(([trunkG, frondG], vi) => {
    const list = palmsByVar[vi];
    if (!list.length) return;
    const items = list.map(([x, y, z, ry, s]) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(s);
      return { m: take() };
    });
    scatter(trunkG, trunkMat, items, 'palm');
    scatter(frondG, frondMat, items, 'palm');
  });
  // bụi tre trên đảo
  const bambooGeo = (() => {
    const parts = [];
    for (let k = 0; k < 12; k++) {
      const h = 6 + R() * 5;
      const c = new THREE.CylinderGeometry(0.07, 0.09, h, 5);
      c.translate(0, h / 2, 0);
      c.rotateZ((R() - 0.5) * 0.35);
      c.rotateY(R() * 6.28);
      c.translate((R() - 0.5) * 1.2, 0, (R() - 0.5) * 1.2);
      parts.push(colorize(c, [0.55, 0.62, 0.3]));
      const leaf = new THREE.SphereGeometry(1, 7, 5);
      leaf.scale(1.1, 1.8, 1.1);
      leaf.translate((R() - 0.5) * 2, h * 0.8, (R() - 0.5) * 2);
      parts.push(colorize(leaf, [0.3, 0.45, 0.18]));
    }
    return mergeGeometries(parts);
  })();
  const bambooSpots = [];
  for (const [x, z, r] of islands) for (let k = 0; k < Math.round(r / 9); k++) { const a = R() * 6.28, rr = R() * r * 0.5; bambooSpots.push([x + Math.cos(a) * rr, z + Math.sin(a) * rr]); }
  const bambooItems = bambooSpots.map(([x, z]) => {
    dummy.position.set(x, 0.4, z);
    dummy.rotation.set(0, R() * 6, 0);
    dummy.scale.setScalar(0.8 + R() * 0.6);
    return { m: take() };
  });
  scatter(bambooGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), bambooItems, 'palm');

  // ---------- Đồi xa trong sương ----------
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x6f7550, roughness: 1, flatShading: false });
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2 + R() * 0.2;
    const rr = 900 + R() * 300;
    const h = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
    h.scale.set(160 + R() * 200, 50 + R() * 90, 120 + R() * 120);
    h.position.set(30 + Math.cos(a) * rr, -2, -110 + Math.sin(a) * rr);
    h.rotation.y = R() * 6;
    scene.add(h);
  }
  // hàng cây xa
  const treeGeo = new THREE.SphereGeometry(1, 8, 6);
  const treeN = 500;
  const trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ color: 0x46573a, roughness: 1 }), treeN);
  for (let k = 0; k < treeN; k++) {
    const a = R() * Math.PI * 2;
    const rr = 600 + R() * 180;
    dummy.position.set(30 + Math.cos(a) * rr, 2, -110 + Math.sin(a) * rr * 0.8);
    dummy.scale.set(6 + R() * 8, 7 + R() * 9, 6 + R() * 8);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    trees.setMatrixAt(k, dummy.matrix);
  }
  scene.add(trees);

  // ---------- Chim bay xa ----------
  world.update = (t, dt) => {
    if (waterHi && waterHi.visible) waterHi.material.uniforms.time.value += dt * 0.5;
    else wnLo.offset.set(t * 0.004, t * 0.003);
    for (const pm of world.padMeshes) {
      pm.squash *= Math.exp(-dt * 6);
      pm.g.position.y = PAD_Y - 0.06 + Math.sin(t * 1.6 + pm.p.phase * 3) * 0.04 - pm.squash * 0.25;
    }
  };
  world.squashPad = (p) => {
    for (const pm of world.padMeshes) if (pm.p === p) pm.squash = 1;
  };
  // ---------- Mức đồ họa: đổi ngay, không phải dựng lại thế giới ----------
  const LEVELS = {
    low: { dens: { lily: 0.35, lotus: 0.4, cattail: 0.45, tuft: 0.3, palm: 1 }, dist: { lily: 130, lotus: 140, cattail: 150, tuft: 90, palm: 700 }, cast: {}, shadow: 0 },
    medium: { dens: { lily: 0.7, lotus: 0.7, cattail: 0.75, tuft: 0.6, palm: 1 }, dist: { lily: 220, lotus: 240, cattail: 240, tuft: 150, palm: 900 }, cast: { palm: 1 }, shadow: 1024 },
    high: { dens: { lily: 1, lotus: 1, cattail: 1, tuft: 1, palm: 1 }, dist: { lily: 380, lotus: 400, cattail: 380, tuft: 230, palm: 1400 }, cast: { palm: 1, cattail: 1, lotus: 1 }, shadow: 2048 },
  };
  world.setQuality = (q) => {
    const L = LEVELS[q];
    world.level = q;
    world.L = L;
    for (const v of world.veg) {
      v.mesh.count = Math.max(0, Math.round(v.full * L.dens[v.kind]));
      v.mesh.castShadow = !!L.cast[v.kind];
    }
    sun.castShadow = L.shadow > 0;
    if (L.shadow && sun.shadow.mapSize.x !== L.shadow) {
      sun.shadow.mapSize.set(L.shadow, L.shadow);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    const sz = q === 'high' ? 60 : 42;
    const c = sun.shadow.camera;
    c.left = c.bottom = -sz; c.right = c.top = sz; c.updateProjectionMatrix();
    if (q === 'high' && !waterHi) waterHi = makeWaterHi();
    if (waterHi) waterHi.visible = q === 'high';
    waterLo.visible = q !== 'high';
    world.water = q === 'high' ? waterHi : waterLo;
  };
  // ẩn các ô ở xa camera
  world.cull = (cam) => {
    const L = world.L;
    if (!L) return;
    for (const v of world.veg) {
      const dx = v.x - cam.x, dz = v.z - cam.z;
      const d = Math.sqrt(dx * dx + dz * dz) - CELL * 0.72;
      v.mesh.visible = d < L.dist[v.kind] && v.mesh.count > 0;
    }
  };
  // gộp các vật trang trí tĩnh cùng chất liệu
  const keep = new Set([sky, waterLo, ...world.flat]);
  for (const v of world.veg) keep.add(v.mesh);
  world.merged = mergeSiblings(scene, keep);
  world.setQuality(quality);
  return world;
}
