// Tavern / inn kit pieces, built in code from Jake's "Tavern" and "Inn" reference pictures: heavy timber, iron candle
// wheels, a stone fireplace, a bar with bottle shelves, red banners with gold emblems, round and long tables with mugs
// and candles, barrels, carpeted stairs. Same rules as the other kits: (ctx) -> BufferGeometry standing on y = 0.
// Wall pieces have the wall at z = 0 and reach toward +z (the room); the generator turns them to face the floor.
//
// Round 14: every solid part wears a layer of the surface sheet (js/surface.js: timber grain, boards, stone, woven
// cloth, leaded glass, a rug) through the shared helpers in js/solid.js; round things are turned (lathe) and smooth.
import * as THREE from 'three';
import { tube, V, place, vary, mix, smooth, C } from './geo.js';
import { SURF } from './surface.js';
import { TAU, R, pickC, box, cyl, S, beam, wrapped, lathe, finish, woodC, stoneC } from './solid.js';

// ---- building blocks ----------------------------------------------------------------------------------------------------
const FT = [0.45, 0.9];             // furniture wears a finer grain than house timbers
// a timber bar or board (grain along its longest side), a board panel (seams along `along`), a turned part
const tb = (ctx, w, h, d, at, base, o = {}) => S(beam(w, h, d, at, SURF.timber, { tile: o.tile || FT, along: o.along }), { surf: SURF.timber, color: woodC(ctx, base) });
const pk = (ctx, w, h, d, at, base, tile = [0.9, 1.8], along) => S(beam(w, h, d, at, SURF.planks, { tile, along }), { surf: SURF.planks, color: woodC(ctx, base) });
function turned(ctx, prof, n, at, base, lay = SURF.timber, tile = FT) {
  const rmax = Math.max(...prof.map((p) => p[0])), tall = Math.abs(prof[prof.length - 1][1] - prof[0][1]);
  return S(place(wrapped(lathe(prof, n), lay, TAU * rmax, tall, { tile }), at), { surf: lay, smooth: true, color: woodC(ctx, base) });
}
const plain = (g, c, o = {}) => S(g, Object.assign({ color: c }, o));
const metal = (g, c) => S(g, { color: c, smooth: true });
const tint = (c, k) => vary(c, 1, k).clone();
// glass with the leading centred on (x, y), `m` metres to a repeat of the layer
function glass(g, x, y, lay, m = 1) {
  const P = g.attributes.position, a = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { a[i * 3] = (P.getX(i) - x) / m + 0.5; a[i * 3 + 1] = -(P.getY(i) - y) / m; a[i * 3 + 2] = lay; }
  g.setAttribute('aSurf', new THREE.BufferAttribute(a, 3)); return g;
}

// a candle with a glowing flame, on a little brass dish when `dish`
function candle(ctx, x, y, z, h = 0.12, rad = 0.025, dish = false) {
  const { pal } = ctx, out = [];
  if (dish) { out.push(metal(lathe([[0, 0], [0.06, 0], [0.068, 0.016], [0.03, 0.02], [0.03, 0.034]], 7, { x, y, z }), pal.brass)); y += 0.03; }
  out.push(plain(cyl(rad * 0.92, rad, h, 6, { x, y: y + h / 2, z }), tint(pal.wax, R(ctx.r, -0.05, 0.03)), { ao: false, smooth: true }));
  out.push(S(lathe([[0, 0], [rad * 0.62, rad * 0.8], [rad * 0.4, rad * 1.9], [0, rad * 3.1]], 5, { x, y: y + h + rad * 0.15, z }), { color: pal.flame, glow: 1, ao: false, smooth: true }));
  return out;
}
// a tankard: pewter, brass or wood, with ale in it unless it hangs empty
function mug(ctx, x, y, z, empty = false) {
  const { r, pal } = ctx, c = pickC(r, [pal.pewter, pal.woodLight, pal.brass, pal.pewter]), ry = r() * TAU;
  const out = [metal(lathe([[0.046, 0], [0.04, 0.1], [0.046, 0.12], [0.036, 0.118], [0.036, 0.09]], 6, { x, y, z }), c)];
  if (!empty) out.push(plain(place(new THREE.CircleGeometry(0.036, 6).rotateX(-Math.PI / 2), { x, y: y + 0.092, z }), C('#ead9a6'), { ao: false }));
  out.push(metal(place(place(new THREE.TorusGeometry(0.03, 0.008, 3, 5, Math.PI), { x: 0.043, y: 0.062, rz: -Math.PI / 2 }), { ry, x, y, z }), c));
  return out;
}
function bottle(ctx, x, y, z, s = 1) {
  const { r, pal } = ctx, c = pickC(r, pal.glass), h = R(r, 0.22, 0.32) * s, w = R(r, 0.036, 0.048) * s;
  const out = [S(lathe([[w * 0.85, 0], [w, 0.02], [w, h * 0.52], [w * 0.55, h * 0.68], [w * 0.34, h * 0.74], [w * 0.34, h * 0.95], [w * 0.46, h]], 6, { x, y, z }), { color: c, glow: 0.14, ao: false, smooth: true })];
  if (r() < 0.6) out.push(plain(cyl(w * 0.3, w * 0.3, 0.02, 5, { x, y: y + h + 0.008, z }), C('#b89468'), { ao: false }));       // a cork
  return out;
}
function plate(ctx, x, y, z, food = true) {
  const { r, pal } = ctx, out = [metal(lathe([[0, 0.006], [0.085, 0.006], [0.13, 0.026], [0.134, 0.022], [0.09, 0]], 9, { x, y, z }), pal.pewter)];
  if (food) {
    out.push(S(place(new THREE.SphereGeometry(0.055, 6, 4), { x: x - 0.02, y: y + 0.035, z: z + 0.01, sx: 1.25, sy: 0.7, sz: 0.9, ry: r() * 3 }), { color: pickC(r, pal.food), smooth: true, ao: false }));
    for (let i = 0; i < 2; i++) out.push(S(place(new THREE.IcosahedronGeometry(R(r, 0.022, 0.032), 0), { x: x + R(r, 0.03, 0.08), y: y + 0.035, z: z + R(r, -0.06, 0.06) }), { color: pickC(r, pal.food), ao: false }));
  }
  return out;
}
// A cooper's barrel: bulging staves (the boards layer wrapped round), flat iron hoops, sunk heads. Standing on (x, y, z),
// or lying along x with its belly on the floor.
function barrelGeo(ctx, h = 0.95, rad = 0.36, x = 0, y = 0, z = 0, lying = false) {
  const { pal, nz, r } = ctx, parts = [], k = (t) => rad * 0.86 * (1 + 0.16 * (1 - t * t)), base = tint(pal.wood, R(r, -0.05, 0.04));
  const at = lying ? { x, y: y + k(0), z, rz: Math.PI / 2 } : { x, y: y + h / 2, z }, put = (g) => place(g, at);
  const prof = []; for (let i = 0; i <= 6; i++) { const t = i / 3 - 1; prof.push([k(t), t * h / 2]); }
  const round = TAU * k(0), staves = Math.max(2, Math.round(round / 0.76));
  const body = wrapped(lathe(prof, 14), SURF.planks, round, h, { tile: [round / staves, 1.9] });
  parts.push(S(put(body), { surf: SURF.planks, smooth: true, color: (p) => vary(base, 1, nz.n3(p.x * 2.2, p.y * 2.2, p.z * 2.2) * 0.05) }));
  for (const t of [-0.8, -0.42, 0.42, 0.8]) parts.push(metal(put(place(new THREE.CylinderGeometry(k(t) + 0.006, k(t - 0.08) + 0.006, 0.08 * h / 2 * 1.1, 14, 1, true), { y: t * h / 2 })), pal.iron));
  for (const s of [1, -1]) {
    const lid = new THREE.CircleGeometry(k(1) - 0.012, 14); lid.rotateX(-s * Math.PI / 2); lid.translate(0, s * (h / 2 - 0.03), 0);
    const a = new Float32Array(lid.attributes.position.count * 3); for (let i = 0; i < a.length / 3; i++) { a[i * 3] = lid.attributes.position.getX(i) / 0.9 + 0.31; a[i * 3 + 1] = lid.attributes.position.getZ(i) / 1.8; a[i * 3 + 2] = SURF.planks; }
    lid.setAttribute('aSurf', new THREE.BufferAttribute(a, 3));
    if (s > 0 || lying) parts.push(S(put(lid), { surf: SURF.planks, color: tint(pal.woodLight, -0.07) }));
  }
  return parts;
}
// a country chair: plank seat, square legs with stretchers, a raked back with two rails and a splat
function chairGeo(ctx, x, z, ry, tipped = false) {
  const { pal, r } = ctx, wc = tint(pal.wood, R(r, -0.06, 0.05)), dk = tint(wc, -0.07), g = [];
  g.push(pk(ctx, 0.46, 0.05, 0.44, { y: 0.46 }, wc, [0.74, 1.4], 2));
  for (const sx of [-1, 1]) {
    g.push(tb(ctx, 0.045, 0.44, 0.045, { x: sx * 0.19, y: 0.22, z: 0.18 }, dk));
    g.push(tb(ctx, 0.045, 1.02, 0.045, { x: sx * 0.19, y: 0.51, z: -0.215, rx: -0.07 }, dk));
    g.push(tb(ctx, 0.03, 0.035, 0.36, { x: sx * 0.19, y: 0.16, z: -0.01 }, dk));
  }
  g.push(tb(ctx, 0.36, 0.035, 0.03, { y: 0.22, z: 0.18 }, dk));
  g.push(tb(ctx, 0.42, 0.09, 0.03, { y: 0.97, z: -0.245, rx: -0.07 }, wc), tb(ctx, 0.4, 0.05, 0.028, { y: 0.66, z: -0.223, rx: -0.07 }, wc));
  g.push(tb(ctx, 0.13, 0.27, 0.022, { y: 0.81, z: -0.234, rx: -0.07 }, wc));
  const out = [];
  for (const geo of g) { if (tipped) place(geo, { rx: -Math.PI / 2 + 0.15, y: 0.22, z: 0.2 }); out.push(place(geo, { x, z, ry })); }
  return out;
}
function stoolGeo(ctx, x, z) {
  const { pal, r } = ctx, out = [], c = tint(pal.wood, R(r, -0.05, 0.05));
  out.push(turned(ctx, [[0, 0.47], [0.17, 0.47], [0.2, 0.49], [0.2, 0.52], [0.18, 0.535], [0, 0.535]], 10, { x, z }, c));
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; out.push(S(place(new THREE.CylinderGeometry(0.024, 0.034, 0.49, 5), { x: x + Math.cos(a) * 0.13, y: 0.24, z: z + Math.sin(a) * 0.13, rz: Math.cos(a) * 0.12, rx: -Math.sin(a) * 0.12 }), { color: pal.woodDark, smooth: true })); }
  return out;
}
// an iron lantern with a glowing horn pane, standing on (x, y, z)
function lanternGeo(ctx, x, y, z) {
  const { pal } = ctx, out = [];
  out.push(plain(place(new THREE.CylinderGeometry(0.1, 0.115, 0.04, 4), { x, y: y + 0.02, z, ry: Math.PI / 4 }), pal.iron), plain(place(new THREE.CylinderGeometry(0.115, 0.1, 0.035, 4), { x, y: y + 0.4, z, ry: Math.PI / 4 }), pal.iron));
  out.push(plain(place(new THREE.ConeGeometry(0.14, 0.13, 4), { x, y: y + 0.48, z, ry: Math.PI / 4 }), pal.iron), metal(place(new THREE.TorusGeometry(0.03, 0.008, 3, 6), { x, y: y + 0.565, z }), pal.iron));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push(plain(box(0.016, 0.36, 0.016, { x: x + sx * 0.068, y: y + 0.21, z: z + sz * 0.068 }), pal.iron));
  out.push(S(box(0.125, 0.34, 0.125, { x, y: y + 0.21, z }), { color: pal.lampGlass, glow: 0.9, ao: false }));
  return out;
}

// ---- free-standing pieces ---------------------------------------------------------------------------------------------
function roundtable(ctx) {
  const { r, pal } = ctx, parts = [], rad = R(r, 0.6, 0.75), top = tint(pal.woodLight, R(r, -0.05, 0.03));
  parts.push(S(cyl(rad, rad, 0.06, 20, { y: 0.765 }), { surf: SURF.planks, tile: [1.5, 3], smooth: true, color: woodC(ctx, top) }));
  parts.push(S(cyl(rad * 0.86, rad * 0.86, 0.07, 14, { y: 0.7 }), { smooth: true, color: pal.woodDark }));
  parts.push(turned(ctx, [[0.17, 0.05], [0.1, 0.11], [0.07, 0.22], [0.095, 0.36], [0.065, 0.5], [0.085, 0.63], [0.13, 0.67]], 8, {}, pal.wood));
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; parts.push(tb(ctx, 0.52, 0.07, 0.085, { x: Math.cos(a) * 0.26, y: 0.04, z: Math.sin(a) * 0.26, ry: -a }, pal.woodDark)); }
  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) { const a = i / n * TAU + R(r, -0.3, 0.3), d = rad + 0.3, ry = -a - Math.PI / 2 + R(r, -0.3, 0.3), tip = r() < 0.12;
    parts.push(...chairGeo(ctx, Math.cos(a) * d, Math.sin(a) * d, ry, tip));
    if (!tip && ctx.seats) ctx.seats.push([Math.cos(a) * d, 0.49, Math.sin(a) * d, ry, 0.79]); }   // a seat: x, seat top, z, facing, table top
  for (let i = 0; i < 3; i++) { const a = r() * TAU, d = R(r, 0.22, rad - 0.15); parts.push(...mug(ctx, Math.cos(a) * d, 0.795, Math.sin(a) * d)); }
  { const a = r() * TAU; parts.push(...plate(ctx, Math.cos(a) * 0.3, 0.795, Math.sin(a) * 0.3)); }
  if (r() < 0.8) parts.push(...candle(ctx, 0.05, 0.795, 0, R(r, 0.08, 0.16), 0.03, true));
  return finish(parts);
}
function longtable(ctx) {
  const { r, pal } = ctx, parts = [], L = R(r, 2.2, 2.8), top = tint(pal.woodLight, R(r, -0.06, 0.03));
  parts.push(pk(ctx, L, 0.07, 0.88, { y: 0.78 }, top, [1.76, 2.6], 0));
  for (const sx of [-1, 1]) {        // trestles: two splayed legs, a foot and a batten under the top
    const x = sx * (L / 2 - 0.28);
    for (const sz of [-1, 1]) parts.push(tb(ctx, 0.09, 0.76, 0.1, { x, y: 0.38, z: sz * 0.22, rx: sz * 0.22 }, pal.wood));
    parts.push(tb(ctx, 0.1, 0.09, 0.84, { x, y: 0.045 }, pal.woodDark), tb(ctx, 0.08, 0.07, 0.7, { x, y: 0.71 }, pal.woodDark));
  }
  parts.push(tb(ctx, L - 0.5, 0.09, 0.05, { y: 0.3 }, pal.woodDark));
  for (const sz of [-1, 1]) {      // benches
    parts.push(pk(ctx, L - 0.1, 0.055, 0.3, { y: 0.462, z: sz * 0.72 }, tint(pal.wood, R(r, -0.04, 0.04)), [1.2, 2.6], 0));
    for (const sx of [-1, 1]) for (const q of [-1, 1]) parts.push(tb(ctx, 0.06, 0.45, 0.06, { x: sx * (L / 2 - 0.3), y: 0.22, z: sz * 0.72 + q * 0.09, rx: q * 0.14 }, pal.woodDark));
    parts.push(tb(ctx, L - 0.66, 0.05, 0.04, { y: 0.2, z: sz * 0.72 }, pal.woodDark));
  }
  if (ctx.seats) for (const sz of [-1, 1]) { const k = Math.max(2, Math.floor((L - 0.4) / 0.62)); for (let i = 0; i < k; i++) ctx.seats.push([-(L - 0.5) / 2 + (L - 0.5) * (i + 0.5) / k, 0.49, sz * 0.72, sz < 0 ? 0 : Math.PI, 0.815]); }
  const n = 4 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) parts.push(...mug(ctx, R(r, -L / 2 + 0.2, L / 2 - 0.2), 0.815, R(r, 0.12, 0.34) * (r() < 0.5 ? -1 : 1)));
  for (let i = 0; i < 2; i++) parts.push(...plate(ctx, (i ? 1 : -1) * R(r, 0.3, L / 2 - 0.3), 0.815, R(r, -0.2, 0.2), r() < 0.8));
  if (r() < 0.6) parts.push(...bottle(ctx, R(r, -0.5, 0.5), 0.815, R(r, -0.08, 0.08)));
  for (const x of [-L / 4, L / 4]) if (r() < 0.75) parts.push(...candle(ctx, x, 0.815, 0, R(r, 0.1, 0.2), 0.03, true));
  return finish(parts);
}
function barrels(ctx) {
  const { r } = ctx, parts = [], n = 2 + Math.floor(r() * 2);
  parts.push(...barrelGeo(ctx, 0.95, 0.36, 0, 0, 0));
  if (n > 1) parts.push(...barrelGeo(ctx, 0.9, 0.34, 0.74, 0, R(r, -0.15, 0.15)));
  if (n > 2) parts.push(...(r() < 0.5 ? barrelGeo(ctx, 0.8, 0.3, 0.34, 0, 0.72, true) : barrelGeo(ctx, 0.85, 0.32, 0.36, 0.95, 0.1)));
  if (r() < 0.6) parts.push(...mug(ctx, 0.05, 0.925, 0.05));
  return finish(parts);
}
// a packing crate: boarded sides in a batten frame, with a cross brace on two faces
function crateGeo(ctx, sz, x, y, z, ry) {
  const { r, pal } = ctx, c = tint(pal.woodLight, R(r, -0.14, 0)), f = tint(c, 0.05), b = 0.065, g = [];
  g.push(pk(ctx, sz - 0.03, sz - 0.03, sz - 0.03, { y: sz / 2 }, tint(c, -0.03), [(sz - 0.03) * 8 / 5, 1.8], 1));
  for (const sx of [-1, 1]) for (const s2 of [-1, 1]) g.push(tb(ctx, b, sz, b, { x: sx * (sz - b) / 2, y: sz / 2, z: s2 * (sz - b) / 2 }, f));
  for (const yy of [b / 2, sz - b / 2]) for (const s2 of [-1, 1]) { g.push(tb(ctx, sz - b * 2, b, b, { y: yy, z: s2 * (sz - b) / 2 }, f)); g.push(tb(ctx, b, b, sz - b * 2, { y: yy, x: s2 * (sz - b) / 2 }, f)); }
  for (const s2 of [-1, 1]) g.push(tb(ctx, (sz - b * 2) * 1.36, b, 0.03, { y: sz / 2, z: s2 * (sz / 2 - 0.012), rz: Math.PI / 4 * s2 }, f));
  return g.map((geo) => place(geo, { ry, x, y, z }));
}
function crates(ctx) {
  const { r } = ctx, parts = [];
  parts.push(...crateGeo(ctx, 0.7, 0, 0, 0, R(r, -0.2, 0.2)), ...crateGeo(ctx, 0.6, 0.74, 0, 0.1, R(r, -0.3, 0.3)));
  if (r() < 0.7) parts.push(...crateGeo(ctx, 0.5, 0.2, 0.7, 0.05, R(r, -0.4, 0.4)));
  if (r() < 0.5) parts.push(...barrelGeo(ctx, 0.8, 0.3, -0.72, 0, 0.3));
  return finish(parts);
}
function chairs(ctx) {
  const { r } = ctx, parts = [];
  parts.push(...chairGeo(ctx, 0, 0, r() * TAU, r() < 0.3));
  if (r() < 0.6) parts.push(...stoolGeo(ctx, 0.7, 0.3));
  else parts.push(...chairGeo(ctx, 0.65, 0.2, r() * TAU));
  return finish(parts);
}
function post(ctx) {        // a heavy timber post on a plinth, with curved braces, a lantern on a hook, maybe a notice
  const { r, pal } = ctx, parts = [];
  parts.push(S(beam(0.32, 4.9, 0.32, { y: 2.45 }, SURF.timber), { surf: SURF.timber, color: woodC(ctx, pal.wood) }));
  parts.push(tb(ctx, 0.44, 0.26, 0.44, { y: 0.13 }, pal.woodDark), tb(ctx, 0.38, 0.06, 0.38, { y: 0.29 }, pal.woodDark), tb(ctx, 0.4, 0.14, 0.4, { y: 4.83 }, pal.woodDark));
  for (const sx of [-1, 1]) {
    parts.push(S(place(beam(0.13, 0.95, 0.14, { y: 4.33, z: 0.42, rx: 0.8 }, SURF.timber), { ry: sx * Math.PI / 2 }), { surf: SURF.timber, color: woodC(ctx, pal.woodDark) }));
  }
  if (r() < 0.7) {     // a hanging lantern on an iron arm
    parts.push(plain(box(0.03, 0.03, 0.3, { y: 2.98, z: 0.3 }), pal.iron), plain(box(0.025, 0.2, 0.025, { y: 2.9, z: 0.17, rx: -0.7 }), pal.iron));
    parts.push(...lanternGeo(ctx, 0, 2.38, 0.38));
  }
  if (r() < 0.5) parts.push(plain(box(0.36, 0.28, 0.012, { y: 1.55, z: 0.167, rz: R(r, -0.12, 0.12) }), C('#d8c8a0'), { ao: false }), plain(box(0.02, 0.02, 0.02, { y: 1.66, z: 0.172 }), pal.iron));
  return finish(parts);
}
function stoolsrow(ctx) { const { r } = ctx, parts = [], n = 2 + Math.floor(r() * 2); for (let i = 0; i < n; i++) parts.push(...stoolGeo(ctx, i * 0.6 - (n - 1) * 0.3, R(r, -0.1, 0.1))); return finish(parts); }
// a woven rug: the rug layer of the sheet in three colours (dark edge, gold border, coloured field), fringed at both ends
function rug(ctx) {
  const { r, pal } = ctx, W = R(r, 1.8, 2.6), D = R(r, 1.2, 1.6), base = pickC(r, pal.rug);
  const cols = [tint(base, -0.08), mix(pal.gold, base, 0.3).clone(), base.clone(), C('#d9c9a0')];
  const fx = [0, 16 / 512, 66 / 512, 1 - 66 / 512, 1 - 16 / 512, 1], pos = [], sf = [], zone = [];
  const quad = (u0, v0, u1, v1, zn, lay = SURF.carpet, uv = null) => {
    const x0 = (u0 - 0.5) * W, x1 = (u1 - 0.5) * W, z0 = (v0 - 0.5) * D, z1 = (v1 - 0.5) * D;
    for (const [x, z, u, v] of [[x0, z0, u0, v0], [x0, z1, u0, v1], [x1, z1, u1, v1], [x0, z0, u0, v0], [x1, z1, u1, v1], [x1, z0, u1, v0]]) {
      pos.push(x, 0.012, z); zone.push(zn);
      if (uv) sf.push(z / 0.3, x / 0.3, lay); else sf.push(u, v, lay);
    }
  };
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) quad(fx[i], fx[j], fx[i + 1], fx[j + 1], Math.min(i, 4 - i, j, 4 - j));
  const fr = 0.09 / W; quad(-fr, 0.01, 0, 0.99, 3, SURF.thatch, true); quad(1, 0.01, 1 + fr, 0.99, 3, SURF.thatch, true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSurf', new THREE.Float32BufferAttribute(sf, 3));
  return finish([S(g, { surf: SURF.carpet, ao: false, color: (p, n, i) => cols[zone[i]] })]);
}
function hay(ctx) {    // sacks of grain or flour, tied at the neck, one slumped against the others
  const { r, pal, nz } = ctx, parts = [], n = 2 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const s = R(r, 0.9, 1.15), lean = i === n - 1 && n > 2, c = tint(pal.sack, R(r, -0.06, 0.04));
    const at = lean ? { x: i * 0.44 - 0.3, y: 0.2, z: 0.36, rx: 1.25, ry: R(r, -0.5, 0.5), s } : { x: i * 0.44 - 0.3, z: R(r, -0.1, 0.1), ry: r() * 3, rz: R(r, -0.08, 0.08), s };
    const g = wrapped(lathe([[0, 0], [0.19, 0.01], [0.25, 0.14], [0.26, 0.34], [0.21, 0.5], [0.09, 0.58], [0.075, 0.62], [0.13, 0.7]], 8), SURF.weave, 1.6, 0.7, { tile: [0.4, 0.4] });
    parts.push(S(place(g, at), { surf: SURF.weave, smooth: true, color: (p) => vary(c, 1, nz.n3(p.x * 6, p.y * 6, p.z * 6) * 0.04) }));
    parts.push(S(place(cyl(0.08, 0.08, 0.025, 6, { y: 0.6 }), at), { color: C('#5a4630'), smooth: true }));
  }
  return finish(parts);
}

// ---- wall pieces (wall at z = 0, facing +z) ---------------------------------------------------------------------------
function bar(ctx) {
  const { r, pal } = ctx, parts = [], W = R(r, 3.6, 4.2), cz = 1.5;
  // the counter: a boarded front in a frame of stiles and rails, a thick top, a brass foot rail
  parts.push(pk(ctx, W, 0.98, 0.6, { y: 0.49, z: cz }, pal.woodDark, [1.3, 2.2], 1));
  const np = Math.max(3, Math.round(W / 0.7));
  for (let i = 0; i <= np; i++) parts.push(tb(ctx, 0.1, 0.86, 0.035, { x: -W / 2 + 0.05 + i * (W - 0.1) / np, y: 0.52, z: cz + 0.315 }, pal.wood));
  for (const y of [0.14, 0.92]) parts.push(tb(ctx, W, 0.12, 0.04, { y, z: cz + 0.318 }, pal.wood));
  parts.push(pk(ctx, W + 0.24, 0.08, 0.8, { y: 1.04, z: cz + 0.05 }, pal.woodLight, [1.6, 2.8], 0));
  parts.push(metal(place(new THREE.CylinderGeometry(0.022, 0.022, W - 0.1, 6), { y: 0.2, z: cz + 0.42, rz: Math.PI / 2 }), pal.brass));
  for (let i = 0; i < 3; i++) parts.push(plain(box(0.03, 0.03, 0.1, { x: (i - 1) * (W / 2 - 0.2), y: 0.2, z: cz + 0.37 }), pal.brass));
  for (let i = 0; i < 5; i++) parts.push(...mug(ctx, R(r, -W / 2 + 0.75, W / 2 - 0.9), 1.08, cz + R(r, -0.1, 0.25)));
  // a keg on a cradle at one end of the counter, with a tap
  parts.push(...barrelGeo(ctx, 0.72, 0.26, W / 2 - 0.42, 1.14, cz - 0.02, true).map((g) => place(place(g, { x: -(W / 2 - 0.42), z: -(cz - 0.02) }), { ry: Math.PI / 2, x: W / 2 - 0.42, z: cz - 0.02 })));
  for (const dz of [-0.2, 0.2]) parts.push(tb(ctx, 0.46, 0.1, 0.06, { x: W / 2 - 0.42, y: 1.13, z: cz - 0.02 + dz }, pal.woodDark));
  parts.push(metal(place(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 5), { x: W / 2 - 0.42, y: 1.3, z: cz + 0.38, rx: Math.PI / 2 }), pal.brass));
  // the back bar: boarded back, shelves of bottles, tankards on hooks under the top shelf, a cornice
  parts.push(pk(ctx, W, 2.7, 0.06, { y: 1.35, z: 0.04 }, tint(pal.woodDark, 0.03), [1.2, 2.4], 1));
  for (const yy of [1.1, 1.65, 2.2, 2.75]) {
    parts.push(tb(ctx, W - 0.1, 0.05, 0.36, { y: yy, z: 0.25 }, pal.wood));
    for (let x = -W / 2 + 0.2; x < W / 2 - 0.15; x += R(r, 0.13, 0.25)) if (Math.abs(x) > 0.1) parts.push(...bottle(ctx, x, yy + 0.025, R(r, 0.16, 0.32), R(r, 0.8, 1.1)));
  }
  for (const x of [-W / 2, 0, W / 2]) parts.push(tb(ctx, 0.12, 2.9, 0.42, { x, y: 1.45, z: 0.22 }, pal.wood));
  parts.push(tb(ctx, W + 0.3, 0.16, 0.5, { y: 2.98, z: 0.25 }, pal.woodDark), tb(ctx, W + 0.16, 0.08, 0.44, { y: 2.87, z: 0.23 }, pal.wood));
  for (let x = -W / 2 + 0.3; x < W / 2 - 0.2; x += 0.3) if (Math.abs(x) > 0.2) parts.push(...mug(ctx, x, 2.56, 0.4, true));
  parts.push(...lanternGeo(ctx, -W / 2 + 0.35, 1.08, cz));
  return finish(parts);
}
function fireplace(ctx) {
  const { r, pal, nz } = ctx, parts = [], W = R(r, 2.8, 3.4), Wu = W * 0.62, ox = 0.95, oy = 1.05, rise = 0.5;
  const sc = stoneC(ctx, pal.stone), soot = (p) => (Math.abs(p.x) < ox + 0.01 && p.y < oy + rise + 0.01 && p.z < 0.99 && p.z > 0.01);
  const stoneAt = (p) => { const c = sc(p); if (soot(p)) c.multiplyScalar(0.3); else if (p.z > 0.9 && p.y < 2 && Math.abs(p.x) < ox + 0.5) c.multiplyScalar(1 - 0.3 * smooth(0.55, 0, Math.hypot(p.x / 1.5, (p.y - oy - rise) / 0.9) - 0.75)); return c; };
  // the breast below the mantel: one block with an arched opening
  const sh = new THREE.Shape(); sh.moveTo(-W / 2, 0); sh.lineTo(-ox, 0); sh.lineTo(-ox, oy);
  for (let i = 1; i < 10; i++) { const a = Math.PI * (1 - i / 10); sh.lineTo(Math.cos(a) * ox, oy + Math.sin(a) * rise); }
  sh.lineTo(ox, oy); sh.lineTo(ox, 0); sh.lineTo(W / 2, 0); sh.lineTo(W / 2, 1.95); sh.lineTo(-W / 2, 1.95); sh.lineTo(-W / 2, 0);
  parts.push(S(new THREE.ExtrudeGeometry(sh, { depth: 1.0, bevelEnabled: false }), { surf: SURF.ashlar, tile: 2.6, color: stoneAt }));
  // arch stones standing a little proud, with a tall keystone
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (i + 0.5) / 9, key = i === 4, h = key ? 0.4 : 0.28;
    parts.push(S(box(0.3 - Math.abs(Math.sin(a)) * 0.05, h, 0.09, { x: Math.cos(a) * (ox + h / 2 - 0.01), y: oy + Math.sin(a) * (rise + h / 2 - 0.01), z: 1.0, rz: Math.atan2(Math.sin(a) * ox, Math.cos(a) * rise) - Math.PI / 2 }), { color: (p) => vary(pal.stone, 1, (i % 2 ? 0.05 : -0.02) + (key ? 0.04 : 0) + nz.n3(p.x * 3, p.y * 3, 1) * 0.03) }));
  }
  // the hood and chimney breast above, of rougher stone
  const up = new THREE.Shape(); up.moveTo(-W / 2, 1.95); up.lineTo(W / 2, 1.95); up.lineTo(Wu / 2, 2.85); up.lineTo(Wu / 2, 5.4); up.lineTo(-Wu / 2, 5.4); up.lineTo(-Wu / 2, 2.85); up.lineTo(-W / 2, 1.95);
  parts.push(S(new THREE.ExtrudeGeometry(up, { depth: 0.72, bevelEnabled: false }), { surf: SURF.rubble, tile: 1.5, color: (p) => { const c = sc(p); c.multiplyScalar(1 - 0.22 * smooth(3.6, 2, p.y) * smooth(1, 0, Math.abs(p.x) / (W * 0.4))); return c; } }));
  // hearth slab, mantel beam on stone corbels
  parts.push(S(box(W + 0.4, 0.16, 1.5, { y: 0.08, z: 0.75 }), { surf: SURF.ashlar, tile: 2.6, color: (p) => { const c = sc(p); c.multiplyScalar(0.86); return c; } }));
  for (const sx of [-1, 1]) parts.push(S(box(0.24, 0.24, 0.26, { x: sx * (W / 2 - 0.2), y: 1.76, z: 1.1 }), { color: tint(pal.stone, 0.03) }));
  parts.push(S(beam(W + 0.3, 0.16, 0.5, { y: 1.96, z: 1.04 }, SURF.timber), { surf: SURF.timber, color: woodC(ctx, pal.woodDark) }));
  // inside: a sooty back, fire dogs, logs, embers and flames
  parts.push(S(box(ox * 2, oy + rise, 0.04, { y: (oy + rise) / 2, z: 0.03 }), { surf: SURF.brick, tile: 1.4, color: C('#2a1c14'), ao: false }));
  for (const sx of [-1, 1]) { parts.push(plain(box(0.035, 0.42, 0.035, { x: sx * 0.5, y: 0.37, z: 0.78 }), pal.iron), plain(box(0.035, 0.035, 0.5, { x: sx * 0.5, y: 0.27, z: 0.55 }), pal.iron), metal(place(new THREE.SphereGeometry(0.045, 6, 4), { x: sx * 0.5, y: 0.6, z: 0.78 }), pal.iron)); }
  for (let i = 0; i < 3; i++) parts.push(S(place(wrapped(new THREE.CylinderGeometry(0.085, 0.075, 1.15, 7), SURF.timber, 0.5, 1.15, { tile: FT }), { y: 0.34 + (i === 2 ? 0.14 : 0), z: 0.5 + (i - 1) * 0.15 - (i === 2 ? 0.07 : 0), rz: Math.PI / 2, ry: R(r, -0.25, 0.25) }), { surf: SURF.timber, smooth: true, color: C('#3e2a1c') }));
  parts.push(S(box(1.3, 0.05, 0.5, { y: 0.19, z: 0.5 }), { color: C('#ff7a2a'), glow: 1, ao: false }));
  for (let i = 0; i < 9; i++) {
    const inner = i > 5, x = inner ? R(r, -0.3, 0.3) : (i - 2.5) * 0.19 + R(r, -0.05, 0.05), h = (inner ? R(r, 0.3, 0.45) : R(r, 0.45, 0.85)) * (1 - Math.abs(x) * 0.6), w = inner ? 0.09 : R(r, 0.11, 0.16);
    parts.push(S(lathe([[0, 0], [w, h * 0.16], [w * 0.8, h * 0.42], [w * 0.3, h * 0.78], [0, h]], 5, { x, y: 0.38, z: 0.5 + (inner ? 0.1 : R(r, -0.08, 0.04)), rz: R(r, -0.12, 0.12) }), { color: inner ? pal.flame : mix(pal.fire, pal.flame, r() * 0.5), glow: 1, ao: false, smooth: true }));
  }
  // things on the mantel, herbs drying under a rail, a painted shield on the breast
  for (let i = 0; i < 5; i++) { const x = (i - 2) * (W - 0.5) / 4 + R(r, -0.1, 0.1); if (r() < 0.5) parts.push(...candle(ctx, x, 2.04, 1.1, R(r, 0.1, 0.22), 0.035, true)); else if (r() < 0.6) parts.push(...mug(ctx, x, 2.04, 1.1)); else parts.push(...bottle(ctx, x, 2.04, 1.1)); }
  if (ctx.v % 2 === 0) {
    parts.push(tb(ctx, Wu - 0.2, 0.04, 0.04, { y: 3.1, z: 0.82 }, pal.woodDark));
    for (let i = 0; i < 4; i++) { const x = -Wu / 2 + 0.3 + i * (Wu - 0.6) / 3; parts.push(S(lathe([[0, 0], [0.07, 0.05], [0.09, 0.2], [0.035, 0.38], [0.014, 0.46]], 6, { x, y: 2.62, z: 0.84 }), { color: pickC(r, pal.herbs), sway: 0.2, smooth: true })); }
  } else {
    const c1 = pickC(r, pal.banner), y = 3.55;
    parts.push(S(place(lathe([[0.42, 0], [0.38, 0.03], [0.2, 0.085], [0, 0.1]], 14), { rx: Math.PI / 2, y, z: 0.72 }), { smooth: true, color: (p) => ((p.x > 0) === (p.y > y) ? c1 : pal.gold) }));
    parts.push(metal(place(new THREE.SphereGeometry(0.07, 7, 5), { y, z: 0.83 }), pal.brass));
  }
  return finish(parts);
}
function shelves(ctx) {
  const { r, pal } = ctx, parts = [], W = R(r, 1.6, 2.2);
  parts.push(pk(ctx, W, 2.26, 0.05, { y: 1.13, z: 0.03 }, tint(pal.woodDark, 0.03), [1.2, 2.4], 1));
  for (const sx of [-1, 1]) parts.push(tb(ctx, 0.08, 2.3, 0.4, { x: sx * W / 2, y: 1.15, z: 0.2 }, pal.wood));
  parts.push(tb(ctx, W + 0.2, 0.1, 0.46, { y: 2.33, z: 0.22 }, pal.woodDark));
  for (const yy of [0.1, 0.65, 1.2, 1.75]) {
    parts.push(tb(ctx, W - 0.06, 0.05, 0.38, { y: yy, z: 0.2 }, pal.wood));
    for (let x = -W / 2 + 0.16; x < W / 2 - 0.12; x += R(r, 0.14, 0.27)) {
      const k = r(), y = yy + 0.025, z = R(r, 0.14, 0.28);
      if (k < 0.4) parts.push(...bottle(ctx, x, y, z));
      else if (k < 0.62) parts.push(...mug(ctx, x, y, z, true));
      else if (k < 0.8) { const h = R(r, 0.2, 0.3), w = R(r, 0.04, 0.07); parts.push(plain(box(w, h, 0.2, { x, y: y + h / 2, z: 0.2, rz: R(r, -0.06, 0.06) }), pickC(r, pal.books)), plain(box(w + 0.004, 0.02, 0.202, { x, y: y + h * 0.78, z: 0.2 }), pal.gold, { ao: false })); }
      else if (k < 0.9) parts.push(S(lathe([[0.05, 0], [0.075, 0.05], [0.07, 0.13], [0.045, 0.17], [0.055, 0.19]], 7, { x, y, z: 0.2 }), { smooth: true, color: pickC(r, [C('#a8683a'), C('#8a8a7a'), C('#b89a6a')]) }));
      else parts.push(S(place(wrapped(lathe([[0, 0], [0.07, 0.01], [0.085, 0.09], [0.05, 0.16], [0.03, 0.18], [0.045, 0.21]], 6), SURF.weave, 0.5, 0.2, { tile: [0.25, 0.25] }), { x, y, z: 0.2 }), { surf: SURF.weave, smooth: true, color: pal.sack }));
    }
  }
  return finish(parts);
}
// a leaded window in a deep timber frame: glowing diamond panes (the time of day sets the glow), a mullion, a sill
function windowGeo(ctx, W, H, sill, x0 = 0) {
  const { pal } = ctx, parts = [], arch = (s, hole) => {
    s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H - W / 2);
    for (let i = 1; i <= 10; i++) { const a = Math.PI * i / 10; s.lineTo(Math.cos(a) * W / 2, H - W / 2 + Math.sin(a) * W / 2); }
    s.lineTo(-W / 2, 0); return s;
  };
  const g = new THREE.ShapeGeometry(arch(new THREE.Shape()), 4); place(g, { x: x0, y: sill, z: 0.04 });
  parts.push(S(glass(g, x0, sill, SURF.lattice, 0.9), { surf: SURF.lattice, color: (p) => mix(pal.pane, pal.paneHi, smooth(sill, sill + H, p.y) * 0.6), glow: 1, ao: false }));
  const fr = new THREE.Shape(), b = 0.13; fr.moveTo(-W / 2 - b, -0.02); fr.lineTo(W / 2 + b, -0.02); fr.lineTo(W / 2 + b, H + b); fr.lineTo(-W / 2 - b, H + b); fr.lineTo(-W / 2 - b, -0.02);
  fr.holes.push(arch(new THREE.Path()));
  parts.push(S(place(new THREE.ExtrudeGeometry(fr, { depth: 0.2, bevelEnabled: false, curveSegments: 4 }), { x: x0, y: sill }), { surf: SURF.timber, color: woodC(ctx, pal.woodDark) }));
  parts.push(plain(box(0.045, H - 0.02, 0.05, { x: x0, y: sill + H / 2, z: 0.07 }), pal.woodDark), plain(box(W, 0.04, 0.05, { x: x0, y: sill + H - W / 2, z: 0.07 }), pal.woodDark));
  parts.push(tb(ctx, W + 0.44, 0.1, 0.34, { x: x0, y: sill - 0.06, z: 0.17 }, pal.wood));
  return parts;
}
function windowpiece(ctx) {
  const { r } = ctx, parts = [], W = R(r, 0.9, 1.2), H = R(r, 1.6, 2.0), sill = R(r, 1.1, 1.3), two = r() < 0.45;
  if (two) parts.push(...windowGeo(ctx, W * 0.8, H, sill, -W * 0.56), ...windowGeo(ctx, W * 0.8, H, sill, W * 0.56));
  else parts.push(...windowGeo(ctx, W, H, sill));
  for (let i = 0; i < 2 + Math.floor(r() * 3); i++) { const x = R(r, -W * 0.6, W * 0.6); if (r() < 0.5) parts.push(...bottle(ctx, x, sill - 0.01, 0.25)); else parts.push(...candle(ctx, x, sill - 0.01, 0.25, R(r, 0.08, 0.18), 0.03, true)); }
  return finish(parts);
}
// gold emblems for the banners, as outlines in a square of -1..1
const EMBLEMS = {
  mug: [[[-0.42, -0.5], [0.3, -0.5], [0.3, -0.22], [0.58, -0.22], [0.58, 0.28], [0.3, 0.28], [0.3, 0.42], [-0.42, 0.42]], [[0.3, -0.08], [0.44, -0.08], [0.44, 0.14], [0.3, 0.14]]],
  bird: [[[0, 0.58], [0.1, 0.46], [0.24, 0.42], [0.66, 0.66], [0.52, 0.32], [0.62, 0.14], [0.42, 0.1], [0.46, -0.08], [0.2, -0.04], [0.12, -0.2], [0.26, -0.62], [0, -0.48], [-0.26, -0.62], [-0.12, -0.2], [-0.2, -0.04], [-0.46, -0.08], [-0.42, 0.1], [-0.62, 0.14], [-0.52, 0.32], [-0.66, 0.66], [-0.24, 0.42], [-0.1, 0.46]]],
};
function banner(ctx) {
  const { r, pal, nz } = ctx, parts = [], W = R(r, 0.8, 1.0), H = R(r, 1.7, 2.2), top = R(r, 4.3, 4.7), y0 = top - H / 2 - 0.05;
  parts.push(S(place(new THREE.CylinderGeometry(0.028, 0.028, W + 0.3, 6), { y: top, z: 0.12, rz: Math.PI / 2 }), { color: pal.woodDark, smooth: true }));
  for (const sx of [-1, 1]) parts.push(metal(place(new THREE.SphereGeometry(0.05, 7, 5), { x: sx * (W / 2 + 0.17), y: top, z: 0.12 }), pal.gold), plain(box(0.03, 0.03, 0.14, { x: sx * (W / 2 + 0.06), y: top, z: 0.06 }), pal.iron));
  // the cloth: woven, hanging in gentle folds, with a swallowtail hem
  const fold = (x, y) => 0.12 + Math.sin(x * 9 + nz.n2(x, y) * 2) * 0.02 * (0.3 + (H / 2 - y) / H);
  const hem = (x) => (1 - Math.abs(x) / (W / 2)) * 0.28;
  const g = new THREE.PlaneGeometry(W, H, 8, 10), P = g.attributes.position, a = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); a[i * 3] = x / 0.35; a[i * 3 + 1] = y / 0.35; a[i * 3 + 2] = SURF.weave; P.setZ(i, fold(x, y)); if (y < -H / 2 + 0.01) P.setY(i, y + hem(x)); }
  g.setAttribute('aSurf', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals(); place(g, { y: y0 });
  const cloth = pickC(r, pal.banner);
  parts.push(S(g, { surf: SURF.weave, smooth: true, ao: false, sway: 0.15, color: (p) => vary(cloth, 1, nz.n3(p.x * 5, p.y * 5, 0) * 0.04 - smooth(0.4, 0, Math.abs(Math.sin(p.x * 9))) * 0.05) }));
  // gold edging down both sides and across the top, and the emblem (a tankard or a bird)
  const gold = (geo) => S(geo, { color: pal.gold, ao: false, sway: 0.15 });
  for (const sx of [-1, 1]) parts.push(gold(place(new THREE.PlaneGeometry(0.07, H - 0.04), { x: sx * (W / 2 - 0.035), y: y0 + 0.02, z: 0.152 })));
  parts.push(gold(place(new THREE.PlaneGeometry(W, 0.08), { y: y0 + H / 2 - 0.04, z: 0.152 })));
  const [outline, hole] = EMBLEMS[r() < 0.5 ? 'mug' : 'bird'], s = W * 0.36, sh = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x * s, y * s)));
  if (hole) sh.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x * s, y * s))));
  parts.push(gold(place(new THREE.ShapeGeometry(sh), { y: y0 + 0.16, z: 0.15 })));
  return finish(parts);
}
function cask(ctx) {       // a great cask lying on a cradle, with a brass tap, and kegs stacked beside it
  const { r, pal } = ctx, parts = [];
  parts.push(...barrelGeo(ctx, 1.5, 0.62, 0, 0.3, 0, true).map((g) => place(g, { ry: -Math.PI / 2, z: 0.82 })));
  for (const dz of [0.35, 1.3]) { parts.push(tb(ctx, 1.3, 0.3, 0.14, { y: 0.15, z: dz }, pal.woodDark)); for (const sx of [-1, 1]) parts.push(tb(ctx, 0.2, 0.3, 0.14, { x: sx * 0.52, y: 0.4, z: dz, rz: sx * 0.5 }, pal.woodDark)); }
  parts.push(metal(place(new THREE.CylinderGeometry(0.03, 0.035, 0.2, 6), { y: 0.62, z: 1.66, rx: Math.PI / 2 }), pal.brass), plain(box(0.03, 0.12, 0.03, { y: 0.7, z: 1.7 }), pal.brass), plain(box(0.1, 0.025, 0.03, { y: 0.76, z: 1.7 }), pal.brass));
  parts.push(...barrelGeo(ctx, 0.85, 0.32, 1.15, 0, 0.5), ...barrelGeo(ctx, 0.85, 0.32, -1.15, 0, 0.55));
  if (r() < 0.6) parts.push(...barrelGeo(ctx, 0.75, 0.28, 1.15, 0.85, 0.5));
  else parts.push(...mug(ctx, 1.12, 0.83, 0.5));
  return finish(parts);
}
function door(ctx) {
  const { r, pal } = ctx, parts = [], W = 1.2, H = 2.4;
  parts.push(pk(ctx, W, H, 0.08, { y: H / 2, z: 0.05 }, tint(pal.wood, R(r, -0.06, 0.03)), [W * 8 / 6, 2.6], 1));
  for (const y of [0.4, 1.25, 2.05]) { parts.push(plain(box(W - 0.14, 0.07, 0.025, { x: -0.05, y, z: 0.1 }), pal.iron)); for (let i = 0; i < 4; i++) parts.push(plain(box(0.03, 0.03, 0.02, { x: -W / 2 + 0.18 + i * 0.27, y, z: 0.118 }), tint(pal.iron, 0.12))); }
  parts.push(plain(box(0.09, 0.2, 0.02, { x: 0.42, y: 1.12, z: 0.1 }), pal.iron), metal(place(new THREE.TorusGeometry(0.065, 0.014, 4, 10), { x: 0.42, y: 1.07, z: 0.125 }), pal.iron));
  for (const sx of [-1, 1]) parts.push(S(beam(0.22, H + 0.1, 0.26, { x: sx * (W / 2 + 0.11), y: (H + 0.1) / 2, z: 0.13 }, SURF.timber), { surf: SURF.timber, color: woodC(ctx, pal.woodDark) }));
  parts.push(S(beam(W + 0.74, 0.26, 0.32, { y: H + 0.21, z: 0.16 }, SURF.timber), { surf: SURF.timber, color: woodC(ctx, pal.woodDark) }));
  for (const sx of [-1, 1]) parts.push(tb(ctx, 0.1, 0.44, 0.12, { x: sx * (W / 2 - 0.12), y: H - 0.08, z: 0.13, rz: -sx * 0.78 }, pal.woodDark));
  parts.push(S(box(W + 0.5, 0.07, 0.5, { y: 0.035, z: 0.25 }), { surf: SURF.ashlar, tile: 2.4, color: tint(pal.stone, -0.05) }));
  parts.push(plain(box(0.04, 0.04, 0.34, { x: 0.9, y: 2.36, z: 0.17 }), pal.iron), plain(box(0.03, 0.26, 0.03, { x: 0.9, y: 2.24, z: 0.07, rx: -0.9 }), pal.iron));
  parts.push(...lanternGeo(ctx, 0.9, 1.75, 0.32));
  return finish(parts);
}
function painting(ctx) {
  const { r, pal, nz } = ctx, parts = [], W = R(r, 0.8, 1.2), H = W * R(r, 0.7, 0.85), y0 = R(r, 2.0, 2.4);
  const k = Math.floor(r() * (pal.paint.length / 2)) * 2, land = pal.paint[k], sky = pal.paint[k + 1], ph = r() * 6, far = mix(land, sky, 0.55).clone(), sun = [R(r, -0.25, 0.25) * W, y0 + H * R(r, 0.18, 0.3)];
  const g = new THREE.PlaneGeometry(W, H, 16, 12); place(g, { y: y0, z: 0.06 });
  parts.push(S(g, { smooth: true, ao: false, color: (p) => {
    const v = (p.y - y0) / H + 0.5, hill = 0.4 + Math.sin(p.x * 5 + ph) * 0.07 + nz.n2(p.x * 3, 2) * 0.05, ridge = 0.56 + Math.sin(p.x * 3.1 + ph * 2) * 0.08;
    if (v < hill) return vary(land, 1, (v - hill) * 0.5 + nz.n2(p.x * 9, p.y * 9) * 0.04);
    if (v < ridge) return vary(far, 1, (v - ridge) * 0.3);
    return mix(vary(sky, 1, (v - 1) * 0.16), C('#fff2c8'), smooth(0.2, 0.05, Math.hypot(p.x - sun[0], p.y - sun[1])) * 0.7);
  } }));
  for (const [w, h, x, y] of [[W + 0.2, 0.1, 0, H / 2 + 0.05], [W + 0.2, 0.1, 0, -H / 2 - 0.05], [0.1, H, W / 2 + 0.05, 0], [0.1, H, -W / 2 - 0.05, 0]]) {
    parts.push(plain(box(w, h, 0.07, { x, y: y0 + y, z: 0.06 }), pal.gold), plain(box(w === 0.1 ? 0.03 : w - 0.14, h === 0.1 ? 0.03 : h, 0.085, { x: x * (1 - 0.035 / Math.max(0.01, Math.abs(x) || 1)), y: y0 + y * (1 - 0.035 / Math.max(0.01, Math.abs(y) || 1)), z: 0.06 }), tint(pal.gold, -0.12)));
  }
  // a sconce beside it: an iron arm holding a lantern
  const sx = (W / 2 + 0.4) * (r() < 0.5 ? -1 : 1);
  parts.push(plain(box(0.08, 0.3, 0.03, { x: sx, y: y0 - 0.12, z: 0.03 }), pal.iron), plain(box(0.035, 0.035, 0.28, { x: sx, y: y0 - 0.2, z: 0.17 }), pal.iron));
  parts.push(...lanternGeo(ctx, sx, y0 - 0.18, 0.3));
  return finish(parts);
}
function stairs(ctx) {     // a flight running along the wall up to the gallery: boarded treads, a runner, turned balusters
  const { r, pal } = ctx, parts = [], n = 13, rise = 3.2 / n, run = 0.36, Wd = 1.1, L = n * run, carpet = ctx.v % 2 ? pal.carpet : null;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + i * run + run / 2, y = (i + 1) * rise;
    parts.push(pk(ctx, run + 0.04, 0.05, Wd, { x: x - 0.01, y: y - 0.025, z: 0.6 }, pal.woodLight, [0.9, 1.8], 2));
    parts.push(tb(ctx, 0.035, rise - 0.05, Wd, { x: x - run / 2 + 0.02, y: y - rise / 2 - 0.025, z: 0.6 }, pal.wood));
    if (carpet) {
      parts.push(S(box(run + 0.045, 0.012, Wd * 0.6, { x: x - 0.01, y: y + 0.006, z: 0.6 }), { surf: SURF.weave, tile: 0.3, color: carpet, ao: false }), S(box(0.012, rise, Wd * 0.6, { x: x - run / 2 - 0.006, y: y - rise / 2, z: 0.6 }), { surf: SURF.weave, tile: 0.3, color: tint(carpet, -0.06), ao: false }));
      for (const sz of [-1, 1]) parts.push(plain(box(run + 0.047, 0.014, 0.035, { x: x - 0.01, y: y + 0.006, z: 0.6 + sz * (Wd * 0.3 - 0.03) }), ctx.pal.gold, { ao: false }));
    }
  }
  // the boarded side under the flight, its stringer, then newel posts, balusters and the handrail
  const sg = new THREE.Shape(); sg.moveTo(-L / 2, 0); sg.lineTo(L / 2, 3.2 - rise); sg.lineTo(L / 2, 0); sg.lineTo(-L / 2, 0);
  parts.push(S(place(new THREE.ExtrudeGeometry(sg, { depth: 0.05, bevelEnabled: false }), { z: 1.1 }), { surf: SURF.planks, tile: [1.6, 3.2], color: woodC(ctx, pal.woodDark) }));
  const ang = Math.atan2(3.2, L), len = Math.hypot(L, 3.2);
  parts.push(S(beam(len, 0.26, 0.09, { y: 1.6 - rise * 0.75, z: 1.14, rz: ang }, SURF.timber), { surf: SURF.timber, color: woodC(ctx, pal.wood) }));
  for (let i = 0; i < n; i++) { const x = -L / 2 + i * run + run / 2; parts.push(tb(ctx, 0.045, 0.92, 0.045, { x, y: (i + 1) * rise + 0.46, z: 1.1 }, pal.wood)); }
  parts.push(S(beam(len + 0.1, 0.07, 0.11, { y: 1.6 + rise * 0.5 + 0.92, z: 1.1, rz: ang }, SURF.timber), { surf: SURF.timber, color: woodC(ctx, pal.woodDark) }));
  for (const [x, y] of [[-L / 2 - 0.06, 0], [L / 2 + 0.02, 3.2 - rise]]) { parts.push(tb(ctx, 0.15, 1.3, 0.15, { x, y: y + 0.65, z: 1.1 }, pal.woodDark)); parts.push(S(place(new THREE.SphereGeometry(0.095, 8, 6), { x, y: y + 1.38, z: 1.1 }), { color: pal.woodDark, smooth: true })); }
  parts.push(...barrelGeo(ctx, 0.8, 0.3, L / 2 - 0.6, 0, 0.55));
  if (r() < 0.6) parts.push(...barrelGeo(ctx, 0.8, 0.3, L / 2 - 1.3, 0, 0.6));
  return finish(parts);
}

// ---- the chandelier (shell piece hung over the floor): an iron wheel of candles on chains -------------------------
export function chandelier(ctx) {
  const { r, pal } = ctx, parts = [], rad = R(r, 0.65, 0.85), n = 8;
  parts.push(metal(new THREE.TorusGeometry(rad, 0.035, 5, 20).rotateX(Math.PI / 2), pal.iron));
  parts.push(metal(place(new THREE.CylinderGeometry(0.07, 0.07, 0.09, 8), { y: 0.0 }), pal.iron), metal(place(new THREE.SphereGeometry(0.05, 6, 4), { y: -0.08 }), pal.iron));
  for (let i = 0; i < 4; i++) parts.push(plain(box(rad * 2, 0.03, 0.035, { ry: i / 4 * Math.PI }), pal.iron));
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * TAU, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    parts.push(metal(lathe([[0.015, 0], [0.05, 0.035], [0.055, 0.045], [0.03, 0.04]], 6, { x, y: 0.02, z }), pal.iron));
    parts.push(...candle(ctx, x, 0.05, z, R(r, 0.12, 0.2), 0.03));
  }
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + 0.3;
    parts.push(plain(tube([V(Math.cos(a) * rad, 0, Math.sin(a) * rad), V(0, 1.2, 0)], [0.012, 0.012], { radial: 3 }), pal.iron));
  }
  parts.push(plain(tube([V(0, 1.2, 0), V(0, 3, 0)], [0.015, 0.015], { radial: 3 }), pal.iron), metal(place(new THREE.TorusGeometry(0.05, 0.012, 3, 8), { y: 1.2 }), pal.iron));
  return finish(parts);
}
export const CHANDELIER_HALO = (rad = 0.75) => Array.from({ length: 8 }, (_, i) => [Math.cos((i + 0.5) / 8 * TAU) * rad, 0.3, Math.sin((i + 0.5) / 8 * TAU) * rad, 0.35, 1]);

export const MODELS = { roundtable, longtable, barrels, crates, chairs, post, stoolsrow, rug, hay, bar, fireplace, shelves, window: windowpiece, banner, cask, door, painting, stairs, chandelier };
