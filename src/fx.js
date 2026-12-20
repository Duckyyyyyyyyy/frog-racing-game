import * as THREE from 'three';
import { glow } from './models.js';

// Hạt hiệu ứng đơn giản: bụi, nước bắn, tia lửa. Dùng Points với kích thước theo từng hạt.
const MAX = 2400;

export class FX {
  constructor(scene) {
    this.scene = scene;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    this.alpha = new Float32Array(MAX);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const mk = (blending) =>
      new THREE.ShaderMaterial({
        uniforms: { map: { value: glow() }, scale: { value: 600 } },
        vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
          uniform float scale;
          void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(size*scale/max(0.1,-mv.z), 120.0); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
          void main(){ vec4 t=texture2D(map,gl_PointCoord); if(t.a*vA<0.01) discard; gl_FragColor=vec4(vC, t.a*vA); }`,
        transparent: true,
        depthWrite: false,
        blending,
      });
    this.geo = geo;
    this.points = new THREE.Points(geo, mk(THREE.NormalBlending));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    // hạt phát sáng dùng lớp riêng (cộng màu)
    const geo2 = geo.clone();
    this.pos2 = geo2.attributes.position.array;
    this.col2 = geo2.attributes.color.array;
    this.size2 = geo2.attributes.size.array;
    this.alpha2 = geo2.attributes.alpha.array;
    this.geo2 = geo2;
    this.points2 = new THREE.Points(geo2, mk(THREE.AdditiveBlending));
    this.points2.frustumCulled = false;
    this.points2.renderOrder = 6;
    scene.add(this.points2);
    this.parts = [];
    this.glows = [];
    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.8, 1, 32);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.c = new THREE.Color();
  }
  setScale(h) {
    this.points.material.uniforms.scale.value = h * 0.9;
    this.points2.material.uniforms.scale.value = h * 0.9;
  }
  add(list, x, y, z, vx, vy, vz, life, size, color, grav = 0, drag = 0, grow = 0) {
    if (list.length >= MAX) list.shift();
    this.c.set(color);
    list.push({ x, y, z, vx, vy, vz, life, max: life, size, r: this.c.r, g: this.c.g, b: this.c.b, grav, drag, grow });
  }
  dust(x, y, z, n = 8) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, s = 1 + Math.random() * 3;
      this.add(this.parts, x + Math.cos(a) * 0.6, y + 0.2, z + Math.sin(a) * 0.6, Math.cos(a) * s, 0.8 + Math.random() * 1.5, Math.sin(a) * s, 0.7 + Math.random() * 0.5, 0.7 + Math.random() * 0.6, 0xfff1dc, -1.5, 2, 1.2);
    }
  }
  splash(x, y, z, n = 20) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, s = 1 + Math.random() * 4;
      this.add(this.parts, x, y + 0.2, z, Math.cos(a) * s, 3 + Math.random() * 6, Math.sin(a) * s, 0.8 + Math.random() * 0.5, 0.35 + Math.random() * 0.4, 0xe8f2f4, 18, 0.5, 0.2);
    }
    this.ring(x, 0.05, z, 0xdfeef0, 1.2, n > 15 ? 5 : 3);
  }
  burst(x, y, z, color, n = 14, s = 5) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, b = (Math.random() - 0.3) * 2;
      const v = s * (0.4 + Math.random() * 0.8);
      this.add(this.glows, x, y, z, Math.cos(a) * v, b * v * 0.6 + 1, Math.sin(a) * v, 0.4 + Math.random() * 0.4, 0.45 + Math.random() * 0.4, color, 6, 2, -0.5);
    }
  }
  spark(x, y, z, color) {
    this.add(this.glows, x, y, z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.25 + Math.random() * 0.15, 0.3 + Math.random() * 0.25, color, 10, 1, -0.6);
  }
  trail(x, y, z, color) {
    this.add(this.glows, x, y, z, 0, 0.3, 0, 0.35, 0.8, color, 0, 0, -1.5);
  }
  ring(x, y, z, color, dur = 1, size = 3) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
    m.position.set(x, y, z);
    this.scene.add(m);
    this.rings.push({ m, t: 0, dur, size });
  }
  update(dt) {
    const upd = (list, P, C, S, A) => {
      let n = 0;
      for (let k = list.length - 1; k >= 0; k--) {
        const p = list[k];
        p.life -= dt;
        if (p.life <= 0) { list[k] = list[list.length - 1]; list.pop(); continue; }
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.size = Math.max(0.02, p.size + p.grow * dt);
      }
      for (const p of list) {
        if (n >= MAX) break;
        P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z;
        C[n * 3] = p.r; C[n * 3 + 1] = p.g; C[n * 3 + 2] = p.b;
        S[n] = p.size;
        A[n] = Math.min(1, (p.life / p.max) * 1.6);
        n++;
      }
      return n;
    };
    const n1 = upd(this.parts, this.pos, this.col, this.size, this.alpha);
    this.geo.setDrawRange(0, n1);
    for (const k of ['position', 'color', 'size', 'alpha']) this.geo.attributes[k].needsUpdate = true;
    const n2 = upd(this.glows, this.pos2, this.col2, this.size2, this.alpha2);
    this.geo2.setDrawRange(0, n2);
    for (const k of ['position', 'color', 'size', 'alpha']) this.geo2.attributes[k].needsUpdate = true;
    for (let k = this.rings.length - 1; k >= 0; k--) {
      const r = this.rings[k];
      r.t += dt;
      const f = r.t / r.dur;
      if (f >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(k, 1); continue; }
      r.m.scale.setScalar(0.5 + f * r.size);
      r.m.material.opacity = 0.7 * (1 - f);
    }
  }
}
