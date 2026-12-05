// Forest kit pieces, built in code. Each model is a function (ctx) -> BufferGeometry, with the piece standing on y = 0
// at the origin. ctx: { r: seeded random, nz: seeded noise, pal: palette as THREE.Colors, v: variant number }.
// Same model + variant + palette = same geometry on every device.
// Leaves, needles, fronds and grass are thin cards wearing the foliage sheet (js/foliage.js) over a dark solid core;
// trunks, rocks and props are solid, with their UVs parked on the sheet's plain white cell.
import * as THREE from 'three';
import { part, merge, blob, tube, path, V, taper, rough, place, vary, mix, smooth, C } from './geo.js';
import { CELLS, cellUV, SOLID_UV } from './foliage.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const R = (r, a, b) => a + (b - a) * r();
const pickC = (r, list) => list[Math.floor(r() * list.length)];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const UP = V(0, 1, 0);
export const LEAF_GAIN = 1.15;      // the sheet's shades average below 1, so card colours start a little brighter

// ---- leaf cards --------------------------------------------------------------------------------------------------------
// K collects card triangles; every card is drawn from both sides and keeps the normal it is given on both, so a whole
// canopy shades like one soft ball instead of a pile of flat panels.
export const newCards = () => ({ pos: [], nor: [], col: [], uv: [], sway: [] });
const _uv = [0, 0];
// a bent card: rows = [{ l, r (Vector3), t (0 = the cell's bottom edge, 1 = its top), n (Vector3), c ([r, g, b]), sway }]
export function addStrip(K, rows, cell, flip = false) {
  const put = (row, right) => {
    const p = right ? row.r : row.l;
    K.pos.push(p.x, p.y, p.z); K.nor.push(row.n.x, row.n.y, row.n.z); K.col.push(row.c[0], row.c[1], row.c[2]);
    cellUV(cell, right !== flip ? 1 : 0, row.t, _uv); K.uv.push(_uv[0], _uv[1]); K.sway.push(row.sway || 0);
  };
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1];
    put(a, false); put(a, true); put(b, true); put(a, false); put(b, true); put(b, false);
    put(a, false); put(b, true); put(a, true); put(a, false); put(b, false); put(b, true);
  }
}
// a flat card: centre, half-width vector, half-height vector (the cell's "up")
export function addQuad(K, c, U, W, n, cell, c0, c1, s0 = 0, s1 = s0, flip = false) {
  addStrip(K, [
    { l: c.clone().sub(U).sub(W), r: c.clone().add(U).sub(W), t: 0, n, c: c0, sway: s0 },
    { l: c.clone().sub(U).add(W), r: c.clone().add(U).add(W), t: 1, n, c: c1 || c0, sway: s1 },
  ], cell, flip);
}
export function cardsGeo(K) {
  if (!K.pos.length) return null;
  const n = K.pos.length / 3, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(K.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(K.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K.col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(K.sway, 1));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(K.uv, 2));
  g.setAttribute('aTex', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  return g;
}
// merge solid parts and cards into the finished piece; solid vertices take the sheet's white cell
function finish(parts, K) {
  const g = merge([...parts, K ? cardsGeo(K) : null]);
  const T = g.attributes.aTex, U = g.attributes.uv;
  for (let i = 0; i < T.count; i++) if (T.getX(i) < 0.5) U.setXY(i, SOLID_UV[0], SOLID_UV[1]);
  return g;
}
export const rgb = (c, k = 1) => [c.r * k, c.g * k, c.b * k];
export const lerp3 = (a, b, t, k = 1) => [(a.r + (b.r - a.r) * t) * k, (a.g + (b.g - a.g) * t) * k, (a.b + (b.b - a.b) * t) * k];
// two unit vectors across a plane with normal m, turned by `roll`
export function planeAxes(m, roll) {
  const a = new THREE.Vector3().crossVectors(m, Math.abs(m.y) > 0.92 ? V(1, 0, 0) : UP).normalize();
  const b = new THREE.Vector3().crossVectors(m, a).normalize();
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return [a.clone().multiplyScalar(cr).addScaledVector(b, sr), b.clone().multiplyScalar(cr).addScaledVector(a, -sr)];
}

// a ball of leaf cards around c: cards sit on the ball's surface, tilted every which way, lit as one round shape
export function leafBall(K, ctx, c, rad, o) {
  const { r, nz } = ctx;
  const size = o.size * (ctx.lite ? 1.12 : 1), n = o.n || Math.max(6, Math.round((o.dense || 7.5) * (ctx.lite ? 0.62 : 1) * (rad / o.size) * (rad / o.size)));
  const sq = o.squash || 0.85, mid = o.mid || c, cells = o.cells || [CELLS.leaf, CELLS.leafB], ph = r() * TAU, low = o.low ?? -0.62;
  for (let i = 0; i < n; i++) {
    const yy = 1 - (i + 0.5) / n * (1 - low), rr = Math.sqrt(Math.max(0, 1 - yy * yy)), a = i * 2.39996 + ph;
    const d = V(Math.cos(a) * rr + R(r, -0.2, 0.2), yy + R(r, -0.12, 0.12), Math.sin(a) * rr + R(r, -0.2, 0.2)).normalize();
    const k = R(r, 0.74, 1.08);
    const p = V(c.x + d.x * rad * k, c.y + d.y * rad * k * sq, c.z + d.z * rad * k);
    const m = d.clone().multiplyScalar(0.9).add(V(R(r, -1, 1), R(r, -0.5, 1), R(r, -1, 1)).multiplyScalar(0.4)).normalize();
    const [U, W] = planeAxes(m, r() * TAU);
    const s = size * R(r, 0.82, 1.2);
    const out = p.clone().sub(mid); if (out.lengthSq() < 1e-6) out.copy(d); out.normalize();
    const nn = d.clone().multiplyScalar(0.55).addScaledVector(out, 0.6).addScaledVector(UP, 0.35).normalize();
    const lit = clamp01(0.3 + 0.55 * nn.y + nz.n3(p.x * 0.7, p.y * 0.7, p.z * 0.7) * 0.4);
    const shade = (0.6 + 0.46 * smooth(-0.8, 0.6, d.y)) * (0.86 + 0.14 * k) * R(r, 0.9, 1.08) * LEAF_GAIN;
    const b0 = o.also && r() < 0.45 ? pickC(r, o.also) : o.base;
    const col = lerp3(b0, o.light, lit * (o.lightK ?? 0.5), shade);
    const sw = (o.sway ?? 1) * smooth(o.swayY0 || 0, o.top || c.y + rad, p.y);
    addQuad(K, p, U.multiplyScalar(s), W.multiplyScalar(s), nn, cells[Math.floor(r() * cells.length)], col, col, sw, sw, r() < 0.5);
  }
}
// the dark heart of a leaf ball: what shows through the gaps
export function leafCore(ctx, c, rad, base, o = {}) {
  const { nz } = ctx;
  const g = place(blob(rad, { detail: o.detail ?? 1, amp: 0.22, freq: 1.7, noise: nz, off: c.x * 1.3 + c.y * 0.7 + ctx.v * 5, sy: o.squash || 0.85 }), { x: c.x, y: c.y, z: c.z });
  const dark = base.clone().multiplyScalar(o.dark ?? 0.5), mid = base.clone().multiplyScalar(o.mid ?? 0.82);
  return part(g, { color: (p, n) => mix(dark, mid, clamp01(0.35 + n.y * 0.65)), sway: (p) => (o.sway ?? 1) * smooth(o.swayY0 || 0, o.top || c.y + rad, p.y), ao: false });
}
// a whole canopy: several balls around the given centres [x, y, z, radius]
export function canopy(ctx, K, centres, base, o = {}) {
  const { pal } = ctx; const parts = [];
  const mid = V(0, 0, 0); let top = 0;
  centres.forEach(([x, y, z, rad]) => { mid.add(V(x, y, z)); top = Math.max(top, y + rad); });
  mid.multiplyScalar(1 / centres.length); mid.y -= (o.midDrop ?? 0.6);
  centres.forEach(([x, y, z, rad]) => {
    const c = V(x, y, z), size = o.size || Math.min(0.85, Math.max(0.3, rad * 0.5));
    if (o.core !== false) parts.push(leafCore(ctx, c, rad * (o.coreK || 0.74), base, { top, detail: o.coreDetail, squash: o.squash }));
    leafBall(K, ctx, c, rad, { size, base, also: o.also ?? pal.leaf, light: o.light || pal.leafLight, mid, top, cells: o.cells, dense: o.dense, squash: o.squash, lightK: o.lightK, low: o.low });
  });
  return parts;
}
// grass or fern cards standing in a ring: beds a rock, stump or flower clump into the ground
export function tuftRing(K, ctx, n, rad, o = {}) {
  const { r, pal } = ctx;
  for (let i = 0; i < n; i++) {
    const a = (o.a0 || 0) + i / n * TAU + R(r, -0.5, 0.5), d = rad * R(r, o.in ?? 0.85, 1.1), h = (o.h || 0.3) * R(r, 0.9, 1.5), w = h * (o.wide || 0.9);
    const out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x).applyAxisAngle(UP, R(r, -0.9, 0.9));
    const base = V(out.x * d + (o.x || 0), o.y || 0, out.z * d + (o.z || 0)), lean = R(r, 0.1, 0.4);
    const tip = base.clone().addScaledVector(UP, h).addScaledVector(out, h * lean);
    const g = pickC(r, pal.grass), dry = r() * (o.dry ?? 0.35);
    const c0 = lerp3(g, pal.grassDry, dry, 0.8 * LEAF_GAIN), c1 = lerp3(g, pal.leafLight, 0.25 + dry * 0.3, 1.1 * LEAF_GAIN);
    const nn = V(out.x * 0.35, 1, out.z * 0.35).normalize(), U = side.multiplyScalar(w / 2);
    addStrip(K, [{ l: base.clone().sub(U), r: base.clone().add(U), t: 0.03, n: nn, c: c0, sway: 0 }, { l: tip.clone().sub(U), r: tip.clone().add(U), t: 1, n: nn, c: c1, sway: 0.8 }], o.cell || CELLS.grass, r() < 0.5);
  }
}

// ---- bark, trunks, branches ------------------------------------------------------------------------------------------------
export function barkPart(geo, ctx, base, opts = {}) {
  const { nz, pal } = ctx;
  return part(geo, { flat: opts.flat, color: (p, n) => {
    const streak = nz.n3(p.x * 9, p.y * 1.6, p.z * 9) * 0.07 + nz.n3(p.x * 3, p.y * 3, p.z * 3) * 0.05;
    let c = vary(base, 1, streak);
    if (opts.moss && p.y < opts.moss && n.y > -0.2) c = mix(c, pal.moss, (1 - p.y / opts.moss) * 0.7 * smooth(-0.2, 0.5, nz.n3(p.x * 2, p.y * 2, p.z * 2) + 0.3));
    return c;
  }, sway: (p) => (opts.sway ? smooth(opts.sway, opts.sway + 4, p.y) * 0.5 : 0) });
}
// like geo.tube, but the radius can change round the ring too: rfn(i, angle, point) -> radius
export function tubeR(pts, rfn, { radial = 8, capStart = false, capEnd = true } = {}) {
  const pos = [], idx = [], n = pts.length;
  let prevN = null;
  const T = new THREE.Vector3(), Nn = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    T.subVectors(b, a).normalize();
    if (!prevN) { Nn.set(1, 0, 0); if (Math.abs(T.dot(Nn)) > 0.9) Nn.set(0, 0, 1); }
    else Nn.copy(prevN);
    Nn.sub(T.clone().multiplyScalar(T.dot(Nn))).normalize();
    prevN = Nn.clone();
    B.crossVectors(T, Nn).normalize();
    for (let j = 0; j < radial; j++) {
      const ang = j / radial * TAU, rr = rfn(i, ang, p), ca = Math.cos(ang) * rr, sa = Math.sin(ang) * rr;
      pos.push(p.x + ca * Nn.x + sa * B.x, p.y + ca * Nn.y + sa * B.y, p.z + ca * Nn.z + sa * B.z);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j, b = i * radial + (j + 1) % radial, c = (i + 1) * radial + j, d = (i + 1) * radial + (j + 1) % radial;
    idx.push(a, b, d, a, d, c);
  }
  const cap = (ring, flip) => {
    const ci = pos.length / 3, p = pts[ring === 0 ? 0 : n - 1]; pos.push(p.x, p.y, p.z);
    for (let j = 0; j < radial; j++) { const a = ring * radial + j, b = ring * radial + (j + 1) % radial; if (flip) idx.push(ci, b, a); else idx.push(ci, a, b); }
  };
  if (capEnd) cap(n - 1, false);
  if (capStart) cap(0, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// a trunk that swells into buttress roots at the foot, with a root running out from each buttress
export function trunk(ctx, h, r0, r1, lean, base, o = {}) {
  const { r, nz } = ctx;
  const top = V(lean[0], h, lean[1]), bend = V(R(r, -0.25, 0.25), 0, R(r, -0.25, 0.25)).multiplyScalar(o.bend ?? 1);
  const steps = o.steps || 8, pts = [], foot = V(0, -0.25, 0);
  for (let i = 0; i <= steps; i++) { const u = Math.pow(i / steps, 1.7), k = 4 * u * (1 - u); pts.push(new THREE.Vector3().lerpVectors(foot, top, u).addScaledVector(bend, k)); }
  const lobes = o.lobes || 5, phase = r() * TAU, flare = o.flare ?? 0.55, fh = o.flareH || Math.max(0.35, r0 * 1.5), wob = o.wob ?? 0.07;
  const radFn = o.rad || ((t) => r0 + (r1 - r0) * t);
  const rfn = (i, ang, p) => {
    const f = flare * Math.exp(-Math.max(0, p.y) / fh);
    return radFn(i / steps, p.y) * (1 + f * (0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.cos(lobes * ang + phase), 1.5))) * (1 + wob * nz.n3(p.x * 2 + Math.cos(ang) * 1.6, p.y * 1.3, p.z * 2 + Math.sin(ang) * 1.6));
  };
  const geo = (o.colour || ((g) => barkPart(g, ctx, base, { moss: o.moss ?? 1.1, sway: o.sway })))(tubeR(pts, rfn, { radial: o.radial || 10 }));
  const parts = [geo];
  if (o.roots !== false) for (let k = 0; k < lobes; k++) {
    // ring angle `ang` points along (cos ang, 0, -sin ang) for an upright trunk
    const ang = (TAU * k - phase) / lobes, dx = Math.cos(ang), dz = -Math.sin(ang);
    const L = (o.rootLen || r0 * 2.6) * R(r, 0.75, 1.25), rr = r0 * (o.rootRad || 0.42), y0 = fh * 0.55;
    const a = V(dx * r0 * 0.75, y0, dz * r0 * 0.75), b = V(dx * (r0 + L), -0.14, dz * (r0 + L));
    const side = V(-dz, 0, dx).multiplyScalar(R(r, -0.25, 0.25) * L);
    const rp = [a, a.clone().lerp(b, 0.4).add(V(0, y0 * 0.05, 0)).addScaledVector(side, 0.6), a.clone().lerp(b, 0.75).addScaledVector(side, 0.9).setY(0.02), b.clone().add(side)];
    parts.push(barkPart(tube(rp, [rr, rr * 0.72, rr * 0.45, rr * 0.2], { radial: 5, capEnd: false }), ctx, base, { moss: 0.6 }));
  }
  return { parts, top, pts };
}
export function branch(ctx, from, dir, len, rad, base, lift = 0.12) {
  const end = from.clone().addScaledVector(dir.clone().normalize(), len);
  const pts = path(from, end, V(0, len * lift, 0), 3);
  return { geo: barkPart(tube(pts, taper(rad, rad * 0.35, pts.length), { radial: 5 }), ctx, base, { sway: 2.5 }), end, pts };
}
const along = (pts, y, h) => pts[Math.min(pts.length - 1, Math.max(0, Math.round(Math.pow(clamp01(y / h), 1 / 1.7) * (pts.length - 1))))];

// ---- broadleaf trees -------------------------------------------------------------------------------------------------------
function oak(ctx) {
  const { r, pal } = ctx; const parts = [], K = newCards();
  const h = R(r, 2.8, 3.6);
  const t = trunk(ctx, h, 0.42, 0.27, [R(r, -0.3, 0.3), R(r, -0.3, 0.3)], pal.bark, { rootLen: 0.9 });
  parts.push(...t.parts);
  const leaf = pickC(r, pal.leaf);
  const nb = 3 + Math.floor(r() * 2), cs = [];
  for (let i = 0; i < nb; i++) {
    const a = i / nb * TAU + R(r, -0.4, 0.4);
    const b = branch(ctx, t.top.clone().add(V(0, -0.3, 0)), V(Math.cos(a), R(r, 0.6, 1.1), Math.sin(a)), R(r, 1.5, 2.3), 0.16, pal.bark);
    parts.push(b.geo); cs.push([b.end.x, b.end.y + 0.5, b.end.z, R(r, 1.3, 1.7)]);
  }
  cs.push([t.top.x, t.top.y + 2.4, t.top.z, R(r, 1.7, 2.05)]);
  for (let i = 0; i < 2; i++) { const a = r() * TAU; cs.push([t.top.x + Math.cos(a) * 1.6, t.top.y + R(r, 1.2, 2.4), t.top.z + Math.sin(a) * 1.6, R(r, 1.0, 1.3)]); }
  parts.push(...canopy(ctx, K, cs, leaf));
  return finish(parts, K);
}
function beech(ctx) {
  const { r, pal } = ctx; const parts = [], K = newCards();
  const h = R(r, 5.8, 6.8);
  const t = trunk(ctx, h, 0.38, 0.22, [R(r, -0.2, 0.2), R(r, -0.2, 0.2)], pal.beechBark, { moss: 1.6, rootLen: 0.8, flare: 0.45 });
  parts.push(...t.parts);
  const leaf = pickC(r, pal.leaf), cs = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + R(r, -0.4, 0.4);
    const b = branch(ctx, t.top.clone().add(V(0, -0.8, 0)), V(Math.cos(a), R(r, 1.2, 1.8), Math.sin(a)), R(r, 1.6, 2.2), 0.13, pal.beechBark);
    parts.push(b.geo); cs.push([b.end.x, b.end.y + 0.6, b.end.z, R(r, 1.2, 1.6)]);
  }
  cs.push([t.top.x, t.top.y + 2.8, t.top.z, R(r, 1.6, 1.9)]);
  parts.push(...canopy(ctx, K, cs, leaf));
  return finish(parts, K);
}
function sapling(ctx) {
  const { r, pal } = ctx; const K = newCards();
  const t = trunk(ctx, R(r, 1.5, 2.0), 0.08, 0.035, [R(r, -0.2, 0.2), R(r, -0.2, 0.2)], pal.bark, { moss: 0.2, radial: 5, sway: 0.4, roots: false, flare: 0.3, steps: 5 });
  const parts = [...t.parts];
  const leaf = pickC(r, pal.leaf), cs = [[t.top.x, t.top.y + 0.35, t.top.z, 0.55], [t.top.x + 0.35, t.top.y - 0.1, t.top.z + 0.1, 0.4], [t.top.x - 0.3, t.top.y, t.top.z - 0.2, 0.42]];
  for (const c of cs.slice(1)) parts.push(barkPart(tube([along(t.pts, t.top.y * 0.7, t.top.y).clone(), V(c[0], c[1] - 0.1, c[2])], [0.03, 0.012], { radial: 4 }), ctx, pal.bark, { sway: 0.4 }));
  parts.push(...canopy(ctx, K, cs, leaf, { size: 0.3, cells: [CELLS.leaf, CELLS.leafB, CELLS.spray], coreK: 0.6, coreDetail: 0, midDrop: 0.2, dense: 6.5 }));
  return finish(parts, K);
}
function gianttree(ctx) {
  const { r, pal } = ctx; const parts = [], K = newCards();
  const h = 7.5;
  const t = trunk(ctx, h, 1.2, 0.75, [0.3, -0.2], pal.barkDark, { moss: 3.5, radial: 14, lobes: 7, flare: 0.75, flareH: 1.5, rootLen: 2.2, rootRad: 0.36, steps: 10, wob: 0.1 });
  parts.push(...t.parts);
  const leaf = pickC(r, pal.leaf), cs = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + R(r, -0.3, 0.3);
    const b = branch(ctx, t.top.clone().add(V(0, -1.2, 0)), V(Math.cos(a), R(r, 0.5, 0.9), Math.sin(a)), R(r, 3.5, 4.6), 0.45, pal.barkDark);
    parts.push(b.geo); cs.push([b.end.x, b.end.y + 0.9, b.end.z, R(r, 2.4, 3.0)]);
  }
  cs.push([t.top.x, t.top.y + 4.2, t.top.z, 3.5]);
  for (let i = 0; i < 4; i++) { const a = r() * TAU; cs.push([t.top.x + Math.cos(a) * 3.2, t.top.y + R(r, 2.5, 4.5), t.top.z + Math.sin(a) * 3.2, R(r, 2.0, 2.6)]); }
  parts.push(...canopy(ctx, K, cs, leaf, { size: 0.95, dense: 6.5, midDrop: 1.5 }));
  return finish(parts, K);
}
// white trunk with dark "eyes" and a rough dark foot (birch, aspen)
function whiteTrunk(ctx, pts, r0, r1, h, footH) {
  const { nz } = ctx;
  const white = C('#ebe6da'), black = C('#25221f'), grey = C('#6f6a62');
  const n = pts.length - 1;
  return part(tubeR(pts, (i, ang, p) => (r0 + (r1 - r0) * i / n) * (1 + 0.5 * Math.exp(-Math.max(0, p.y) / 0.3))), { color: (p) => {
    const eye = nz.n3(p.x * 5.5, p.y * 2.4, p.z * 5.5), lent = nz.n3(p.x * 26, p.y * 9, p.z * 26);
    let c = vary(white, 1, nz.n3(p.x * 18, p.y * 2, p.z * 18) * 0.05);
    if (eye > 0.4) c = mix(c, black, smooth(0.4, 0.5, eye));
    else if (lent > 0.62) c = mix(c, grey, 0.6);
    if (p.y < footH) c = mix(c, black, smooth(footH, footH * 0.3, p.y + nz.n3(p.x * 9, p.y * 4, p.z * 9) * 0.3) * 0.9);
    return c;
  }, sway: (p) => smooth(4, h, p.y) * 0.5 });
}
function slimTree(ctx, h, r0, clumps, leafList, o = {}) {
  const { r, pal } = ctx; const parts = [], K = newCards();
  const top = V(R(r, -0.5, 0.5), h, R(r, -0.5, 0.5));
  const pts = path(V(0, -0.2, 0), top, V(R(r, -0.35, 0.35), 0, R(r, -0.35, 0.35)), 10);
  parts.push(whiteTrunk(ctx, pts, r0, 0.05, h, R(r, 0.8, 1.6)));
  const white = C('#e4dfd2');
  const groups = leafList.map(() => []);
  for (let i = 0; i < clumps; i++) {
    const t = 0.36 + i / clumps * 0.62, p = pts[Math.round(t * (pts.length - 1))], a = i * 2.4 + R(r, -0.5, 0.5), d = R(r, 0.5, 1.25) * (1.25 - t * 0.7);
    const c = [p.x + Math.cos(a) * d, p.y + R(r, 0.1, 0.6), p.z + Math.sin(a) * d, R(r, 0.7, 1.05) * (1.3 - t * 0.5)];
    parts.push(barkPart(tube([p.clone(), V(c[0], c[1] - 0.15, c[2])], [0.045, 0.015], { radial: 4 }), ctx, white, { sway: 4 }));
    groups[Math.floor(r() * leafList.length)].push(c);
  }
  groups[0].push([top.x, top.y + 0.3, top.z, 0.7]);
  groups.forEach((cs, i) => { if (cs.length) parts.push(...canopy(ctx, K, cs, leafList[i], { size: o.size || 0.5, cells: [CELLS.round], coreK: 0.55, coreDetail: 0, dense: o.dense || 4.6, lightK: 0.5, midDrop: 0 })); });
  return finish(parts, K);
}
function birch(ctx) { return slimTree(ctx, R(ctx.r, 6.2, 7.4), 0.2, 8, [pickC(ctx.r, ctx.pal.leaf)]); }
// aspen (Whitewoods): slender chalk-white trunk, small round clumps of fluttering leaves (gold in Whitewoods)
function aspen(ctx) { return slimTree(ctx, R(ctx.r, 9, 11.5), 0.22, 14, ctx.pal.leaf); }
function deadtree(ctx) {
  const { r, pal } = ctx; const parts = [];
  const h = R(r, 4.2, 5.2);
  const t = trunk(ctx, h, 0.36, 0.1, [R(r, -0.5, 0.5), R(r, -0.5, 0.5)], pal.deadBark, { moss: 0.9, rootLen: 0.8 });
  parts.push(...t.parts);
  const grow = (from, dir, len, rad, depth) => {
    const b = branch(ctx, from, dir, len, rad, pal.deadBark, 0.2); parts.push(b.geo);
    if (depth > 0) for (let k = 0; k < 2; k++) {
      const d = dir.clone().normalize().add(V(R(r, -0.9, 0.9), R(r, 0.0, 0.7), R(r, -0.9, 0.9)));
      grow(b.end, d, len * 0.62, rad * 0.5, depth - 1);
    }
  };
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + r(); const y = h * R(r, 0.5, 0.95); grow(along(t.pts, y, h).clone(), V(Math.cos(a), R(r, 0.3, 0.9), Math.sin(a)), R(r, 1.2, 2.0), 0.11, i < 3 ? 2 : 1); }
  return finish(parts, null);
}

// ---- conifers ----------------------------------------------------------------------------------------------------------------
// one bough: a bent card running out from the trunk, lifting a little and then drooping to its tip
function bough(K, ctx, from, a, reach, o) {
  const { r } = ctx;
  const out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x);
  const roll = o.roll ?? R(r, -0.4, 0.4), hw = reach * (o.wide || 0.34);
  const U = side.clone().multiplyScalar(Math.cos(roll)).addScaledVector(UP, Math.sin(roll));
  const rows = [], seg = o.seg || 3;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, y = reach * (o.rise * t - o.droop * t * t);
    const p = from.clone().addScaledVector(out, reach * (0.04 + t * 0.96)).addScaledVector(UP, y);
    const slope = o.rise - 2 * o.droop * t;
    const n = V(out.x * (0.45 - slope * 0.5), 1, out.z * (0.45 - slope * 0.5)).normalize();
    const c = lerp3(o.dark, o.light, smooth(0.1, 1, t) * (o.tipK ?? 0.5), (0.7 + 0.42 * t) * o.shade * LEAF_GAIN);
    rows.push({ l: p.clone().addScaledVector(U, -hw), r: p.clone().addScaledVector(U, hw), t, n, c, sway: o.sway * (0.5 + 0.7 * t) });
  }
  addStrip(K, rows, o.cell || CELLS.pine, r() < 0.5);
}
// whorls of boughs up a trunk. y0..y1 = where the green starts and ends, reach(k) = bough length at height k (0..1)
const needleLight = (col, pal) => col.clone().multiplyScalar(1.55).lerp(pal.leafLight, 0.25);
function whorls(K, ctx, pts, h, o) {
  const { r, pal } = ctx; const light = needleLight(o.col, pal);
  let a0 = r() * TAU;
  for (let i = 0; i < o.tiers; i++) {
    const k = i / (o.tiers - 1), y = o.y0 + (o.y1 - o.y0) * Math.pow(k, o.pack || 0.9), at = along(pts, y, h);
    const nb = Math.max(3, Math.round((o.n0 + (o.n1 - o.n0) * k) * (ctx.lite ? 0.85 : 1)));
    const reach = o.reach(k);
    a0 += 2.39996;
    for (let b = 0; b < nb; b++) {
      if (o.gaps && r() < o.gaps) continue;
      const a = a0 + b / nb * TAU + R(r, -0.28, 0.28);
      bough(K, ctx, V(at.x, y + R(r, -0.12, 0.12), at.z), a, reach * R(r, 0.82, 1.12), {
        rise: (o.rise0 ?? 0.1) + ((o.rise1 ?? 0.45) - (o.rise0 ?? 0.1)) * k + R(r, -0.06, 0.06),
        droop: (o.droop0 ?? 0.45) + ((o.droop1 ?? 0.15) - (o.droop0 ?? 0.45)) * k, seg: o.seg || (reach > 1.25 && !ctx.lite ? 3 : 2), wide: (o.wide || 0.34) * (ctx.lite ? 1.15 : 1),
        dark: o.col, light, tipK: 0.35 + 0.25 * k, shade: (0.78 + 0.3 * k) * R(r, 0.92, 1.08), sway: smooth(1, h, y) * 0.9,
      });
    }
    if (o.inner && !ctx.lite) for (let b = 0; b < o.inner; b++) {      // a shorter, darker ring underneath fills the tree in
      const a = a0 + 0.6 + b / o.inner * TAU + R(r, -0.3, 0.3);
      bough(K, ctx, V(at.x, y - 0.25, at.z), a, reach * R(r, 0.55, 0.7), { rise: -0.6, droop: 0.0, seg: 1, wide: 0.55, dark: o.col, light: o.col, tipK: 0, shade: 0.62 + 0.2 * k, sway: smooth(1, h, y) * 0.6, roll: R(r, -0.2, 0.2) });
    }
  }
}
// the dark inside of a conifer and its leader at the very top
function coniferCore(ctx, K, pts, h, y0, y1, rad, col, o = {}) {
  const parts = [];
  const n = o.rings || 5, cp = []; for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n, a = along(pts, y, h); cp.push(V(a.x, y, a.z)); }
  const dark = col.clone().multiplyScalar(o.dark ?? 0.42), mid = col.clone().multiplyScalar(o.mid ?? 0.7);
  parts.push(part(tubeR(cp, (i, ang) => rad * (1 - i / n) * (0.82 + 0.18 * Math.cos(ang * 3 + i * 1.3)) + 0.03, { radial: o.radial || 7, capStart: true }), { color: (p, nn) => mix(dark, mid, clamp01(0.3 + nn.y)), sway: (p) => smooth(1, h, p.y) * 0.7, ao: false }));
  const top = pts[pts.length - 1], th = o.tipH || 1.1, tw = o.tipW || 0.3;
  for (let i = 0; i < (o.tipCards || 3); i++) {
    const a = i / (o.tipCards || 3) * Math.PI + 0.4, U = V(Math.cos(a) * tw, 0, Math.sin(a) * tw), nn = V(-Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4).normalize();
    addQuad(K, V(top.x, h + th * 0.22, top.z), U, V(0, th / 2, 0), nn, CELLS.pineTip, rgb(col, 0.95 * LEAF_GAIN), lerp3(col, needleLight(col, ctx.pal), 0.5, 1.15 * LEAF_GAIN), 0.8, 1);
  }
  return parts;
}
function pine(ctx) {
  const { r, pal } = ctx; const K = newCards();
  const h = R(r, 8.5, 10);
  const t = trunk(ctx, h, 0.3, 0.05, [0, 0], pal.pineBark, { moss: 0.5, radial: 8, lobes: 4, flare: 0.5, rootLen: 0.6, steps: 9, bend: 0.5 });
  const parts = [...t.parts];
  const col = pickC(r, pal.pine), wide = R(r, 1.95, 2.3);
  whorls(K, ctx, t.pts, h, { tiers: 13, y0: 2.0, y1: h - 0.3, n0: 8, n1: 4, col, inner: 4, wide: 0.44, rise0: -0.22, rise1: 0.6, droop0: 0.3, droop1: 0.15, reach: (k) => wide * Math.pow(1 - k, 0.85) * (0.8 + 0.2 * smooth(0, 0.15, k)) + 0.3 });
  parts.push(...coniferCore(ctx, K, t.pts, h, 1.3, h - 0.4, wide * 0.42, col));
  return finish(parts, K);
}
// tall old pine: a thick, deeply furrowed red-brown trunk bare for the first third, then drooping tiers of branches
function tallpine(ctx) {
  const { r, nz, pal } = ctx; const K = newCards();
  const h = R(r, 15, 19), base = pal.redBark || pal.pineBark;
  const t = trunk(ctx, h, 0.62, 0.08, [R(r, -0.35, 0.35), R(r, -0.35, 0.35)], base, { radial: 12, lobes: 6, flare: 0.45, flareH: 0.8, rootLen: 1.0, steps: 12, wob: 0.06,
    rad: (u) => 0.64 * Math.pow(1 - u, 1.0) + 0.035,
    colour: (g) => part(g, { color: (p, n) => {
      const furrow = nz.n3(p.x * 13, p.y * 0.7, p.z * 13), plate = nz.n3(p.x * 5, p.y * 2.2, p.z * 5);
      let c = vary(base, 1, plate * 0.06);
      if (furrow > 0.2) c = mix(c, pal.barkDark, (furrow - 0.2) * 1.6);
      else c = mix(c, C('#a06a48'), Math.max(0, -furrow - 0.35) * 0.7);
      if (p.y < 1.4 && n.y > -0.3) c = mix(c, pal.moss, (1 - p.y / 1.4) * 0.45 * smooth(-0.1, 0.5, nz.n3(p.x * 2, p.y * 2, p.z * 2) + 0.3));
      return c;
    }, sway: (p) => smooth(8, h, p.y) * 0.35 }) });
  const parts = [...t.parts];
  for (let i = 0; i < 5; i++) {      // dead stubs low on the trunk
    const y = R(r, 2.5, h * 0.42), a = r() * TAU, at = along(t.pts, y, h);
    parts.push(barkPart(tube([V(at.x, y, at.z), V(at.x + Math.cos(a) * 0.9, y + R(r, -0.25, 0.1), at.z + Math.sin(a) * 0.9)], [0.05, 0.015], { radial: 4 }), ctx, pal.barkDark));
  }
  const col = pickC(r, pal.pine), wide = R(r, 2.5, 3.0);
  whorls(K, ctx, t.pts, h, { tiers: 14, y0: h * 0.4, y1: h - 0.35, n0: 7, n1: 4, col, gaps: 0.1, inner: 3, wide: 0.42, droop0: 0.45, droop1: 0.15, rise0: -0.15, rise1: 0.6, pack: 1,
    reach: (k) => wide * Math.pow(1 - k, 0.8) * (0.7 + 0.3 * smooth(0, 0.2, k)) + 0.45 });
  parts.push(...coniferCore(ctx, K, t.pts, h, h * 0.42, h - 0.5, wide * 0.3, col, { tipH: 1.3, tipW: 0.34 }));
  return finish(parts, K);
}

// ---- willow ---------------------------------------------------------------------------------------------------------------
// a curtain of hanging strands: cards in a ring round `at`, bowing outward as they fall
export function curtain(K, ctx, at, rad, len, col, tip, o = {}) {
  const { r } = ctx;
  const n = o.n || Math.max(5, Math.round(rad * 6)), cell = o.cell || CELLS.willow;
  for (let i = 0; i < n; i++) {
    const a = (o.a0 || 0) + i / n * (o.span || TAU) + R(r, -0.25, 0.25), out = V(Math.cos(a), 0, Math.sin(a));
    const side = V(-out.z, 0, out.x).applyAxisAngle(UP, R(r, -0.5, 0.5));
    const L = len * R(r, 0.6, 1.08), hw = (o.w || Math.max(0.5, rad * TAU / n * 0.85)) * R(r, 0.85, 1.15), rr = rad * R(r, 0.75, 1.1);
    const rows = [], shade = R(r, 0.85, 1.1) * LEAF_GAIN;
    const nr = o.rows || 2;
    for (let j = 0; j <= nr; j++) {
      const t = j / nr, p = V(at.x + out.x * rr * (1 + t * 0.28), at.y + 0.1 - L * t, at.z + out.z * rr * (1 + t * 0.28));
      rows.push({ l: p.clone().addScaledVector(side, -hw), r: p.clone().addScaledVector(side, hw), t: 1 - t, n: V(out.x * 0.75, 0.6, out.z * 0.75).normalize(),
        c: lerp3(col, tip, 0.1 + t * 0.75, (0.85 + 0.25 * t) * shade), sway: (o.sway ?? 1) * (0.3 + t * 1.3) });
    }
    addStrip(K, rows, cell, r() < 0.5);
  }
}
// weeping willow: a gnarled, leaning trunk splitting into arching limbs, curtains of yellow-green strands
function willow(ctx) {
  const { r, nz, pal } = ctx; const K = newCards();
  const lean = V(R(r, -1.2, 1.2), 0, R(r, -1.2, 1.2)), split = R(r, 2.4, 3.2);
  const fork = V(lean.x * 0.6, split, lean.z * 0.6);
  const t = trunk(ctx, split, 0.6, 0.42, [fork.x, fork.z], pal.bark, { moss: 1.6, radial: 11, lobes: 6, flare: 0.6, flareH: 0.7, rootLen: 1.2, wob: 0.16, bend: 2 });
  const parts = [...t.parts];
  const col = pal.willow || pal.leaf[0], tip = pal.willowTip || pal.leafLight;
  const nl = 3 + Math.floor(r() * 2);
  for (let i = 0; i < nl; i++) {
    const a = i / nl * TAU + R(r, -0.4, 0.4), out = R(r, 2.2, 3.6), up = R(r, 2.6, 4.2);
    const end = V(fork.x + Math.cos(a) * out, fork.y + up, fork.z + Math.sin(a) * out);
    const lp = path(fork.clone().add(V(0, -0.2, 0)), end, V(Math.cos(a) * -0.4, 0.8, Math.sin(a) * -0.4), 5);
    parts.push(barkPart(tube(lp, taper(0.3, 0.09, lp.length), { radial: 7, noise: nz, wob: 0.1 }), ctx, pal.bark, { sway: 5 }));
    for (let k = 0; k < 3; k++) {      // arching tips: thin branches bending over and down
      const b = a + R(r, -0.8, 0.8), L = R(r, 1.6, 2.6);
      const e2 = end.clone().add(V(Math.cos(b) * L, R(r, 0.2, 0.7), Math.sin(b) * L));
      parts.push(barkPart(tube(path(end.clone(), e2, V(0, 0.6, 0), 3), [0.08, 0.05, 0.03, 0.015], { radial: 4 }), ctx, pal.bark, { sway: 5 }));
      curtain(K, ctx, e2, R(r, 0.75, 1.05), R(r, 3.2, 4.8), col, tip);
      parts.push(leafCore(ctx, e2.clone().add(V(0, 0.1, 0)), 0.8, col, { squash: 0.5, dark: 0.55 }));
      leafBall(K, ctx, e2.clone().add(V(0, 0.15, 0)), 1.0, { size: 0.55, base: col, light: tip, squash: 0.5, low: -0.2, dense: 5, mid: end, top: e2.y + 1 });
    }
    curtain(K, ctx, end, 1.35, R(r, 2.8, 3.8), col.clone().multiplyScalar(0.88), tip, { n: 9 });
    parts.push(leafCore(ctx, end.clone().add(V(0, 0.25, 0)), 1.3, col, { squash: 0.5, dark: 0.55 }));
    leafBall(K, ctx, end.clone().add(V(0, 0.3, 0)), 1.6, { size: 0.7, base: col, light: tip, squash: 0.5, low: -0.2, dense: 5, mid: fork, top: end.y + 1 });
  }
  return finish(parts, K);
}

// ---- rocks -----------------------------------------------------------------------------------------------------------------
function stoneColor(ctx, base, o = {}) {
  const { nz, pal } = ctx; const moss = o.moss ?? 1;
  return (p, n) => {
    let c = vary(base, 1, nz.n3(p.x * 2.5, p.y * 2.5, p.z * 2.5) * 0.07 + nz.n3(p.x * 9, p.y * 9, p.z * 9) * 0.025 + n.y * 0.07 - 0.02);
    if (moss && n.y > 0.35) c = mix(c, pal.moss, clamp01((n.y - 0.35) * 2.2) * moss * smooth(-0.35, 0.3, nz.n3(p.x * 1.4 + 4, p.y, p.z * 1.4) + (o.mossBias || 0)));
    return c;
  };
}
// a stone chiselled into flat faces: a ball sliced by a handful of random planes, sat firmly on the ground
function chisel(ctx, rad, o = {}) {
  const { r, nz } = ctx;
  let g = new THREE.IcosahedronGeometry(1, o.detail ?? (rad > 0.45 ? 2 : 1));
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const planes = [[V(R(r, -0.25, 0.25), 1, R(r, -0.25, 0.25)).normalize(), R(r, 0.5, 0.78)]];
  const cuts = o.cuts ?? 7;
  for (let i = 0; i < cuts; i++) { const a = i / cuts * TAU + R(r, -0.5, 0.5); planes.push([V(Math.cos(a), R(r, -0.25, 0.75), Math.sin(a)).normalize(), R(r, 0.58, 0.9)]); }
  const P = g.attributes.position, p = new THREE.Vector3(), off = r() * 50;
  const sx = o.sx || 1, sy = o.sy || 1, sz = o.sz || 1, floor = -(o.sit ?? 0.42);
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    for (const [n, d] of planes) { const s = p.dot(n) - d; if (s > 0) p.addScaledVector(n, -s); }
    p.multiplyScalar(1 + (o.amp ?? 0.05) * nz.n3(p.x * 2.2 + off, p.y * 2.2, p.z * 2.2 - off));
    if (p.y < floor) p.y = floor;
    P.setXYZ(i, p.x * rad * sx, (p.y - floor) * rad * sy, p.z * rad * sz);
  }
  return g;
}
function rock(ctx, rad, at, o = {}) {
  const { r } = ctx;
  const g = place(chisel(ctx, rad, o), { x: at[0], y: at[1] - 0.04, z: at[2], ry: r() * TAU, rz: o.tilt ? R(r, -o.tilt, o.tilt) : 0 });
  return part(g, { flat: true, color: stoneColor(ctx, o.base || ctx.pal.rock, o) });
}
function rockCluster(ctx, n, size, spread, o = {}) {
  const { r } = ctx; const parts = [];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = i === 0 ? 0 : R(r, 0.55, 1) * spread, rad = size * (i === 0 ? 1 : R(r, 0.35, 0.65));
    parts.push(rock(ctx, rad, [Math.cos(a) * d, 0, Math.sin(a) * d], Object.assign({ sy: R(r, 0.7, 1.0), sx: R(r, 0.9, 1.25), tilt: 0.12 }, o)));
  }
  return parts;
}
function outcrop(ctx) {
  const { r } = ctx; const K = newCards();
  const parts = rockCluster(ctx, 5, 1.1, 1.15);
  parts.push(rock(ctx, 0.8, [R(r, -0.3, 0.3), 0.75, R(r, -0.3, 0.3)], { sy: 0.9, tilt: 0.2 }));
  tuftRing(K, ctx, 9, 1.5, { h: 0.34, in: 0.6 });
  return finish(parts, K);
}
function boulder(ctx) { const K = newCards(); const parts = rockCluster(ctx, 3, 0.9, 0.85, { sy: 1.05 }); tuftRing(K, ctx, 6, 0.95, { h: 0.3 }); return finish(parts, K); }
function rocks(ctx) { const K = newCards(); const parts = rockCluster(ctx, 4, 0.34, 0.5, { cuts: 6 }); tuftRing(K, ctx, 4, 0.45, { h: 0.22 }); return finish(parts, K); }
function pebbles(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  for (let i = 0; i < 6; i++) {
    const a = r() * TAU, d = R(r, 0, 0.22), rad = R(r, 0.035, 0.075);
    parts.push(part(place(blob(rad, { detail: 0, amp: 0.12, noise: nz, off: i * 4 + ctx.v, sy: 0.6, sx: R(r, 0.9, 1.4) }), { x: Math.cos(a) * d, y: rad * 0.3, z: Math.sin(a) * d, ry: r() * TAU }), { color: stoneColor(ctx, i % 2 ? pal.rock : pal.rockDark, { moss: 0 }), ao: false }));
  }
  return finish(parts, null);
}
function cairn(ctx) {
  const { r, pal } = ctx; const parts = [], K = newCards(); let y = 0;
  const n = 6 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const s = 0.44 * (1 - i / n * 0.62), th = R(r, 0.34, 0.46);
    parts.push(rock(ctx, s, [R(r, -0.04, 0.04), y, R(r, -0.04, 0.04)], { detail: 1, cuts: 6, sy: th, sit: 0.5, base: pal.stone || pal.rock, moss: 0.5, tilt: 0.06 }));
    y += s * th * 0.98;
  }
  tuftRing(K, ctx, 5, 0.5, { h: 0.22 });
  return finish(parts, K);
}
// big rounded boulder wearing a thick cap of moss
function mossboulder(ctx) {
  const { r, pal } = ctx; const parts = [], K = newCards();
  const n = 1 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const rad = i === 0 ? R(r, 1.0, 1.3) : R(r, 0.5, 0.7), a = r() * TAU, d = i === 0 ? 0 : rad + 0.75;
    parts.push(rock(ctx, rad, [Math.cos(a) * d, 0, Math.sin(a) * d], { cuts: 9, sy: R(r, 0.8, 0.95), sx: R(r, 1.0, 1.2), moss: 1.25, mossBias: 0.45, amp: 0.07 }));
    if (i === 0) for (let k = 0; k < 3; k++) {      // ferns in the cracks
      const b = r() * TAU;
      frond(K, ctx, V(Math.cos(b) * rad * 0.8, rad * R(r, 0.25, 0.6), Math.sin(b) * rad * 0.8), b, R(r, 0.45, 0.6), 0.25, ctx.pal.leaf[0]);
    }
  }
  tuftRing(K, ctx, 8, 1.25, { h: 0.34 });
  return finish(parts, K);
}

// ---- features ------------------------------------------------------------------------------------------------------------
function ivy(K, ctx, at, n, len, spread, o = {}) {
  const { pal } = ctx;
  curtain(K, ctx, at, spread, len, pal.moss.clone().multiplyScalar(0.9), pal.leafLight, Object.assign({ n, cell: CELLS.ivy, w: 0.34, sway: 0.5 }, o));
}
function shrine(ctx) {
  const { r, nz, pal } = ctx; const parts = [], K = newCards();
  const sc = stoneColor(ctx, pal.stone, { moss: 0.9 });
  const slab = (r0, r1, y0, hh, seg, amp) => { const g = new THREE.CylinderGeometry(r0, r1, hh, seg, 1); place(g, { y: y0 + hh / 2, ry: r() }); parts.push(part(rough(g, amp, nz, 2.6), { flat: true, color: sc })); };
  slab(1.72, 1.82, -0.12, 0.2, 14, 0.035); slab(1.45, 1.5, 0.08, 0.15, 12, 0.03);
  // a column of drums on a square foot; whole ones carry a capital, broken ones end in a tilted drum
  const column = (x, z, drums, whole) => {
    const foot = new THREE.BoxGeometry(0.56, 0.16, 0.56); place(foot, { x, y: 0.3, z, ry: R(r, -0.1, 0.1) }); parts.push(part(rough(foot, 0.015, nz, 4), { flat: true, color: sc }));
    let y = 0.38;
    for (let i = 0; i < drums; i++) {
      const hh = R(r, 0.5, 0.62), last = i === drums - 1 && !whole;
      const g = new THREE.CylinderGeometry(0.205 - i * 0.004, 0.215 - i * 0.004, hh, 10, 1);
      place(g, { x: x + R(r, -0.015, 0.015), y: y + hh / 2, z: z + R(r, -0.015, 0.015), ry: r() * TAU, rz: last ? R(r, 0.05, 0.12) : 0 });
      parts.push(part(rough(g, last ? 0.03 : 0.012, nz, 5), { color: sc }));
      y += hh;
    }
    if (whole) { const cap = new THREE.BoxGeometry(0.58, 0.16, 0.58); place(cap, { x, y: y + 0.08, z }); parts.push(part(rough(cap, 0.015, nz, 4), { flat: true, color: sc })); y += 0.16; }
    return y;
  };
  const topY = Math.max(column(-0.85, -0.55, 4, true), column(0.85, -0.55, 4, true));
  column(-1.0, 0.75, 2, false); column(1.05, 0.7, 1, false);
  const lin = new THREE.BoxGeometry(2.45, 0.36, 0.6, 4, 1, 1); place(lin, { y: topY + 0.17, z: -0.55, rz: 0.02 });
  parts.push(part(rough(lin, 0.03, nz, 2), { flat: true, color: sc }));
  const cor = new THREE.BoxGeometry(2.62, 0.1, 0.72, 4, 1, 1); place(cor, { y: topY + 0.4, z: -0.55, rz: 0.02 });
  parts.push(part(rough(cor, 0.02, nz, 2), { flat: true, color: sc }));
  // a fallen drum beside it
  const fall = new THREE.CylinderGeometry(0.2, 0.21, 0.95, 10, 1); place(fall, { x: 1.4, y: 0.24, z: 1.3, rz: Math.PI / 2, ry: 0.6 });
  parts.push(part(rough(fall, 0.02, nz, 5), { color: sc }));
  // altar: a block under a wider slab, candles on top
  const alt = new THREE.BoxGeometry(0.72, 0.5, 0.44); place(alt, { y: 0.48, z: -0.45 }); parts.push(part(rough(alt, 0.02, nz, 3), { flat: true, color: sc }));
  const top = new THREE.BoxGeometry(0.9, 0.09, 0.56); place(top, { y: 0.775, z: -0.45 }); parts.push(part(rough(top, 0.012, nz, 3), { flat: true, color: sc }));
  for (let i = 0; i < 4; i++) {
    const x = -0.28 + i * 0.19, z = -0.45 + R(r, -0.1, 0.1), hh = R(r, 0.1, 0.22);
    const cd = new THREE.CylinderGeometry(0.032, 0.038, hh, 7); place(cd, { x, y: 0.82 + hh / 2, z });
    parts.push(part(cd, { color: C('#efe4c8'), ao: false }));
    const fl = new THREE.SphereGeometry(0.026, 6, 5); place(fl, { x, y: 0.82 + hh + 0.045, z, sy: 1.9 });
    parts.push(part(fl, { color: pal.candle, glow: 1, ao: false }));
  }
  ivy(K, ctx, V(-0.5, topY + 0.42, -0.5), 5, 1.3, 0.42, { a0: 0.2, span: 2.6 });
  ivy(K, ctx, V(0.85, topY + 0.1, -0.55), 5, 1.5, 0.26);
  tuftRing(K, ctx, 12, 1.85, { h: 0.32 });
  return finish(parts, K);
}
function standing(ctx) {
  const { r, nz, pal } = ctx; const parts = [], K = newCards();
  // a tall slab, narrower toward a slanted, chipped top
  let g = new THREE.BoxGeometry(0.95, 3.4, 0.5, 3, 7, 2);
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const P = g.attributes.position, cut = [[V(0.5, 1, 0.1).normalize(), 1.42], [V(-0.9, 0.5, 0.2).normalize(), 0.75], [V(0.3, 0.2, 1).normalize(), 0.3], [V(0.9, 0.15, -0.4).normalize(), 0.52]];
  const p = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    const k = 1 - (p.y + 1.7) / 3.4 * 0.3; p.x *= k; p.z *= k;
    for (const [n, d] of cut) { const s = p.dot(n) - d; if (s > 0) p.addScaledVector(n, -s); }
    p.x += nz.n3(p.x * 1.4, p.y * 1.4, p.z * 3) * 0.07; p.z += nz.n3(p.x * 1.6 + 5, p.y * 1.2, p.z) * 0.05;
    P.setXYZ(i, p.x, p.y, p.z);
  }
  place(g, { y: 1.6, rz: 0.05, rx: -0.04 });
  parts.push(part(g, { flat: true, color: stoneColor(ctx, pal.rockDark, { moss: 0.8 }) }));
  // carved runes that glow at night: each one an upright stroke with one or two slanted strokes
  const stroke = (x, y, len, rz) => { const b = new THREE.BoxGeometry(0.035, len, 0.02); place(b, { x, y, z: 0.262 - (y - 0.2) * 0.045, rz, rx: -0.04 }); parts.push(part(b, { color: pal.glow, glow: 1, ao: false })); };
  for (let i = 0; i < 4; i++) {
    const y = 1.0 + i * 0.5, x = R(r, -0.06, 0.06) + 0.04, kind = Math.floor(r() * 3);
    stroke(x, y, 0.3, 0);
    if (kind === 0) { stroke(x + 0.06, y + 0.07, 0.17, -0.8); stroke(x + 0.06, y - 0.05, 0.17, 0.8); }
    else if (kind === 1) { stroke(x + 0.065, y + 0.06, 0.2, -0.75); stroke(x - 0.065, y - 0.06, 0.2, -0.75); }
    else { stroke(x - 0.06, y + 0.08, 0.16, 0.8); stroke(x + 0.06, y + 0.08, 0.16, -0.8); }
  }
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r(), d = R(r, 0.7, 0.9); parts.push(rock(ctx, R(r, 0.14, 0.24), [Math.cos(a) * d, 0, Math.sin(a) * d], { detail: 1, cuts: 5, sy: 0.8 })); }
  tuftRing(K, ctx, 8, 0.85, { h: 0.3 });
  return finish(parts, K);
}

// ---- logs, stumps, roots ---------------------------------------------------------------------------------------------
const WOOD = C('#b8956a'), WOOD_DARK = C('#8f6e48');
// the cut end of a log: pale wood with growth rings
function cutFace(ctx, rad, at, ry, rx = 0) {
  const g = new THREE.RingGeometry(0.001, rad, 12, 4); place(g, { x: at.x, y: at.y, z: at.z, ry, rx });
  const c0 = V(at.x, at.y, at.z);
  return part(g, { color: (p) => { const d = p.distanceTo(c0) / rad; return mix(WOOD, WOOD_DARK, (Math.round(d * 4) % 2 ? 0.55 : 0) + d * 0.25); }, ao: false });
}
// shelf mushrooms growing out of dead wood
function brackets(ctx, parts, at, out, n) {
  const { r } = ctx;
  for (let i = 0; i < n; i++) {
    const s = R(r, 0.07, 0.13), g = new THREE.SphereGeometry(s, 8, 3, 0, Math.PI, 0, Math.PI / 2);
    place(g, { sy: 0.45 }); place(g, { x: at.x + out.x * 0.01, y: at.y + i * 0.1, z: at.z + out.z * 0.01, ry: Math.atan2(-out.z, out.x) - Math.PI / 2 + R(r, -0.3, 0.3) });
    parts.push(part(g, { color: (p, n) => mix(C('#c9a36a'), C('#f1e6cc'), clamp01(1 - n.y * 1.2)), ao: false }));
  }
}
function logGeo(ctx, len, rad, hollow) {
  const { r, nz, pal } = ctx; const parts = [];
  const pts = path(V(-len / 2, rad * 0.86, 0), V(len / 2, rad * 0.8, 0), V(0, R(r, -0.05, 0.08), R(r, -0.2, 0.2)), 7);
  const mossTop = (p, n) => {
    let c = vary(pal.bark, 1, nz.n3(p.x * 2.5, p.y * 12, p.z * 12) * 0.09 - 0.02);
    if (n.y > 0.3) c = mix(c, pal.moss, clamp01((n.y - 0.3) * 1.5) * smooth(-0.4, 0.3, nz.n3(p.x * 1.5, 1, p.z * 1.5)));
    return c;
  };
  const ridge = (i, ang, p) => rad * (1 - i * 0.025) * (1 + 0.05 * Math.cos(ang * 5 + p.x * 1.5) + 0.05 * nz.n3(p.x * 2, Math.cos(ang) * 2, Math.sin(ang) * 2));
  parts.push(part(tubeR(pts, ridge, { radial: 11, capEnd: false }), { color: mossTop }));
  const e0 = pts[0], e1 = pts[pts.length - 1];
  if (hollow) {
    const inner = tube(pts, pts.map(() => rad * 0.74), { radial: 11, capEnd: false });
    const idx = inner.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
    inner.computeVertexNormals();
    parts.push(part(inner, { color: (p) => mix(C('#4a382a'), C('#1c140e'), smooth(len * 0.5, len * 0.2, Math.abs(p.x))), ao: false }));
    for (const [e, ry] of [[e0, -Math.PI / 2], [e1, Math.PI / 2]]) {
      const ring = new THREE.RingGeometry(rad * 0.74, rad * 1.02, 11); place(ring, { x: e.x, y: e.y, z: e.z, ry });
      parts.push(part(ring, { color: C('#a5855c'), ao: false }));
    }
  } else {
    parts.push(cutFace(ctx, rad * 0.99, V(e0.x - 0.004, e0.y, e0.z), -Math.PI / 2), cutFace(ctx, rad * 0.86, V(e1.x + 0.004, e1.y, e1.z), Math.PI / 2));
  }
  // a broken branch stub and a couple of shelf mushrooms
  const a = r() * TAU, sx = R(r, -len / 3, len / 3);
  parts.push(barkPart(tube([V(sx, rad * 1.4, 0), V(sx + 0.2, rad * 1.5 + Math.abs(Math.sin(a)) * 0.45, Math.cos(a) * 0.35)], [rad * 0.3, rad * 0.2], { radial: 6 }), ctx, pal.bark));
  brackets(ctx, parts, V(R(r, -len / 4, len / 4), rad * 0.9, rad * 0.98), V(0, 0, 1), 2);
  return parts;
}
function log(ctx) { const K = newCards(); const parts = logGeo(ctx, R(ctx.r, 2.2, 2.6), R(ctx.r, 0.24, 0.3), false); tuftRing(K, ctx, 6, 0.75, { h: 0.28, in: 0.5 }); return finish(parts, K); }
function hollowlog(ctx) { const K = newCards(); const parts = logGeo(ctx, 2.6, 0.42, true); tuftRing(K, ctx, 7, 0.9, { h: 0.32, in: 0.6 }); return finish(parts, K); }
function fallentree(ctx) {
  const { r, nz, pal } = ctx; const K = newCards();
  const parts = logGeo(ctx, 4.2, 0.36, false).map((g) => place(g, { x: 0.3 }));
  // upturned root plate at one end: a slab of soil with the roots clawing out of it
  const plate = blob(1.05, { detail: 2, amp: 0.22, noise: nz, off: 9 + ctx.v, sx: 0.3, sy: 1, sz: 1 });
  place(plate, { x: -1.85, y: 0.85, rz: 0.1 });
  parts.push(part(plate, { color: (p) => vary(mix(pal.dirt, pal.barkDark, 0.45), 1, nz.n3(p.x * 4, p.y * 4, p.z * 4) * 0.1) }));
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + R(r, -0.2, 0.2), o = V(-2.05, 0.85 + Math.sin(a) * 0.7, Math.cos(a) * 0.7), L = R(r, 0.5, 0.95);
    const e = o.clone().add(V(-L * 0.75, Math.sin(a) * L * 0.7, Math.cos(a) * L * 0.7));
    parts.push(barkPart(tube(path(o, e, V(-0.15, 0, 0), 3), [0.085, 0.06, 0.035, 0.012], { radial: 5 }), ctx, pal.barkDark));
  }
  tuftRing(K, ctx, 8, 1.2, { h: 0.32, in: 0.4 });
  frond(K, ctx, V(-1.3, 0.02, 0.5), 1.2, 0.6, 0.3, pal.leaf[0]); frond(K, ctx, V(-1.4, 0.02, -0.5), -1.6, 0.55, 0.3, pal.leaf[0]);
  return finish(parts, K);
}
function stump(ctx) {
  const { r, nz, pal } = ctx; const K = newCards();
  const hh = R(r, 0.45, 0.65), rad = R(r, 0.34, 0.42);
  const t = trunk(ctx, hh, rad, rad * 0.9, [0, 0], pal.bark, { moss: 0.5, lobes: 5, flare: 0.5, flareH: 0.3, rootLen: 0.6, steps: 4, radial: 11, bend: 0 });
  const parts = [...t.parts];
  parts.push(cutFace(ctx, rad * 0.92, V(0, hh + 0.012, 0), 0, -Math.PI / 2));
  // a splinter left standing where the tree tore
  const a = r() * TAU; parts.push(part(place(new THREE.ConeGeometry(0.06, R(r, 0.16, 0.3), 4), { x: Math.cos(a) * rad * 0.7, y: hh + 0.1, z: Math.sin(a) * rad * 0.7, rz: 0.15 }), { flat: true, color: WOOD_DARK, ao: false }));
  if (ctx.v % 2) brackets(ctx, parts, V(rad * 0.97, hh * 0.35, 0), V(1, 0, 0), 2);
  tuftRing(K, ctx, 6, rad + 0.3, { h: 0.26 });
  return finish(parts, K);
}
function roots(ctx) {
  const { r, pal } = ctx; const parts = [];
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU, L = R(r, 0.9, 1.6), x0 = R(r, -0.3, 0.3), z0 = R(r, -0.3, 0.3), top = R(r, 0.25, 0.45);
    const p0 = V(x0 - Math.cos(a) * L / 2, -0.15, z0 - Math.sin(a) * L / 2), p1 = V(x0 + Math.cos(a) * L / 2, -0.15, z0 + Math.sin(a) * L / 2);
    const k = R(r, 0.8, 1.2);
    parts.push(barkPart(tube(path(p0, p1, V(R(r, -0.1, 0.1), top + 0.15, R(r, -0.1, 0.1)), 6), [0.08, 0.13, 0.16, 0.17, 0.15, 0.12, 0.08].map((x) => x * k), { radial: 7, capEnd: false }), ctx, pal.barkDark, { moss: 0.5 }));
  }
  return finish(parts, null);
}
function twigs(ctx) {
  const { r, pal } = ctx; const parts = [];
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU, L = R(r, 0.25, 0.55), x = R(r, -0.2, 0.2), z = R(r, -0.2, 0.2);
    const e = V(x + Math.cos(a) * L, 0.022, z + Math.sin(a) * L);
    parts.push(part(tube([V(x, 0.016, z), e], [0.013, 0.007], { radial: 4 }), { color: pal.deadBark, ao: false }));
    if (i < 2) parts.push(part(tube([V(x, 0.016, z).lerp(e, 0.55), V(x + Math.cos(a + 0.8) * L * 0.7, 0.02, z + Math.sin(a + 0.8) * L * 0.7)], [0.009, 0.005], { radial: 3 }), { color: pal.deadBark, ao: false }));
  }
  return finish(parts, null);
}

// ---- plants -----------------------------------------------------------------------------------------------------------
export function bushParts(ctx, K, base, n, o = {}) {
  const { r, pal } = ctx; const cs = [];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = i === 0 ? 0 : R(r, 0.28, 0.52), rad = i === 0 ? 0.6 : R(r, 0.36, 0.5);
    cs.push([Math.cos(a) * d, rad * 0.78, Math.sin(a) * d, rad]);
  }
  const parts = canopy(ctx, K, cs, base, Object.assign({ size: 0.3, dense: 7, coreK: 0.8, midDrop: 0.3, squash: 0.9, low: -0.35 }, o));
  for (const g of parts) { const P = g.attributes.position, S = g.attributes.aSway; for (let i = 0; i < P.count; i++) S.setX(i, smooth(0.3, 1.3, P.getY(i)) * 0.5); }
  for (let i = 0; i < K.sway.length; i++) K.sway[i] = smooth(0.3, 1.3, K.pos[i * 3 + 1]) * 0.6;
  return { parts, cs };
}
function bush(ctx) { const K = newCards(); const b = bushParts(ctx, K, pickC(ctx.r, ctx.pal.leaf), 4 + Math.floor(ctx.r() * 2)); return finish(b.parts, K); }
function berrybush(ctx) {
  const { r, pal } = ctx; const K = newCards();
  const b = bushParts(ctx, K, pal.leaf[pal.leaf.length - 1], 4);
  for (let i = 0; i < 26; i++) {
    const c = b.cs[Math.floor(r() * b.cs.length)], a = r() * TAU, e = R(r, 0.1, 1.3), rad = c[3] * 1.12;
    const g = new THREE.IcosahedronGeometry(0.05, 0); g.deleteAttribute('uv'); g.computeVertexNormals();
    b.parts.push(part(place(g, { x: c[0] + Math.cos(a) * Math.cos(e) * rad, y: c[1] + Math.sin(e) * rad * 0.9, z: c[2] + Math.sin(a) * Math.cos(e) * rad }), { color: (p, n) => vary(pal.berry, 1, n.y * 0.12), ao: false }));
  }
  return finish(b.parts, K);
}
// one fern frond: an arching bent card
function frond(K, ctx, from, a, L, up, base) {
  const { r, pal } = ctx;
  const dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-dir.z, 0, dir.x), rows = [], hw = L * 0.21, n = 4;
  const shade = R(r, 0.9, 1.1) * LEAF_GAIN, twist = R(r, -0.25, 0.25);
  for (let k = 0; k <= n; k++) {
    const t = k / n, p = V(from.x + dir.x * L * t, from.y + Math.sin(t * Math.PI * 0.8) * up * 2.2 * L, from.z + dir.z * L * t);
    const U = side.clone().multiplyScalar(Math.cos(twist)).addScaledVector(UP, Math.sin(twist)).multiplyScalar(hw);
    const slope = Math.cos(t * Math.PI * 0.8) * up * 2.2 * Math.PI * 0.8;
    rows.push({ l: p.clone().sub(U), r: p.clone().add(U), t, n: V(-dir.x * slope * 0.6, 1, -dir.z * slope * 0.6).normalize(), c: lerp3(base, pal.leafLight, 0.15 + t * 0.4, (0.78 + 0.3 * t) * shade), sway: clamp01(p.y * 1.4) * 0.6 });
  }
  addStrip(K, rows, CELLS.fern, r() < 0.5);
}
function fern(ctx) {
  const { r, pal } = ctx; const K = newCards();
  const base = mix(pal.leaf[0], pal.grass[0], 0.4).clone();
  const n = 9 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) frond(K, ctx, V(0, 0, 0), i / n * TAU + R(r, -0.25, 0.25), R(r, 0.6, 0.92), R(r, 0.22, 0.4) * (i % 2 ? 1 : 1.25), base);
  for (let i = 0; i < 3; i++) frond(K, ctx, V(0, 0, 0), r() * TAU, R(r, 0.35, 0.5), 0.55, base);      // young upright fronds in the middle
  const heart = part(place(blob(0.07, { detail: 0, amp: 0.2, noise: ctx.nz, off: ctx.v }), { y: 0.03 }), { color: pal.barkDark, ao: false });
  return finish([heart], K);
}
// a clump of grass cards leaning out from the middle
export function grassClump(K, ctx, n, h, o = {}) {
  const { r, pal } = ctx;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R(r, -0.4, 0.4), out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x).applyAxisAngle(UP, R(r, -0.6, 0.6));
    const hh = h * R(r, 0.7, 1.1), w = (o.w || h * 0.8) * R(r, 0.8, 1.15), off = (o.spread ?? 0.12) * R(r, 0.2, 1), lean = R(r, 0.12, 0.42);
    const g = o.white ? null : pickC(r, pal.grass), dry = r() * (o.dry ?? 0.5);
    const c0 = o.white ? [0.8, 0.8, 0.8] : lerp3(g, pal.grassDry, dry, 0.78 * LEAF_GAIN);
    const c1 = o.white ? [1.22, 1.22, 1.22] : lerp3(g, pal.leafLight, 0.2 + dry * 0.4, 1.12 * LEAF_GAIN);
    const cm = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2, (c0[2] + c1[2]) / 2];
    const U = side.multiplyScalar(w / 2), nn = V(out.x * 0.4, 1, out.z * 0.4).normalize();
    const b = V(out.x * off, 0, out.z * off), m = b.clone().addScaledVector(UP, hh * 0.55).addScaledVector(out, hh * lean * 0.3), tp = b.clone().addScaledVector(UP, hh).addScaledVector(out, hh * lean);
    const rows = [{ l: b.clone().sub(U), r: b.clone().add(U), t: 0.03, n: nn, c: c0, sway: 0 }];
    if (o.bend) rows.push({ l: m.clone().sub(U), r: m.clone().add(U), t: 0.55, n: nn, c: cm, sway: 0.45 });
    rows.push({ l: tp.clone().sub(U), r: tp.clone().add(U), t: 1, n: nn, c: c1, sway: 1 });
    addStrip(K, rows, o.cells ? o.cells[i % o.cells.length] : CELLS.grass, r() < 0.5);
  }
}
function tallgrass(ctx) { const K = newCards(); grassClump(K, ctx, 7, 0.78, { bend: true, cells: [CELLS.tall, CELLS.grass, CELLS.tall], spread: 0.2, w: 0.6 }); return finish([], K); }
function clover(ctx) {
  const { r, pal } = ctx; const K = newCards();
  for (let i = 0; i < 3; i++) {
    const a = r() * TAU, d = i ? R(r, 0.08, 0.16) : 0, s = R(r, 0.13, 0.17);
    const m = V(R(r, -0.25, 0.25), 1, R(r, -0.25, 0.25)).normalize(), [U, W] = planeAxes(m, r() * TAU);
    const c = lerp3(pal.grass[i % pal.grass.length], pal.leafLight, 0.3, R(r, 1.0, 1.15) * LEAF_GAIN);
    addQuad(K, V(Math.cos(a) * d, 0.05 + i * 0.022, Math.sin(a) * d), U.multiplyScalar(s), W.multiplyScalar(s), UP, CELLS.clover, c, c, 0.2, 0.2);
  }
  return finish([], K);
}
// a flower head: a small card facing up and a little outward on a thin stalk
export function bloom(K, parts, ctx, x, z, h, s, col, cell = CELLS.flower) {
  const { r, pal } = ctx;
  parts.push(part(tube([V(x, 0, z), V(x + R(r, -0.02, 0.02), h, z + R(r, -0.02, 0.02))], [0.007, 0.005], { radial: 3, capEnd: false }), { color: pal.grass[0], sway: 0.5, ao: false }));
  const m = V(R(r, -0.6, 0.6), 1, R(r, -0.6, 0.6)).normalize(), [U, W] = planeAxes(m, r() * TAU);
  addQuad(K, V(x, h + 0.004, z), U.multiplyScalar(s), W.multiplyScalar(s), V(m.x * 0.5, 1, m.z * 0.5).normalize(), cell, col, col, 0.6, 0.6);
}
function flowers(ctx) {
  const { r, pal } = ctx; const K = newCards(), parts = [];
  grassClump(K, ctx, 4, 0.3, { spread: 0.25, dry: 0.2 });
  const fc = pickC(r, pal.flower);
  for (let i = 0; i < 11; i++) {
    const a = r() * TAU, d = R(r, 0.03, 0.4), k = R(r, 1.15, 1.45);
    bloom(K, parts, ctx, Math.cos(a) * d, Math.sin(a) * d, R(r, 0.16, 0.36), R(r, 0.045, 0.065), [fc.r * k, fc.g * k, fc.b * k]);
  }
  return finish(parts, K);
}
// lupins / purple flower spikes in a clump
function lupine(ctx) {
  const { r, pal } = ctx; const K = newCards(), parts = [];
  grassClump(K, ctx, 4, 0.34, { spread: 0.22, dry: 0.2 });
  const cols = pal.lupine || [C('#8a5cc4'), C('#a77bd8')], pale = C('#efe4ff');
  for (let i = 0; i < 7; i++) {
    const a = r() * TAU, d = R(r, 0, 0.3), x = Math.cos(a) * d, z = Math.sin(a) * d, h = R(r, 0.3, 0.5), sh = R(r, 0.24, 0.34), fc = pickC(r, cols);
    parts.push(part(tube([V(x, 0, z), V(x, h + sh * 0.5, z)], [0.011, 0.006], { radial: 3, capEnd: false }), { color: pal.grass[0], sway: 0.5, ao: false }));
    for (let k = 0; k < 2; k++) {
      const b = r() * Math.PI + k * Math.PI / 2, U = V(Math.cos(b) * sh * 0.2, 0, Math.sin(b) * sh * 0.2);
      addQuad(K, V(x, h + sh * 0.5, z), U, V(0, sh / 2, 0), V(-Math.sin(b) * 0.5, 0.8, Math.cos(b) * 0.5).normalize(), CELLS.spike, rgb(fc, 1.25), lerp3(fc, pale, 0.5, 1.35), 0.6, 0.8);
    }
  }
  return finish(parts, K);
}
// a mushroom: a stalk that thickens at the foot under a domed cap with a pale underside
function mushroom(ctx, x, z, h, rad, capCol, glow) {
  const { r } = ctx; const parts = [];
  const lean = R(r, -0.1, 0.1), tx = x + lean * h, stem = glow ? capCol.clone().lerp(C('#ffffff'), 0.5) : ctx.pal.mushStem;
  parts.push(part(tube([V(x, 0, z), V(tx, h, z)], [rad * 0.36, rad * 0.22], { radial: 5, capEnd: false }), { color: stem, glow: glow ? 0.5 : 0, ao: false }));
  const prof = [[0.0, 0.62], [0.5, 0.53], [0.88, 0.28], [1.0, 0.02], [0.2, 0.06]].map(([px, py]) => new THREE.Vector2(Math.max(0.001, px * rad), py * rad));
  const cap = new THREE.LatheGeometry(prof, rad > 0.06 ? 8 : 6); place(cap, { x: tx, y: h - rad * 0.08, z, rz: lean * 1.5 });
  const pale = glow ? capCol.clone().lerp(C('#ffffff'), 0.4) : C('#eadfc8'), spot = C('#f3eee2');
  parts.push(part(cap, { color: (p, n) => (n.y < -0.2 ? pale : capCol), glow: glow ? 1 : 0, ao: false }));
  if (!glow && rad > 0.06) for (let i = 0; i < 3; i++) {      // pale spots sitting on the cap
    const a = r() * TAU, d = R(r, 0.2, 0.75), g = new THREE.CircleGeometry(rad * R(r, 0.09, 0.15), 5);
    const yy = (0.62 - d * d * 0.42) * rad;
    place(g, { rx: -Math.PI / 2 + d * 0.9 }); place(g, { ry: -a + Math.PI / 2 }); place(g, { x: tx + Math.cos(a) * d * rad, y: h - rad * 0.08 + yy + 0.004, z: z + Math.sin(a) * d * rad });
    parts.push(part(g, { color: spot, ao: false }));
  }
  return parts;
}
function mushrooms(ctx) {
  const { r, pal } = ctx; const parts = [], K = newCards();
  const cap = ctx.v % 2 ? C('#8a5a36') : pal.mushCap;
  for (let i = 0; i < 6; i++) { const a = r() * TAU, d = R(r, 0, 0.22); parts.push(...mushroom(ctx, Math.cos(a) * d, Math.sin(a) * d, R(r, 0.08, 0.3), R(r, 0.05, 0.11), cap, false)); }
  grassClump(K, ctx, 3, 0.2, { spread: 0.25, dry: 0.2 });
  return finish(parts, K);
}
function glowshrooms(ctx) {
  const { r, pal } = ctx; const parts = [];
  for (let i = 0; i < 7; i++) { const a = r() * TAU, d = R(r, 0, 0.24); parts.push(...mushroom(ctx, Math.cos(a) * d, Math.sin(a) * d, R(r, 0.12, 0.3), R(r, 0.04, 0.075), pal.glow, true)); }
  return finish(parts, null);
}
function tinyshroom(ctx) {
  const { r, pal } = ctx; const parts = [];
  for (let i = 0; i < 3; i++) parts.push(...mushroom(ctx, R(r, -0.08, 0.08), R(r, -0.08, 0.08), R(r, 0.05, 0.14), R(r, 0.03, 0.05), pal.mushCap, false));
  return finish(parts, null);
}
function leafpile(ctx) {
  const { r, pal } = ctx; const K = newCards();
  for (let i = 0; i < 3; i++) {
    const a = r() * TAU, d = i ? R(r, 0.1, 0.22) : 0, s = R(r, 0.3, 0.42);
    const m = V(R(r, -0.12, 0.12), 1, R(r, -0.12, 0.12)).normalize(), [U, W] = planeAxes(m, r() * TAU);
    const c = lerp3(pal.litter, pickC(r, pal.leaf), i * 0.15, R(r, 1.2, 1.45));
    addQuad(K, V(Math.cos(a) * d, 0.02 + i * 0.015, Math.sin(a) * d), U.multiplyScalar(s), W.multiplyScalar(s), UP, CELLS.litter, c, c);
  }
  return finish([], K);
}
// a low shrub turning red and orange (Whitewoods understory): thin stems, sprays of leaves
function redshrub(ctx) {
  const { r, pal } = ctx; const cols = pal.shrub || [C('#b4442a'), C('#c9622c')], parts = [], K = newCards();
  const light = C('#f0b24a');
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + R(r, -0.3, 0.3), d = R(r, 0.25, 0.6), hh = R(r, 0.45, 0.85);
    const e = V(Math.cos(a) * d, hh, Math.sin(a) * d);
    parts.push(barkPart(tube([V(0, 0, 0), V(e.x * 0.5, hh * 0.6, e.z * 0.5), e], [0.022, 0.014, 0.006], { radial: 3 }), ctx, pal.barkDark));
    const col = pickC(r, cols);
    for (let k = 0; k < 2; k++) {
      const b = a + R(r, -0.9, 0.9) + k * 1.6, s = R(r, 0.2, 0.28);
      const W = V(Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45).normalize().multiplyScalar(s), U = V(-Math.sin(b), 0, Math.cos(b)).multiplyScalar(s);
      const sh = R(r, 0.9, 1.15) * LEAF_GAIN;
      addQuad(K, e.clone().addScaledVector(W, 0.25).add(V(0, -0.05, 0)), U, W, V(Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5).normalize(), CELLS.spray, rgb(col, 0.85 * sh), lerp3(col, light, 0.35, 1.1 * sh), 0.2, 0.5, r() < 0.5);
    }
  }
  leafBall(K, ctx, V(0, 0.32, 0), 0.34, { size: 0.2, base: cols[0], light, n: 9, cells: [CELLS.leafB], sway: 0.3, lightK: 0.4 });
  return finish(parts, K);
}

// ---- wilderness pieces from Jake's reference art (Willow cave) ---------------------------------------------------------------
// cave mouth in a mossy rock mound, ivy hanging over the opening. Front (+z) faces the floor.
function cavemound(ctx) {
  const { r, pal } = ctx; const parts = [], K = newCards();
  const W = R(r, 3.4, 4.2), Hm = R(r, 3.4, 4.0);
  const big = (x, y, z, rad, o = {}) => parts.push(rock(ctx, rad, [x, y - rad * 0.5, z], Object.assign({ cuts: 9, sit: 0.75, moss: 1.35, mossBias: 0.55, sy: 1.05, amp: 0.07 }, o)));
  // the mound: big stones left, right, over and behind the opening
  big(-W * 0.62, 1.2, 0.2, 1.8); big(W * 0.62, 1.1, 0.1, 1.7); big(0, Hm - 0.6, -0.3, 1.6, { sy: 0.8 }); big(-W * 0.35, Hm - 1.0, 0.2, 1.3); big(W * 0.38, Hm - 1.1, 0.2, 1.3);
  big(0, 1.6, -2.0, 2.5); big(-W * 0.75, 0.6, -1.6, 1.7); big(W * 0.8, 0.6, -1.4, 1.8); big(-W * 0.95, 0.4, 0.9, 0.85); big(W * 0.95, 0.35, 1.0, 0.8);
  // stones framing the arch
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (i / 8), x = Math.cos(a) * 1.28, y = Math.sin(a) * 1.78 + 0.15, rad = R(r, 0.34, 0.46);
    parts.push(rock(ctx, rad, [x, y - rad * 0.5, 1.05], { detail: 1, cuts: 6, sit: 0.8, moss: 0.7 }));
  }
  // the dark way in: an arched opening and a short tunnel going back into the rock
  const shape = new THREE.Shape(); shape.moveTo(-1.05, 0); shape.lineTo(1.05, 0);
  for (let i = 0; i <= 12; i++) { const a = Math.PI * (i / 12); shape.lineTo(Math.cos(a) * 1.05, Math.sin(a) * 1.55 + 0.05); }
  const dark = C('#0b0907'), dim = C('#2a241d');
  const tun = new THREE.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: false, curveSegments: 6 });
  tun.translate(0, 0, -1.6);
  const ti = tun.index ? tun.toNonIndexed() : tun; const A = ti.attributes.position.array;      // inside out: we see its inner walls
  for (let i = 0; i < A.length; i += 9) for (let k = 0; k < 3; k++) { const t = A[i + 3 + k]; A[i + 3 + k] = A[i + 6 + k]; A[i + 6 + k] = t; }
  ti.deleteAttribute('normal'); ti.computeVertexNormals();
  parts.push(part(ti, { color: (p) => mix(dim, dark, smooth(0.8, -1.2, p.z)), ao: false }));
  // ivy over the opening, ferns and grass at its feet
  ivy(K, ctx, V(0, 2.25, 0.75), 7, 1.25, 0.75, { a0: 0.25, span: 2.7, w: 0.4 });
  ivy(K, ctx, V(-1.6, 2.9, 0.5), 5, 1.7, 0.5, { a0: 0.4, span: 2.4, w: 0.42 });
  ivy(K, ctx, V(1.6, 2.8, 0.5), 5, 1.7, 0.5, { a0: 0.3, span: 2.4, w: 0.42 });
  for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) frond(K, ctx, V(sd * R(r, 1.5, 2.6), 0.02, R(r, 1.3, 1.9)), R(r, 0.3, 2.8), R(r, 0.5, 0.75), 0.3, pal.leaf[0]);
  tuftRing(K, ctx, 16, W * 0.95, { h: 0.36, in: 0.7, z: 0.2 });
  return finish(parts, K);
}
// a small brook: a ribbon of water stepping down between mossy stones, foam where it falls
function brook(ctx) {
  const { r, nz, pal } = ctx; const parts = [], K = newCards();
  const water = pal.water || C('#7f9aa3'), foam = pal.foam || C('#e8f0f0');
  const L = 5.2, n = 16, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V(Math.sin(t * 3.1 + ctx.v) * 0.7, 0, -L / 2 + L * t)); }
  const pos = [], idx = [], fall = (t) => (t > 0.33 && t < 0.38) || (t > 0.68 && t < 0.72);
  pts.forEach((p, i) => {
    const t = i / n, w = 0.45 + 0.18 * Math.sin(t * 9 + ctx.v), y = 0.06 + (t < 0.35 ? 0.12 : t < 0.7 ? 0.06 : 0);
    pos.push(p.x - w, y, p.z, p.x + w, y, p.z);
  });
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  parts.push(part(g, { color: (p) => { const t = (p.z + L / 2) / L; const f = fall(t) ? 0.85 : Math.max(0, nz.n3(p.x * 5, 0, p.z * 3) - 0.35) * 1.2; return mix(water, foam, f); }, ao: false, glow: 0.15 }));
  // water-worn stones along both banks, and under each little fall
  const stone = (x, z, rad, sx = 1, sy = 0.7) => parts.push(part(place(blob(rad, { detail: 1, amp: 0.14, noise: nz, off: x * 3 + z, sx, sy }), { x, y: rad * 0.28, z, ry: r() * TAU }), { color: stoneColor(ctx, pal.rock, { mossBias: 0.2 }) }));
  pts.forEach((p, i) => { if (i % 2) return; for (const sd of [-1, 1]) stone(p.x + sd * R(r, 0.5, 0.75), p.z + R(r, -0.2, 0.2), R(r, 0.16, 0.38)); });
  for (const t of [0.35, 0.7]) { const p = pts[Math.round(t * n)]; stone(p.x, p.z - 0.05, 0.32, 1.8, 0.4); }
  for (let i = 0; i < 12; i++) { const p = pts[Math.floor(r() * (n + 1))], sd = r() < 0.5 ? -1 : 1; tuftRing(K, ctx, 1, 0.1, { x: p.x + sd * R(r, 0.8, 1.1), z: p.z, h: 0.34 }); }
  return finish(parts, K);
}

export const MODELS = { oak, birch, pine, beech, deadtree, sapling, gianttree, shrine, standing, outcrop, boulder, rocks, pebbles, cairn,
  tallpine, aspen, willow, mossboulder, lupine, redshrub, cavemound, brook,
  log, hollowlog, fallentree, stump, roots, twigs, bush, berrybush, fern, tallgrass, clover, flowers, mushrooms, glowshrooms, tinyshroom, leafpile };

// ---- shell pieces (far ring, ground cover) ----------------------------------------------------------------------------
// the far tree line: the same trees with far fewer cards
export function farTree(ctx, kind) {
  const col = ctx.pal.far[kind === 'pine' || kind === 'tallpine' ? 1 : 0];
  // other kits borrow the far tree line and their palettes have no leaf highlight: make one from the tree's own colour
  if (!ctx.pal.leafLight) ctx = Object.assign({}, ctx, { pal: Object.assign({}, ctx.pal, { leafLight: col.clone().multiplyScalar(1.45) }) });
  const { r, pal } = ctx; const parts = [], K = newCards();
  const pole = (h, r0, r1, c) => { const g = new THREE.CylinderGeometry(r1, r0, h, 6, 1, true); g.deleteAttribute('uv'); parts.push(part(place(g, { y: h / 2 }), { color: c })); return [V(0, 0, 0), V(0, h, 0)]; };
  // the crown's bulk: two upright crossed cards and one lying flat, all showing a big clump of leaves
  const body = (c, w, hh, cell = CELLS.leaf) => {
    const c0 = rgb(col, 0.6 * LEAF_GAIN), c1 = lerp3(col, pal.leafLight, 0.2, 0.9 * LEAF_GAIN);
    for (let i = 0; i < 2; i++) { const a = i * Math.PI / 2 + 0.6; addQuad(K, c, V(Math.cos(a) * w, 0, Math.sin(a) * w), V(0, hh, 0), V(-Math.sin(a) * 0.5, 0.8, Math.cos(a) * 0.5).normalize(), cell, c0, c1); }
    addQuad(K, c.clone().add(V(0, hh * 0.25, 0)), V(w, 0, 0), V(0, 0, w), UP, cell, c1, c1);
  };
  if (kind === 'pine' || kind === 'tallpine') {
    // two crossed cards carry the tree's whole outline; a few tiers of boughs give it depth
    const tall = kind === 'tallpine', h = tall ? 16.5 : 9.5, y0 = tall ? 7 : 1.6, wide = tall ? 2.5 : 2.2;
    const pts = pole(h, tall ? 0.42 : 0.26, 0.05, tall ? (pal.redBark || pal.barkDark).clone().lerp(pal.barkDark, 0.25) : pal.barkDark);
    const light = needleLight(col, pal);
    for (let i = 0; i < 2; i++) {
      const a = i * Math.PI / 2 + 0.5, U = V(Math.cos(a) * wide * 0.8, 0, Math.sin(a) * wide * 0.8), hh = (h + 0.4 - (y0 - 0.9)) / 2;
      addQuad(K, V(0, y0 - 0.9 + hh, 0), U, V(0, hh, 0), V(-Math.sin(a) * 0.5, 0.8, Math.cos(a) * 0.5).normalize(), CELLS.pine, rgb(col, 0.62 * LEAF_GAIN), lerp3(col, light, 0.3, 0.95 * LEAF_GAIN));
    }
    whorls(K, ctx, pts, h, { tiers: tall ? 3 : 4, y0: y0 + 0.4, y1: h - 2.2, n0: 4, n1: 3, seg: 1, col, rise0: -0.5, rise1: -0.2, droop0: 0, droop1: 0, reach: (k) => wide * Math.pow(1 - k, 0.8) + 0.7, wide: 0.6 });
  } else if (kind === 'willow') {
    pole(3.2, 0.4, 0.25, pal.barkDark);
    body(V(0, 4.4, 0), 2.9, 1.8);
    leafBall(K, ctx, V(0, 4.5, 0), 2.9, { size: 1.8, n: 5, base: col, light: pal.leafLight, squash: 0.6, low: 0.1, sway: 0 });
    curtain(K, ctx, V(0, 4.6, 0), 2.7, 3.6, col, pal.leafLight, { n: 7, w: 1.7, sway: 0, rows: 1 });
  } else {
    const white = kind === 'birch';
    pole(white ? 8 : 4.2, white ? 0.2 : 0.25, 0.1, white ? C('#d9d3c6') : pal.barkDark);
    const cs = white ? [[0, 7.4, 0, 1.9], [0.8, 5.8, 0, 1.3], [-0.5, 5.0, 0.5, 1.1]] : [[0, 5, 0, 2.3], [0.9, 6.4, 0.3, 1.6], [-1.0, 4.6, -0.4, 1.4]];
    body(V(0, cs[0][1] - 0.6, 0), cs[0][3] * 1.25, cs[0][3] * 1.3, white ? CELLS.round : CELLS.leaf);
    for (const [x, y, z, rad] of cs) leafBall(K, ctx, V(x, y, z), rad * 0.9, { size: rad * 0.85, n: 4, base: col, light: pal.leafLight, mid: V(0, 5, 0), cells: white ? [CELLS.round] : undefined, sway: 0, low: -0.3 });
  }
  const g = finish(parts, K);
  const S = g.attributes.aSway; for (let i = 0; i < S.count; i++) S.setX(i, 0);
  return g;
}
// one short grass tuft (white, tinted per instance)
export function coverTuft(ctx) {
  const K = newCards();
  grassClump(K, ctx, 3, 0.3, { white: true, spread: 0.08, w: 0.44 });
  return finish([], K);
}
