// Small geometry toolkit for building scene pieces in code (no downloads). Every part ends up as a non-indexed
// BufferGeometry with: position, normal, color (linear), aSway (0 = rigid, 1 = moves in the wind), aGlow (0..1,
// glows at night). Parts merge into one geometry per piece, drawn with one shared material.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const C = (hex) => new THREE.Color(hex);
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Turn a geometry into a finished part. opts:
//   flat: faceted shading; color: THREE.Color | fn(p, n, i) -> THREE.Color; sway: number | fn(p) -> number;
//   glow: number; ao: darken near the ground (default true)
export function part(geo, opts = {}) {
  geo.deleteAttribute('uv');
  if (geo.attributes.uv1) geo.deleteAttribute('uv1');
  if (opts.flat) { if (geo.index) geo = geo.toNonIndexed(); geo.computeVertexNormals(); }
  else { if (!geo.attributes.normal) geo.computeVertexNormals(); if (geo.index) geo = geo.toNonIndexed(); }
  const P = geo.attributes.position, N = geo.attributes.normal, n = P.count;
  const col = new Float32Array(n * 3), sway = new Float32Array(n), glow = new Float32Array(n), uv = new Float32Array(n * 2), tex = new Float32Array(n);
  const ao = opts.ao !== false, tk = opts.tex || 0, ts = opts.texScale || 0.5;
  for (let i = 0; i < n; i++) {
    _v.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i);
    // planar world-size UVs (1 tile = 1 / texScale metres) for kits whose material carries a texture; aTex says how much
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
    if (ay >= ax && ay >= az) { uv[i * 2] = _v.x * ts; uv[i * 2 + 1] = _v.z * ts; }
    else if (ax >= az) { uv[i * 2] = _v.z * ts; uv[i * 2 + 1] = _v.y * ts; }
    else { uv[i * 2] = _v.x * ts; uv[i * 2 + 1] = _v.y * ts; }
    tex[i] = typeof tk === 'function' ? tk(_v, _n) : tk;
    const c = typeof opts.color === 'function' ? opts.color(_v, _n, i) : (opts.color || _c.set(1, 1, 1));
    let k = 1;
    if (ao) k = 0.62 + 0.38 * smooth(-0.05, 0.55, _v.y);
    col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
    sway[i] = typeof opts.sway === 'function' ? opts.sway(_v) : (opts.sway || 0);
    glow[i] = opts.glow || 0;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aTex', new THREE.BufferAttribute(tex, 1));
  return geo;
}
export function merge(parts) {
  const g = mergeGeometries(parts.filter(Boolean), false);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
// mirror every triangle so thin leaves/blades show from both sides with the one front-side material
export function doubleSide(geo) {
  if (geo.index) geo = geo.toNonIndexed();
  const P = geo.attributes.position.array, n = P.length / 9;
  const out = new Float32Array(P.length * 2); out.set(P);
  for (let t = 0; t < n; t++) {
    const o = P.length + t * 9, s = t * 9;
    out.set(P.subarray(s, s + 3), o); out.set(P.subarray(s + 6, s + 9), o + 3); out.set(P.subarray(s + 3, s + 6), o + 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

// welded icosphere pushed about by noise: leaf clumps, bushes, rocks
export function blob(r, { detail = 1, amp = 0.22, freq = 1.4, noise, off = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  let g = new THREE.IcosahedronGeometry(r, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    _v.fromBufferAttribute(P, i);
    const d = 1 + amp * noise.n3(_v.x * freq / r + off, _v.y * freq / r + off * 1.7, _v.z * freq / r - off);
    P.setXYZ(i, _v.x * d * sx, _v.y * d * sy, _v.z * d * sz);
  }
  g.computeVertexNormals();
  return g;
}

// a tube along a list of points with a radius per point (branches, trunks, roots, logs). Bottom/top caps optional.
export function tube(pts, radii, { radial = 7, noise = null, wob = 0, capStart = false, capEnd = true } = {}) {
  const pos = [], idx = [];
  const n = pts.length;
  let prevN = null;
  const T = new THREE.Vector3(), Nn = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    T.subVectors(b, a).normalize();
    if (!prevN) { Nn.set(0, 1, 0); if (Math.abs(T.dot(Nn)) > 0.9) Nn.set(1, 0, 0); Nn.sub(T.clone().multiplyScalar(T.dot(Nn))).normalize(); }
    else { Nn.copy(prevN).sub(T.clone().multiplyScalar(T.dot(prevN))).normalize(); }
    prevN = Nn.clone();
    B.crossVectors(T, Nn).normalize();
    for (let j = 0; j < radial; j++) {
      const ang = j / radial * Math.PI * 2;
      let rr = radii[i];
      if (noise && wob) rr *= 1 + wob * noise.n3(p.x * 3 + Math.cos(ang) * 1.5, p.y * 3, p.z * 3 + Math.sin(ang) * 1.5);
      pos.push(p.x + (Math.cos(ang) * Nn.x + Math.sin(ang) * B.x) * rr, p.y + (Math.cos(ang) * Nn.y + Math.sin(ang) * B.y) * rr, p.z + (Math.cos(ang) * Nn.z + Math.sin(ang) * B.z) * rr);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j, b = i * radial + (j + 1) % radial, c = (i + 1) * radial + j, d = (i + 1) * radial + (j + 1) % radial;
    idx.push(a, b, d, a, d, c);
  }
  const cap = (ring, flip) => {
    const ci = pos.length / 3; const p = pts[ring === 0 ? 0 : n - 1]; pos.push(p.x, p.y, p.z);
    for (let j = 0; j < radial; j++) { const a = ring * radial + j, b = ring * radial + (j + 1) % radial; if (flip) idx.push(ci, b, a); else idx.push(ci, a, b); }
  };
  if (capEnd) cap(n - 1, false);
  if (capStart) cap(0, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// a gently curved path from a to b, bending by `bend` (a Vector3 offset at the middle)
export function path(a, b, bend, steps = 4) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, k = 4 * t * (1 - t);
    out.push(new THREE.Vector3().lerpVectors(a, b, t).addScaledVector(bend, k));
  }
  return out;
}
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const taper = (r0, r1, n) => Array.from({ length: n }, (_, i) => r0 + (r1 - r0) * (i / (n - 1)));

// a box with jittered corners (stones, pillars). seg = subdivisions per side
export function rough(geo, amp, noise, freq = 2.2) {
  geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
  geo = mergeVertices(geo);
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    _v.fromBufferAttribute(P, i);
    P.setXYZ(i, _v.x + amp * noise.n3(_v.x * freq, _v.y * freq + 3.1, _v.z * freq), _v.y + amp * noise.n3(_v.x * freq + 7.7, _v.y * freq, _v.z * freq) * 0.6,
      _v.z + amp * noise.n3(_v.x * freq - 2.3, _v.y * freq, _v.z * freq + 5.3));
  }
  geo.computeVertexNormals();
  return geo;
}
// thin curved strip (blade of grass, fern frond, leaf). w(t) = half width; returns double-sided geometry
export function strip(pts, w, side = new THREE.Vector3(1, 0, 0)) {
  const pos = [], idx = [];
  pts.forEach((p, i) => { const hw = w(i / (pts.length - 1)); pos.push(p.x - side.x * hw, p.y - side.y * hw, p.z - side.z * hw, p.x + side.x * hw, p.y + side.y * hw, p.z + side.z * hw); });
  for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return doubleSide(g);
}
export function place(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx, sy, sz } = {}) {
  const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx || s, sy || s, sz || s));
  geo.applyMatrix4(m);
  return geo;
}
// colour helpers
export function vary(base, amt, k) { return _c.copy(base).offsetHSL(0, 0, amt * k); }
export function mix(a, b, t) { return _c.copy(a).lerp(b, Math.min(1, Math.max(0, t))); }
