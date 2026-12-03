// Forest kit pieces, built in code. Each model is a function (ctx) -> BufferGeometry, with the piece standing on y = 0
// at the origin. ctx: { r: seeded random, nz: seeded noise, pal: palette as THREE.Colors, v: variant number }.
// Same model + variant + palette = same geometry on every device.
import * as THREE from 'three';
import { part, merge, blob, tube, path, V, taper, rough, strip, place, vary, mix, smooth, doubleSide, C } from './geo.js';

const TAU = Math.PI * 2;
const R = (r, a, b) => a + (b - a) * r();
const pickC = (r, list) => list[Math.floor(r() * list.length)];

// ---- shared bits ------------------------------------------------------------------------------------------------------
function barkPart(geo, ctx, base, opts = {}) {
  const { nz, pal } = ctx;
  return part(geo, { flat: opts.flat, color: (p, n) => {
    const streak = nz.n3(p.x * 9, p.y * 1.6, p.z * 9) * 0.07 + nz.n3(p.x * 3, p.y * 3, p.z * 3) * 0.05;
    let c = vary(base, 1, streak);
    if (opts.moss && p.y < opts.moss && n.y > -0.2) c = mix(c, pal.moss, (1 - p.y / opts.moss) * 0.7 * smooth(-0.2, 0.5, nz.n3(p.x * 2, p.y * 2, p.z * 2) + 0.3));
    return c;
  }, sway: (p) => (opts.sway ? smooth(opts.sway, opts.sway + 4, p.y) * 0.5 : 0) });
}
function leafPart(geo, ctx, base, at, opts = {}) {
  const { nz, pal } = ctx;
  const light = pal.leafLight;
  return part(geo, { flat: opts.flat, color: (p, n) => {
    let c = mix(base, light, Math.max(0, n.y) * 0.32 + nz.n3(p.x * 1.3, p.y * 1.3, p.z * 1.3) * 0.12 + Math.max(0, nz.n3(p.x * 6, p.y * 6, p.z * 6)) * 0.22);
    c = vary(c, 1, -Math.max(0, -n.y) * 0.14 + nz.n3(p.x * 4, p.y * 4, p.z * 4) * 0.05 - Math.max(0, -nz.n3(p.x * 9, p.y * 9, p.z * 9)) * 0.08);
    return c;
  }, sway: (p) => (opts.sway === undefined ? smooth(0, at || 6, p.y) : opts.sway), ao: opts.ao });
}
// a canopy: several leaf clumps around the given centres
function canopy(ctx, centres, base) {
  const { r, nz } = ctx;
  return centres.map(([x, y, z, rad], i) => leafPart(place(blob(rad, { detail: 2, amp: 0.34, freq: 1.9, noise: nz, off: i * 3.7 + ctx.v * 11, sy: 0.82 }), { x, y, z, ry: r() * TAU }), ctx, base, y + rad, { flat: false }));
}
function rootFlare(ctx, base, n, len, rad, y0 = 0.45) {
  const { r } = ctx; const out = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R(r, -0.3, 0.3), L = len * R(r, 0.7, 1.2);
    const pts = [V(0, y0, 0), V(Math.cos(a) * L * 0.45, y0 * 0.35, Math.sin(a) * L * 0.45), V(Math.cos(a) * L, -0.12, Math.sin(a) * L)];
    out.push(barkPart(tube(pts, [rad, rad * 0.6, rad * 0.25], { radial: 5, capEnd: false }), ctx, base, { moss: 0.6 }));
  }
  return out;
}
function trunk(ctx, h, r0, r1, lean, base, opts = {}) {
  const { r, nz } = ctx;
  const top = V(lean[0], h, lean[1]);
  const pts = path(V(0, -0.2, 0), top, V(R(r, -0.25, 0.25), 0, R(r, -0.25, 0.25)), 6);
  return { geo: barkPart(tube(pts, taper(r0, r1, pts.length), { radial: opts.radial || 8, noise: nz, wob: 0.08 }), ctx, base, { moss: opts.moss ?? 1.1, sway: opts.sway }), top, pts };
}
function branch(ctx, from, dir, len, rad, base) {
  const end = from.clone().addScaledVector(dir.clone().normalize(), len);
  const pts = path(from, end, V(0, len * 0.12, 0), 3);
  return { geo: barkPart(tube(pts, taper(rad, rad * 0.35, pts.length), { radial: 5 }), ctx, base, { sway: 2.5 }), end };
}

// ---- trees -------------------------------------------------------------------------------------------------------------
function oak(ctx) {
  const { r, pal } = ctx; const parts = [];
  const h = R(r, 2.8, 3.6);
  const t = trunk(ctx, h, 0.42, 0.26, [R(r, -0.3, 0.3), R(r, -0.3, 0.3)], pal.bark);
  parts.push(t.geo, ...rootFlare(ctx, pal.bark, 5, 1.0, 0.17));
  const leaf = pickC(r, pal.leaf);
  const nb = 3 + Math.floor(r() * 2), cs = [];
  for (let i = 0; i < nb; i++) {
    const a = i / nb * TAU + R(r, -0.4, 0.4);
    const b = branch(ctx, t.top.clone().add(V(0, -0.3, 0)), V(Math.cos(a), R(r, 0.6, 1.1), Math.sin(a)), R(r, 1.5, 2.3), 0.16, pal.bark);
    parts.push(b.geo); cs.push([b.end.x, b.end.y + 0.5, b.end.z, R(r, 1.3, 1.75)]);
  }
  cs.push([t.top.x, t.top.y + 2.4, t.top.z, R(r, 1.7, 2.1)]);
  for (let i = 0; i < 2; i++) { const a = r() * TAU; cs.push([t.top.x + Math.cos(a) * 1.6, t.top.y + R(r, 1.2, 2.4), t.top.z + Math.sin(a) * 1.6, R(r, 1.0, 1.3)]); }
  parts.push(...canopy(ctx, cs, leaf));
  return merge(parts);
}
function birch(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const h = R(r, 6.2, 7.4);
  const top = V(R(r, -0.4, 0.4), h, R(r, -0.4, 0.4));
  const pts = path(V(0, -0.2, 0), top, V(R(r, -0.3, 0.3), 0, R(r, -0.3, 0.3)), 8);
  const white = C('#e9e4d8'), dark = C('#2d2a27');
  parts.push(part(tube(pts, taper(0.25, 0.07, pts.length), { radial: 8 }), { color: (p) => {
    const band = nz.n3(p.x * 6, p.y * 5.5, p.z * 6);
    return band > 0.42 ? dark : vary(white, 1, nz.n3(p.x * 20, p.y * 3, p.z * 20) * 0.05 - (p.y < 0.6 ? 0.25 * (1 - p.y / 0.6) : 0));
  }, sway: (p) => smooth(3, 8, p.y) * 0.5 }));
  const leaf = pickC(r, pal.leaf), cs = [];
  for (let i = 0; i < 6; i++) {
    const t = 0.42 + i / 6 * 0.55, p = pts[Math.round(t * (pts.length - 1))], a = r() * TAU, d = R(r, 0.5, 1.1) * (1.15 - t * 0.6);
    cs.push([p.x + Math.cos(a) * d, p.y + R(r, 0, 0.6), p.z + Math.sin(a) * d, R(r, 0.8, 1.15) * (1.2 - t * 0.4)]);
  }
  cs.push([top.x, top.y + 0.6, top.z, 0.75]);
  parts.push(...canopy(ctx, cs, leaf));
  return merge(parts);
}
function pine(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const h = R(r, 8.5, 10);
  const t = trunk(ctx, h, 0.3, 0.06, [0, 0], pal.pineBark, { moss: 0.5, radial: 7 });
  parts.push(t.geo, ...rootFlare(ctx, pal.pineBark, 4, 0.7, 0.12, 0.3));
  const col = pickC(r, pal.pine);
  const layers = 6 + Math.floor(r() * 2);
  for (let i = 0; i < layers; i++) {
    const k = i / (layers - 1);
    const y = 1.7 + k * (h - 2.3), rad = 2.0 * (1 - k * 0.78) * R(r, 0.9, 1.08), ch = 2.3 - k * 0.9;
    const g = new THREE.ConeGeometry(rad, ch, 9, 2, true);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const P = g.attributes.position;
    for (let j = 0; j < P.count; j++) {      // ragged, drooping skirt
      const x = P.getX(j), yy = P.getY(j), z = P.getZ(j);
      if (yy < -ch / 2 + 0.01) { const a = Math.atan2(z, x), jag = (Math.round(a / TAU * 18) % 2 ? 0.28 : 0) + nz.n3(x * 2, i, z * 2) * 0.15; P.setXYZ(j, x * (1 + jag * 0.25), yy - jag, z * (1 + jag * 0.25)); }
      else if (yy < ch / 2 - 0.01) P.setXYZ(j, x * 1.06, yy + nz.n3(x * 3, i * 2, z * 3) * 0.12, z * 1.06);
    }
    place(g, { y: y + ch / 2 - 0.3, ry: r() * TAU, x: t.pts[Math.min(t.pts.length - 1, Math.round((y / h) * (t.pts.length - 1)))].x, z: t.pts[Math.min(t.pts.length - 1, Math.round((y / h) * (t.pts.length - 1)))].z });
    parts.push(part(g, { flat: true, color: (p, n) => vary(mix(col, pal.leafLight, Math.max(0, n.y) * 0.18), 1, nz.n3(p.x * 2, p.y * 2, p.z * 2) * 0.05 - (n.y < 0 ? 0.08 : 0)), sway: (p) => smooth(1, h, p.y) * 0.8 }));
  }
  return merge(parts);
}
function beech(ctx) {
  const { r, pal } = ctx; const parts = [];
  const h = R(r, 5.8, 6.8);
  const t = trunk(ctx, h, 0.38, 0.22, [R(r, -0.2, 0.2), R(r, -0.2, 0.2)], pal.beechBark, { moss: 1.6 });
  parts.push(t.geo, ...rootFlare(ctx, pal.beechBark, 5, 0.9, 0.15));
  const leaf = pickC(r, pal.leaf), cs = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + R(r, -0.4, 0.4);
    const b = branch(ctx, t.top.clone().add(V(0, -0.8, 0)), V(Math.cos(a), R(r, 1.2, 1.8), Math.sin(a)), R(r, 1.6, 2.2), 0.13, pal.beechBark);
    parts.push(b.geo); cs.push([b.end.x, b.end.y + 0.6, b.end.z, R(r, 1.2, 1.6)]);
  }
  cs.push([t.top.x, t.top.y + 2.8, t.top.z, R(r, 1.6, 1.9)]);
  parts.push(...canopy(ctx, cs, leaf));
  return merge(parts);
}
function deadtree(ctx) {
  const { r, pal } = ctx; const parts = [];
  const h = R(r, 4.2, 5.2);
  const t = trunk(ctx, h, 0.36, 0.12, [R(r, -0.5, 0.5), R(r, -0.5, 0.5)], pal.deadBark, { moss: 0.9 });
  parts.push(t.geo, ...rootFlare(ctx, pal.deadBark, 5, 0.9, 0.15));
  const grow = (from, dir, len, rad, depth) => {
    const b = branch(ctx, from, dir, len, rad, pal.deadBark); parts.push(b.geo);
    if (depth > 0) for (let k = 0; k < 2; k++) {
      const d = dir.clone().normalize().add(V(R(r, -0.9, 0.9), R(r, -0.1, 0.6), R(r, -0.9, 0.9)));
      grow(b.end, d, len * 0.6, rad * 0.55, depth - 1);
    }
  };
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + r(); const y = h * R(r, 0.55, 0.95); const p = t.pts[Math.round(y / h * (t.pts.length - 1))]; grow(p, V(Math.cos(a), R(r, 0.3, 0.9), Math.sin(a)), R(r, 1.3, 2.0), 0.12, 1); }
  return merge(parts);
}
function sapling(ctx) {
  const { r, pal } = ctx; const parts = [];
  const t = trunk(ctx, R(r, 1.5, 2.0), 0.09, 0.04, [R(r, -0.2, 0.2), R(r, -0.2, 0.2)], pal.bark, { moss: 0.2, radial: 5, sway: 0.4 });
  parts.push(t.geo);
  const leaf = pickC(r, pal.leaf);
  parts.push(...canopy(ctx, [[t.top.x, t.top.y + 0.4, t.top.z, 0.6], [t.top.x + 0.35, t.top.y - 0.1, t.top.z + 0.1, 0.42], [t.top.x - 0.3, t.top.y, t.top.z - 0.2, 0.45]], leaf).map((g) => g));
  return merge(parts);
}
function gianttree(ctx) {
  const { r, pal } = ctx; const parts = [];
  const h = 7.5;
  const t = trunk(ctx, h, 1.25, 0.75, [0.3, -0.2], pal.barkDark, { moss: 3.5, radial: 11 });
  parts.push(t.geo, ...rootFlare(ctx, pal.barkDark, 8, 2.6, 0.5, 1.4));
  const leaf = pickC(r, pal.leaf), cs = [];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + R(r, -0.3, 0.3);
    const b = branch(ctx, t.top.clone().add(V(0, -1.2, 0)), V(Math.cos(a), R(r, 0.5, 0.9), Math.sin(a)), R(r, 3.5, 4.6), 0.45, pal.barkDark);
    parts.push(b.geo); cs.push([b.end.x, b.end.y + 0.9, b.end.z, R(r, 2.4, 3.1)]);
  }
  cs.push([t.top.x, t.top.y + 4.2, t.top.z, 3.6]);
  for (let i = 0; i < 4; i++) { const a = r() * TAU; cs.push([t.top.x + Math.cos(a) * 3.2, t.top.y + R(r, 2.5, 4.5), t.top.z + Math.sin(a) * 3.2, R(r, 2.0, 2.6)]); }
  parts.push(...canopy(ctx, cs, leaf));
  return merge(parts);
}

// ---- features ----------------------------------------------------------------------------------------------------------
function stoneColor(ctx, base) {
  const { nz, pal } = ctx;
  return (p, n) => {
    let c = vary(base, 1, nz.n3(p.x * 2.5, p.y * 2.5, p.z * 2.5) * 0.08 + nz.n3(p.x * 9, p.y * 9, p.z * 9) * 0.03);
    if (n.y > 0.45) c = mix(c, pal.moss, (n.y - 0.45) * 1.6 * smooth(-0.3, 0.4, nz.n3(p.x * 1.7 + 4, p.y, p.z * 1.7)));
    return c;
  };
}
function shrine(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const sc = stoneColor(ctx, pal.stone);
  // round stone platform, a little sunk and broken
  const plat = new THREE.CylinderGeometry(1.45, 1.6, 0.35, 10, 1); place(plat, { y: 0.05 });
  parts.push(part(rough(plat, 0.06, nz), { flat: true, color: sc }));
  // two pillars holding a lintel, two broken ones
  const pil = (x, z, hgt, broken) => {
    const g = new THREE.BoxGeometry(0.42, hgt, 0.42, 1, 3, 1); place(g, { x, y: 0.2 + hgt / 2, z, ry: R(r, -0.1, 0.1) });
    parts.push(part(rough(g, broken ? 0.07 : 0.04, nz, 3), { flat: true, color: sc }));
  };
  pil(-0.85, -0.55, 2.7, false); pil(0.85, -0.55, 2.7, false); pil(-1.0, 0.75, 1.3, true); pil(1.05, 0.7, 0.8, true);
  const lin = new THREE.BoxGeometry(2.4, 0.38, 0.55, 3, 1, 1); place(lin, { y: 3.05, z: -0.55, rz: 0.03 });
  parts.push(part(rough(lin, 0.05, nz), { flat: true, color: sc }));
  // fallen pillar piece beside it
  const fall = new THREE.BoxGeometry(0.4, 1.1, 0.4, 1, 2, 1); place(fall, { x: 1.35, y: 0.22, z: 1.25, rz: Math.PI / 2, ry: 0.6 });
  parts.push(part(rough(fall, 0.06, nz), { flat: true, color: sc }));
  // altar block with candles
  const alt = new THREE.BoxGeometry(0.8, 0.6, 0.5, 1, 1, 1); place(alt, { y: 0.5, z: -0.45 });
  parts.push(part(rough(alt, 0.03, nz), { flat: true, color: sc }));
  for (let i = 0; i < 4; i++) {
    const x = -0.28 + i * 0.19, z = -0.45 + R(r, -0.1, 0.1), hh = R(r, 0.1, 0.22);
    const cd = new THREE.CylinderGeometry(0.035, 0.04, hh, 6); place(cd, { x, y: 0.8 + hh / 2, z });
    parts.push(part(cd, { color: C('#efe4c8'), ao: false }));
    const fl = new THREE.ConeGeometry(0.025, 0.07, 5); place(fl, { x, y: 0.8 + hh + 0.04, z });
    parts.push(part(fl, { color: pal.candle, glow: 1, ao: false }));
  }
  return merge(parts);
}
function standing(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const g = new THREE.BoxGeometry(0.9, 3.4, 0.55, 2, 6, 2);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i) + 1.7, k = 1 - y / 3.4 * 0.35; P.setXYZ(i, P.getX(i) * k, P.getY(i), P.getZ(i) * k); }
  place(g, { y: 1.6, rz: 0.05, rx: -0.04 });
  parts.push(part(rough(g, 0.09, nz, 1.6), { flat: true, color: stoneColor(ctx, pal.rockDark) }));
  // carved rune lines on the face that glow at night
  for (let i = 0; i < 5; i++) {
    const y = 0.9 + i * 0.42, w = R(r, 0.12, 0.32);
    const rune = new THREE.BoxGeometry(w, 0.05, 0.02); place(rune, { x: R(r, -0.12, 0.12), y, z: 0.29 - y * 0.03, rz: R(r, -0.6, 0.6) });
    parts.push(part(rune, { color: pal.glow, glow: 1, ao: false }));
  }
  for (let i = 0; i < 5; i++) {      // small stones at its foot
    const a = i / 5 * TAU + r(), d = R(r, 0.7, 0.85);
    parts.push(part(place(blob(R(r, 0.12, 0.2), { detail: 0, amp: 0.25, noise: nz, off: i, sy: 0.7 }), { x: Math.cos(a) * d, y: 0.05, z: Math.sin(a) * d }), { flat: true, color: stoneColor(ctx, pal.rock) }));
  }
  return merge(parts);
}
function rockCluster(ctx, n, size, base, spread, detail = 1) {
  const { r, nz } = ctx; const parts = [];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = i === 0 ? 0 : R(r, 0.3, 1) * spread, rad = size * (i === 0 ? 1 : R(r, 0.35, 0.7));
    parts.push(part(place(blob(rad, { detail, amp: 0.28, freq: 1.2, noise: nz, off: i * 5 + ctx.v, sy: R(r, 0.55, 0.8), sx: R(r, 0.9, 1.25) }), { x: Math.cos(a) * d, y: rad * 0.25, z: Math.sin(a) * d, ry: r() * TAU, rz: R(r, -0.15, 0.15) }), { flat: true, color: stoneColor(ctx, base) }));
  }
  return parts;
}
function outcrop(ctx) { return merge(rockCluster(ctx, 5, 1.05, ctx.pal.rock, 0.95)); }
function boulder(ctx) { return merge(rockCluster(ctx, 2, 0.85, ctx.pal.rock, 0.5)); }
function rocks(ctx) { return merge(rockCluster(ctx, 4, 0.32, ctx.pal.rock, 0.45)); }
function pebbles(ctx) { return merge(rockCluster(ctx, 6, 0.07, ctx.pal.rock, 0.22, 0)); }
function cairn(ctx) {
  const { r, nz, pal } = ctx; const parts = []; let y = 0;
  const n = 6 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const s = 0.42 * (1 - i / n * 0.65), th = s * R(r, 0.45, 0.6);
    parts.push(part(place(blob(s, { detail: 1, amp: 0.15, noise: nz, off: i * 2 + ctx.v, sy: th / s }), { x: R(r, -0.04, 0.04), y: y + th * 0.8, z: R(r, -0.04, 0.04), ry: r() * TAU }), { flat: true, color: stoneColor(ctx, pal.stone) }));
    y += th * 1.6;
  }
  return merge(parts);
}

// ---- logs, stumps, roots ---------------------------------------------------------------------------------------------
function cutWood(ctx) { return (p) => vary(C('#b8956a'), 1, ctx.nz.n3(Math.hypot(p.y, p.z) * 18, 0, 0) * 0.07); }
function logGeo(ctx, len, rad, hollow) {
  const { r, nz, pal } = ctx; const parts = [];
  const pts = path(V(-len / 2, rad * 0.8, 0), V(len / 2, rad * 0.75, 0), V(0, R(r, -0.05, 0.08), R(r, -0.2, 0.2)), 6);
  const mossTop = (p, n) => { let c = vary(pal.bark, 1, nz.n3(p.x * 6, p.y * 9, p.z * 9) * 0.07); if (n.y > 0.35) c = mix(c, pal.moss, (n.y - 0.35) * 1.3 * smooth(-0.4, 0.3, nz.n3(p.x * 1.5, 1, p.z * 1.5))); return c; };
  parts.push(part(tube(pts, pts.map((_, i) => rad * (1 - i * 0.03)), { radial: 9, noise: nz, wob: 0.06, capEnd: !hollow, capStart: !hollow }), { color: mossTop }));
  if (hollow) {
    const inner = tube(pts, pts.map(() => rad * 0.72), { radial: 9, capEnd: false });
    const idx = inner.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
    inner.computeVertexNormals();
    parts.push(part(inner, { color: C('#3a2c20') }));
    for (const end of [0, pts.length - 1]) {      // rims
      const ring = new THREE.RingGeometry(rad * 0.72, rad * 1.0, 9); place(ring, { x: pts[end].x, y: pts[end].y, z: pts[end].z, ry: end ? Math.PI / 2 : -Math.PI / 2 });
      parts.push(part(ring, { color: C('#9c7c56') }));
    }
  } else {
    // pale cut faces on the ends
    for (const [end, s] of [[0, -1], [pts.length - 1, 1]]) {
      const disc = new THREE.CircleGeometry(rad * 0.93, 9); place(disc, { x: pts[end].x + s * 0.005, y: pts[end].y, z: pts[end].z, ry: s * Math.PI / 2 });
      parts.push(part(disc, { color: cutWood(ctx) }));
    }
  }
  // a broken branch stub
  const a = r() * TAU, sx = R(r, -len / 3, len / 3);
  parts.push(part(tube([V(sx, rad * 1.4, 0), V(sx + 0.2, rad * 1.4 + Math.abs(Math.sin(a)) * 0.45, Math.cos(a) * 0.35)], [rad * 0.3, rad * 0.18], { radial: 5 }), { color: pal.bark }));
  return parts;
}
function log(ctx) { return merge(logGeo(ctx, R(ctx.r, 2.2, 2.6), R(ctx.r, 0.24, 0.3), false)); }
function hollowlog(ctx) { return merge(logGeo(ctx, 2.6, 0.42, true)); }
function fallentree(ctx) {
  const { r, nz, pal } = ctx;
  const parts = logGeo(ctx, 4.2, 0.36, false).map((g) => place(g, { x: 0.3 }));
  // upturned root plate at one end
  const plate = blob(1.05, { detail: 1, amp: 0.3, noise: nz, off: 9 + ctx.v, sx: 0.35, sy: 1, sz: 1 });
  place(plate, { x: -1.85, y: 0.85, rz: 0.1 });
  parts.push(part(plate, { flat: true, color: (p, n) => vary(mix(pal.dirt, pal.barkDark, 0.4), 1, nz.n3(p.x * 4, p.y * 4, p.z * 4) * 0.1) }));
  for (let i = 0; i < 6; i++) {
    const a = r() * TAU, o = V(-2.1, 0.85 + Math.sin(a) * 0.8, Math.cos(a) * 0.8);
    parts.push(part(tube([o, o.clone().add(V(-R(r, 0.3, 0.6), Math.sin(a) * 0.4, Math.cos(a) * 0.4))], [0.07, 0.02], { radial: 4 }), { color: pal.barkDark }));
  }
  return merge(parts);
}
function stump(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const hh = R(r, 0.45, 0.65), rad = R(r, 0.36, 0.44);
  const g = new THREE.CylinderGeometry(rad * 0.92, rad * 1.1, hh, 10, 2, true); place(g, { y: hh / 2 - 0.05 });
  parts.push(barkPart(rough(g, 0.03, nz, 5), ctx, pal.bark, { moss: 0.5 }));
  const top = new THREE.CircleGeometry(rad * 0.92, 10); const P = top.attributes.position;
  for (let i = 0; i < P.count; i++) P.setZ(i, nz.n3(P.getX(i) * 4, P.getY(i) * 4, 0) * 0.05);
  place(top, { y: hh - 0.05, rx: -Math.PI / 2 });
  parts.push(part(top, { color: (p) => vary(C('#b8956a'), 1, nz.n3(Math.hypot(p.x, p.z) * 22, 0, 0) * 0.08) }));
  parts.push(...rootFlare(ctx, pal.bark, 5, 0.75, 0.12, 0.3));
  return merge(parts);
}
function roots(ctx) {
  const { r, pal } = ctx; const parts = [];
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU, L = R(r, 0.9, 1.6), x0 = R(r, -0.3, 0.3), z0 = R(r, -0.3, 0.3);
    const pts = [V(x0 - Math.cos(a) * L / 2, -0.15, z0 - Math.sin(a) * L / 2), V(x0, R(r, 0.25, 0.45), z0), V(x0 + Math.cos(a) * L / 2, -0.15, z0 + Math.sin(a) * L / 2)];
    parts.push(barkPart(tube(path(pts[0], pts[2], V(0, pts[1].y + 0.15, 0), 5), [0.09, 0.15, 0.17, 0.15, 0.12, 0.09].map((x) => x * R(r, 0.8, 1.2)), { radial: 6, capEnd: false }), ctx, pal.barkDark, { moss: 0.5 }));
  }
  return merge(parts);
}
function twigs(ctx) {
  const { r, pal } = ctx; const parts = [];
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU, L = R(r, 0.25, 0.55), x = R(r, -0.2, 0.2), z = R(r, -0.2, 0.2);
    parts.push(part(tube([V(x, 0.015, z), V(x + Math.cos(a) * L, 0.02, z + Math.sin(a) * L)], [0.012, 0.007], { radial: 4 }), { color: pal.deadBark, ao: false }));
  }
  return merge(parts);
}

// ---- plants -----------------------------------------------------------------------------------------------------------
function bushGeo(ctx, base, n) {
  const { r, nz } = ctx; const parts = [];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = i === 0 ? 0 : R(r, 0.25, 0.5), rad = i === 0 ? 0.62 : R(r, 0.36, 0.5);
    parts.push(leafPart(place(blob(rad, { detail: 1, amp: 0.3, freq: 1.6, noise: nz, off: i * 3 + ctx.v * 7, sy: 0.85 }), { x: Math.cos(a) * d, y: rad * 0.75, z: Math.sin(a) * d }), ctx, vary(base, 1, -0.05).clone(), 1.2, { flat: true, sway: 0 }));
  }
  // sway only on the upper half
  for (const g of parts) { const P = g.attributes.position, S = g.attributes.aSway; for (let i = 0; i < P.count; i++) S.setX(i, smooth(0.3, 1.3, P.getY(i)) * 0.5); }
  return parts;
}
function bush(ctx) { return merge(bushGeo(ctx, pickC(ctx.r, ctx.pal.leaf), 4 + Math.floor(ctx.r() * 2))); }
function berrybush(ctx) {
  const { r, nz, pal } = ctx; const parts = bushGeo(ctx, pal.leaf[ctx.pal.leaf.length - 1], 4);
  for (let i = 0; i < 26; i++) {
    const a = r() * TAU, e = R(r, 0.1, 1.2), rad = 0.62;
    parts.push(part(place(new THREE.IcosahedronGeometry(0.045, 0), { x: Math.cos(a) * Math.cos(e) * rad * 1.02, y: 0.45 + Math.sin(e) * rad * 0.9, z: Math.sin(a) * Math.cos(e) * rad * 1.02 }), { flat: true, color: pal.berry, ao: false }));
  }
  return merge(parts);
}
function fern(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const base = mix(pal.leaf[0], pal.grass[0], 0.4).clone();
  const n = 8 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R(r, -0.2, 0.2), L = R(r, 0.6, 0.9), up = R(r, 0.45, 0.75);
    const dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
    const pts = []; for (let k = 0; k <= 7; k++) { const t = k / 7; pts.push(V(dir.x * L * t, Math.sin(t * Math.PI * 0.85) * up * L, dir.z * L * t)); }
    const g = strip(pts, (t) => (0.03 + Math.sin(t * Math.PI) * 0.11) * (Math.round(t * 14) % 2 ? 0.7 : 1), side);
    const c = vary(base, 1, R(r, -0.05, 0.05)).clone();
    parts.push(part(g, { color: (p) => mix(c, pal.leafLight, p.y * 0.35), sway: (p) => Math.min(1, p.y * 1.2) * 0.6, ao: true }));
  }
  return merge(parts);
}
function grassTuft(ctx, n, h, colFn) {
  const { r } = ctx; const parts = [];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = R(r, 0, 0.3), hh = h * R(r, 0.6, 1.1), lean = R(r, 0.1, 0.35);
    const x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * TAU, dir = V(Math.cos(b), 0, Math.sin(b));
    const pts = [0, 0.5, 1].map((t) => V(x + dir.x * lean * t * t * hh, t * hh, z + dir.z * lean * t * t * hh));
    const g = strip(pts, (t) => 0.025 * (1 - t) + 0.002, V(-dir.z, 0, dir.x));
    const c = colFn(i).clone();
    parts.push(part(g, { color: (p) => mix(c, ctx.pal.leafLight, p.y / h * 0.3), sway: (p) => p.y / h, ao: true }));
  }
  return parts;
}
function tallgrass(ctx) { return merge(grassTuft(ctx, 22, 0.75, () => mix(pickC(ctx.r, ctx.pal.grass), ctx.pal.grassDry, ctx.r() * 0.6))); }
function clover(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU, d = R(r, 0, 0.18);
    parts.push(part(place(blob(0.05, { detail: 0, amp: 0.2, noise: nz, off: i, sy: 0.4 }), { x: Math.cos(a) * d, y: R(r, 0.04, 0.09), z: Math.sin(a) * d }), { flat: true, color: vary(pal.grass[0], 1, R(r, -0.06, 0.06)), sway: 0.3, ao: false }));
  }
  return merge(parts);
}
function flowers(ctx) {
  const { r, pal } = ctx; const parts = grassTuft(ctx, 10, 0.3, () => pickC(r, pal.grass));
  const fc = pickC(r, pal.flower);
  for (let i = 0; i < 12; i++) {
    const a = r() * TAU, d = R(r, 0, 0.38), x = Math.cos(a) * d, z = Math.sin(a) * d, h = R(r, 0.18, 0.36);
    parts.push(part(tube([V(x, 0, z), V(x, h, z)], [0.008, 0.006], { radial: 3, capEnd: false }), { color: pal.grass[0], sway: 0.5, ao: false }));
    parts.push(part(place(new THREE.IcosahedronGeometry(0.035, 0), { x, y: h + 0.01, z, sy: 0.6 }), { flat: true, color: vary(fc, 1, R(r, -0.04, 0.04)), sway: 0.6, ao: false }));
  }
  return merge(parts);
}
function mushroom(ctx, x, z, h, rad, capCol, glow) {
  const { r, nz } = ctx; const parts = [];
  const lean = R(r, -0.08, 0.08);
  parts.push(part(tube([V(x, 0, z), V(x + lean * h, h, z)], [rad * 0.32, rad * 0.24], { radial: 6 }), { color: ctx.pal.mushStem, ao: false }));
  const cap = new THREE.SphereGeometry(rad, 9, 4, 0, TAU, 0, Math.PI / 2);
  place(cap, { x: x + lean * h, y: h - rad * 0.12, z, sy: 0.55 });
  parts.push(part(cap, { color: (p) => (!glow && nz.n3(p.x * 40, p.y * 40, p.z * 40) > 0.45 ? C('#f3eee2') : capCol), glow: glow ? 1 : 0, ao: false }));
  return parts;
}
function mushrooms(ctx) {
  const { r, pal } = ctx; const parts = [];
  const cap = ctx.v % 2 ? C('#8a5a36') : pal.mushCap;
  for (let i = 0; i < 6; i++) { const a = r() * TAU, d = R(r, 0, 0.22); parts.push(...mushroom(ctx, Math.cos(a) * d, Math.sin(a) * d, R(r, 0.08, 0.3), R(r, 0.05, 0.11), cap, false)); }
  return merge(parts);
}
function glowshrooms(ctx) {
  const { r, pal } = ctx; const parts = [];
  for (let i = 0; i < 7; i++) { const a = r() * TAU, d = R(r, 0, 0.24); parts.push(...mushroom(ctx, Math.cos(a) * d, Math.sin(a) * d, R(r, 0.12, 0.3), R(r, 0.035, 0.07), pal.glow, true)); }
  return merge(parts);
}
function tinyshroom(ctx) {
  const { r, pal } = ctx; const parts = [];
  for (let i = 0; i < 3; i++) parts.push(...mushroom(ctx, R(r, -0.08, 0.08), R(r, -0.08, 0.08), R(r, 0.05, 0.14), R(r, 0.03, 0.05), pal.mushCap, false));
  return merge(parts);
}
function leafpile(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  for (let i = 0; i < 34; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 0.42, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const g = new THREE.PlaneGeometry(0.07, 0.045); place(g, { x, y: 0.012 + (0.42 - d) * 0.12, z, rx: -Math.PI / 2 + R(r, -0.4, 0.4), ry: r() * TAU });
    const c = mix(pal.litter, pickC(r, pal.leaf), r() * 0.4);
    parts.push(part(doubleSide(g), { color: vary(c, 1, R(r, -0.08, 0.06)).clone(), ao: false }));
  }
  return merge(parts);
}


// ---- wilderness pieces from Jake's reference art (Pinelands, Whitewoods, Willow cave) -----------------------------------
// tall old pine: a thick, deeply furrowed red-brown trunk bare for the first third, then drooping tiers of branches
function tallpine(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const h = R(r, 15, 19), base = pal.redBark || pal.pineBark;
  const top = V(R(r, -0.35, 0.35), h, R(r, -0.35, 0.35));
  const pts = path(V(0, -0.3, 0), top, V(R(r, -0.3, 0.3), 0, R(r, -0.3, 0.3)), 10);
  const radii = pts.map((p, i) => { const t = i / (pts.length - 1); return 0.62 * (1 - t) ** 0.9 + 0.08 + (t < 0.08 ? (0.08 - t) * 3 : 0); });
  parts.push(part(tube(pts, radii, { radial: 11, noise: nz, wob: 0.06 }), { color: (p, n) => {
    const furrow = nz.n3(p.x * 13, p.y * 0.7, p.z * 13), plate = nz.n3(p.x * 5, p.y * 2.2, p.z * 5);
    let c = vary(base, 1, plate * 0.06);
    if (furrow > 0.2) c = mix(c, pal.barkDark, (furrow - 0.2) * 1.6);
    else c = mix(c, C('#a06a48'), Math.max(0, -furrow - 0.35) * 0.7);
    if (p.y < 1.4 && n.y > -0.3) c = mix(c, pal.moss, (1 - p.y / 1.4) * 0.45 * smooth(-0.1, 0.5, nz.n3(p.x * 2, p.y * 2, p.z * 2) + 0.3));
    return c;
  }, sway: (p) => smooth(8, h, p.y) * 0.35 }));
  parts.push(...rootFlare(ctx, base, 5, 1.1, 0.24, 0.55));
  // a few dead stubs low on the trunk
  for (let i = 0; i < 4; i++) {
    const y = R(r, 2.5, h * 0.4), a = r() * TAU, at = pts[Math.round(y / h * (pts.length - 1))];
    parts.push(barkPart(tube([V(at.x, y, at.z), V(at.x + Math.cos(a) * 0.9, y + R(r, -0.2, 0.2), at.z + Math.sin(a) * 0.9)], [0.05, 0.015], { radial: 4 }), ctx, pal.barkDark));
  }
  const col = pickC(r, pal.pine), tiers = 6;
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1), y = h * (0.42 + t * 0.5), reach = (2.6 - t * 1.8) * R(r, 0.85, 1.1);
    const at = pts[Math.min(pts.length - 1, Math.round(y / h * (pts.length - 1)))];
    const nb = 5 - (k > 3 ? 1 : 0);
    for (let b = 0; b < nb; b++) {
      const a = b / nb * TAU + k * 0.9 + R(r, -0.3, 0.3), dir = V(Math.cos(a), R(r, -0.25, -0.05), Math.sin(a));
      const from = V(at.x, y, at.z), end = from.clone().addScaledVector(dir, reach);
      parts.push(barkPart(tube(path(from, end, V(0, 0.25, 0), 2), [0.07, 0.04, 0.015], { radial: 4 }), ctx, base, { sway: 6 }));
      for (let c = 0; c < 2; c++) {
        const u = 0.45 + c * 0.45, p = from.clone().lerp(end, u), rad = (0.55 + reach * 0.22) * (c ? 0.8 : 1);
        parts.push(leafPart(place(blob(rad, { detail: 0, amp: 0.35, noise: nz, off: k * 7 + b + c * 3 + ctx.v, sy: 0.38 }), { x: p.x, y: p.y - 0.05, z: p.z, ry: a }), ctx, vary(col, 1, R(r, -0.04, 0.04)).clone(), h, { flat: true }));
      }
    }
  }
  const g = new THREE.ConeGeometry(0.9, 2.6, 7, 1); g.deleteAttribute('uv');
  parts.push(leafPart(place(g, { x: top.x, y: h + 0.6, z: top.z }), ctx, col, h, { flat: true }));
  return merge(parts);
}
// aspen (Whitewoods): slender chalk-white trunk with black "eyes" where branches fell and a dark rough foot, small
// round clumps of leaves up top (the style's leaf colours: gold in Whitewoods)
function aspen(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const h = R(r, 9, 11.5);
  const top = V(R(r, -0.5, 0.5), h, R(r, -0.5, 0.5));
  const pts = path(V(0, -0.2, 0), top, V(R(r, -0.35, 0.35), 0, R(r, -0.35, 0.35)), 9);
  const white = C('#ebe6da'), black = C('#25221f'), grey = C('#6f6a62');
  const foot = R(r, 0.8, 1.6);
  parts.push(part(tube(pts, taper(0.24, 0.06, pts.length), { radial: 9 }), { color: (p) => {
    const eye = nz.n3(p.x * 5.5, p.y * 2.4, p.z * 5.5), lent = nz.n3(p.x * 26, p.y * 9, p.z * 26);
    let c = vary(white, 1, nz.n3(p.x * 18, p.y * 2, p.z * 18) * 0.05);
    if (eye > 0.4) c = mix(c, black, smooth(0.4, 0.5, eye));
    else if (lent > 0.62) c = mix(c, grey, 0.6);
    if (p.y < foot) c = mix(c, black, smooth(foot, foot * 0.3, p.y + nz.n3(p.x * 9, p.y * 4, p.z * 9) * 0.3) * 0.9);
    return c;
  }, sway: (p) => smooth(4, h, p.y) * 0.5 }));
  const leaf = pal.leaf, cs = [];
  for (let i = 0; i < 14; i++) {
    const t = 0.36 + i / 14 * 0.62, p = pts[Math.round(t * (pts.length - 1))], a = r() * TAU, d = R(r, 0.4, 1.2) * (1.2 - t * 0.6);
    if (i % 2 === 0) parts.push(barkPart(tube([p.clone(), V(p.x + Math.cos(a) * d, p.y + 0.4, p.z + Math.sin(a) * d)], [0.04, 0.015], { radial: 4 }), ctx, white, { sway: 4 }));
    cs.push([p.x + Math.cos(a) * d, p.y + R(r, 0.1, 0.6), p.z + Math.sin(a) * d, R(r, 0.65, 1.05) * (1.3 - t * 0.5)]);
  }
  cs.push([top.x, top.y + 0.4, top.z, 0.7]);
  cs.forEach((c, i) => { for (let k = 0; k < 2; k++) { const a = r() * TAU, o = k ? c[3] * 0.55 : 0;
    parts.push(leafPart(place(blob(c[3] * (k ? 0.6 : 0.8), { detail: 1, amp: 0.42, freq: 2.3, noise: nz, off: i * 3.3 + k * 1.7 + ctx.v * 9, sy: 0.85 }), { x: c[0] + Math.cos(a) * o, y: c[1] + (k ? R(r, -0.2, 0.3) : 0), z: c[2] + Math.sin(a) * o, ry: r() * TAU }), ctx, pickC(r, leaf), c[1] + c[3], { flat: false })); } });
  return merge(parts);
}
// hanging strands (willow curtains, ivy): thin ribbons falling from a point, lighter toward the tips
function strands(ctx, from, n, len, spread, col, tip, opts = {}) {
  const { r } = ctx; const out = [];
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * spread, L = len * R(r, 0.55, 1.1);
    const x = from.x + Math.cos(a) * d, z = from.z + Math.sin(a) * d, y = from.y + R(r, -0.3, 0.2);
    const out1 = R(r, 0.05, 0.25), pts = [];
    for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(V(x + Math.cos(a) * out1 * Math.sin(t * 1.5), y - L * t, z + Math.sin(a) * out1 * Math.sin(t * 1.5))); }
    const side = V(-Math.sin(a), 0, Math.cos(a));
    const g = strip(pts, (t) => (opts.w || 0.09) * (1 - t * 0.55) * (0.75 + 0.25 * Math.sin(t * 23 + i)), side);
    const c0 = vary(col, 1, R(r, -0.1, 0.06)).clone();
    out.push(part(g, { color: (p) => mix(c0, tip, smooth(y - L * 0.1, y - L, p.y) * 0.75 + 0.05), sway: (p) => 0.4 + smooth(y, y - L, p.y) * 1.4, ao: false }));
  }
  return out;
}

// a draped curtain of willow leaves: a curved sheet hanging from a limb tip, ragged at the hem, striped light and dark
function curtain(ctx, at, rad, a0, span, len, col, tip) {
  const { r, nz } = ctx;
  const cols = 9, rows = 6, pos = [], idx = [], cl = [];
  const lens = []; for (let i = 0; i <= cols; i++) lens.push(len * R(r, 0.55, 1.05));
  for (let i = 0; i <= cols; i++) {
    const a = a0 + (i / cols - 0.5) * span, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, rr = rad * (1 + t * 0.25), y = at.y - lens[i] * t;
      pos.push(at.x + ca * rr + nz.n3(i, j, 3) * 0.08, y, at.z + sa * rr + nz.n3(i, j, 7) * 0.08);
    }
  }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g = doubleSide(g.toNonIndexed());
  const top = at.y;
  return part(g, { color: (p) => {
    const ang = Math.atan2(p.z - at.z, p.x - at.x), stripe = nz.n3(ang * 14, p.y * 0.6, 1.3);
    let c = vary(col, 1, stripe * 0.2 - 0.06);
    return mix(c, tip, smooth(top - len * 0.15, top - len, p.y) * 0.7 + Math.max(0, stripe) * 0.15);
  }, sway: (p) => 0.3 + smooth(top, top - len, p.y) * 1.3, ao: false });
}
// weeping willow: a gnarled, leaning, twisting trunk splitting into arching limbs, curtains of yellow-green strands
function willow(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const lean = V(R(r, -1.2, 1.2), 0, R(r, -1.2, 1.2)), split = R(r, 2.4, 3.2);
  const fork = V(lean.x * 0.6, split, lean.z * 0.6);
  const pts = path(V(0, -0.3, 0), fork, V(R(r, -0.5, 0.5), 0, R(r, -0.5, 0.5)), 6);
  parts.push(barkPart(tube(pts, taper(0.62, 0.42, pts.length), { radial: 10, noise: nz, wob: 0.16 }), ctx, pal.bark, { moss: 1.6 }));
  parts.push(...rootFlare(ctx, pal.bark, 6, 1.3, 0.24, 0.6));
  const col = pal.willow || pal.leaf[0], tip = pal.willowTip || pal.leafLight;
  const nl = 3 + Math.floor(r() * 2);
  for (let i = 0; i < nl; i++) {
    const a = i / nl * TAU + R(r, -0.4, 0.4), out = R(r, 2.2, 3.6), up = R(r, 2.6, 4.2);
    const end = V(fork.x + Math.cos(a) * out, fork.y + up, fork.z + Math.sin(a) * out);
    const lp = path(fork.clone(), end, V(Math.cos(a) * -0.4, 0.8, Math.sin(a) * -0.4), 5);
    parts.push(barkPart(tube(lp, taper(0.3, 0.09, lp.length), { radial: 7, noise: nz, wob: 0.1 }), ctx, pal.bark, { sway: 5 }));
    // arching tips: thin branches bending over and down
    for (let k = 0; k < 3; k++) {
      const b = a + R(r, -0.8, 0.8), L = R(r, 1.6, 2.6);
      const e2 = end.clone().add(V(Math.cos(b) * L, R(r, 0.2, 0.7), Math.sin(b) * L));
      parts.push(barkPart(tube(path(end.clone(), e2, V(0, 0.6, 0), 3), [0.08, 0.05, 0.03, 0.015], { radial: 4 }), ctx, pal.bark, { sway: 5 }));
      const ca = Math.atan2(e2.z - end.z, e2.x - end.x);
      parts.push(curtain(ctx, e2.clone().add(V(0, 0.15, 0)), R(r, 0.7, 1.0), ca + R(r, -0.5, 0.5), R(r, 2.2, 3.2), R(r, 3.2, 4.8), col, tip));
      parts.push(leafPart(place(blob(0.95, { detail: 2, amp: 0.35, freq: 2, noise: nz, off: i * 4 + k + ctx.v, sy: 0.5 }), { x: e2.x, y: e2.y + 0.15, z: e2.z }), ctx, col, e2.y + 1, { flat: false }));
    }
    parts.push(curtain(ctx, end.clone().add(V(0, 0.1, 0)), 1.3, a, 3.4, R(r, 2.8, 3.8), vary(col, 1, -0.07).clone(), tip));
    parts.push(leafPart(place(blob(1.6, { detail: 2, amp: 0.3, freq: 1.8, noise: nz, off: i * 4 + ctx.v, sy: 0.5 }), { x: end.x, y: end.y + 0.3, z: end.z }), ctx, col, end.y + 1, { flat: false }));
  }
  return merge(parts);
}
// big rounded boulder wearing a thick cap of moss
function mossboulder(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const n = 1 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const rad = i === 0 ? R(r, 0.95, 1.25) : R(r, 0.45, 0.65), a = r() * TAU, d = i === 0 ? 0 : rad + 0.5;
    parts.push(part(place(blob(rad, { detail: 2, amp: 0.16, freq: 1.0, noise: nz, off: i * 5 + ctx.v * 3, sy: R(r, 0.7, 0.85), sx: R(r, 1.0, 1.25) }), { x: Math.cos(a) * d, y: rad * 0.42, z: Math.sin(a) * d, ry: r() * TAU }), { color: (p, nn) => {
      let c = vary(pal.rock, 1, nz.n3(p.x * 3, p.y * 3, p.z * 3) * 0.09 + nz.n3(p.x * 12, p.y * 12, p.z * 12) * 0.04);
      const m = smooth(-0.05, 0.55, nn.y + nz.n3(p.x * 1.4 + 3, p.y * 1.4, p.z * 1.4) * 0.5);
      return mix(c, vary(pal.moss, 1, nz.n3(p.x * 8, p.y * 8, p.z * 8) * 0.08), m * 0.95);
    } }));
  }
  return merge(parts);
}
// lupins / purple flower spikes in a clump
function lupine(ctx) {
  const { r, pal } = ctx; const parts = grassTuft(ctx, 8, 0.35, () => pickC(r, pal.grass));
  const cols = pal.lupine || [C('#8a5cc4'), C('#a77bd8')];
  for (let i = 0; i < 7; i++) {
    const a = r() * TAU, d = R(r, 0, 0.3), x = Math.cos(a) * d, z = Math.sin(a) * d, h = R(r, 0.35, 0.6);
    parts.push(part(tube([V(x, 0, z), V(x, h, z)], [0.012, 0.008], { radial: 3, capEnd: false }), { color: pal.grass[0], sway: 0.5, ao: false }));
    const cone = new THREE.ConeGeometry(0.045, 0.22, 5, 3); cone.deleteAttribute('uv');
    const fc = pickC(r, cols);
    parts.push(part(place(cone, { x, y: h + 0.08, z }), { flat: true, color: (p) => mix(fc, C('#efe4ff'), smooth(h + 0.05, h + 0.2, p.y) * 0.5), sway: 0.7, ao: false }));
  }
  return merge(parts);
}
// a low shrub turning red and orange (Whitewoods understory)
function redshrub(ctx) {
  const { r, nz, pal } = ctx; const cols = pal.shrub || [C('#b4442a'), C('#c9622c')], parts = [];
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 0.55, rad = R(r, 0.2, 0.34), y = R(r, 0.15, 0.55) * (1 - d);
    parts.push(leafPart(place(blob(rad, { detail: 1, amp: 0.45, freq: 2.2, noise: nz, off: i * 2.7 + ctx.v * 5, sy: 0.8 }), { x: Math.cos(a) * d, y: y + rad * 0.6, z: Math.sin(a) * d, ry: r() * TAU }), ctx, vary(pickC(r, cols), 1, R(r, -0.06, 0.06)).clone(), 1, { flat: true, sway: 0.3 }));
  }
  for (let i = 0; i < 6; i++) { const a = r() * TAU; parts.push(barkPart(tube([V(0, 0, 0), V(Math.cos(a) * 0.45, R(r, 0.4, 0.7), Math.sin(a) * 0.45)], [0.02, 0.008], { radial: 3 }), ctx, pal.barkDark)); }
  return merge(parts);
}
// cave mouth in a mossy rock mound, ivy hanging over the opening (Willow cave). Front (+z) faces the floor.
function cavemound(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const W = R(r, 3.4, 4.2), Hm = R(r, 3.4, 4.0);
  const rockC = (p, n) => {
    let c = vary(pal.rock, 1, nz.n3(p.x * 2, p.y * 2, p.z * 2) * 0.09 + nz.n3(p.x * 9, p.y * 9, p.z * 9) * 0.04);
    return mix(c, pal.moss, smooth(0.1, 0.7, n.y + nz.n3(p.x * 1.3, p.y, p.z * 1.3) * 0.6) * 0.9);
  };
  // the mound: big blobs left, right, over and behind the opening
  const lumps = [[-W * 0.62, 1.2, 0.2, 1.7], [W * 0.62, 1.1, 0.1, 1.6], [0, Hm - 0.6, -0.3, 1.5], [-W * 0.35, Hm - 1.0, 0.2, 1.2], [W * 0.38, Hm - 1.1, 0.2, 1.2],
    [0, 1.6, -2.0, 2.4], [-W * 0.75, 0.6, -1.6, 1.6], [W * 0.8, 0.6, -1.4, 1.7], [-W * 0.95, 0.4, 0.9, 0.8], [W * 0.95, 0.35, 1.0, 0.75]];
  lumps.forEach(([x, y, z, rad], i) => parts.push(part(place(blob(rad, { detail: 1, amp: 0.22, freq: 1.3, noise: nz, off: i * 3 + ctx.v * 5, sy: 0.85 }), { x, y, z, ry: r() * TAU }), { flat: true, color: rockC })));
  // stones framing the arch
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (i / 8), x = Math.cos(a) * 1.25, y = Math.sin(a) * 1.75 + 0.15;
    parts.push(part(place(blob(R(r, 0.32, 0.45), { detail: 0, amp: 0.2, noise: nz, off: i * 2.1 }), { x, y, z: 1.05, ry: r() * TAU }), { flat: true, color: rockC }));
  }
  // the dark way in: an arched opening and a short tunnel going back into the rock
  const shape = new THREE.Shape(); shape.moveTo(-1.05, 0); shape.lineTo(1.05, 0);
  for (let i = 0; i <= 12; i++) { const a = Math.PI * (i / 12); shape.lineTo(Math.cos(a) * 1.05, Math.sin(a) * 1.55 + 0.05); }
  const dark = C('#0b0907'), dim = C('#2a241d');
  const tun = new THREE.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: false, curveSegments: 6 });
  tun.translate(0, 0, -1.6);
  // turn the tunnel inside out (we see its inner walls), dark toward the back
  const ti = tun.index ? tun.toNonIndexed() : tun; const A = ti.attributes.position.array;
  for (let i = 0; i < A.length; i += 9) for (let k = 0; k < 3; k++) { const t = A[i + 3 + k]; A[i + 3 + k] = A[i + 6 + k]; A[i + 6 + k] = t; }
  ti.deleteAttribute('normal'); ti.computeVertexNormals();
  parts.push(part(ti, { color: (p) => mix(dim, dark, smooth(0.8, -1.2, p.z)), ao: false }));
  // ivy and moss strands over the top of the opening
  parts.push(...strands(ctx, V(0, 2.1, 1.1), 10, 1.0, 1.0, pal.moss, pal.leafLight, { w: 0.06 }));
  parts.push(...strands(ctx, V(-1.6, 2.8, 0.6), 6, 1.6, 0.6, pal.moss, pal.leafLight, { w: 0.06 }));
  parts.push(...strands(ctx, V(1.6, 2.7, 0.6), 6, 1.6, 0.6, pal.moss, pal.leafLight, { w: 0.06 }));
  return merge(parts);
}
// a small brook: a ribbon of water stepping down between mossy stones, foam where it falls
function brook(ctx) {
  const { r, nz, pal } = ctx; const parts = [];
  const water = pal.water || C('#7f9aa3'), foam = pal.foam || C('#e8f0f0');
  const L = 5.2, n = 16, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V(Math.sin(t * 3.1 + ctx.v) * 0.7, 0, -L / 2 + L * t)); }
  const pos = [], idx = [], fall = (t) => (t > 0.33 && t < 0.38) || (t > 0.68 && t < 0.72);
  pts.forEach((p, i) => {
    const t = i / n, w = 0.45 + 0.18 * Math.sin(t * 9 + ctx.v), y = 0.06 - t * 0.0 + (t < 0.35 ? 0.12 : t < 0.7 ? 0.06 : 0);
    pos.push(p.x - w, y, p.z, p.x + w, y, p.z);
  });
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  parts.push(part(g, { color: (p) => { const t = (p.z + L / 2) / L; const f = fall(t) ? 0.85 : Math.max(0, nz.n3(p.x * 5, 0, p.z * 3) - 0.35) * 1.2; return mix(water, foam, f); }, ao: false, glow: 0.15 }));
  // stones along both banks
  pts.forEach((p, i) => { if (i % 2) return; for (const sd of [-1, 1]) { const rad = R(r, 0.16, 0.38); parts.push(part(place(blob(rad, { detail: 1, amp: 0.25, noise: nz, off: i * 3 + sd }), { x: p.x + sd * R(r, 0.5, 0.75), y: rad * 0.3, z: p.z + R(r, -0.2, 0.2), sy: 0.7 }), { flat: true, color: stoneColor(ctx, pal.rock) })); } });
  for (const t of [0.35, 0.7]) { const p = pts[Math.round(t * n)]; parts.push(part(place(blob(0.32, { detail: 1, amp: 0.2, noise: nz, off: t * 9 }), { x: p.x, y: 0.05, z: p.z - 0.05, sx: 1.8, sy: 0.4 }), { flat: true, color: stoneColor(ctx, pal.rock) })); }
  return merge(parts);
}

export const MODELS = { oak, birch, pine, beech, deadtree, sapling, gianttree, shrine, standing, outcrop, boulder, rocks, pebbles, cairn,
  tallpine, aspen, willow, mossboulder, lupine, redshrub, cavemound, brook,
  log, hollowlog, fallentree, stump, roots, twigs, bush, berrybush, fern, tallgrass, clover, flowers, mushrooms, glowshrooms, tinyshroom, leafpile };

// ---- shell pieces (far ring, ground cover) ----------------------------------------------------------------------------
export function farTree(ctx, kind) {
  const { nz, pal } = ctx; const parts = [];
  const col = pal.far[kind === 'pine' || kind === 'tallpine' ? 1 : 0];
  if (kind === 'tallpine') {      // tall bare trunk, a narrow ragged crown high up
    parts.push(part(place(new THREE.CylinderGeometry(0.16, 0.42, 12, 5, 1, true), { y: 6 }), { color: (p) => vary(pal.redBark || pal.barkDark, 1, -0.1) }));
    for (let i = 0; i < 4; i++) parts.push(part(place(new THREE.ConeGeometry(1.9 - i * 0.4, 2.6, 6, 1, true), { y: 9 + i * 1.9 }), { flat: true, color: (p, n) => vary(col, 1, n.y * 0.05) }));
  } else if (kind === 'birch') {  // white trunk, golden crown
    parts.push(part(place(new THREE.CylinderGeometry(0.1, 0.2, 8, 5, 1, true), { y: 4 }), { color: C('#d9d3c6') }));
    parts.push(part(place(blob(1.9, { detail: 0, amp: 0.3, noise: nz, off: 4, sy: 1.25 }), { y: 7.4 }), { flat: true, color: (p, n) => vary(col, 1, n.y * 0.07) }));
    parts.push(part(place(blob(1.3, { detail: 0, amp: 0.3, noise: nz, off: 7 }), { y: 5.8, x: 0.8 }), { flat: true, color: (p, n) => vary(col, 1, n.y * 0.07) }));
  } else if (kind === 'willow') { // drooping dome
    parts.push(part(place(new THREE.CylinderGeometry(0.25, 0.4, 3, 5, 1, true), { y: 1.5 }), { color: pal.barkDark }));
    const d = new THREE.SphereGeometry(3.2, 9, 6, 0, TAU, 0, Math.PI * 0.62); d.deleteAttribute('uv');
    parts.push(part(place(d, { y: 2.2, sy: 1.15 }), { flat: true, color: (p, n) => vary(col, 1, (p.y - 3) * 0.04) }));
  } else parts.push(part(place(new THREE.CylinderGeometry(0.12, 0.25, 3, 5, 1, true), { y: 1.5 }), { color: pal.barkDark }));
  if (kind === 'tallpine' || kind === 'birch' || kind === 'willow') { /* done */ }
  else if (kind === 'pine') {
    for (let i = 0; i < 3; i++) parts.push(part(place(new THREE.ConeGeometry(2.0 - i * 0.55, 3.2, 7, 1, true), { y: 3 + i * 2.1 }), { flat: true, color: (p, n) => vary(col, 1, n.y * 0.05) }));
  } else {
    parts.push(part(place(blob(2.3, { detail: 0, amp: 0.25, noise: nz, off: 4, sy: 1.1 }), { y: 5 }), { flat: true, color: (p, n) => vary(col, 1, n.y * 0.06) }));
    parts.push(part(place(blob(1.6, { detail: 0, amp: 0.25, noise: nz, off: 8 }), { y: 6.4, x: 0.9, z: 0.3 }), { flat: true, color: (p, n) => vary(col, 1, n.y * 0.06) }));
    parts.push(part(place(blob(1.4, { detail: 0, amp: 0.25, noise: nz, off: 12 }), { y: 4.6, x: -1.0, z: -0.4 }), { flat: true, color: (p, n) => vary(col, 1, n.y * 0.06) }));
  }
  const g = merge(parts);
  const S = g.attributes.aSway; for (let i = 0; i < S.count; i++) S.setX(i, 0);
  return g;
}
export function coverTuft(ctx) {
  // one short grass tuft (white, tinted per instance): single-segment blades, lighter at the tips
  const { r } = ctx; const parts = [];
  for (let i = 0; i < 6; i++) {
    const a = r() * TAU, d = R(r, 0, 0.18), hh = 0.26 * R(r, 0.6, 1.1), b = r() * TAU, dir = V(Math.cos(b), 0, Math.sin(b));
    const x = Math.cos(a) * d, z = Math.sin(a) * d, lean = R(r, 0.05, 0.16);
    const g = strip([V(x, 0, z), V(x + dir.x * lean, hh, z + dir.z * lean)], (t) => 0.03 * (1 - t) + 0.002, V(-dir.z, 0, dir.x));
    parts.push(part(g, { color: (p) => C('#ffffff').multiplyScalar(0.78 + 0.4 * p.y / 0.28), sway: (p) => p.y / 0.28, ao: false }));
  }
  return merge(parts);
}
