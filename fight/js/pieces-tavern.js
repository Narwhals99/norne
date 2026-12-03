// Tavern / inn kit pieces, built in code from Jake's "Tavern" and "Inn" reference pictures: heavy timber, iron candle
// wheels, a stone fireplace, a bar with bottle shelves, red banners with gold emblems, round and long tables with mugs
// and candles, barrels, carpeted stairs. Same rules as the forest pieces: (ctx) -> BufferGeometry standing on y = 0.
// Wall pieces have the wall at z = 0 and reach toward +z (the room); the generator turns them to face the floor.
import * as THREE from 'three';
import { part, merge, tube, V, rough, place, vary, mix, smooth, C, blob, doubleSide } from './geo.js';

const TAU = Math.PI * 2;
const R = (r, a, b) => a + (b - a) * r();
const pickC = (r, list) => list[Math.floor(r() * list.length)];

// ---- building blocks ----------------------------------------------------------------------------------------------------
// wood with grain running along `axis` ('x' | 'y' | 'z')
function woodC(ctx, base, axis = 'x', k = 1) {
  const { nz } = ctx;
  return (p) => {
    const a = axis === 'x' ? [p.x * 0.6, p.y * 14, p.z * 14] : axis === 'y' ? [p.x * 14, p.y * 0.6, p.z * 14] : [p.x * 14, p.y * 14, p.z * 0.6];
    return vary(base, 1, (nz.n3(a[0], a[1], a[2]) * 0.09 + nz.n3(p.x * 3, p.y * 3, p.z * 3) * 0.05) * k);
  };
}
function box(w, h, d, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = {}, seg = [1, 1, 1]) {
  const g = new THREE.BoxGeometry(w, h, d, seg[0], seg[1], seg[2]); return place(g, { x, y, z, rx, ry, rz });
}
function cyl(r0, r1, h, rad, at = {}) { const g = new THREE.CylinderGeometry(r0, r1, h, rad, 1); return place(g, at); }
const wpart = (ctx, geo, base, axis, opts = {}) => part(geo, { flat: true, color: woodC(ctx, base, axis), ao: opts.ao, sway: 0 });
const solid = (geo, c, opts = {}) => part(geo, Object.assign({ flat: true, color: c }, opts));
// a candle with a glowing flame
function candle(ctx, x, y, z, h = 0.12, rad = 0.025) {
  const { pal } = ctx;
  return [solid(cyl(rad, rad * 1.1, h, 6, { x, y: y + h / 2, z }), vary(pal.wax, 1, R(ctx.r, -0.05, 0.03)).clone(), { ao: false }),
    part(place(new THREE.ConeGeometry(rad * 0.7, rad * 2.6, 5), { x, y: y + h + rad * 1.2, z }), { color: pal.flame, glow: 1, ao: false })];
}
function mug(ctx, x, y, z) {
  const { r, pal } = ctx; const c = pickC(r, [pal.pewter, pal.woodLight, pal.brass]);
  return [solid(cyl(0.045, 0.04, 0.12, 7, { x, y: y + 0.06, z }), c), solid(place(new THREE.TorusGeometry(0.03, 0.009, 4, 6, Math.PI), { x: x + 0.045, y: y + 0.065, z, rz: -Math.PI / 2 }), c)];
}
function bottle(ctx, x, y, z, s = 1) {
  const { r, pal } = ctx; const c = pickC(r, pal.glass), h = R(r, 0.22, 0.32) * s;
  return [part(cyl(0.04 * s, 0.045 * s, h * 0.65, 6, { x, y: y + h * 0.33, z }), { color: c, glow: 0.12, ao: false }),
    part(cyl(0.014 * s, 0.03 * s, h * 0.35, 5, { x, y: y + h * 0.82, z }), { color: c, glow: 0.12, ao: false })];
}
function plate(ctx, x, y, z, food = true) {
  const { r, pal } = ctx; const out = [solid(cyl(0.13, 0.1, 0.025, 9, { x, y: y + 0.013, z }), pal.pewter)];
  if (food) for (let i = 0; i < 4; i++) out.push(solid(place(new THREE.IcosahedronGeometry(R(r, 0.03, 0.05), 0), { x: x + R(r, -0.06, 0.06), y: y + 0.04, z: z + R(r, -0.06, 0.06) }), pickC(r, pal.food), { ao: false }));
  return out;
}
function barrelGeo(ctx, h = 0.95, rad = 0.36, x = 0, y = 0, z = 0, lying = false) {
  const { pal, nz } = ctx; const parts = [];
  const g = new THREE.CylinderGeometry(rad * 0.86, rad * 0.86, h, 12, 6, false);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const yy = P.getY(i) / (h / 2), k = 1 + 0.16 * (1 - yy * yy); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
  g.computeVertexNormals();
  const at = lying ? { x, y: y + rad, z, rz: Math.PI / 2 } : { x, y: y + h / 2, z };
  parts.push(part(place(g, at), { flat: false, color: (p) => { const a = Math.atan2(p.z - z, p.x - x); return vary(pal.wood, 1, ((Math.round(a / TAU * 16) % 2) ? 0.05 : -0.03) + nz.n3(p.x * 2, p.y * 9, p.z * 2) * 0.05); } }));
  for (const t of [-0.36, -0.1, 0.1, 0.36]) {
    const ring = new THREE.TorusGeometry(rad * (1 + 0.16 * (1 - (t * 2) ** 2)) * 0.87, 0.018, 4, 14); ring.rotateX(Math.PI / 2); ring.translate(0, t * h, 0);
    if (lying) ring.rotateZ(Math.PI / 2);
    parts.push(solid(place(ring, lying ? { x, y: y + rad, z } : { x, y: y + h / 2, z }), pal.iron));
  }
  const lid = new THREE.CircleGeometry(rad * 0.86, 12); lid.rotateX(-Math.PI / 2); lid.translate(0, h / 2 + 0.002, 0);
  if (lying) lid.rotateZ(Math.PI / 2);
  parts.push(solid(place(lid, lying ? { x, y: y + rad, z } : { x, y: y + h / 2, z }), vary(pal.woodLight, 1, -0.05).clone()));
  return parts;
}
function chairGeo(ctx, x, z, ry, tipped = false) {
  const { pal, r } = ctx; const parts = [], wc = vary(pal.wood, 1, R(r, -0.05, 0.05)).clone();
  const g = [];
  g.push(box(0.46, 0.05, 0.44, { y: 0.46 }));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.push(box(0.045, 0.46, 0.045, { x: sx * 0.19, y: 0.23, z: sz * 0.18 }));
  for (const sx of [-1, 1]) g.push(box(0.045, 0.55, 0.045, { x: sx * 0.19, y: 0.74, z: -0.2 }));
  for (const yy of [0.66, 0.86, 0.98]) g.push(box(0.42, 0.06, 0.03, { y: yy, z: -0.2 }));
  for (const geo of g) { place(geo, tipped ? { rx: -Math.PI / 2 + 0.15, y: 0.22, z: 0.2 } : {}); place(geo, { x, z, ry }); parts.push(wpart(ctx, geo, wc, 'y')); }
  return parts;
}
function stoolGeo(ctx, x, z) {
  const { pal } = ctx;
  const parts = [wpart(ctx, cyl(0.2, 0.2, 0.06, 9, { x, y: 0.5, z }), pal.wood, 'x')];
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; parts.push(wpart(ctx, place(new THREE.CylinderGeometry(0.025, 0.03, 0.52, 5), { x: x + Math.cos(a) * 0.13, y: 0.25, z: z + Math.sin(a) * 0.13, rz: Math.cos(a) * 0.12, rx: -Math.sin(a) * 0.12 }), pal.woodDark, 'y')); }
  return parts;
}

// ---- free-standing pieces ---------------------------------------------------------------------------------------------
function roundtable(ctx) {
  const { r, pal } = ctx; const parts = [];
  const rad = R(r, 0.6, 0.75);
  parts.push(wpart(ctx, cyl(rad, rad, 0.07, 14, { y: 0.76 }), pal.woodLight, 'x'));
  parts.push(wpart(ctx, cyl(rad * 0.98, rad * 0.98, 0.05, 14, { y: 0.71 }), pal.woodDark, 'x'));
  parts.push(wpart(ctx, cyl(0.08, 0.1, 0.7, 7, { y: 0.36 }), pal.wood, 'y'));
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; parts.push(wpart(ctx, box(0.55, 0.07, 0.09, { x: Math.cos(a) * 0.26, y: 0.04, z: Math.sin(a) * 0.26, ry: -a }), pal.woodDark, 'x')); }
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) { const a = i / n * TAU + R(r, -0.3, 0.3), d = rad + 0.3, ry = -a - Math.PI / 2 + R(r, -0.3, 0.3), tip = r() < 0.12;
    parts.push(...chairGeo(ctx, Math.cos(a) * d, Math.sin(a) * d, ry, tip));
    if (!tip && ctx.seats) ctx.seats.push([Math.cos(a) * d, 0.49, Math.sin(a) * d, ry, 0.79]); }   // a seat: x, seat top, z, facing, table top
  for (let i = 0; i < 3; i++) { const a = r() * TAU, d = R(r, 0.1, rad - 0.15); parts.push(...mug(ctx, Math.cos(a) * d, 0.795, Math.sin(a) * d)); }
  parts.push(...plate(ctx, R(r, -0.2, 0.2), 0.795, R(r, -0.2, 0.2)));
  if (r() < 0.8) { parts.push(solid(cyl(0.05, 0.06, 0.03, 8, { y: 0.81, x: 0.05 }), pal.brass)); parts.push(...candle(ctx, 0.05, 0.825, 0, R(r, 0.08, 0.16), 0.03)); }
  return merge(parts);
}
function longtable(ctx) {
  const { r, pal } = ctx; const parts = [];
  const L = R(r, 2.2, 2.8);
  for (let i = 0; i < 4; i++) parts.push(wpart(ctx, box(L, 0.07, 0.22, { y: 0.78, z: -0.33 + i * 0.22 }), vary(pal.woodLight, 1, R(r, -0.06, 0.04)).clone(), 'x'));
  for (const sx of [-1, 1]) { parts.push(wpart(ctx, box(0.1, 0.74, 0.7, { x: sx * (L / 2 - 0.25), y: 0.37 }), pal.wood, 'y')); parts.push(wpart(ctx, box(0.12, 0.1, 0.9, { x: sx * (L / 2 - 0.25), y: 0.05 }), pal.woodDark, 'z')); }
  parts.push(wpart(ctx, box(L - 0.6, 0.08, 0.08, { y: 0.25 }), pal.woodDark, 'x'));
  for (const sz of [-1, 1]) {      // benches
    parts.push(wpart(ctx, box(L - 0.1, 0.06, 0.3, { y: 0.46, z: sz * 0.72 }), pal.wood, 'x'));
    for (const sx of [-1, 1]) parts.push(wpart(ctx, box(0.07, 0.44, 0.26, { x: sx * (L / 2 - 0.3), y: 0.22, z: sz * 0.72 }), pal.woodDark, 'y'));
  }
  if (ctx.seats) for (const sz of [-1, 1]) { const k = Math.max(2, Math.floor((L - 0.4) / 0.62)); for (let i = 0; i < k; i++) ctx.seats.push([-(L - 0.5) / 2 + (L - 0.5) * (i + 0.5) / k, 0.49, sz * 0.72, sz < 0 ? 0 : Math.PI, 0.815]); }
  const n = 4 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) parts.push(...mug(ctx, R(r, -L / 2 + 0.2, L / 2 - 0.2), 0.815, R(r, -0.3, 0.3)));
  for (let i = 0; i < 2; i++) parts.push(...plate(ctx, R(r, -L / 2 + 0.3, L / 2 - 0.3), 0.815, R(r, -0.2, 0.2), r() < 0.8));
  if (r() < 0.6) parts.push(...bottle(ctx, R(r, -0.5, 0.5), 0.815, R(r, -0.15, 0.15)));
  for (const x of [-L / 4, L / 4]) if (r() < 0.75) { parts.push(solid(cyl(0.05, 0.06, 0.03, 8, { x, y: 0.83 }), pal.brass)); parts.push(...candle(ctx, x, 0.845, 0, R(r, 0.1, 0.2), 0.03)); }
  return merge(parts);
}
function barrels(ctx) {
  const { r } = ctx; const parts = [];
  const n = 2 + Math.floor(r() * 2);
  parts.push(...barrelGeo(ctx, 0.95, 0.36, 0, 0, 0));
  if (n > 1) parts.push(...barrelGeo(ctx, 0.9, 0.34, 0.68, 0, R(r, -0.15, 0.15)));
  if (n > 2) parts.push(...(r() < 0.5 ? barrelGeo(ctx, 0.8, 0.3, 0.34, 0, 0.6, true) : barrelGeo(ctx, 0.85, 0.32, 0.32, 0.95, 0.1)));
  if (r() < 0.6) parts.push(...mug(ctx, 0.05, 0.96, 0.05));
  return merge(parts);
}
function crates(ctx) {
  const { r, pal } = ctx; const parts = [];
  const crate = (sz, x, y, z, ry) => {
    const c = vary(pal.woodLight, 1, R(r, -0.12, 0.02)).clone(), d = vary(c, 1, -0.14).clone();
    const g = []; g.push([box(sz, sz, sz, { y: sz / 2 }), d, 'x']);
    for (const sx of [-1, 1]) for (const sz2 of [-1, 1]) g.push([box(0.07, sz + 0.01, 0.07, { x: sx * (sz / 2 - 0.03), y: sz / 2, z: sz2 * (sz / 2 - 0.03) }), c, 'y']);
    for (const yy of [0.035, sz - 0.035]) for (const sz2 of [-1, 1]) { g.push([box(sz + 0.01, 0.07, 0.07, { y: yy, z: sz2 * (sz / 2 - 0.03) }), c, 'x']); g.push([box(0.07, 0.07, sz + 0.01, { y: yy, x: sz2 * (sz / 2 - 0.03) }), c, 'z']); }
    for (const sz2 of [-1, 1]) g.push([box(sz * 1.25, 0.07, 0.05, { y: sz / 2, z: sz2 * (sz / 2 + 0.005), rz: Math.PI / 4 * sz2 }), c, 'x']);
    for (const [geo, col, ax] of g) parts.push(wpart(ctx, place(geo, { ry, x, y, z }), col, ax));
  };
  crate(0.7, 0, 0, 0, R(r, -0.2, 0.2)); crate(0.6, 0.74, 0, 0.1, R(r, -0.3, 0.3));
  if (r() < 0.7) crate(0.5, 0.2, 0.7, 0.05, R(r, -0.4, 0.4));
  if (r() < 0.5) parts.push(...barrelGeo(ctx, 0.8, 0.3, -0.72, 0, 0.3));
  return merge(parts);
}
function chairs(ctx) {
  const { r } = ctx; const parts = [];
  parts.push(...chairGeo(ctx, 0, 0, r() * TAU, r() < 0.3));
  if (r() < 0.6) parts.push(...stoolGeo(ctx, 0.7, 0.3));
  else parts.push(...chairGeo(ctx, 0.65, 0.2, r() * TAU));
  return merge(parts);
}
function post(ctx) {        // a heavy timber post with a carved bracket, a lantern hook, maybe a notice
  const { r, pal } = ctx; const parts = [];
  parts.push(wpart(ctx, box(0.32, 4.9, 0.32, { y: 2.45 }, [1, 4, 1]), pal.wood, 'y'));
  parts.push(wpart(ctx, box(0.42, 0.3, 0.42, { y: 0.15 }), pal.woodDark, 'y'));
  for (const a of [Math.PI / 2, -Math.PI / 2]) parts.push(wpart(ctx, place(box(0.12, 0.9, 0.14, { y: 4.35, z: 0.4, rx: 0.8 }), { ry: a }), pal.woodDark, 'y'));
  if (r() < 0.7) {     // a hanging lantern
    parts.push(solid(place(new THREE.TorusGeometry(0.06, 0.012, 4, 8), { y: 2.85, z: 0.22 }), pal.iron));
    parts.push(...lanternGeo(ctx, 0, 2.35, 0.25));
  }
  if (r() < 0.5) parts.push(solid(box(0.36, 0.28, 0.012, { y: 1.55, z: 0.167, rz: R(r, -0.12, 0.12) }), C('#d8c8a0'), { ao: false }));
  return merge(parts);
}
function lanternGeo(ctx, x, y, z) {
  const { pal } = ctx; const parts = [];
  parts.push(solid(cyl(0.1, 0.12, 0.05, 6, { x, y: y + 0.42, z }), pal.iron));
  parts.push(solid(place(new THREE.ConeGeometry(0.11, 0.12, 6), { x, y: y + 0.5, z }), pal.iron));
  parts.push(solid(cyl(0.11, 0.11, 0.04, 6, { x, y: y + 0.02, z }), pal.iron));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; parts.push(solid(box(0.015, 0.38, 0.015, { x: x + Math.cos(a) * 0.1, y: y + 0.22, z: z + Math.sin(a) * 0.1 }), pal.iron)); }
  parts.push(part(cyl(0.085, 0.085, 0.34, 6, { x, y: y + 0.21, z }), { color: pal.lampGlass, glow: 0.9, ao: false }));
  return parts;
}
function stoolsrow(ctx) { const { r } = ctx; const parts = []; const n = 2 + Math.floor(r() * 2); for (let i = 0; i < n; i++) parts.push(...stoolGeo(ctx, i * 0.6 - (n - 1) * 0.3, R(r, -0.1, 0.1))); return merge(parts); }
function rug(ctx) {
  const { r, pal } = ctx; const W = R(r, 1.8, 2.6), D = R(r, 1.2, 1.6);
  const base = pickC(r, pal.rug), edge = pal.gold, dark = vary(base, 1, -0.18).clone();
  const g = new THREE.PlaneGeometry(W, D, 24, 16); g.rotateX(-Math.PI / 2); g.translate(0, 0.012, 0);
  const parts = [part(g, { flat: false, ao: false, color: (p) => {
    const u = Math.abs(p.x) / (W / 2), v = Math.abs(p.z) / (D / 2), e = Math.max(u, v);
    if (e > 0.9) return dark; if (e > 0.82) return mix(edge, dark, 0.35);
    const pat = Math.sin(p.x * 9) * Math.sin(p.z * 9) + Math.sin((p.x + p.z) * 4);
    return pat > 0.9 ? mix(edge, base, 0.3) : pat < -0.9 ? dark : base;
  } })];
  for (const sx of [-1, 1]) for (let i = 0; i < 14; i++) parts.push(solid(box(0.012, 0.004, 0.08, { x: sx * (W / 2 + 0.04), y: 0.012, z: -D / 2 + 0.05 + i * (D - 0.1) / 13 }), C('#d9c9a0'), { ao: false }));
  return merge(parts);
}
function hay(ctx) {    // sacks and a crate of apples (floor clutter by the bar or kitchen door)
  const { r, pal, nz } = ctx; const parts = [];
  for (let i = 0; i < 2 + Math.floor(r() * 2); i++) parts.push(part(place(blob(0.26, { detail: 1, amp: 0.18, noise: nz, off: i * 3, sy: 1.3 }), { x: i * 0.42 - 0.3, y: 0.3, z: R(r, -0.1, 0.1), rz: R(r, -0.25, 0.25) }), { color: (p) => vary(pal.sack, 1, nz.n3(p.x * 8, p.y * 8, p.z * 8) * 0.06) }));
  return merge(parts);
}

// ---- wall pieces (wall at z = 0, facing +z) ---------------------------------------------------------------------------
function bar(ctx) {
  const { r, pal } = ctx; const parts = [];
  const W = R(r, 3.6, 4.2), cz = 1.5;
  // counter: panelled front, thick top
  parts.push(wpart(ctx, box(W, 1.0, 0.6, { y: 0.5, z: cz }), pal.woodDark, 'x'));
  for (let i = 0; i < Math.floor(W / 0.6); i++) parts.push(wpart(ctx, box(0.46, 0.7, 0.03, { x: -W / 2 + 0.33 + i * 0.6, y: 0.5, z: cz + 0.31 }), pal.wood, 'y'));
  parts.push(wpart(ctx, box(W + 0.2, 0.08, 0.78, { y: 1.04, z: cz + 0.05 }), pal.woodLight, 'x'));
  parts.push(solid(box(W, 0.05, 0.05, { y: 0.15, z: cz + 0.38 }), pal.brass));       // foot rail
  for (let i = 0; i < 5; i++) parts.push(...mug(ctx, R(r, -W / 2 + 0.3, W / 2 - 0.3), 1.08, cz + R(r, -0.1, 0.2)));
  parts.push(...barrelGeo(ctx, 0.8, 0.3, W / 2 - 0.4, 1.08, cz - 0.05, true));
  // back shelves full of bottles, mugs hanging under the top shelf
  parts.push(wpart(ctx, box(W, 2.6, 0.08, { y: 1.3, z: 0.05 }), vary(pal.woodDark, 1, -0.06).clone(), 'y'));
  for (const yy of [1.1, 1.65, 2.2, 2.75]) {
    parts.push(wpart(ctx, box(W - 0.1, 0.05, 0.36, { y: yy, z: 0.24 }), pal.wood, 'x'));
    for (let x = -W / 2 + 0.2; x < W / 2 - 0.15; x += R(r, 0.11, 0.2)) parts.push(...bottle(ctx, x, yy + 0.025, R(r, 0.14, 0.32), R(r, 0.8, 1.1)));
  }
  for (const sx of [-1, 1]) parts.push(wpart(ctx, box(0.12, 2.9, 0.42, { x: sx * W / 2, y: 1.45, z: 0.21 }), pal.wood, 'y'));
  for (let x = -W / 2 + 0.3; x < W / 2 - 0.2; x += 0.28) parts.push(...mug(ctx, x, 2.42, 0.42).map((g) => place(g, { rz: 0 })));
  parts.push(...lanternGeo(ctx, -W / 2 + 0.35, 1.08, cz));
  return merge(parts);
}
function fireplace(ctx) {
  const { r, pal, nz } = ctx; const parts = [];
  const W = R(r, 2.8, 3.4), sc = (p, n) => vary(pal.stone, 1, nz.n3(p.x * 4, p.y * 4, p.z * 4) * 0.1 + nz.n3(p.x * 13, p.y * 13, p.z * 13) * 0.04 - (p.y > 1.4 && p.z > 0.4 && p.y < 1.9 ? 0.15 : 0));
  // chimney breast of rough stone blocks
  for (let y = 0; y < 5.4; y += 0.36) for (let x = -W / 2; x < W / 2 - 0.05; ) {
    const w = R(r, 0.35, 0.7), ww = Math.min(w, W / 2 - x);
    const inOpening = y < 1.4 && Math.abs(x + ww / 2) < 0.95;
    if (!inOpening) parts.push(part(rough(box(ww - 0.03, 0.33, y < 1.9 ? 1.0 : 0.7, { x: x + ww / 2, y: y + 0.17, z: y < 1.9 ? 0.5 : 0.35 }, [2, 1, 2]), 0.025, nz, 4), { flat: true, color: sc }));
    x += ww;
  }
  // arch stones over the opening, hearth, mantel
  for (let i = 0; i <= 6; i++) { const a = Math.PI * i / 6; parts.push(part(rough(box(0.28, 0.3, 1.02, { x: Math.cos(a) * 1.0, y: 1.25 + Math.sin(a) * 0.32, z: 0.5, rz: a - Math.PI / 2 }), 0.02, nz, 5), { flat: true, color: sc })); }
  parts.push(part(rough(box(W + 0.4, 0.18, 1.5, { y: 0.09, z: 0.75 }, [3, 1, 2]), 0.02, nz, 3), { flat: true, color: (p, n) => vary(sc(p, n), 1, -0.08) }));
  parts.push(wpart(ctx, box(W + 0.3, 0.16, 0.5, { y: 1.95, z: 1.02 }), pal.woodDark, 'x'));
  // inside: soot, logs, fire
  parts.push(solid(box(1.8, 1.4, 0.05, { y: 0.7, z: 0.03 }), C('#16100c'), { ao: false }));
  for (let i = 0; i < 3; i++) parts.push(wpart(ctx, place(cyl(0.08, 0.08, 1.0, 6), { y: 0.3 + (i === 2 ? 0.12 : 0), z: 0.45 + (i - 1) * 0.12, rz: Math.PI / 2, ry: R(r, -0.3, 0.3) }), C('#4a3020'), 'x'));
  for (let i = 0; i < 7; i++) { const x = R(r, -0.45, 0.45), h = R(r, 0.35, 0.75); parts.push(part(place(new THREE.ConeGeometry(R(r, 0.1, 0.17), h, 5), { x, y: 0.38 + h / 2, z: 0.45 + R(r, -0.1, 0.1) }), { color: mix(pal.fire, pal.flame, r()), glow: 1, ao: false })); }
  parts.push(part(box(1.3, 0.06, 0.5, { y: 0.21, z: 0.45 }), { color: C('#ff7a2a'), glow: 1, ao: false }));
  // things on the mantel, herbs hanging, a pot hook
  for (let i = 0; i < 5; i++) { const x = R(r, -W / 2 + 0.3, W / 2 - 0.3); if (r() < 0.5) parts.push(...candle(ctx, x, 2.03, 1.05, R(r, 0.1, 0.22), 0.035)); else parts.push(...mug(ctx, x, 2.03, 1.05)); }
  for (let i = 0; i < 4; i++) { const x = -W / 2 + 0.4 + i * (W - 0.8) / 3; parts.push(part(place(new THREE.ConeGeometry(0.09, 0.42, 5), { x, y: 2.65, z: 1.15, rx: Math.PI }), { flat: true, color: pickC(r, pal.herbs), sway: 0.2 })); parts.push(solid(box(0.01, 0.4, 0.01, { x, y: 3.05, z: 1.15 }), C('#8a7a5a'))); }
  return merge(parts);
}
function shelves(ctx) {
  const { r, pal } = ctx; const parts = []; const W = R(r, 1.6, 2.2);
  parts.push(wpart(ctx, box(W, 2.2, 0.06, { y: 1.1, z: 0.03 }), pal.woodDark, 'y'));
  for (const sx of [-1, 1]) parts.push(wpart(ctx, box(0.08, 2.3, 0.4, { x: sx * W / 2, y: 1.15, z: 0.2 }), pal.wood, 'y'));
  for (const yy of [0.1, 0.65, 1.2, 1.75, 2.28]) {
    parts.push(wpart(ctx, box(W, 0.05, 0.4, { y: yy, z: 0.2 }), pal.wood, 'x'));
    if (yy > 2) continue;
    for (let x = -W / 2 + 0.15; x < W / 2 - 0.1; x += R(r, 0.12, 0.26)) {
      const k = r();
      if (k < 0.45) parts.push(...bottle(ctx, x, yy + 0.025, R(r, 0.12, 0.28)));
      else if (k < 0.7) parts.push(...mug(ctx, x, yy + 0.025, R(r, 0.12, 0.28)));
      else if (k < 0.85) { const c = pickC(r, pal.books), h = R(r, 0.18, 0.28); parts.push(solid(box(0.05, h, 0.2, { x, y: yy + 0.025 + h / 2, z: 0.2, rz: R(r, -0.1, 0.1) }), c)); }
      else parts.push(solid(place(blob(0.07, { detail: 0, amp: 0.1, noise: ctx.nz, off: x }), { x, y: yy + 0.09, z: 0.2, sy: 1.2 }), pal.sack));
    }
  }
  return merge(parts);
}
function windowGeo(ctx, W, H, sill, arch = true) {
  const { pal } = ctx; const parts = [];
  // glowing panes (the time of day sets the glow strength), leaded grid, deep timber frame
  const shape = new THREE.Shape(); shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, H - (arch ? W / 2 : 0));
  if (arch) for (let i = 1; i <= 10; i++) { const a = Math.PI * i / 10; shape.lineTo(Math.cos(a) * W / 2, H - W / 2 + Math.sin(a) * W / 2); } else shape.lineTo(-W / 2, H);
  shape.lineTo(-W / 2, 0);
  const g = new THREE.ShapeGeometry(shape, 4); place(g, { y: sill, z: 0.03 });
  parts.push(part(g, { color: (p) => mix(pal.pane, pal.paneHi, smooth(sill, sill + H, p.y) * 0.6), glow: 1, ao: false }));
  for (let x = -W / 2 + W / 3; x < W / 2 - 0.01; x += W / 3) parts.push(solid(box(0.025, H - 0.05, 0.03, { x, y: sill + H / 2 - (arch ? 0.05 : 0), z: 0.05 }), pal.iron));
  for (let y = sill + 0.3; y < sill + H - 0.1; y += 0.32) parts.push(solid(box(W, 0.02, 0.03, { y, z: 0.05 }), pal.iron));
  for (const sx of [-1, 1]) parts.push(wpart(ctx, box(0.14, H + 0.1, 0.22, { x: sx * (W / 2 + 0.07), y: sill + H / 2, z: 0.1 }), pal.woodDark, 'y'));
  parts.push(wpart(ctx, box(W + 0.4, 0.12, 0.32, { y: sill - 0.06, z: 0.15 }), pal.woodDark, 'x'));
  parts.push(wpart(ctx, box(W + 0.3, 0.14, 0.22, { y: sill + H + 0.07, z: 0.1 }), pal.woodDark, 'x'));
  return parts;
}
function windowpiece(ctx) {
  const { r, pal } = ctx; const parts = [];
  const W = R(r, 0.9, 1.2), H = R(r, 1.6, 2.0), sill = R(r, 1.1, 1.3), two = r() < 0.45;
  if (two) { parts.push(...windowGeo(ctx, W * 0.8, H, sill).map((g) => place(g, { x: -W * 0.5 }))); parts.push(...windowGeo(ctx, W * 0.8, H, sill).map((g) => place(g, { x: W * 0.5 }))); }
  else parts.push(...windowGeo(ctx, W, H, sill));
  for (let i = 0; i < 2 + Math.floor(r() * 3); i++) { const x = R(r, -W * 0.6, W * 0.6); if (r() < 0.5) parts.push(...bottle(ctx, x, sill + 0.01, 0.22)); else parts.push(...candle(ctx, x, sill + 0.01, 0.22, R(r, 0.08, 0.18), 0.03)); }
  return merge(parts);
}
function banner(ctx) {
  const { r, pal, nz } = ctx; const parts = [];
  const W = R(r, 0.8, 1.0), H = R(r, 1.7, 2.2), top = R(r, 4.3, 4.7);
  parts.push(wpart(ctx, cyl(0.03, 0.03, W + 0.3, 6, { y: top, z: 0.12, rz: Math.PI / 2 }), pal.woodDark, 'x'));
  for (const sx of [-1, 1]) parts.push(solid(place(new THREE.SphereGeometry(0.045, 6, 4), { x: sx * (W / 2 + 0.17), y: top, z: 0.12 }), pal.gold));
  // the cloth: hanging with gentle folds, a swallowtail hem, a gold border and an emblem (a mug or a bird)
  const g = new THREE.PlaneGeometry(W, H, 8, 12); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), t = (H / 2 - y) / H; P.setZ(i, 0.12 + Math.sin(x * 9 + nz.n2(x, y) * 2) * 0.025 * (0.3 + t)); }
  // swallowtail: pull the middle of the bottom edge up
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); if (y < -H / 2 + 0.01) P.setY(i, y + (1 - Math.abs(x) / (W / 2)) * 0.28); }
  g.computeVertexNormals(); place(g, { y: top - H / 2 - 0.05 });
  const cloth = pickC(r, pal.banner), em = r() < 0.5 ? 'mug' : 'bird';
  parts.push(part(doubleSide(g.toNonIndexed()), { flat: false, ao: false, sway: 0.15, color: (p) => {
    const u = p.x / (W / 2), v = (p.y - (top - H / 2 - 0.05)) / (H / 2);
    if (Math.abs(u) > 0.84 || v > 0.9) return pal.gold;
    let on = false;
    if (em === 'mug') on = (Math.abs(u) < 0.32 && v > -0.25 && v < 0.35) || (u > 0.3 && u < 0.5 && Math.abs(v - 0.05) < 0.18 && !(u > 0.36 && u < 0.44 && Math.abs(v - 0.05) < 0.1));
    else { const d = Math.hypot(u, (v - 0.1) * 1.3); on = d < 0.18 || (Math.abs(v - 0.15 - Math.abs(u) * 0.5) < 0.09 && Math.abs(u) < 0.62) || (Math.abs(u) < 0.07 && v < 0 && v > -0.45); }
    return on ? pal.gold : vary(cloth, 1, nz.n3(p.x * 6, p.y * 6, 0) * 0.05).clone();
  } }));
  return merge(parts);
}
function cask(ctx) {       // a great cask lying on a cradle, with a tap, and kegs stacked beside it
  const { r, pal } = ctx; const parts = [];
  parts.push(...barrelGeo(ctx, 1.5, 0.62, 0, 0.35, 0.75, true).map((g) => place(g, { ry: Math.PI / 2 })));
  for (const sx of [-0.55, 0.55]) parts.push(wpart(ctx, box(0.16, 0.42, 1.3, { x: sx, y: 0.21, z: 0.75 }), pal.woodDark, 'z'));
  parts.push(solid(cyl(0.04, 0.04, 0.2, 6, { y: 0.97, z: 1.55, rx: Math.PI / 2 }), pal.brass));
  parts.push(...barrelGeo(ctx, 0.85, 0.32, 1.15, 0, 0.5), ...barrelGeo(ctx, 0.85, 0.32, -1.15, 0, 0.55));
  if (r() < 0.6) parts.push(...barrelGeo(ctx, 0.75, 0.28, 1.15, 0.86, 0.5));
  return merge(parts);
}
function door(ctx) {
  const { r, pal } = ctx; const parts = [];
  const W = 1.2, H = 2.4;
  for (let i = 0; i < 6; i++) parts.push(wpart(ctx, box(W / 6 - 0.01, H, 0.08, { x: -W / 2 + W / 12 + i * W / 6, y: H / 2, z: 0.05 }), vary(pal.wood, 1, R(r, -0.08, 0.04)).clone(), 'y'));
  for (const y of [0.4, 1.2, 2.0]) parts.push(solid(box(W - 0.1, 0.07, 0.03, { y, z: 0.1 }), pal.iron));
  parts.push(solid(place(new THREE.TorusGeometry(0.07, 0.015, 4, 10), { x: 0.4, y: 1.1, z: 0.12 }), pal.iron));
  for (const sx of [-1, 1]) parts.push(wpart(ctx, box(0.22, H + 0.2, 0.26, { x: sx * (W / 2 + 0.11), y: (H + 0.2) / 2, z: 0.12 }), pal.woodDark, 'y'));
  parts.push(wpart(ctx, box(W + 0.7, 0.24, 0.3, { y: H + 0.12, z: 0.14 }), pal.woodDark, 'x'));
  parts.push(solid(box(0.05, 0.3, 0.3, { x: 0.9, y: 2.2, z: 0.15 }), pal.iron));
  parts.push(...lanternGeo(ctx, 0.9, 1.75, 0.32));
  return merge(parts);
}
function painting(ctx) {
  const { r, pal, nz } = ctx; const parts = [];
  const W = R(r, 0.8, 1.2), H = W * R(r, 0.7, 0.85), y0 = R(r, 2.0, 2.4);
  const k = Math.floor(r() * (pal.paint.length / 2)) * 2, scene = [pal.paint[k], pal.paint[k + 1]];
  const g = new THREE.PlaneGeometry(W, H, 6, 4); place(g, { y: y0, z: 0.06 });
  parts.push(part(g, { ao: false, color: (p) => { const v = (p.y - y0) / H + 0.5; return mix(vary(scene[0], 1, nz.n2(p.x * 4, p.y * 4) * 0.08), scene[1], smooth(0.35, 0.6, v + nz.n2(p.x * 2, 3) * 0.15)); } }));
  for (const [w, h, x, y] of [[W + 0.16, 0.08, 0, H / 2 + 0.04], [W + 0.16, 0.08, 0, -H / 2 - 0.04], [0.08, H, W / 2 + 0.04, 0], [0.08, H, -W / 2 - 0.04, 0]]) parts.push(solid(box(w, h, 0.06, { x, y: y0 + y, z: 0.06 }), pal.gold));
  // a sconce beside it
  const sx = (W / 2 + 0.35) * (r() < 0.5 ? -1 : 1);
  parts.push(solid(box(0.05, 0.3, 0.05, { x: sx, y: y0 - 0.1, z: 0.05 }), pal.iron), solid(box(0.04, 0.04, 0.25, { x: sx, y: y0 - 0.2, z: 0.15 }), pal.iron));
  parts.push(...lanternGeo(ctx, sx, y0 - 0.2, 0.3).map((g) => place(g, {})));
  return merge(parts);
}
function stairs(ctx) {     // a flight running along the wall up to the gallery, carpeted, with a railing
  const { r, pal } = ctx; const parts = [];
  const n = 13, rise = 3.2 / n, run = 0.36, Wd = 1.1, L = n * run;
  const carpet = ctx.v % 2 ? pal.carpet : null;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + i * run + run / 2, y = (i + 1) * rise;
    parts.push(wpart(ctx, box(run + 0.02, 0.06, Wd, { x, y: y - 0.03, z: 0.6 }), pal.woodLight, 'x'));
    parts.push(wpart(ctx, box(0.04, rise, Wd, { x: x - run / 2, y: y - rise / 2, z: 0.6 }), pal.wood, 'y'));
    if (carpet) parts.push(solid(box(run + 0.03, 0.065, Wd * 0.62, { x, y: y - 0.02, z: 0.6 }), carpet), solid(box(0.045, rise, Wd * 0.62, { x: x - run / 2 + 0.005, y: y - rise / 2, z: 0.6 }), vary(carpet, 1, -0.06).clone()));
  }
  // stringer and the space under the stairs, then the railing with posts
  const sg = new THREE.Shape(); sg.moveTo(-L / 2, 0); sg.lineTo(L / 2, 3.2); sg.lineTo(L / 2, 0); sg.lineTo(-L / 2, 0);
  const st = new THREE.ExtrudeGeometry(sg, { depth: 0.1, bevelEnabled: false }); place(st, { z: 1.15 });
  parts.push(wpart(ctx, st, pal.woodDark, 'x'));
  for (let i = 0; i <= n; i += 2) { const x = -L / 2 + i * run + 0.05; parts.push(wpart(ctx, box(0.07, 0.95, 0.07, { x, y: (i + 0.5) * rise + 0.45, z: 1.12 }), pal.woodDark, 'y')); }
  const rl = new THREE.BoxGeometry(Math.hypot(L, 3.2) + 0.1, 0.08, 0.1); rl.rotateZ(Math.atan2(3.2, L)); place(rl, { y: 1.6 + 0.95, z: 1.12 });
  parts.push(wpart(ctx, rl, pal.wood, 'x'));
  parts.push(wpart(ctx, box(0.16, 1.4, 0.16, { x: -L / 2 + 0.05, y: 0.7, z: 1.12 }), pal.woodDark, 'y'));
  parts.push(...barrelGeo(ctx, 0.8, 0.3, L / 2 - 0.6, 0, 0.55));
  if (r() < 0.6) parts.push(...barrelGeo(ctx, 0.8, 0.3, L / 2 - 1.3, 0, 0.6));
  return merge(parts);
}

// ---- the chandelier (shell piece hung over the floor): an iron wheel of candles on chains -------------------------
export function chandelier(ctx) {
  const { r, pal } = ctx; const parts = [];
  const rad = R(r, 0.65, 0.85), n = 8;
  const ring = new THREE.TorusGeometry(rad, 0.035, 5, 20); ring.rotateX(Math.PI / 2);
  parts.push(solid(ring, pal.iron), solid(place(new THREE.TorusGeometry(rad * 0.55, 0.02, 4, 14), { rx: Math.PI / 2, y: 0.02 }), pal.iron));
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    parts.push(solid(cyl(0.045, 0.03, 0.04, 6, { x, y: 0.03, z }), pal.iron));
    parts.push(...candle(ctx, x, 0.05, z, R(r, 0.12, 0.2), 0.03));
  }
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + 0.3;
    const pts = [V(Math.cos(a) * rad, 0, Math.sin(a) * rad), V(0, 1.2, 0)];
    parts.push(solid(tube(pts, [0.012, 0.012], { radial: 3 }), pal.iron));
  }
  parts.push(solid(tube([V(0, 1.2, 0), V(0, 3, 0)], [0.015, 0.015], { radial: 3 }), pal.iron));
  return merge(parts);
}
export const CHANDELIER_HALO = (rad = 0.75) => Array.from({ length: 8 }, (_, i) => [Math.cos(i / 8 * TAU) * rad, 0.3, Math.sin(i / 8 * TAU) * rad, 0.35, 1]);

export const MODELS = { roundtable, longtable, barrels, crates, chairs, post, stoolsrow, rug, hay, bar, fireplace, shelves, window: windowpiece, banner, cask, door, painting, stairs, chandelier };
