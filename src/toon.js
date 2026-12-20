import * as THREE from 'three';

// Kiểu hoạt hình: đổ bóng theo bậc (toon), viền sáng mép (rim) và đường viền đậm quanh nhân vật.

let grad;
function gradientMap() {
  if (grad) return grad;
  // 4 bậc sáng: vùng tối không quá đen để màu vẫn tươi
  const data = new Uint8Array([172, 172, 172, 255, 228, 228, 228, 255, 255, 255, 255, 255]);
  grad = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter;
  grad.generateMipmaps = false;
  grad.needsUpdate = true;
  return grad;
}

// Hai bậc sáng phẳng cho nhân vật chibi (tô kiểu cel)
let grad2;
function celMap() {
  if (grad2) return grad2;
  const data = new Uint8Array([196, 196, 196, 255, 255, 255, 255, 255]);
  grad2 = new THREE.DataTexture(data, 2, 1, THREE.RGBAFormat);
  grad2.minFilter = grad2.magFilter = THREE.NearestFilter;
  grad2.generateMipmaps = false;
  grad2.needsUpdate = true;
  return grad2;
}

// Vật liệu toon có viền sáng mép (rim) và ánh sáng nền theo màu (fill).
export function toonMat({ color = 0xffffff, map = null, emissive = 0x000000, emissiveIntensity = 1, rim = 0.32, rimColor = 0xfff4dc, fill = 0.26, side = THREE.FrontSide, cel = false, ...extra } = {}) {
  const m = new THREE.MeshToonMaterial({ color, map, gradientMap: cel ? celMap() : gradientMap(), emissive, emissiveIntensity, side, ...extra });
  m.userData.rim = { value: rim };
  m.userData.fill = { value: fill };
  m.userData.rimColor = { value: new THREE.Color(rimColor) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = m.userData.rim;
    sh.uniforms.uFill = m.userData.fill;
    sh.uniforms.uRimColor = m.userData.rimColor;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform float uFill;\nuniform vec3 uRimColor;')
      .replace(
        '#include <opaque_fragment>',
        // ánh sáng nền theo màu vật liệu để mặt khuất nắng không bị tối sầm, cộng viền sáng mép
        'outgoingLight += diffuseColor.rgb * uFill;\n' +
          'float rimF = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));\n' +
          'outgoingLight += uRimColor * smoothstep(0.62, 0.78, rimF) * uRim;\n' +
          '#include <opaque_fragment>'
      );
  };
  m.customProgramCacheKey = () => 'toon-rim';
  return m;
}

// Đường viền: vẽ mặt sau của chính mảnh đó, đẩy ra theo pháp tuyến trong không gian camera.
// Độ dày tính theo mét và dày dần theo khoảng cách để nhân vật ở xa vẫn có viền.
export function outlineMat(color = 0x2a1c14, width = 1) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      'vec4 olP = vec4( transformed, 1.0 );\n' +
        'vec3 olN = normal;\n' +
        '#ifdef USE_INSTANCING\n olP = instanceMatrix * olP;\n olN = mat3( instanceMatrix ) * olN;\n#endif\n' +
        'vec4 mvPosition = modelViewMatrix * olP;\n' +
        'olN = normalize( normalMatrix * olN );\n' +
        'mvPosition.xyz += olN * min( 0.026 + 0.0032 * -mvPosition.z, 0.2 ) * ' + width.toFixed(2) + ';\n' +
        'gl_Position = projectionMatrix * mvPosition;'
    );
  };
  m.customProgramCacheKey = () => 'toon-outline' + width;
  m.userData.noOutline = true;
  return m;
}

// Thêm viền cho mọi mảnh trong root (trừ mảnh đánh dấu noOutline hoặc quá nhỏ).
// Mảnh có hoạt ảnh riêng (trong keep) nhận viền là con; mảnh tĩnh nhận viền là anh em để còn gộp được.
export function addOutlines(root, mat, keep = new Set(), minRadius = 0.07) {
  const list = [];
  root.updateMatrixWorld(true);
  const ws = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || o.isSprite) return;
    const mm = o.material;
    if (Array.isArray(mm) || mm.userData.noOutline || o.userData.noOutline || mm.transparent) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    o.getWorldScale(ws);
    if (o.geometry.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z) < minRadius) return;
    list.push(o);
  });
  const out = [];
  for (const o of list) {
    const ol = new THREE.Mesh(o.geometry, mat);
    ol.castShadow = false;
    ol.receiveShadow = false;
    ol.userData.outline = true;
    if (keep.has(o) || !o.parent) {
      o.add(ol);
    } else {
      ol.position.copy(o.position);
      ol.quaternion.copy(o.quaternion);
      ol.scale.copy(o.scale);
      o.parent.add(ol);
    }
    out.push(ol);
  }
  return out;
}

// Đổi vật liệu thường sang toon (giữ màu và texture), dùng cho cò và côn trùng.
export function toonify(root) {
  const cache = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (Array.isArray(m) || m.transparent || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return;
    if (!cache.has(m)) cache.set(m, toonMat({ color: m.color, map: m.map, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, side: m.side }));
    o.material = cache.get(m);
  });
}
