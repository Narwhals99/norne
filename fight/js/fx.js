// Painterly extras shared by every kit: glow halos round lamps and flames, sun shafts through the trees, a distant
// mountain range, and canvas textures (cobbles, planks, plaster, stone) for floors and walls. All cheap enough for phones:
// halos and shafts are additive quads in one draw each, textures are drawn once into small canvases.
import * as THREE from 'three';
import { mulberry32, makeNoise, stream } from './rng.js';
import { paintStones, paintLayer, SURF } from './surface.js';
import { smooth } from './geo.js';

// ---- glow halos (soft bloom round light sources) ----------------------------------------------------------------------
// list: [{ x, y, z, size, color, flicker }] in world space. strength: 0..1 (night / indoors = 1, day = faint)
export function haloPoints(list, strength, U) {
  const n = list.length;
  if (!n) return null;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), aux = new Float32Array(n * 2), c = new THREE.Color();
  list.forEach((h, i) => {
    pos[i * 3] = h.x; pos[i * 3 + 1] = h.y; pos[i * 3 + 2] = h.z;
    c.set(h.color || '#ffc46a'); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    aux[i * 2] = h.size || 0.6; aux[i * 2 + 1] = h.flicker == null ? 1 : h.flicker;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aAux', new THREE.BufferAttribute(aux, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: U.uTime, uK: { value: strength }, uPx: { value: 1 }, uH: { value: 800 } },
    vertexShader: `attribute vec3 aCol; attribute vec2 aAux; uniform float uTime; uniform float uPx; uniform float uH; varying vec3 vC; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        float fl = 1.0 - aAux.y * 0.18 * (0.5 + 0.5 * sin(uTime * 9.0 + position.x * 7.0) * sin(uTime * 5.3 + position.z * 3.0));
        vC = aCol; vA = fl;
        gl_PointSize = clamp(aAux.x * projectionMatrix[1][1] * uH * 0.5 / max(0.5, -mv.z), 2.0, 260.0); }`,
    fragmentShader: `uniform float uK; varying vec3 vC; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-d * d * 4.5) * 0.9 + exp(-d * d * 40.0) * 0.6; a *= smoothstep(1.0, 0.7, d);
        gl_FragColor = vec4(vC * a * vA * uK, 1.0); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'halos'; pts.renderOrder = 3;
  pts.onBeforeRender = (r) => { const s = r.getSize(_sz); m.uniforms.uH.value = s.y * r.getPixelRatio(); };
  return pts;
}
const _sz = new THREE.Vector2();

// ---- sun shafts: long soft beams slanting down from the sun into the clearing ------------------------------------------
// Each beam is a quad that turns round its own axis to face the camera (so it never shows edge on).
export function sunShafts(seed, L, ground, edgeDist, opts = {}) {
  const n = opts.count || 7;
  if (!n || !(L.shafts > 0)) return null;
  const r = stream(seed, 'shafts');
  const el = L.elev * Math.PI / 180, az = L.az * Math.PI / 180;
  const toSun = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
  const pos = [], axis = [], uvw = [], idx = [];
  let k = 0;
  for (let i = 0; i < n * 4 && k < n; i++) {
    const x = (r() * 2 - 1) * 11, z = -2 - r() * 9;
    const d = edgeDist(x, z);
    if (d < 0.2 || d > 7) continue;
    const len = 16 + r() * 8, wid = 0.7 + r() * 1.5;
    const a = new THREE.Vector3(x, ground.H(x, z) - 0.2, z), b = a.clone().addScaledVector(toSun, len);
    const base = pos.length / 3;
    for (const [t, s] of [[0, -1], [0, 1], [1, 1], [1, -1]]) {
      const p = t ? b : a; pos.push(p.x, p.y, p.z); axis.push(toSun.x, toSun.y, toSun.z); uvw.push(s, t, wid * (t ? 1.6 : 1));
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    k++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAxis', new THREE.Float32BufferAttribute(axis, 3));
  g.setAttribute('aUvw', new THREE.Float32BufferAttribute(uvw, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(L.sun) }, uK: { value: L.shafts }, uTime: opts.U.uTime },
    vertexShader: `attribute vec3 aAxis; attribute vec3 aUvw; uniform float uTime; varying vec2 vUv; varying float vSeed;
      void main(){ vec3 p = position; vec3 toCam = normalize(cameraPosition - p); vec3 side = normalize(cross(aAxis, toCam));
        p += side * aUvw.x * aUvw.z * 0.5; vUv = vec2(aUvw.x, aUvw.y); vSeed = position.x * 0.37 + position.z * 0.91;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uK; uniform float uTime; varying vec2 vUv; varying float vSeed;
      void main(){ float across = 1.0 - smoothstep(0.15, 1.0, abs(vUv.x)); float along = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
        float pulse = 0.75 + 0.25 * sin(uTime * 0.35 + vSeed * 3.0);
        float a = across * along * pulse * uK * 0.16; gl_FragColor = vec4(uCol * a, 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'shafts'; mesh.renderOrder = 4;
  return mesh;
}

// ---- distant mountains (a ring of peaks behind the far trees, snow caps, hazed into the sky colour) ----------------------
export function mountains(seed, L, opts = {}) {
  const nz = makeNoise('mtn|' + seed), r = mulberry32(seed * 7 + 3);
  const R = opts.radius || 140, segs = 160, rows = 7;
  const pos = [], col = [], idx = [];
  const rock = new THREE.Color(opts.rock || '#6f7682'), snow = new THREE.Color(opts.snow || '#eef2f6'), haze = new THREE.Color(L.skyHorizon), c = new THREE.Color();
  const peaks = [];
  for (let i = 0; i < 5; i++) peaks.push({ a: -Math.PI / 2 + (r() * 2 - 1) * 1.1, h: 34 + r() * 26, w: 0.12 + r() * 0.16 });
  const height = (a) => {
    let h = 10 + nz.fbm2(a * 3, 0.5) * 14;
    for (const p of peaks) { const d = Math.abs(Math.atan2(Math.sin(a - p.a), Math.cos(a - p.a))); h = Math.max(h, p.h * Math.max(0, 1 - d / p.w) ** 1.4 + nz.n2(a * 20, 2) * 3); }
    return h * (opts.scale || 1);
  };
  for (let i = 0; i <= segs; i++) {
    const a = i / segs * Math.PI * 2, H = height(a);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, y = -4 + (H + 4) * t, rr = R + (1 - t) * 18;
      const jag = t > 0.05 && t < 0.98 ? nz.n2(a * 40, t * 6) * 2.2 : 0;
      pos.push(Math.cos(a) * (rr + jag), y, Math.sin(a) * (rr + jag));
      const snowy = smooth(0.62, 0.8, t + nz.n2(a * 30, t * 8) * 0.12) * smooth(24, 34, H);
      c.copy(rock).multiplyScalar(0.8 + 0.3 * nz.n2(a * 25, t * 5)).lerp(snow, snowy);
      c.lerp(haze, 0.55 - t * 0.15);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rows; j++) {
    const a = i * (rows + 1) + j, b = a + rows + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'mountains'; mesh.renderOrder = -0.5; mesh.frustumCulled = false;
  return mesh;
}

// ---- canvas textures (drawn once, tileable) --------------------------------------------------------------------------------
const texCache = new Map();
function canvasTex(key, S, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d'); draw(cx, S);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
const rgb = (c, k = 1) => `rgb(${Math.round(c.r * 255 * k)},${Math.round(c.g * 255 * k)},${Math.round(c.b * 255 * k)})`;
// the road: worn round cobbles (village lanes) or squarer setts laid in rows (town streets), packed tight. 1 tile = 2.2 m
export function cobbleTexture(base, joint, seed = 1, setts = false) {
  return canvasTex('cob2|' + base + joint + seed + setts, 512, (cx, S) => {
    const r = mulberry32(seed * 31 + 5);
    paintStones(cx, r, setts
      ? { cols: 9, rows: 14, size: 0.53, rough: 0.12, sq: 0.9, joint: 0.4, lo: 0.74, hi: 1, hue: 0.45, gap: 2.5, lift: 0.08, turn: 0.07, jit: 0.16, edge: 0.6 }
      : { cols: 10, rows: 12, size: 0.54, rough: 0.24, sq: 0.4, joint: 0.44, lo: 0.72, hi: 1, hue: 0.55, gap: 3, bigs: 0.18, lift: 0.12, turn: 0.6, jit: 0.42, edge: 0.6 });
    cx.globalCompositeOperation = 'multiply'; cx.fillStyle = base; cx.fillRect(0, 0, S, S); cx.globalCompositeOperation = 'source-over';
  });
}
// pavement flags: the surface sheet's dressed stone, tinted. 1 tile = 4.8 m (courses of about half a metre)
export function flagTexture(base) {
  return canvasTex('flag|' + base, 512, (cx, S) => {
    cx.drawImage(paintLayer(SURF.ashlar), 0, 0);
    cx.globalCompositeOperation = 'multiply'; cx.fillStyle = base; cx.fillRect(0, 0, S, S); cx.globalCompositeOperation = 'source-over';
  });
}
// One layer of the surface sheet as a texture of its own, tinted: floors and walls that are a single big surface
// (the tavern room). The layer is levelled so the texture averages `level` times the base colour.
export function layerTexture(name, base, level = 0.9) {
  return canvasTex('layer|' + name + base + level, 512, (cx, S) => {
    cx.drawImage(paintLayer(SURF[name]), 0, 0);
    const img = cx.getImageData(0, 0, S, S), d = img.data, b = new THREE.Color(base);       // base.r/g/b are linear
    const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }, enc = (c) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
    let sum = 0; for (let i = 0; i < d.length; i += 4) sum += lin(d[i + 1]);
    const k = level / (sum / (d.length / 4));
    for (let i = 0; i < d.length; i += 4) { d[i] = Math.min(255, enc(lin(d[i]) * k * b.r)); d[i + 1] = Math.min(255, enc(lin(d[i + 1]) * k * b.g)); d[i + 2] = Math.min(255, enc(lin(d[i + 2]) * k * b.b)); }
    cx.putImageData(img, 0, 0);
  });
}
// planks: long boards with grain, seams and nail heads (1 tile = 2 m)
export function plankTexture(base, seed = 2) {
  const b = new THREE.Color(base);
  return canvasTex('plank|' + base + seed, 512, (cx, S) => {
    const r = mulberry32(seed), rows = 8, h = S / rows;
    for (let row = 0; row < rows; row++) {
      let x = -r() * S;
      while (x < S) {
        const w = S * (0.4 + r() * 0.5), c = b.clone().multiplyScalar(0.72 + r() * 0.42); c.offsetHSL((r() - 0.5) * 0.02, 0, 0);
        for (const ox of [-S, 0, S]) {
          cx.fillStyle = rgb(c); cx.fillRect(x + ox, row * h, w, h);
          for (let k = 0; k < 10; k++) { cx.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.1})`; cx.lineWidth = 0.6 + r() * 1.4; const yy = row * h + r() * h; cx.beginPath(); cx.moveTo(x + ox, yy); cx.bezierCurveTo(x + ox + w * 0.3, yy + (r() - 0.5) * 6, x + ox + w * 0.7, yy + (r() - 0.5) * 6, x + ox + w, yy + (r() - 0.5) * 3); cx.stroke(); }
          cx.fillStyle = 'rgba(0,0,0,0.55)'; cx.fillRect(x + ox + w - 2, row * h, 2, h);
          cx.fillStyle = 'rgba(30,20,10,0.8)'; for (const yy of [0.25, 0.75]) { cx.beginPath(); cx.arc(x + ox + 6, row * h + h * yy, 1.6, 0, 6.3); cx.fill(); }
        }
        x += w;
      }
      cx.fillStyle = 'rgba(0,0,0,0.6)'; cx.fillRect(0, row * h, S, 2.2);
      cx.fillStyle = 'rgba(255,240,210,0.08)'; cx.fillRect(0, row * h + 2.2, S, 2);
    }
    speckle(cx, S, r, 900);
  });
}
// ashlar stone: coursed blocks of mixed width (walls, fireplaces). 1 tile = 2 m
export function stoneTexture(base, joint, seed = 3) {
  const b = new THREE.Color(base), j = new THREE.Color(joint);
  return canvasTex('stone|' + base + joint + seed, 512, (cx, S) => {
    const r = mulberry32(seed), rows = 8, h = S / rows;
    cx.fillStyle = rgb(j); cx.fillRect(0, 0, S, S);
    for (let row = 0; row < rows; row++) {
      let x = -r() * h;
      while (x < S) {
        const w = h * (1 + r() * 1.3), c = b.clone().multiplyScalar(0.72 + r() * 0.42); c.offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.05, 0);
        for (const ox of [-S, 0, S]) {
          const g = cx.createLinearGradient(0, row * h, 0, row * h + h);
          g.addColorStop(0, rgb(c, 1.12)); g.addColorStop(1, rgb(c, 0.8));
          cx.fillStyle = g; roundRect(cx, x + ox + 2, row * h + 2, w - 4, h - 4, 4); cx.fill();
        }
        x += w;
      }
    }
    speckle(cx, S, r, 2200);
  });
}
// plaster (lime wash) with stains and a few bare stones showing
export function plasterTexture(base, seed = 4) {
  const b = new THREE.Color(base);
  return canvasTex('plaster|' + base + seed, 512, (cx, S) => {
    const r = mulberry32(seed);
    cx.fillStyle = rgb(b); cx.fillRect(0, 0, S, S);
    for (let i = 0; i < 160; i++) {
      const x = r() * S, y = r() * S, rad = 10 + r() * 70, k = 0.86 + r() * 0.22, c = b.clone().multiplyScalar(k);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const g = cx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, rgb(c).replace('rgb', 'rgba').replace(')', ',0.35)')); g.addColorStop(1, 'rgba(0,0,0,0)');
        cx.fillStyle = g; cx.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
    }
    for (let i = 0; i < 10; i++) {
      const x = r() * S, y = r() * S;
      for (let k = 0; k < 5; k++) { cx.fillStyle = `rgba(90,80,70,${0.25 + r() * 0.2})`; roundRect(cx, x + (r() - 0.5) * 40, y + (r() - 0.5) * 24, 16 + r() * 18, 9 + r() * 7, 3); cx.fill(); }
    }
    speckle(cx, S, r, 1400);
  });
}
function roundRect(cx, x, y, w, h, rr) { cx.beginPath(); cx.moveTo(x + rr, y); cx.arcTo(x + w, y, x + w, y + h, rr); cx.arcTo(x + w, y + h, x, y + h, rr); cx.arcTo(x, y + h, x, y, rr); cx.arcTo(x, y, x + w, y, rr); cx.closePath(); }
function speckle(cx, S, r, n) {
  for (let i = 0; i < n; i++) { const v = r() < 0.5 ? 0 : 255; cx.fillStyle = `rgba(${v},${v},${v},${0.04 + r() * 0.08})`; cx.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2); }
}

// ---- light beams from explicit spots (window light falling into a room). list: [{ a: Vector3, dir, len, wid }] ----------
export function beamQuads(list, color, k, U) {
  if (!list.length) return null;
  const pos = [], axis = [], uvw = [], idx = [];
  for (const B of list) {
    const b = B.a.clone().addScaledVector(B.dir, B.len), base = pos.length / 3;
    for (const [t, s] of [[0, -1], [0, 1], [1, 1], [1, -1]]) { const p = t ? b : B.a; pos.push(p.x, p.y, p.z); axis.push(-B.dir.x, -B.dir.y, -B.dir.z); uvw.push(s, 1 - t, B.wid * (t ? 1.5 : 1)); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAxis', new THREE.Float32BufferAttribute(axis, 3));
  g.setAttribute('aUvw', new THREE.Float32BufferAttribute(uvw, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(color) }, uK: { value: k }, uTime: U.uTime },
    vertexShader: `attribute vec3 aAxis; attribute vec3 aUvw; varying vec2 vUv; varying float vSeed;
      void main(){ vec3 p = position; vec3 toCam = normalize(cameraPosition - p); vec3 side = normalize(cross(aAxis, toCam));
        p += side * aUvw.x * aUvw.z * 0.5; vUv = vec2(aUvw.x, aUvw.y); vSeed = position.x * 0.37 + position.z * 0.91;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uK; uniform float uTime; varying vec2 vUv; varying float vSeed;
      void main(){ float across = 1.0 - smoothstep(0.25, 1.0, abs(vUv.x)); float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.85, 1.0, vUv.y));
        float dust = 0.8 + 0.2 * sin(uTime * 0.5 + vSeed * 4.0 + vUv.y * 6.0);
        gl_FragColor = vec4(uCol * across * along * dust * uK * 0.2, 1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'window-beams'; mesh.renderOrder = 4;
  return mesh;
}

// the texture a kit's piece material carries (multiplied in by each vertex's aTex): coursed masonry, near white on average
export function pieceTexture(kind, pal) {
  if (kind === 'masonry') return canvasTex('masonry', 512, (cx, S) => {
    const r = mulberry32(21), rows = 12, h = S / rows;
    cx.fillStyle = 'rgb(168,162,152)'; cx.fillRect(0, 0, S, S);
    for (let row = 0; row < rows; row++) {
      let x = (row % 2) * h * 0.9 - r() * h;
      while (x < S) {
        const w = h * (1.4 + r() * 1.5), k = 222 + r() * 30, tint = (r() - 0.5) * 10;
        for (const ox of [-S, 0, S]) {
          const g = cx.createLinearGradient(0, row * h, 0, row * h + h);
          g.addColorStop(0, `rgb(${Math.min(255, k + 8 + tint)},${Math.min(255, k + 6)},${k + 2 - tint})`); g.addColorStop(1, `rgb(${k - 14 + tint},${k - 16},${k - 20 - tint})`);
          cx.fillStyle = g; roundRect(cx, x + ox + 1.6, row * h + 1.6, w - 3.2, h - 3.2, 3); cx.fill();
        }
        x += w;
      }
    }
    speckle(cx, S, r, 3000);
  });
  return null;
}

// ---- chimney smoke: soft puffs that rise, drift with the wind, swell and fade. src: [{ x, y, z, s }] ----------------------
export function smokePuffs(src, L, U, seed = 1) {
  if (!src.length) return null;
  const per = 9, n = src.length * per, pos = new Float32Array(n * 3), aux = new Float32Array(n * 3);
  const r = mulberry32(seed * 7 + 3);
  src.forEach((s, i) => { for (let k = 0; k < per; k++) { const j = i * per + k; pos.set([s.x, s.y, s.z], j * 3); aux.set([k / per + r() * 0.05, s.s, r() * 100], j * 3); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aAux', new THREE.BufferAttribute(aux, 3));
  const night = (L.glow || 0) > 0.8;
  const col = new THREE.Color(L.smoke || (night ? '#3a3e48' : '#b8b4ae'));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCol: { value: col }, uPx: { value: Math.min(window.devicePixelRatio || 1, 2) }, uA: { value: night ? 0.35 : 0.55 } }]),
    vertexShader: `attribute vec3 aAux; uniform float uTime; uniform float uPx; varying float vA; varying float vSeed;
      #include <fog_pars_vertex>
      void main(){ float life = 7.0 + aAux.y * 2.0; float t = fract(uTime / life + aAux.x); float s = aAux.y;
        vec3 p = position + vec3(t * t * 2.6 * s + sin(aAux.z + t * 4.0) * 0.25 * s, t * 4.5 * s, t * 0.9 * s + cos(aAux.z + t * 3.0) * 0.2 * s);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
        vA = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.45, 1.0, t)); vSeed = aAux.z;
        gl_PointSize = uPx * (0.6 + t * 2.2) * s * 260.0 / max(1.0, -mvPosition.z);
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uCol; uniform float uA; varying float vA; varying float vSeed;
      #include <fog_pars_fragment>
      void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q + 0.08 * vec2(sin(vSeed + q.y * 9.0), cos(vSeed * 1.3 + q.x * 9.0)));
        float a = smoothstep(0.5, 0.1, d) * vA * uA; if (a < 0.01) discard;
        gl_FragColor = vec4(uCol * (0.9 + 0.2 * (0.5 - q.y)), a);
        #include <fog_fragment>
      }`,
  });
  m.uniforms.uTime = U.uTime;
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'smoke'; pts.renderOrder = 3;
  return pts;
}
