import * as THREE from 'three';
import { mergeSiblings } from './merge.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD_HALF, VERGE_END, PAD_Y } from './track.js';
import { mudTexture, toonMudTexture, waterNormals, checkerTexture, bannerTexture, signTexture, glowTexture, toonRoadTexture, toonGrassTexture, foamTexture, curbTexture, toonWaterTexture } from './textures.js';
import { toonMat, outlineMat, addOutlines } from './toon.js';

function rnd(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const SUN_DIR = new THREE.Vector3();

// Bầu trời kiểu hoạt hình: dải màu trơn từ chân trời lên đỉnh, mặt trời tròn có quầng
function skyDome(T) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(T.skyTop) },
      hor: { value: new THREE.Color(T.skyHorizon) },
      bot: { value: new THREE.Color(T.skyBottom) },
      sunCol: { value: new THREE.Color(T.sunColor) },
      sunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: 'varying vec3 vDir;\nvoid main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 hor; uniform vec3 bot; uniform vec3 sunCol; uniform vec3 sunDir; varying vec3 vDir;\n' +
      'void main(){ vec3 d = normalize(vDir); float h = d.y;\n' +
      ' vec3 c = h > 0.0 ? mix(hor, top, pow(smoothstep(0.0, 0.62, h), 0.75)) : mix(hor, bot, smoothstep(0.0, -0.2, h));\n' +
      ' float s = max(dot(d, sunDir), 0.0);\n' +
      ' c += sunCol * (smoothstep(0.9972, 0.9982, s) * 1.2 + pow(s, 60.0) * 0.4 + pow(s, 7.0) * 0.16);\n' +
      ' gl_FragColor = vec4(c, 1.0);\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n}',
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

export function buildWorld(root, renderer, track, quality) {
  const def = track.def;
  const T = def.theme;
  const R = rnd(hash(def.id));
  const scene = new THREE.Group();
  scene.name = 'world';
  root.add(scene);
  const world = { update: () => {}, padMeshes: [], veg: [], flat: [], outlines: [], level: null, group: scene };
  const ol = outlineMat(0x2a1c14);
  const col = (c) => new THREE.Color(c);

  // ---------- Bầu trời ----------
  const elevation = T.elevation, azimuth = T.azimuth;
  SUN_DIR.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth));
  const sky = skyDome(T);
  scene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(skyDome(T));
  const envRT = pmrem.fromScene(envScene, 0, 1, 5000);
  pmrem.dispose();
  root.environment = envRT.texture;
  root.environmentIntensity = 0.6;
  root.fog = new THREE.Fog(col(T.fog), T.fogNear, T.fogFar);

  // mây bông tròn
  {
    const parts = [];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2 + R() * 0.3;
      const rr = 1500 + R() * 700;
      const cx = track.box.cx + Math.cos(a) * rr, cz = track.box.cz + Math.sin(a) * rr, cy = 160 + R() * 280;
      const n = 5 + Math.floor(R() * 4);
      const w = 70 + R() * 90;
      for (let j = 0; j < n; j++) {
        const s = new THREE.SphereGeometry(1, 14, 10);
        const t = j / (n - 1) - 0.5;
        const r0 = (0.45 + (1 - Math.abs(t) * 1.4) * 0.55) * w * 0.5;
        s.scale(r0, r0 * 0.8, r0);
        s.translate(t * w * 1.6, Math.max(0, (0.5 - Math.abs(t))) * w * 0.35, (R() - 0.5) * w * 0.3);
        s.rotateY(-a + Math.PI / 2);
        s.translate(cx, cy, cz);
        s.deleteAttribute('uv');
        parts.push(s);
      }
    }
    const clouds = new THREE.Mesh(mergeGeometries(parts), toonMat({ color: T.cloud, emissive: T.cloudShade, emissiveIntensity: 0.35, fill: 0.45, rim: 0.25, fog: false }));
    clouds.frustumCulled = false;
    scene.add(clouds);
    world.clouds = clouds;
  }

  // ---------- Ánh sáng ----------
  const hemi = new THREE.HemisphereLight(col(T.hemiSky), col(T.hemiGround), T.hemi);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(col(T.sun), T.sunI);
  sun.castShadow = true;
  const S = 55;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 400 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);
  world.sun = sun;
  const sunLift = Math.max(0.35, SUN_DIR.y);
  world.followSun = (p) => {
    sun.target.position.set(p.x, 0, p.z);
    sun.position.set(p.x + SUN_DIR.x * 200, Math.max(60, sunLift * 200 + 40), p.z + SUN_DIR.z * 200);
  };

  // ---------- Mặt nước ----------
  const wn = waterNormals(256);
  const waterGeo = new THREE.PlaneGeometry(5000, 5000);
  const wnLo = wn.clone();
  wnLo.wrapS = wnLo.wrapT = THREE.RepeatWrapping;
  wnLo.repeat.set(300, 300);
  wnLo.needsUpdate = true;
  // nước kiểu hoạt hình: màu trong, gợn sóng trắng trôi chậm (dùng cho mọi mức đồ họa)
  const waterTex = toonWaterTexture(T.water, T.waterDeep, hash(def.id + 'w'));
  waterTex.repeat.set(300, 300);
  const waterLo = new THREE.Mesh(waterGeo, toonMat({ map: waterTex, fill: 0.25, rim: 0 }));
  world.waterTex = waterTex;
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
      sunColor: col(T.sun),
      waterColor: col(T.waterDeep),
      distortionScale: 1.4,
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

  // ---------- Đường đất, viền đường, bờ cỏ, bọt sóng ----------
  const N = track.N;
  const roadTex = toonRoadTexture(T.road, T.roadDark, T.roadSpeck, hash(def.id + 'r'));
  const grassTex = toonGrassTexture(T.grass, T.grassDark, hash(def.id + 'g'));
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
  // dải chạy dọc đường; uvAlong: u chạy dọc đường (cho viền sọc), mặc định v chạy dọc
  function ribbon(ds, hf, colf, uvScaleU, uvAlong = 0) {
    const cols = ds.length;
    const pos = new Float32Array((N + 1) * cols * 3);
    const uv = new Float32Array((N + 1) * cols * 2);
    const cl = new Float32Array((N + 1) * cols * 3);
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
        if (uvAlong) { uv[o * 2] = vlen / uvAlong; uv[o * 2 + 1] = c / (cols - 1); }
        else { uv[o * 2] = d / uvScaleU; uv[o * 2 + 1] = vlen / 12; }
        const cc = colf(Math.abs(d), pos[o * 3 + 1], i);
        cl[o * 3] = cc[0]; cl[o * 3 + 1] = cc[1]; cl[o * 3 + 2] = cc[2];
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
    g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const white = () => [1, 1, 1];
  const roadGeo = ribbon(
    roadD,
    (ad, y) => y + 0.04 - 0.05 * (ad / ROAD_HALF) ** 2,
    (ad) => { const e = ad > ROAD_HALF - 0.5 ? 0.9 : 1; return [e, e, e]; },
    15
  );
  const road = new THREE.Mesh(roadGeo, toonMat({ map: roadTex, vertexColors: true, fill: 0.3, rim: 0 }));
  road.receiveShadow = true;
  scene.add(road);
  world.flat.push(road);
  // viền đường sọc hai màu
  const curbMat = toonMat({ map: curbTexture(T.curb[0], T.curb[1]), fill: 0.3, rim: 0, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [-1, 1]) {
    const ds = s > 0 ? [ROAD_HALF - 0.55, ROAD_HALF + 0.15] : [-ROAD_HALF - 0.15, -ROAD_HALF + 0.55];
    const g = ribbon(ds, (ad, y) => y + 0.075 - 0.05 * Math.min(1, ad / ROAD_HALF) ** 2 + 0.02, white, 1, 4);
    const m = new THREE.Mesh(g, curbMat);
    m.receiveShadow = true;
    scene.add(m);
    world.flat.push(m);
  }
  const sandC = col(T.bankSand);
  for (const side of [-1, 1]) {
    const ds = side > 0 ? bankD : bankD.map((d) => -d).reverse();
    const g = ribbon(
      ds,
      (ad, y) => bankH(ad, y),
      (ad, h) => {
        if (h < -0.02) { const k = Math.max(0.45, 0.95 + h * 0.2); return [sandC.r * k * 1.25, sandC.g * k * 1.25, sandC.b * k * 1.25]; }
        if (ad < ROAD_HALF + 0.6) return [0.95, 0.9, 0.8];
        return [1, 1, 1];
      },
      6
    );
    const m = new THREE.Mesh(g, toonMat({ map: grassTex, vertexColors: true, fill: 0.3, rim: 0 }));
    m.receiveShadow = true;
    scene.add(m);
    world.flat.push(m);
  }
  // bọt sóng trắng chạy dọc bờ
  const foamTex = foamTexture();
  const foamMat = new THREE.MeshBasicMaterial({ map: foamTex, color: col(T.foam), transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -1 });
  for (const s of [-1, 1]) {
    const ds = s > 0 ? [VERGE_END + 0.55, VERGE_END + 3.2] : [-VERGE_END - 3.2, -VERGE_END - 0.55];
    const g = ribbon(ds, () => 0.04, white, 1, 9);
    if (s < 0) { const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - uv.getY(k)); }
    const m = new THREE.Mesh(g, foamMat);
    m.renderOrder = 1;
    scene.add(m);
    world.flat.push(m);
  }

  // Bùn
  const mudMat = toonMat({ map: toonMudTexture(), transparent: true, alphaTest: 0.5, fill: 0.4, rim: 0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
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
  const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 1.6), toonMat({ map: ck, fill: 0.35, rim: 0, polygonOffset: true, polygonOffsetFactor: -3 }));
  // Euler XYZ: quay quanh trục dọc theo hướng đường trước, rồi đặt nằm xuống mặt đường
  line.rotation.set(-Math.PI / 2, 0, track.heading(0));
  const p0 = track.pos(0);
  line.position.set(p0.x, p0.y + 0.1, p0.z);
  line.receiveShadow = true;
  scene.add(line);
  const bamboo = toonMat({ color: T.bamboo });
  const bambooDark = toonMat({ color: T.bambooDark });
  const arch = new THREE.Group();
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 8.5, 14), bamboo);
    post.position.set(s * (ROAD_HALF + 1.6), 4.25, 0);
    post.castShadow = true;
    arch.add(post);
    for (let k = 1; k < 5; k++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.07, 6, 18), bambooDark);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(s * (ROAD_HALF + 1.6), k * 1.7, 0);
      arch.add(ring);
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), toonMat({ color: T.curb[1] }));
    cap.position.set(s * (ROAD_HALF + 1.6), 8.7, 0);
    arch.add(cap);
  }
  // Băng rôn hai mặt: mỗi mặt là một tấm riêng quay ra ngoài, nên chữ đọc xuôi từ cả hai phía
  const bannerMat = toonMat({ map: bannerTexture(def.banner[0], def.banner[1]), fill: 0.4, rim: 0 });
  bannerMat.userData.noOutline = true;
  const bannerGeo = new THREE.PlaneGeometry(ROAD_HALF * 2 + 2.4, 2.4);
  for (const side of [-1, 1]) {
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 7.1, side * 0.03);
    banner.rotation.y = side < 0 ? Math.PI : 0;
    banner.castShadow = side < 0;
    banner.receiveShadow = true;
    arch.add(banner);
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 2.7, 2.7, 0.04), bambooDark);
  frame.position.set(0, 7.1, 0);
  arch.add(frame);
  // dây cờ đuôi nheo
  const flagColors = ['#ffd34d', '#ff5a4a', '#4fc06a', '#4a8fe6', '#ff8fc0'];
  const flagMats = flagColors.map((c) => { const m = toonMat({ color: c, side: THREE.DoubleSide }); m.userData.noOutline = true; return m; });
  for (let k = 0; k < 16; k++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.75, 3), flagMats[k % 5]);
    const t = k / 15;
    f.position.set(-ROAD_HALF - 1.2 + t * (ROAD_HALF * 2 + 2.4), 5.4 - Math.sin(t * Math.PI) * 0.6, 0);
    f.rotation.x = Math.PI;
    arch.add(f);
  }
  arch.position.copy(p0);
  arch.rotation.y = track.heading(0);
  scene.add(arch);
  addOutlines(arch, ol);

  // ---------- Cành tre ngang (phải nhảy qua) ----------
  world.bars = [];
  for (const bi of track.bars) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, ROAD_HALF * 2 + 4, 12), bamboo);
    pole.rotation.z = Math.PI / 2;
    pole.position.y = 0.62;
    pole.castShadow = true;
    g.add(pole);
    for (let k = -4; k <= 4; k++) {
      const n = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.045, 5, 12), bambooDark);
      n.rotation.y = Math.PI / 2;
      n.position.set(k * 2, 0.62, 0);
      g.add(n);
    }
    for (const s of [-1, 1]) {
      const x = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.6, 8), bambooDark);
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
    addOutlines(g, ol);
    world.bars.push({ i: bi, y: p.y + 0.62 });
    addSign(bi - 40, ROAD_HALF + 3, T.signs.bar, '#c2452d');
  }

  // ---------- Biển báo ----------
  function addSign(i, d, lines, bg) {
    i = (i + N) % N;
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.4, 8), bambooDark);
    post.position.y = 1.2;
    post.castShadow = true;
    g.add(post);
    // Chỉ mặt +z (quay về phía người đang chạy tới) có chữ; các mặt khác trơn để không lộ chữ bị ngược
    const face = toonMat({ map: signTexture(lines, bg), fill: 0.4, rim: 0 });
    const plain = toonMat({ color: bg });
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 0.1), [plain, plain, plain, plain, face, plain]);
    board.position.y = 2.6;
    board.castShadow = true;
    g.add(board);
    // khung viền tối phía sau tấm biển cho giống nét vẽ
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.65, 0.06), toonMat({ color: '#2a1c14' }));
    back.position.set(0, 2.6, -0.03);
    g.add(back);
    const p = track.pos(i, d);
    p.y = Math.max(p.y, 0.1);
    g.position.copy(p);
    g.rotation.y = track.heading(i) + Math.PI;
    scene.add(g);
    addOutlines(g, ol);
  }
  addSign(track.sA - 70, ROAD_HALF + 2.8, T.signs.shortcut, '#2f8a3a');
  addSign(track.mud[0].i0 - 35, -ROAD_HALF - 2.8, T.signs.mud, '#8a5a2a');
  addSign(track.mud[1].i0 - 35, ROAD_HALF + 2.8, T.signs.mud, '#8a5a2a');

  // ---------- Lá sen đường tắt (bật nảy) ----------
  const padGeo = new THREE.CylinderGeometry(1, 1, 0.16, 40, 1, false, 0.25, Math.PI * 2 - 0.5);
  const padMat = toonMat({ color: T.pad, rim: 0.4 });
  const veinMat = toonMat({ color: T.padVein });
  veinMat.userData.noOutline = true;
  const ringMat = new THREE.MeshBasicMaterial({ color: col(T.padRing), transparent: true, opacity: 0.7 });
  for (const p of track.pads) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(padGeo, padMat);
    m.scale.set(p.r, 1, p.r);
    m.receiveShadow = true;
    m.castShadow = true;
    g.add(m);
    for (let k = 0; k < 8; k++) {
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, p.r * 0.95), veinMat);
      const a = 0.25 + 0.3 + (k / 8) * (Math.PI * 2 - 0.9);
      v.position.set(Math.sin(a) * p.r * 0.47, 0.09, Math.cos(a) * p.r * 0.47);
      v.rotation.y = a;
      g.add(v);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(p.r * 0.92, 0.08, 6, 48), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.1;
    g.add(ring);
    g.position.set(p.x, PAD_Y - 0.06, p.z);
    g.rotation.y = p.phase * 2.3;
    scene.add(g);
    addOutlines(g, ol);
    world.padMeshes.push({ g, p, squash: 0 });
  }

  // ---------- Cây cỏ trang trí (instanced) ----------
  const cc = track.chord;
  function onChord(x, z, w) {
    const t = (x - cc.ax) * cc.ux + (z - cc.az) * cc.uz;
    return t > -6 && t < cc.len + 6 && Math.abs((x - cc.ax) * -cc.uz + (z - cc.az) * cc.ux) < w;
  }
  function farFromTrack(x, z, minD) {
    const q = track.query(x, z, -1, {});
    if (Math.abs(q.d) < minD) return false;
    return !onChord(x, z, 7);
  }
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  // Rải vật thể theo ô lưới để máy chỉ vẽ những ô trong tầm nhìn và trong khoảng cách cho phép
  const CELL = 110;
  function scatter(geo, mat, items, kind, opts = {}) {
    const cells = new Map();
    const v = new THREE.Vector3();
    const cs = opts.cell || CELL;
    for (const it of items) {
      v.setFromMatrixPosition(it.m);
      const key = Math.floor(v.x / cs) + ',' + Math.floor(v.z / cs);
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
      const entry = { mesh: im, full: arr.length, x: (cx + 0.5) * cs, z: (cz + 0.5) * cs, r: cs * 0.72, kind, flat: !!opts.flat };
      // viền cho vật to: một InstancedMesh thứ hai dùng chung ma trận
      if (opts.outline) {
        const o = new THREE.InstancedMesh(geo, ol, arr.length);
        o.instanceMatrix = im.instanceMatrix;
        o.boundingSphere = im.boundingSphere;
        o.userData.outline = true;
        scene.add(o);
        entry.ol = o;
      }
      world.veg.push(entry);
    }
  }
  const take = () => { dummy.updateMatrix(); return dummy.matrix.clone(); };
  function colorize(g, c) {
    const cnt = g.attributes.position.count;
    const arr = new Float32Array(cnt * 3);
    const cc2 = Array.isArray(c) ? c : [col(c).r, col(c).g, col(c).b];
    for (let v = 0; v < cnt; v++) { arr[v * 3] = cc2[0]; arr[v * 3 + 1] = cc2[1]; arr[v * 3 + 2] = cc2[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  }
  const B = track.box;
  const bx0 = B.x0 - 90, bx1 = B.x1 + 90, bz0 = B.z0 - 90, bz1 = B.z1 + 90;

  // đảo nhỏ: đặt ngẫu nhiên ở chỗ nước, tránh đường đua và đường tắt
  const islands = [];
  for (let tries = 0; tries < 4000 && islands.length < T.islands; tries++) {
    const r = 12 + R() * 34;
    const x = bx0 - 120 + R() * (bx1 - bx0 + 240), z = bz0 - 120 + R() * (bz1 - bz0 + 240);
    if (!farFromTrack(x, z, r * 1.15 + VERGE_END + 8) || onChord(x, z, r + 10)) continue;
    if (islands.some(([ix, iz, ir]) => Math.hypot(ix - x, iz - z) < ir + r + 12)) continue;
    islands.push([x, z, r]);
  }
  const islandMat = toonMat({ map: grassTex, color: '#ffffff', rim: 0.2 });
  const islandSandMat = toonMat({ color: T.islandSand, rim: 0.15 });
  const islandFoam = [];
  const islandGeo = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const [x, z, r] of islands) {
    const sx = r, sz = r * (0.7 + R() * 0.4), ry = R() * 6;
    const isl = new THREE.Mesh(islandGeo, islandMat);
    isl.scale.set(sx, 2.4 + r * 0.05, sz);
    isl.position.set(x, -0.9, z);
    isl.rotation.y = ry;
    isl.receiveShadow = true;
    scene.add(isl);
    const sand = new THREE.Mesh(islandGeo, islandSandMat);
    sand.scale.set(sx + 2.4, 1.25, sz + 2.4);
    sand.position.set(x, -0.6, z);
    sand.rotation.y = ry;
    sand.receiveShadow = true;
    scene.add(sand);
    const fr = new THREE.RingGeometry(1, 1.22, 40, 1);
    fr.rotateX(-Math.PI / 2);
    fr.scale(sx + 2.6, 1, sz + 2.6);
    fr.rotateY(ry);
    fr.translate(x, 0.035, z);
    islandFoam.push(fr);
  }
  if (islandFoam.length) {
    const fm = new THREE.Mesh(mergeGeometries(islandFoam), new THREE.MeshBasicMaterial({ color: col(T.foam), transparent: true, opacity: 0.7, depthWrite: false }));
    fm.renderOrder = 1;
    scene.add(fm);
    world.flat.push(fm);
  }
  const onIsland = (k, spread = 0.6) => {
    const [x, z, r] = islands[k];
    const a = R() * 6.28, rr = Math.sqrt(R()) * r * spread;
    return [x + Math.cos(a) * rr, z + Math.sin(a) * rr * 0.8, rr / r];
  };

  // lá súng trôi
  const lilyItems = [];
  const lilyPos = [];
  if (T.veg.lily) {
    const lilyGeo = new THREE.CircleGeometry(1, 20, 0.3, Math.PI * 2 - 0.6);
    lilyGeo.rotateX(-Math.PI / 2);
    let n = 0, guard = 0;
    const base = col(T.pad);
    const hsl = {};
    base.getHSL(hsl);
    while (n < T.veg.lily && guard++ < 20000) {
      const cx = bx0 - 80 + R() * (bx1 - bx0 + 160), cz = bz0 - 80 + R() * (bz1 - bz0 + 160);
      const csize = 3 + R() * 9;
      const cn = 4 + Math.floor(R() * 14);
      for (let k = 0; k < cn && n < T.veg.lily; k++) {
        const x = cx + (R() - 0.5) * csize * 2, z = cz + (R() - 0.5) * csize * 2;
        if (!farFromTrack(x, z, VERGE_END + 3.6)) continue;
        if (islands.some(([ix, iz, ir]) => Math.hypot(ix - x, iz - z) < ir + 3)) continue;
        const s = 0.5 + R() * 1.3;
        dummy.position.set(x, 0.05 + R() * 0.02, z);
        dummy.rotation.set(0, R() * 6.28, 0);
        dummy.scale.set(s, 1, s);
        color.setHSL(hsl.h + (R() - 0.5) * 0.05, Math.min(1, hsl.s * (0.8 + R() * 0.3)), hsl.l * (0.75 + R() * 0.35));
        lilyItems.push({ m: take(), c: color.clone() });
        lilyPos.push([x, z, s]);
        n++;
      }
    }
    scatter(lilyGeo, toonMat({ side: THREE.DoubleSide, rim: 0, fill: 0.3 }), lilyItems, 'lily', { receive: true, flat: true });
  }

  // hoa sen hồng
  if (T.veg.lotus && lilyPos.length) {
    const petal = new THREE.SphereGeometry(1, 8, 6);
    const petals = [];
    for (let ring = 0; ring < 3; ring++) {
      const cnt = [5, 7, 9][ring];
      for (let k = 0; k < cnt; k++) {
        const p = petal.clone();
        p.scale(0.14, 0.06, 0.32);
        p.translate(0, 0, 0.24);
        p.rotateX(-1.25 + ring * 0.35);
        p.rotateY((k / cnt) * Math.PI * 2 + ring * 0.4);
        p.deleteAttribute('uv');
        petals.push(p);
      }
    }
    const core = new THREE.CylinderGeometry(0.11, 0.09, 0.12, 10);
    core.translate(0, 0.1, 0);
    core.deleteAttribute('uv');
    const lotusGeo = mergeGeometries([...petals, core]);
    const lotusItems = [];
    for (let k = 0; k < T.veg.lotus; k++) {
      const [x, z] = lilyPos[Math.floor(R() * lilyPos.length)];
      dummy.position.set(x, 0.25 + R() * 0.5, z);
      dummy.rotation.set(0, R() * 6.28, 0);
      dummy.scale.setScalar(1.3 + R() * 1.2);
      color.setHSL(0.93 + R() * 0.05, 0.85, 0.78 + R() * 0.08);
      lotusItems.push({ m: take(), c: color.clone() });
    }
    scatter(lotusGeo, toonMat({ color: '#ffffff', emissive: '#5a1a30', emissiveIntensity: 0.3, rim: 0.4 }), lotusItems, 'lotus');
  }

  // bông cỏ nến ven bờ
  if (T.veg.cattail) {
    const stalk = new THREE.CylinderGeometry(0.03, 0.04, 2.2, 5);
    stalk.translate(0, 1.1, 0);
    const head = new THREE.CapsuleGeometry(0.09, 0.4, 3, 6);
    head.translate(0, 2.05, 0);
    const leafA = new THREE.PlaneGeometry(0.11, 1.8, 1, 3);
    leafA.translate(0, 0.9, 0);
    const lp = leafA.attributes.position;
    for (let v = 0; v < lp.count; v++) { const y = lp.getY(v); lp.setZ(v, y * y * 0.12); }
    const leafB = leafA.clone(); leafB.rotateY(2.1);
    const leafC = leafA.clone(); leafC.rotateY(-2.0); leafC.scale(1, 0.8, 1);
    const g0 = col(T.grassDark), g1 = col(T.grass);
    const cattailGeo = mergeGeometries([
      colorize(stalk, [g0.r, g0.g, g0.b]),
      colorize(head, [0.42, 0.22, 0.1]),
      colorize(leafA, [g0.r, g0.g, g0.b]),
      colorize(leafB, [g1.r, g1.g, g1.b]),
      colorize(leafC, [g1.r * 0.9, g1.g, g1.b * 0.9]),
    ]);
    const ctItems = [];
    for (let k = 0; k < T.veg.cattail; k++) {
      const i = Math.floor(R() * N);
      const side = R() < 0.5 ? -1 : 1;
      const nearShort = side > 0 && (Math.abs(i - track.sA) < 30 || Math.abs(i - track.sB) < 30);
      const d = side * (VERGE_END + 0.6 + R() * 3.5);
      const p = track.pos(i, d);
      if (nearShort || onChord(p.x, p.z, 6)) continue;
      dummy.position.set(p.x, -0.4, p.z);
      dummy.rotation.set((R() - 0.5) * 0.2, R() * 6.28, (R() - 0.5) * 0.2);
      dummy.scale.setScalar(0.8 + R() * 0.7);
      ctItems.push({ m: take() });
    }
    scatter(cattailGeo, toonMat({ vertexColors: true, side: THREE.DoubleSide, rim: 0.15 }), ctItems, 'cattail');
  }

  // bụi cỏ trên lề
  {
    const blade = new THREE.ConeGeometry(0.06, 0.75, 3, 1);
    blade.translate(0, 0.37, 0);
    const blades = [];
    const g0 = col(T.grass), g1 = col(T.grassDark);
    for (let k = 0; k < 7; k++) {
      const b = blade.clone();
      b.rotateZ((R() - 0.5) * 0.6);
      b.rotateY((k / 7) * 6.28);
      b.translate((R() - 0.5) * 0.25, 0, (R() - 0.5) * 0.25);
      b.scale(1, 0.6 + R() * 0.7, 1);
      const c2 = k % 2 ? g0 : g1;
      blades.push(colorize(b, [c2.r, c2.g, c2.b]));
    }
    const tuftGeo = mergeGeometries(blades);
    const tfItems = [];
    const tmp = {};
    for (let k = 0; k < T.veg.tuft; k++) {
      const i = Math.floor(R() * N);
      const side = R() < 0.5 ? -1 : 1;
      const d = side * (ROAD_HALF + 0.9 + R() * (VERGE_END - ROAD_HALF - 0.6));
      const p = track.pos(i, d);
      track.surface(p.x, p.z, i, tmp);
      dummy.position.set(p.x, tmp.h - 0.02, p.z);
      dummy.rotation.set(0, R() * 6.28, 0);
      dummy.scale.setScalar(0.7 + R() * 0.9);
      color.setScalar(0.85 + R() * 0.3);
      tfItems.push({ m: take(), c: color.clone() });
    }
    scatter(tuftGeo, toonMat({ vertexColors: true, rim: 0.1 }), tfItems, 'tuft', { flat: true });
  }

  // ---------- Dừa, tre ----------
  const trunkMat = toonMat({ color: '#9a7350' });
  const frondMat = toonMat({ color: T.grassDark, side: THREE.DoubleSide, rim: 0.2 });
  frondMat.userData.noOutline = true;
  function palmGeos(h, lean) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.4, h * 0.55, 0), new THREE.Vector3(lean, h, 0));
    const trunk = new THREE.TubeGeometry(curve, 10, 0.26, 8);
    const fr = [];
    for (let k = 0; k < 9; k++) {
      const f = new THREE.PlaneGeometry(0.8, 4.2, 1, 6);
      const pp = f.attributes.position;
      for (let v = 0; v < pp.count; v++) {
        const y = pp.getY(v) + 2.1;
        pp.setY(v, y);
        pp.setZ(v, -(y * y) * 0.09);
        pp.setX(v, pp.getX(v) * Math.sin((y / 4.2) * Math.PI) * 1.5);
      }
      f.rotateX(-1.2);
      f.rotateY((k / 9) * 6.28);
      f.translate(lean, h, 0);
      fr.push(f);
    }
    // trái dừa
    for (let k = 0; k < 3; k++) {
      const c = new THREE.SphereGeometry(0.32, 8, 6);
      c.translate(lean + Math.cos(k * 2.1) * 0.35, h - 0.35, Math.sin(k * 2.1) * 0.35);
      c.deleteAttribute('uv');
      fr.push(c);
    }
    fr.forEach((g) => g.attributes.uv && g.deleteAttribute('uv'));
    return [trunk, mergeGeometries(fr)];
  }
  if (T.veg.palms) {
    const palmVariants = [palmGeos(7, 1.2), palmGeos(9, -1.6), palmGeos(6, 0.4)];
    const palmsByVar = [[], [], []];
    islands.forEach(([, , r], k) => {
      const pn = Math.round(r / 5);
      for (let j = 0; j < pn; j++) {
        const [x, z, f] = onIsland(k);
        palmsByVar[j % 3].push([x, 0.6 + (1 - f) * 1.4, z, R() * 6.28, 0.8 + R() * 0.5]);
      }
    });
    // dừa nghiêng ra mép nước dọc bờ
    for (let k = 0; k < (T.veg.bankPalms || 0); k++) {
      const i = Math.floor(R() * N);
      const side = R() < 0.5 ? -1 : 1;
      if (side > 0 && (Math.abs(i - track.sA) < 40 || Math.abs(i - track.sB) < 40)) continue;
      if (Math.abs(((i - 0 + N) % N) - 0) < 40 || Math.abs(i - N) < 40) continue;
      const p = track.pos(i, side * (VERGE_END + 0.3));
      if (onChord(p.x, p.z, 10)) continue;
      // nghiêng ra phía nước: thân cong theo +x cục bộ, quay để +x hướng ra ngoài
      const out = Math.atan2(-track.tz[i] * side, track.tx[i] * side);
      palmsByVar[k % 3].push([p.x, 0, p.z, -out, 0.75 + R() * 0.4]);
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
      scatter(trunkG, trunkMat, items, 'palm', { outline: true, cell: 400 });
      scatter(frondG, frondMat, items, 'palm', { cell: 400 });
    });
  }
  if (T.veg.bamboo) {
    const bambooGeo = (() => {
      const parts = [];
      const c0 = col(T.bamboo), l0 = col(T.grassDark);
      for (let k = 0; k < 12; k++) {
        const h = 6 + R() * 5;
        const c = new THREE.CylinderGeometry(0.08, 0.1, h, 5);
        c.translate(0, h / 2, 0);
        c.rotateZ((R() - 0.5) * 0.35);
        c.rotateY(R() * 6.28);
        c.translate((R() - 0.5) * 1.2, 0, (R() - 0.5) * 1.2);
        parts.push(colorize(c, [c0.r * 0.8, c0.g, c0.b * 0.6]));
        const leaf = new THREE.SphereGeometry(1, 8, 6);
        leaf.scale(1.2, 1.8, 1.2);
        leaf.translate((R() - 0.5) * 2, h * 0.8, (R() - 0.5) * 2);
        parts.push(colorize(leaf, [l0.r, l0.g, l0.b]));
      }
      return mergeGeometries(parts);
    })();
    const items = [];
    islands.forEach(([, , r], k) => {
      for (let j = 0; j < Math.round(r / 9); j++) {
        const [x, z] = onIsland(k, 0.5);
        dummy.position.set(x, 0.4, z);
        dummy.rotation.set(0, R() * 6, 0);
        dummy.scale.setScalar(0.8 + R() * 0.6);
        items.push({ m: take() });
      }
    });
    scatter(bambooGeo, toonMat({ vertexColors: true, rim: 0.2 }), items, 'palm', { outline: true });
  }

  // ---------- Cây kẹo mút trên đảo (mọi đường đua): tán tròn màu pastel trên thân nhỏ ----------
  const treeCols = (T.treeCols || [T.treeFar, T.grass]).map(col);
  {
    const trunk = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 8);
    trunk.translate(0, 1.6, 0);
    trunk.deleteAttribute('uv');
    const crownParts = [];
    for (const [s, x, y, z] of [[2.5, 0, 4.6, 0], [1.3, 1.7, 4.0, 0.4], [1.2, -1.6, 4.1, -0.3], [1.1, 0.2, 6.3, -0.2]]) {
      const b = new THREE.SphereGeometry(1, 16, 12);
      b.scale(s, s * 0.92, s);
      b.translate(x, y, z);
      b.deleteAttribute('uv');
      crownParts.push(b);
    }
    const crownGeo = mergeGeometries(crownParts);
    const tItems = [], cItems = [];
    islands.forEach(([, , r], k) => {
      for (let j = 0; j < Math.round(r / 8); j++) {
        const [x, z, f] = onIsland(k, 0.55);
        dummy.position.set(x, 0.6 + (1 - f) * 1.2, z);
        dummy.rotation.set(0, R() * 6, 0);
        dummy.scale.setScalar(0.9 + R() * 0.8);
        const m = take();
        tItems.push({ m });
        cItems.push({ m, c: treeCols[Math.floor(R() * treeCols.length)].clone().multiplyScalar(0.94 + R() * 0.12) });
      }
    });
    if (tItems.length) {
      scatter(trunk, toonMat({ color: '#a8754a', rim: 0.2 }), tItems, 'palm', { outline: true, cell: 400 });
      scatter(crownGeo, toonMat({ color: '#ffffff', rim: 0.35, fill: 0.3 }), cItems, 'palm', { outline: true, cell: 400 });
    }
  }

  // ---------- Đồ riêng từng đường đua ----------
  const props = new THREE.Group();
  scene.add(props);
  const ex = new Set(T.extras || []);
  // vị trí bên ngoài đường, trên nước, cách bờ một khoảng
  function besideTrack(minD, maxD) {
    for (let t = 0; t < 50; t++) {
      const i = Math.floor(R() * N);
      if (Math.min(i, N - i) < 60) continue;
      const side = R() < 0.5 ? -1 : 1;
      const d = side * (minD + R() * (maxD - minD));
      const p = track.pos(i, d);
      if (!farFromTrack(p.x, p.z, minD - 1) || onChord(p.x, p.z, 14)) continue;
      if (islands.some(([ix, iz, ir]) => Math.hypot(ix - p.x, iz - p.z) < ir + 6)) continue;
      return [p.x, p.z, i, side];
    }
    return null;
  }
  if (ex.has('pagoda')) {
    // đình nhỏ trên đảo
    const red = toonMat({ color: '#d8483a' }), roof = toonMat({ color: '#e0743c' }), cream = toonMat({ color: '#fff0d0' }), gold = toonMat({ color: '#ffd34d' });
    for (let k = 0; k < Math.min(3, islands.length); k++) {
      const [x, z, r] = islands[k];
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(6, 0.8, 6), cream);
      base.position.y = 0.4;
      g.add(base);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 3, 8), red);
        c.position.set(sx * 2.2, 2.3, sz * 2.2);
        g.add(c);
      }
      const r1 = new THREE.Mesh(new THREE.ConeGeometry(4.8, 1.8, 4), roof);
      r1.position.y = 4.6;
      r1.rotation.y = Math.PI / 4;
      g.add(r1);
      const r2 = new THREE.Mesh(new THREE.ConeGeometry(3, 1.6, 4), roof);
      r2.position.y = 6.0;
      r2.rotation.y = Math.PI / 4;
      g.add(r2);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), gold);
      tip.position.y = 7.0;
      g.add(tip);
      g.position.set(x, 1.2, z);
      g.rotation.y = R() * 6;
      g.scale.setScalar(Math.min(1.3, r / 14));
      props.add(g);
      addOutlines(g, ol);
    }
  }
  if (ex.has('huts')) {
    // nhà sàn mái lá trên nước
    const wood = toonMat({ color: '#b07a4a' }), wall = toonMat({ color: '#e9c98a' }), thatch = toonMat({ color: '#d9a64a' }), door = toonMat({ color: '#6a4430' });
    for (let k = 0; k < 11; k++) {
      const at = besideTrack(VERGE_END + 12, VERGE_END + 40);
      if (!at) continue;
      const g = new THREE.Group();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3, 6), wood);
        s.position.set(sx * 2.2, 0.8, sz * 1.8);
        g.add(s);
      }
      const floor = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.35, 4.6), wood);
      floor.position.y = 2.3;
      g.add(floor);
      const box = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 3.6), wall);
      box.position.y = 3.6;
      g.add(box);
      const dr = new THREE.Mesh(new THREE.BoxGeometry(1, 1.6, 0.1), door);
      dr.position.set(0, 3.3, 1.82);
      g.add(dr);
      const rf = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.6, 4), thatch);
      rf.position.y = 6.1;
      rf.rotation.y = Math.PI / 4;
      rf.scale.set(1.25, 1, 1);
      g.add(rf);
      g.position.set(at[0], -0.5, at[1]);
      g.rotation.y = R() * 6.28;
      props.add(g);
      addOutlines(g, ol);
      // đưa ra ngoài nhóm để các nhà sàn gộp chung lệnh vẽ
      g.updateMatrixWorld(true);
      for (const c of [...g.children]) props.attach(c);
      props.remove(g);
    }
  }
  if (ex.has('boats')) {
    // xuồng ba lá đậu gần bờ
    const hull = toonMat({ color: '#3f6fb0' }), rim = toonMat({ color: '#ffd34d' }), hat = toonMat({ color: '#f3dca0' });
    for (let k = 0; k < 9; k++) {
      const at = besideTrack(VERGE_END + 6, VERGE_END + 22);
      if (!at) continue;
      const g = new THREE.Group();
      const h = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), hull);
      h.scale.set(1.1, 0.7, 3.4);
      g.add(h);
      const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 5, 24), rim);
      r.rotation.x = Math.PI / 2;
      r.scale.set(1.1, 3.4, 1);
      g.add(r);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.45, 16), hat);
      cone.position.set(0, 0.35, 0.8);
      g.add(cone);
      g.position.set(at[0], 0.05, at[1]);
      g.rotation.y = R() * 6.28;
      props.add(g);
      addOutlines(g, ol);
      (world.boats = world.boats || []).push({ g, ph: R() * 6 });
    }
  }
  if (ex.has('mushrooms')) {
    // nấm khổng lồ phát sáng
    const stem = new THREE.CylinderGeometry(0.55, 0.8, 3, 12);
    stem.translate(0, 1.5, 0);
    stem.deleteAttribute('uv');
    const cap = new THREE.SphereGeometry(2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.scale(1, 0.75, 1);
    cap.translate(0, 2.9, 0);
    const spots = [];
    for (let k = 0; k < 9; k++) {
      const s = new THREE.SphereGeometry(0.32 + R() * 0.15, 8, 6);
      const a = R() * 6.28, el = 0.25 + R() * 0.95;
      s.scale(1, 0.4, 1);
      s.lookAt(new THREE.Vector3(Math.cos(a) * Math.sin(el), Math.cos(el) * 0.75, Math.sin(a) * Math.sin(el)));
      s.translate(Math.cos(a) * Math.sin(el) * 2, 2.9 + Math.cos(el) * 1.5, Math.sin(a) * Math.sin(el) * 2);
      s.deleteAttribute('uv');
      spots.push(s);
    }
    cap.deleteAttribute('uv');
    const spotGeo = mergeGeometries(spots);
    const capItems = [], stemItems = [];
    const capCols = ['#ff5a7a', '#ff8a4a', '#b86aff', '#4ad0ff', '#ffd34d'];
    const place = (x, y, z, s) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set((R() - 0.5) * 0.25, R() * 6.28, (R() - 0.5) * 0.25);
      dummy.scale.setScalar(s);
      const m = take();
      stemItems.push({ m });
      capItems.push({ m, c: col(capCols[Math.floor(R() * capCols.length)]) });
    };
    islands.forEach(([, , r], k) => {
      for (let j = 0; j < Math.round(r / 7) + 1; j++) {
        const [x, z, f] = onIsland(k, 0.6);
        place(x, 0.6 + (1 - f) * 1.2, z, 1.2 + R() * 1.8);
      }
    });
    for (let k = 0; k < 70; k++) {
      const at = besideTrack(VERGE_END + 3, VERGE_END + 9);
      if (at) place(at[0], -0.3, at[1], 0.6 + R() * 0.9);
    }
    scatter(stem, toonMat({ color: '#fff0dc', rim: 0.3 }), stemItems, 'mush', { outline: true, cell: 300 });
    scatter(cap, toonMat({ color: '#ffffff', emissive: '#ff6a8a', emissiveIntensity: 0.28, rim: 0.5, rimColor: '#ffe6f0' }), capItems, 'mush', { outline: true, cell: 300 });
    scatter(spotGeo, toonMat({ color: '#fff8ee', emissive: '#fff0d0', emissiveIntensity: 0.4 }), stemItems, 'mush', { cell: 300 });
  }
  if (ex.has('lanterns')) {
    // đèn lồng dọc đường
    const post = new THREE.CylinderGeometry(0.08, 0.1, 2.8, 6);
    post.translate(0, 1.4, 0);
    const arm = new THREE.BoxGeometry(0.8, 0.08, 0.08);
    arm.translate(0.35, 2.75, 0);
    const postGeo = mergeGeometries([post, arm].map((g) => { g.deleteAttribute('uv'); return g; }));
    const lamp = new THREE.SphereGeometry(0.38, 12, 10);
    lamp.scale(1, 1.25, 1);
    lamp.translate(0.7, 2.3, 0);
    lamp.deleteAttribute('uv');
    const pItems = [], lItems = [];
    for (let s = 20; s < track.length - 10; s += 38) {
      const i = Math.round(s / track.step) % N;
      for (const side of [-1, 1]) {
        if (side > 0 && (Math.abs(i - track.sA) < 25 || Math.abs(i - track.sB) < 25)) continue;
        const p = track.pos(i, side * (ROAD_HALF + 2.6));
        const out = Math.atan2(-track.tz[i] * side, track.tx[i] * side);
        dummy.position.set(p.x, p.y - 0.1, p.z);
        dummy.rotation.set(0, -out + Math.PI, 0);
        dummy.scale.setScalar(1);
        const m = take();
        pItems.push({ m });
        lItems.push({ m, c: col(R() < 0.5 ? '#ffb24a' : '#ff7a5a') });
      }
    }
    scatter(postGeo, toonMat({ color: '#5a3a2a' }), pItems, 'prop', { outline: true, cell: 180 });
    scatter(lamp, toonMat({ color: '#ffffff', emissive: '#ffb060', emissiveIntensity: 0.9, rim: 0.3 }), lItems, 'prop', { outline: true, cell: 180 });
  }
  if (ex.has('fireflies')) {
    const n = 700;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const i = Math.floor(R() * N);
      const d = (R() < 0.5 ? -1 : 1) * (ROAD_HALF + 2 + R() * 26);
      const p = track.pos(i, d);
      pos[k * 3] = p.x; pos[k * 3 + 1] = 0.8 + R() * 4; pos[k * 3 + 2] = p.z;
      seed[k] = R() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.PointsMaterial({ map: glowTexture(), color: col('#fff27a'), size: 0.9, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const tU = { value: 0 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uT = tU;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float seed;\nuniform float uT;\nvarying float vB;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += vec3(sin(uT*0.7+seed)*1.2, sin(uT*1.1+seed*1.7)*0.6, cos(uT*0.6+seed*0.9)*1.2);\nvB = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uT * 2.3 + seed * 3.0), 3.0);')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_PointSize *= vB;');
    };
    m.customProgramCacheKey = () => 'fireflies';
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    scene.add(pts);
    world.fireflies = { pts, tU };
  }

  // ---------- Đồi xa và hàng cây xa ----------
  const hillMat = toonMat({ color: T.hill, rim: 0.15, fill: 0.3 });
  const hillFarMat = toonMat({ color: T.hillFar, rim: 0.1, fill: 0.35 });
  const ext = Math.max(B.x1 - B.x0, B.z1 - B.z0) / 2;
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2 + R() * 0.2;
    const far = k % 2 === 0;
    const rr = ext + (far ? 820 : 560) + R() * 200;
    const h = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), far ? hillFarMat : hillMat);
    h.scale.set(160 + R() * 200, (far ? 90 : 45) + R() * 80, 120 + R() * 120);
    h.position.set(B.cx + Math.cos(a) * rr, -2, B.cz + Math.sin(a) * rr);
    h.rotation.y = R() * 6;
    scene.add(h);
  }
  const treeGeo = new THREE.SphereGeometry(1, 10, 7);
  const treeN = 520;
  const trees = new THREE.InstancedMesh(treeGeo, toonMat({ color: '#ffffff', rim: 0.2, fill: 0.35 }), treeN);
  for (let k = 0; k < treeN; k++) {
    const a = R() * Math.PI * 2;
    const rr = ext + 330 + R() * 180;
    dummy.position.set(B.cx + Math.cos(a) * rr, 2, B.cz + Math.sin(a) * rr * 0.85);
    dummy.scale.set(6 + R() * 8, 7 + R() * 9, 6 + R() * 8);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    trees.setMatrixAt(k, dummy.matrix);
    color.copy(treeCols[k % treeCols.length]).multiplyScalar(0.9 + R() * 0.15);
    trees.setColorAt(k, color);
  }
  scene.add(trees);

  // ---------- Cập nhật mỗi khung ----------
  world.update = (t, dt) => {
    waterTex.offset.x = (waterTex.offset.x + dt * 0.012) % 1;
    waterTex.offset.y = (waterTex.offset.y + dt * 0.006) % 1;
    foamTex.offset.set(t * 0.03, Math.sin(t * 0.9) * 0.06);
    for (const pm of world.padMeshes) {
      pm.squash *= Math.exp(-dt * 6);
      pm.g.position.y = PAD_Y - 0.06 + Math.sin(t * 1.6 + pm.p.phase * 3) * 0.04 - pm.squash * 0.25;
    }
    if (world.boats) for (const b of world.boats) { b.g.position.y = 0.05 + Math.sin(t * 1.3 + b.ph) * 0.08; b.g.rotation.z = Math.sin(t * 1.1 + b.ph) * 0.04; }
    if (world.fireflies) world.fireflies.tU.value = t;
  };
  world.squashPad = (p) => {
    for (const pm of world.padMeshes) if (pm.p === p) pm.squash = 1;
  };
  // ---------- Mức đồ họa: đổi ngay, không phải dựng lại thế giới ----------
  const LEVELS = {
    low: { dens: { lily: 0.35, lotus: 0.4, cattail: 0.45, tuft: 0.3, palm: 1, mush: 0.7, prop: 1 }, dist: { lily: 130, lotus: 140, cattail: 150, tuft: 90, palm: 700, mush: 500, prop: 220 }, cast: {}, shadow: 0, outline: false },
    medium: { dens: { lily: 0.7, lotus: 0.7, cattail: 0.75, tuft: 0.6, palm: 1, mush: 1, prop: 1 }, dist: { lily: 220, lotus: 240, cattail: 240, tuft: 150, palm: 900, mush: 700, prop: 320 }, cast: { palm: 1, mush: 1 }, shadow: 1024, outline: true },
    high: { dens: { lily: 1, lotus: 1, cattail: 1, tuft: 1, palm: 1, mush: 1, prop: 1 }, dist: { lily: 380, lotus: 400, cattail: 380, tuft: 230, palm: 1400, mush: 1000, prop: 450 }, cast: { palm: 1, cattail: 1, lotus: 1, mush: 1, prop: 1 }, shadow: 2048, outline: true },
  };
  world.setQuality = (q) => {
    const L = LEVELS[q];
    world.level = q;
    world.L = L;
    for (const v of world.veg) {
      v.mesh.count = Math.max(0, Math.round(v.full * L.dens[v.kind]));
      v.mesh.castShadow = !!L.cast[v.kind];
      if (v.ol) v.ol.count = v.mesh.count;
    }
    // viền của nhà cửa, cổng, biển báo: tắt ở mức Thấp cho nhẹ máy
    for (const o of world.outlines) o.visible = L.outline;
    sun.castShadow = L.shadow > 0;
    if (L.shadow && sun.shadow.mapSize.x !== L.shadow) {
      sun.shadow.mapSize.set(L.shadow, L.shadow);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    const sz = q === 'high' ? 60 : 42;
    const c = sun.shadow.camera;
    c.left = c.bottom = -sz; c.right = c.top = sz; c.updateProjectionMatrix();
    world.water = waterLo;
  };
  // ẩn các ô ở xa camera
  world.cull = (cam) => {
    const L = world.L;
    if (!L) return;
    for (const v of world.veg) {
      const dx = v.x - cam.x, dz = v.z - cam.z;
      const d = Math.sqrt(dx * dx + dz * dz) - v.r;
      v.mesh.visible = d < L.dist[v.kind] && v.mesh.count > 0;
      if (v.ol) v.ol.visible = v.mesh.visible && L.outline && d < L.dist[v.kind] * 0.6;
    }
  };
  // gộp các vật trang trí tĩnh cùng chất liệu
  const keep = new Set([sky, waterLo, ...world.flat]);
  for (const v of world.veg) { keep.add(v.mesh); if (v.ol) keep.add(v.ol); }
  world.merged = mergeSiblings(scene, keep);
  scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.material === ol) world.outlines.push(o); });
  // Dọn bỏ khi đổi đường đua
  world.dispose = () => {
    root.remove(scene);
    const mats = new Set(), texs = new Set();
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const m = o.material;
      for (const mm of Array.isArray(m) ? m : m ? [m] : []) {
        mats.add(mm);
        for (const k of ['map', 'normalMap', 'gradientMap']) if (mm[k] && k !== 'gradientMap') texs.add(mm[k]);
      }
    });
    if (waterHi) { waterHi.material.dispose(); if (waterHi.getRenderTarget) waterHi.getRenderTarget().dispose(); }
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
    if (sun.shadow.map) sun.shadow.map.dispose();
    envRT.dispose();
  };
  world.setQuality(quality);
  return world;
}
