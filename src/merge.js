import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Gom mọi Object3D được tham chiếu trong một đối tượng mô tả (để giữ lại các phần có hoạt ảnh)
export function collectRefs(obj, set = new Set(), depth = 0) {
  if (!obj || depth > 4) return set;
  for (const v of Object.values(obj)) {
    if (!v) continue;
    if (v.isObject3D) set.add(v);
    else if (Array.isArray(v) || (typeof v === 'object' && !v.isVector3 && !v.isMaterial && !v.isTexture)) collectRefs(v, set, depth + 1);
  }
  return set;
}

// Gộp các mesh tĩnh cùng chất liệu nằm chung một nút cha thành một mesh: ít lệnh vẽ hơn, hình giữ nguyên
export function mergeSiblings(root, keep = new Set()) {
  const parents = [];
  root.traverse((o) => parents.push(o));
  let saved = 0;
  for (const p of parents) {
    const groups = new Map();
    for (const c of p.children) {
      if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh || keep.has(c) || c.children.length || !c.visible) continue;
      const m = c.material;
      if (Array.isArray(m) || c.morphTargetInfluences) continue;
      if (c.scale.x * c.scale.y * c.scale.z < 0) continue;
      const key = m.uuid + '|' + c.castShadow + '|' + c.receiveShadow + '|' + c.layers.mask + '|' + c.renderOrder + '|' + c.frustumCulled;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(c);
    }
    for (const arr of groups.values()) {
      if (arr.length < 2) continue;
      const anyNonIndexed = arr.some((c) => !c.geometry.index);
      let names = null;
      for (const c of arr) {
        const n = Object.keys(c.geometry.attributes);
        names = names ? names.filter((x) => n.includes(x)) : n;
      }
      const geos = arr.map((c) => {
        let g = c.geometry.clone();
        if (anyNonIndexed && g.index) g = g.toNonIndexed();
        for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n);
        g.morphAttributes = {};
        for (const k of Object.keys(g.attributes)) {
          const a = g.attributes[k];
          if (a.isInterleavedBufferAttribute) g.setAttribute(k, a.clone());
        }
        c.updateMatrix();
        g.applyMatrix4(c.matrix);
        return g;
      });
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mm = new THREE.Mesh(merged, arr[0].material);
      mm.castShadow = arr[0].castShadow;
      mm.receiveShadow = arr[0].receiveShadow;
      mm.layers.mask = arr[0].layers.mask;
      mm.renderOrder = arr[0].renderOrder;
      mm.frustumCulled = arr[0].frustumCulled;
      for (const c of arr) p.remove(c);
      p.add(mm);
      saved += arr.length - 1;
    }
  }
  return saved;
}
