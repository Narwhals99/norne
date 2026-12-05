// Streets kit pieces, built in code from Jake's street pictures: "Generic village" (timber-framed houses with thatch,
// market stall, flowers), "Prince City" (pale stone arcades, blue tile friezes, banners, balconies, vines), "Generic
// industrial area" (tall stone mills, loading canopies, iron lamps, red gear banners) and "Drinkhold" (dark jettied
// timber houses, lanterns, awnings, quays). House fronts have their front at z = 0 and the building behind (-z); the
// generator stands them in rows along both sides of the street, facing it.
//
// Solid parts wear a layer of the surface sheet (js/surface.js: stone, plaster, timber, boards, thatch, tiles, glass);
// plants are leaf cards cut from the foliage sheet (js/foliage.js), built with the Wilderness kit's card helpers.
import * as THREE from 'three';
import { part, merge, tube, V, place, vary, mix, smooth, C, blob, doubleSide } from './geo.js';
import { CELLS, SOLID_UV } from './foliage.js';
import { SURF, TILE, SURF_GAIN } from './surface.js';
import { newCards, addStrip, addQuad, cardsGeo, planeAxes, leafBall, leafCore, canopy, tuftRing, trunk, branch, lerp3, LEAF_GAIN } from './pieces-forest.js';

const TAU = Math.PI * 2;
const R = (r, a, b) => a + (b - a) * r();
const pickC = (r, list) => list[Math.floor(r() * list.length)];
const box = (w, h, d, at = {}, seg) => place(new THREE.BoxGeometry(w, h, d, ...(seg || [1, 1, 1])), at);
const cyl = (r0, r1, h, n, at = {}) => place(new THREE.CylinderGeometry(r0, r1, h, n, 1), at);

// ---- parts -----------------------------------------------------------------------------------------------------------------
// A solid part. o: color (Color | fn(p, n)), surf (a surface layer), tile ([across, along] metres, default the layer's
// own), turn (the layer runs sideways), smooth (rounded shading; default faceted), glow, sway, ao.
// A geometry that already carries aSurf keeps it (beams, roofs, glass); the rest are mapped flat-on, by world position.
function S(geo, o = {}) {
  const lay = o.surf || 0, pre = !!geo.attributes.aSurf;
  const g = part(geo, { flat: !o.smooth, color: o.color, sway: o.sway, glow: o.glow, ao: o.ao });
  const P = g.attributes.position, N = g.attributes.normal, n = P.count;
  if (!pre) {
    const a = new Float32Array(n * 3);
    if (lay) {
      const t = o.tile ? (Array.isArray(o.tile) ? o.tile : [o.tile, o.tile]) : TILE[lay];
      for (let i = 0; i < n; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
        let u, v;
        if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = -y; } else { u = x; v = -y; }
        if (o.turn) { const q = u; u = v; v = q; }
        a[i * 3] = u / t[0]; a[i * 3 + 1] = v / t[1]; a[i * 3 + 2] = lay;
      }
    }
    g.setAttribute('aSurf', new THREE.BufferAttribute(a, 3));
  }
  if (lay) { const c = g.attributes.color.array; for (let i = 0; i < c.length; i++) c[i] *= SURF_GAIN; }
  return g;
}
// A box whose layer runs along its longest side (or `along`: 0 x, 1 y, 2 z) whatever way the box is then turned:
// beams, posts, boards, doors.
function beam(w, h, d, at, lay, o = {}) {
  const g = new THREE.BoxGeometry(w, h, d), P = g.attributes.position, N = g.attributes.normal, n = P.count, a = new Float32Array(n * 3);
  const t = o.tile || TILE[lay], long = o.along ?? (h >= w && h >= d ? 1 : w >= d ? 0 : 2);
  const off = ((at.x || 0) * 0.37 + (at.y || 0) * 0.61 + (at.z || 0) * 0.23) % 1;
  for (let i = 0; i < n; i++) {
    const p = [P.getX(i), P.getY(i), P.getZ(i)], nn = [Math.abs(N.getX(i)), Math.abs(N.getY(i)), Math.abs(N.getZ(i))];
    const f = nn[0] > 0.5 ? 0 : nn[1] > 0.5 ? 1 : 2;
    let ua, va; if (f === long) { ua = (f + 1) % 3; va = (f + 2) % 3; } else { va = long; ua = 3 - f - long; }
    a[i * 3] = p[ua] / t[0] + off; a[i * 3 + 1] = p[va] / t[1] + off * 1.7; a[i * 3 + 2] = lay;
  }
  g.setAttribute('aSurf', new THREE.BufferAttribute(a, 3));
  return place(g, at);
}
// wrap a layer round a turned shape (cylinder, lathe) using the shape's own UVs: `round` metres about, `tall` metres high
function wrapped(g, lay, round, tall, o = {}) {
  const U = g.attributes.uv, N = g.attributes.normal, P = g.attributes.position, n = P.count, a = new Float32Array(n * 3), t = o.tile || TILE[lay];
  const reps = Math.max(1, Math.round(round / t[0]));
  for (let i = 0; i < n; i++) {
    if (Math.abs(N.getY(i)) > 0.98) { a[i * 3] = P.getX(i) / t[0]; a[i * 3 + 1] = P.getZ(i) / t[1]; }
    else { a[i * 3] = U.getX(i) * reps; a[i * 3 + 1] = -U.getY(i) * tall / t[1]; }
    a[i * 3 + 2] = lay;
  }
  g.setAttribute('aSurf', new THREE.BufferAttribute(a, 3));
  return g;
}
const drum = (r0, r1, h, n, at, lay, o = {}) => place(wrapped(new THREE.CylinderGeometry(r0, r1, h, n, 1, !!o.open), lay, TAU * Math.max(r0, r1), h, o), at);
// a turned shape from a profile [[radius, y], ...]
const lathe = (prof, n, at = {}) => place(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), n), at);
// merge solid parts and leaf cards into the finished piece
function finish(parts, K) {
  const list = parts.filter(Boolean), cg = K ? cardsGeo(K) : null;
  if (cg) list.push(cg);
  for (const g of list) if (!g.attributes.aSurf) g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  const g = merge(list), T = g.attributes.aTex, U = g.attributes.uv;
  for (let i = 0; i < T.count; i++) if (T.getX(i) < 0.5) U.setXY(i, SOLID_UV[0], SOLID_UV[1]);
  return g;
}

// colours: the sheet carries the fine detail, so these only add broad weathering
function stoneC(ctx, base, o = {}) { const { nz } = ctx, b = base.clone(); return (p) => vary(b, 1, nz.n3(p.x * 0.45, p.y * 0.45, p.z * 0.45) * 0.05 - smooth(1.3, 0, p.y) * 0.07 - (o.soot ? smooth(o.soot * 0.4, o.soot, p.y) * o.sootK : 0)); }
function plasterC(ctx, base) { const { nz } = ctx, b = base.clone(); return (p) => vary(b, 1, nz.n3(p.x * 0.5, p.y * 0.5, p.z * 0.5) * 0.035 - smooth(1.6, 0.5, p.y) * 0.08); }
function woodC(ctx, base) { const { nz } = ctx, b = base.clone(); return (p) => vary(b, 1, nz.n3(p.x * 1.4, p.y * 1.4, p.z * 1.4) * 0.05); }
const wood = (ctx, g, base, lay = SURF.timber) => S(g, { surf: lay, color: woodC(ctx, base) });
const stone = (ctx, g, base, lay = SURF.ashlar, o = {}) => S(g, Object.assign({ surf: lay, color: stoneC(ctx, base) }, o));
const iron = (ctx, g, smoothed) => S(g, { color: ctx.pal.iron, smooth: smoothed });

// ---- facade parts ------------------------------------------------------------------------------------------------------
// window glass: the leading is centred on the window, `m` metres to a repeat
function glass(g, x, y, lay, m = 1) {
  const P = g.attributes.position, a = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { a[i * 3] = (P.getX(i) - x) / m + 0.5; a[i * 3 + 1] = -(P.getY(i) - y) / m; a[i * 3 + 2] = lay; }
  g.setAttribute('aSurf', new THREE.BufferAttribute(a, 3)); return g;
}
// a flat arch of wedge stones round a window or door head, facing +z
function archRing(x, y, rad, wid, z, n, colA, colB) {
  const pos = [], col = [];
  for (let k = 0; k < n; k++) {
    const a0 = Math.PI * k / n, a1 = Math.PI * (k + 1) / n, c = k % 2 ? colA : colB;
    const q = [[Math.cos(a0) * rad, Math.sin(a0) * rad], [Math.cos(a0) * (rad + wid), Math.sin(a0) * (rad + wid)], [Math.cos(a1) * (rad + wid), Math.sin(a1) * (rad + wid)], [Math.cos(a1) * rad, Math.sin(a1) * rad]];
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(x + q[i][0], y + q[i][1], z); col.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return S(g, { surf: SURF.ashlar, tile: 1.6, color: (p, nn, i) => _tc.setRGB(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]) });
}
const _tc = new THREE.Color();
// a window: leaded glass (glows at night) in a frame, with a sill; optional arched head, shutters and flower box
function windowAt(ctx, parts, K, x, y, w, h, o = {}) {
  const { r, pal } = ctx, z = o.z || 0, lay = o.glass || SURF.lattice;
  let g;
  if (o.arch) {
    const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h - w / 2);
    for (let i = 1; i < 8; i++) { const a = Math.PI * i / 8; sh.lineTo(Math.cos(a) * w / 2, h - w / 2 + Math.sin(a) * w / 2); }
    sh.lineTo(-w / 2, h - w / 2); sh.lineTo(-w / 2, 0);
    g = new THREE.ShapeGeometry(sh);
  } else { g = new THREE.PlaneGeometry(w, h); g.translate(0, h / 2, 0); }
  place(g, { x, y, z: z + 0.025 });
  parts.push(S(glass(g, x, y, lay, o.lead || 1), { smooth: true, ao: false, glow: o.dark ? 0.15 : 1, surf: lay, color: (p) => mix(pal.pane, pal.paneHi, smooth(y, y + h, p.y) * 0.55) }));
  const fc = o.frame || pal.trim, ft = 0.085;
  if (o.stone) {            // set in masonry: a stone sill, and a lintel or an arch of wedge stones
    parts.push(stone(ctx, box(w + 0.26, 0.13, 0.24, { x, y: y - 0.065, z: z + 0.1 }), o.stone));
    if (o.arch) parts.push(archRing(x, y + h - w / 2, w / 2, 0.16, z + 0.03, 6, o.stone, o.stone.clone().multiplyScalar(0.9)));
    else parts.push(stone(ctx, box(w + 0.3, 0.2, 0.12, { x, y: y + h + 0.1, z: z + 0.045 }), o.stone));
    const sh = o.arch ? h - w / 2 : h;
    for (const sx of [-1, 1]) parts.push(wood(ctx, beam(0.05, sh, 0.06, { x: x + sx * (w / 2 - 0.025), y: y + sh / 2, z: z + 0.04 }, SURF.timber), fc));
  } else {
    for (const sx of [-1, 1]) parts.push(wood(ctx, beam(ft, h + 0.02, 0.11, { x: x + sx * (w / 2 + ft / 2), y: y + h / 2, z: z + 0.05 }, SURF.timber), fc));
    parts.push(wood(ctx, beam(w + ft * 2 + 0.1, 0.1, 0.13, { x, y: y + h + 0.05, z: z + 0.06 }, SURF.timber), fc));
    parts.push(wood(ctx, beam(w + ft * 2 + 0.18, 0.085, 0.2, { x, y: y - 0.042, z: z + 0.09 }, SURF.timber), fc));
  }
  const mh = o.arch ? h - w / 2 : h;
  if (w > 0.62) parts.push(wood(ctx, beam(0.05, mh, 0.05, { x, y: y + mh / 2, z: z + 0.045 }, SURF.timber), fc));
  if (mh > 1.3) parts.push(wood(ctx, beam(w, 0.05, 0.05, { x, y: y + mh * (o.arch ? 1 : 0.6), z: z + 0.045 }, SURF.timber), fc));
  if (o.shutters) for (const sx of [-1, 1]) {
    const sw = w * 0.5 + 0.03, sxp = x + sx * (w / 2 + ft + sw / 2 + 0.02), ry = sx * R(r, 0.03, 0.3);
    parts.push(wood(ctx, beam(sw, h + 0.04, 0.045, { x: sxp, y: y + h / 2, z: z + 0.07, ry }, SURF.planks, { tile: [0.8, 3.2], along: 1 }), o.shutters, SURF.planks));
    for (const fy of [0.2, 0.8]) parts.push(S(box(sw - 0.04, 0.06, 0.02, { x: sxp, y: y + h * fy, z: z + 0.1, ry }), { color: vary(o.shutters, 1, -0.12).clone() }));
  }
  if (o.flowers) {
    parts.push(wood(ctx, beam(w + 0.22, 0.2, 0.24, { x, y: y - 0.2, z: z + 0.25 }, SURF.planks, { along: 0, tile: [0.4, 1.6] }), pal.woodDark, SURF.planks));
    posy(K, ctx, V(x, y - 0.1, z + 0.27), w / 2, 0.07, 0.3, ctx.lite ? 4 : 6, pal.blossom);
  }
}
// a boarded door on strap hinges in a heavy frame
function doorAt(ctx, parts, x, w, h, o = {}) {
  const { pal } = ctx, z = o.z || 0, y = o.y || 0, fc = o.frame || pal.trim;
  parts.push(wood(ctx, beam(w, h, 0.07, { x, y: y + h / 2, z: z + 0.03 }, SURF.planks, { tile: [w / 5 * 8, 3.2], along: 1 }), o.color || pal.door, SURF.planks));
  for (const fy of [0.22, 0.78]) parts.push(iron(ctx, box(w * 0.78, 0.07, 0.025, { x: x - w * 0.09, y: y + h * fy, z: z + 0.075 })));
  parts.push(iron(ctx, box(0.07, 0.16, 0.03, { x: x + w * 0.36, y: y + h * 0.5, z: z + 0.08 })), S(cyl(0.035, 0.035, 0.05, 6, { x: x + w * 0.36, y: y + h * 0.47, z: z + 0.11, rx: Math.PI / 2 }), { color: pal.brass || pal.gold, smooth: true }));
  if (o.stone) {
    parts.push(stone(ctx, box(w + 0.5, 0.26, 0.18, { x, y: y + h + 0.13, z: z + 0.07 }), o.stone));
    for (const sx of [-1, 1]) parts.push(stone(ctx, box(0.2, h, 0.16, { x: x + sx * (w / 2 + 0.1), y: y + h / 2, z: z + 0.06 }), o.stone));
  } else {
    parts.push(wood(ctx, beam(w + 0.44, 0.2, 0.18, { x, y: y + h + 0.1, z: z + 0.07 }, SURF.timber), fc));
    for (const sx of [-1, 1]) parts.push(wood(ctx, beam(0.15, h, 0.16, { x: x + sx * (w / 2 + 0.075), y: y + h / 2, z: z + 0.06 }, SURF.timber), fc));
  }
  if (o.step) parts.push(stone(ctx, box(w + 0.6, 0.16, 0.55, { x, y: y + 0.08, z: z + 0.27 }), pal.stoneDark));
}

// ---- roofs ---------------------------------------------------------------------------------------------------------------
// One roof slope as a smooth sheet: from the ridge line (y = yr, z = zr, x0..x1) it falls toward sd * z at `pitch`.
// L = slope length to the wall line, over = slope length of the overhang beyond it, T = thickness. Thatch gets a
// rounded, wavy eave; tiles and slates a square one. The underside of the overhang and the two cut ends come with it.
function slope(ctx, o) {
  const { nz } = ctx, { x0, x1, yr, zr, sd, pitch, L, over, T, lay } = o;
  const cp = Math.cos(pitch), sp = Math.sin(pitch), thatch = o.kind === 'thatch', nx = Math.max(1, o.nx), Lt = L + over, rho = thatch ? T * 0.5 : 0, top = -T * Math.tan(pitch);
  const rows = [];
  for (const f of (o.rows || (thatch ? [0, 0.1, 0.28, 0.5, 0.72, 0.9, 1] : [0, 0.5, 1]))) rows.push({ s: top + f * (Lt - rho - top), h: T, f });
  if (thatch) for (const a of (o.lite ? [90, 180] : [40, 90, 140, 180])) { const q = a * Math.PI / 180; rows.push({ s: Lt - rho + rho * Math.sin(q), h: T - rho + rho * Math.cos(q), f: 1, lip: a }); }
  else rows.push({ s: Lt, h: 0, f: 1, lip: 180 });
  rows.push({ s: L - 0.03, h: 0, f: 1, lip: 181, under: true });
  const t = TILE[lay], uo = (x0 * 0.31 + zr * 0.17 + sd * 0.25) % 1, pos = [], sf = [], idx = [], NR = rows.length;
  const at = (x, row) => {
    let s = row.s, h = row.h;
    if (thatch && !o.plain) {
      const edge = (nz.n3(x * 0.85, zr + sd, 3.1) * 0.09 + smooth((x1 - x0) / 2 - 1.2, (x1 - x0) / 2, Math.abs(x - (x0 + x1) / 2)) * 0.1) * Math.pow(row.f, 3);
      if (!row.under) s += edge;
      if (!row.lip) h += 0.07 * Math.sin(Math.PI * Math.min(1, Math.max(0, row.s / Lt))) + nz.n3(x * 0.5, row.s * 0.5, 7.3 + sd) * 0.06 * Math.sin(Math.PI * row.f);
    } else if (!thatch && !row.lip && !o.plain) h -= 0.05 * Math.sin(Math.PI * row.f) * (0.5 + 0.5 * nz.n3(x * 0.4, zr, 5));      // old roofs sag a little
    return [x, yr - sp * s + cp * h, zr + sd * (cp * s + sp * h)];
  };
  let len = 0;
  for (let j = 0; j < NR; j++) {
    if (j) len += Math.hypot(rows[j].s - rows[j - 1].s, rows[j].h - rows[j - 1].h);
    for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; pos.push(...at(x, rows[j])); sf.push(x / t[0] + uo, len / t[1], lay); }
  }
  for (let j = 0; j < NR - 1; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if (sd > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSurf', new THREE.Float32BufferAttribute(sf, 3)); g.setIndex(idx); g.computeVertexNormals();
  // the cut ends, and the underside of the overhang past each end wall (o.wallX = how far in the wall stands)
  const ep = [], es = [], ends = new THREE.BufferGeometry();
  const tri = (a, b, c, flip) => { for (const p of (flip ? [a, c, b] : [a, b, c])) { ep.push(p[0], p[1], p[2]); es.push((p[2] - zr) / t[0] + uo, (p[1] - yr) / t[1] * 0.5, lay); } };
  for (const [x, ex] of [[x0, -1], [x1, 1]]) {
    const flip = ex * sd < 0;
    for (let j = 0; j < NR - 2; j++) {
      const a = at(x, rows[j]), b = at(x, rows[j + 1]), a0 = at(x, { s: rows[j].s, h: 0, f: rows[j].f, lip: 1, under: rows[j].under }), b0 = at(x, { s: Math.min(rows[j + 1].s, Lt - rho), h: 0, f: rows[j + 1].f, lip: 1, under: true });
      tri(a, a0, b, flip); tri(b, a0, b0, flip);
    }
    if (o.wallX) { const xi = x - ex * o.wallX, p = (xx, s) => at(xx, { s, h: 0, f: 0, lip: 1, under: true }); tri(p(x, top), p(xi, top), p(x, L), !flip); tri(p(x, L), p(xi, top), p(xi, L), !flip); }
  }
  ends.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); ends.setAttribute('aSurf', new THREE.Float32BufferAttribute(es, 3));
  return { top: g, ends };
}
// the colour of a roof covering: broad weathering, a darker underside, moss creeping up from the eaves of old thatch
function roofC(ctx, base, o = {}) {
  const { nz, pal } = ctx, b = base.clone(), moss = pal.moss || C('#6a7a3a');
  return (p, n) => {
    const c = vary(b, 1, nz.n3(p.x * 0.4, p.y * 0.7, p.z * 0.4) * (o.amp ?? 0.07) + nz.n3(p.x * 1.7, p.y * 0.3, p.z * 0.4) * 0.03);
    if (o.moss && n.y > 0.3) c.lerp(moss, smooth(0.15, 0.7, nz.n3(p.x * 0.6 + 4, p.y * 0.4, p.z * 0.6)) * o.moss * smooth(o.y1, o.y0, p.y));
    if (n.y < 0.15) c.multiplyScalar(n.y < -0.3 ? 0.5 : 0.72);
    return c;
  };
}
// A pitched roof over a W x D block whose walls end at y0; the ridge runs along x above z = zc. kind: thatch | tile | slate.
// o: color, over (eave overhang), verge (overhang past the end walls), thick, lite (far rows), gable { color, surf, timber },
// chimney (0..1 chance), rafters (rafter ends under the eaves)
function roof(ctx, parts, W, D, y0, pitch, o = {}) {
  const { r, pal } = ctx, kind = o.kind || 'tile', thatch = kind === 'thatch', lite = !!o.lite, cx = o.x || 0;
  const over = o.over ?? 0.5, verge = o.verge ?? (thatch ? 0.36 : 0.2), T = o.thick ?? (thatch ? 0.42 : 0.1);
  const zr = o.zc ?? -D / 2, ridgeH = (D / 2) * Math.tan(pitch), yr = y0 + ridgeH, cp = Math.cos(pitch), sp = Math.sin(pitch), L = (D / 2) / cp, ov = over / cp;
  const lay = thatch ? SURF.thatch : kind === 'tile' ? SURF.tile : SURF.slate, x0 = cx - W / 2 - verge, x1 = cx + W / 2 + verge;
  const col = roofC(ctx, o.color, { moss: thatch && !lite ? 0.3 : 0, y0, y1: y0 + ridgeH * 0.6 });
  for (const sd of [1, -1]) {
    const nx = lite ? (thatch ? 2 : 1) : thatch ? (sd > 0 ? Math.round((W + 2 * verge) / (ctx.lite ? 0.95 : 0.6)) : 5) : (sd > 0 ? 4 : 2);
    const rows = lite ? (thatch ? [0, 0.6, 1] : [0, 1]) : (thatch && sd < 0) ? [0, 0.3, 0.7, 1] : null;
    const sl = slope(ctx, { x0, x1, yr, zr, sd, pitch, L, over: ov, T, lay, kind, nx, rows, lite: lite || sd < 0, wallX: lite ? 0 : verge, plain: lite && !thatch });
    parts.push(S(sl.top, { smooth: true, surf: lay, color: col }));
    if (!lite || thatch) parts.push(S(sl.ends, { surf: lay, color: (p, n) => vary(o.color, 1, n.y < -0.5 ? -0.2 : -0.1) }));
  }
  if (thatch && !lite) {      // the ridge: a saddle of fresh straw with a pointed lower edge, pinned by hazel rods
    const n = Math.max(4, Math.round((x1 - x0) / 0.42)), rs = [-1, -0.42, 0, 0.42, 1], pos = [], sf = [], idx = [], shade = [], t = TILE[lay], hh = T + 0.07;
    for (let j = 0; j < rs.length; j++) for (let i = 0; i <= n; i++) {
      const x = x0 - 0.03 + (x1 - x0 + 0.06) * i / n, e = (i % 2 ? 0.95 : 0.6), s = Math.abs(rs[j]) * e, sg = Math.sign(rs[j]);
      if (sg === 0) pos.push(x, yr + hh / cp + 0.03, zr); else pos.push(x, yr - sp * s + cp * hh, zr + sg * (cp * s + sp * hh));
      sf.push(x / t[0] + 0.37, s / t[1] + 0.1, lay); shade.push(Math.abs(rs[j]) === 1 ? 0.7 : 1);
    }
    for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSurf', new THREE.Float32BufferAttribute(sf, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(shade, 1)); g.setIndex(idx); g.computeVertexNormals();
    const ng = g.toNonIndexed(), kk = ng.attributes.aK.array; ng.deleteAttribute('aK');
    const rc = vary(o.color, 1, 0.03).clone().lerp(C('#b0783a'), 0.3);
    parts.push(S(ng, { smooth: true, surf: lay, color: (p, nn, i) => _tc.copy(rc).multiplyScalar(kk[i] * (1 + ctx.nz.n3(p.x * 0.8, p.y, p.z) * 0.06)) }));
    if (!ctx.lite) for (const sg of [1, -1]) for (const s of [0.2, 0.46]) parts.push(S(box(x1 - x0, 0.035, 0.035, { x: (x0 + x1) / 2, y: yr - sp * s + cp * (hh + 0.02), z: zr + sg * (cp * s + sp * (hh + 0.02)) }), { color: pal.woodDark || pal.timber }));
  } else if (!thatch && !lite) {
    parts.push(S(place(new THREE.CylinderGeometry(0.14, 0.14, x1 - x0 + 0.04, 5, 1, true), { rz: Math.PI / 2, x: (x0 + x1) / 2, y: yr + T / cp - 0.05, z: zr }), { smooth: true, color: vary(o.color, 1, -0.06).clone() }));
  }
  // end walls up to the ridge, with barge boards under the roof's edge
  const G = o.gable || {};
  if (G.color) for (const sx of [-1, 1]) {
    const sh = new THREE.Shape(); sh.moveTo(-D / 2, 0); sh.lineTo(D / 2, 0); sh.lineTo(0, ridgeH); sh.lineTo(-D / 2, 0);
    const g = new THREE.ShapeGeometry(sh); place(g, { ry: sx * Math.PI / 2 }); place(g, { x: cx + sx * W / 2, y: y0, z: zr });
    parts.push(S(sx > 0 ? g : doubleSide(g.toNonIndexed()), { surf: G.surf || SURF.plaster, color: G.color }));
    if (!lite && G.timber) {
      const bl = L - 0.05;
      for (const sd of [1, -1]) parts.push(wood(ctx, beam(0.07, 0.2, bl, { x: cx + sx * (W / 2 + verge - 0.06), y: yr - sp * bl / 2 - 0.04, z: zr + sd * cp * bl / 2, rx: sd * pitch }, SURF.timber), G.timber));
      if (ridgeH > 1.6) {
        parts.push(wood(ctx, beam(0.06, ridgeH - 0.2, 0.2, { x: cx + sx * (W / 2 + 0.035), y: y0 + (ridgeH - 0.2) / 2, z: zr }, SURF.timber), G.timber));
        parts.push(wood(ctx, beam(0.06, 0.18, D * 0.52, { x: cx + sx * (W / 2 + 0.035), y: y0 + ridgeH * 0.46, z: zr }, SURF.timber), G.timber));
      }
    }
  }
  if (o.rafters && !lite) for (let x = cx - W / 2 + 0.3; x < cx + W / 2; x += 0.75) parts.push(wood(ctx, beam(0.1, 0.12, ov + 0.3, { x, y: y0 - sp * (ov * 0.5) - 0.07, z: zr + D / 2 + cp * ov * 0.5 - 0.1, rx: pitch }, SURF.timber), o.rafters));
  if (o.chimney && r() < o.chimney) chimney(ctx, parts, cx + R(r, -W / 3, W / 3), zr - D * (o.chimneyZ ?? 0.16), y0 + ridgeH * 0.45, yr + R(r, 0.9, 1.3), o.chimneyCol);
  return ridgeH;
}
function chimney(ctx, parts, x, z, y0, y1, col) {
  const { pal } = ctx, c = col || pal.chimney || pal.stoneDark;
  parts.push(stone(ctx, box(0.66, y1 - y0, 0.66, { x, y: (y0 + y1) / 2, z }), c, SURF.rubble, { tile: 1.5 }));
  parts.push(stone(ctx, box(0.8, 0.12, 0.8, { x, y: y1 + 0.06, z }), pal.stoneDark, SURF.ashlar));
  for (const sx of [-1, 1]) parts.push(S(cyl(0.085, 0.11, 0.32, 7, { x: x + sx * 0.17, y: y1 + 0.28, z }), { smooth: true, color: pal.terracotta }));
  if (ctx.smoke) ctx.smoke.push([x, y1 + 0.5, z, 1]);
}

// ---- trimmings -------------------------------------------------------------------------------------------------------------
function bannerAt(ctx, parts, x, y, len, col, emblem, z0 = 0) {
  const { pal, nz } = ctx;
  parts.push(iron(ctx, cyl(0.03, 0.03, 1.3, 6, { x, y: y + 0.05, z: z0 + 0.65, rx: Math.PI / 2 }), true), S(place(new THREE.SphereGeometry(0.06, 6, 4), { x, y: y + 0.05, z: z0 + 1.32 }), { color: pal.gold, smooth: true }));
  const W = 0.75, g = new THREE.PlaneGeometry(W, len, 6, 10), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const xx = P.getX(i), yy = P.getY(i); P.setZ(i, Math.sin(xx * 7 + nz.n2(xx, yy)) * 0.03); if (yy < -len / 2 + 0.01) P.setY(i, yy - (1 - Math.abs(xx) / (W / 2)) * 0.3); }
  g.computeVertexNormals(); place(g, { ry: Math.PI / 2 }); place(g, { x, y: y - len / 2, z: z0 + 0.82 });
  parts.push(S(doubleSide(g.toNonIndexed()), { smooth: true, ao: false, sway: 0.25, color: (p) => {
    const u = (p.z - z0 - 0.82) / (W / 2), v = (p.y - (y - len / 2)) / (len / 2);
    if (Math.abs(u) > 0.82 || v > 0.92) return pal.gold;
    const d = Math.hypot(u, (v - 0.2) * 1.2);
    const on = emblem === 'gear' ? (Math.abs(d - 0.42) < 0.08 || (d < 0.42 && (Math.abs(u) < 0.07 || Math.abs(v - 0.2) < 0.06))) : emblem === 'star' ? (d < 0.12 || (d < 0.5 && Math.abs(Math.sin(Math.atan2(v - 0.2, u) * 4)) > 0.92)) : d < 0.25;
    return on ? pal.gold : vary(col, 1, nz.n3(p.y * 4, p.z * 4, 0) * 0.05).clone();
  } }));
}
const leafTone = (ctx, k = 1) => { const { r, pal } = ctx; return lerp3(pal.ivy, pal.leafLight, R(r, 0.05, 0.42), R(r, 0.8, 1.1) * LEAF_GAIN * k); };
// ivy on a wall that faces +z: leaf clumps lying against it, wider in the middle, and strands hanging loose
function wallIvy(K, ctx, x, y0, y1, w, flowers, z0 = 0) {
  const { r, pal } = ctx, n = ctx.lite ? 9 : 14;
  for (let i = 0; i < n; i++) {
    const t = Math.pow((i + r()) / n, 0.8), y = y0 + (y1 - y0) * t, hw = w / 2 * (0.4 + 0.6 * Math.sin(t * 2.7 + 0.3)), xx = x + R(r, -hw, hw), s = R(r, 0.36, 0.58);
    const m = V(R(r, -0.35, 0.35), R(r, -0.1, 0.45), 1).normalize(), [U, W] = planeAxes(m, r() * TAU), c = leafTone(ctx);
    addQuad(K, V(xx, y, z0 + 0.1 + r() * 0.1), U.multiplyScalar(s), W.multiplyScalar(s), V(m.x * 0.5, 0.45, 0.8).normalize(), r() < 0.5 ? CELLS.leaf : CELLS.leafB, c, c, 0.15, 0.15, r() < 0.5);
    if (flowers && r() < 0.5) { const fc = pickC(r, pal.blossom), k = R(r, 1.1, 1.35), fs = R(r, 0.13, 0.19); addQuad(K, V(xx + R(r, -0.15, 0.15), y + R(r, -0.15, 0.15), z0 + 0.24), V(fs, 0, 0), V(0, fs, 0), V(0, 0.5, 0.85).normalize(), CELLS.round, [fc.r * k, fc.g * k, fc.b * k], null, 0.2, 0.2, r() < 0.5); }
  }
  for (let i = 0; i < (ctx.lite ? 2 : 3); i++) {
    const xx = x + R(r, -w / 2, w / 2) * 0.8, L = R(r, 0.7, 1.3), hw = R(r, 0.28, 0.42), yy = y1 - R(r, 0, (y1 - y0) * 0.4), nn = V(0, 0.5, 0.85).normalize(), c0 = leafTone(ctx, 0.85), c1 = leafTone(ctx, 1.1);
    addStrip(K, [{ l: V(xx - hw, yy, z0 + 0.13), r: V(xx + hw, yy, z0 + 0.13), t: 1, n: nn, c: c0, sway: 0.1 }, { l: V(xx - hw, yy - L, z0 + 0.2), r: V(xx + hw, yy - L, z0 + 0.2), t: 0, n: nn, c: c1, sway: 0.7 }], CELLS.ivy, r() < 0.5);
  }
}
// a bunch of leaves with flower heads over them: window boxes, pots, beds. `at` = middle of the soil, wx / wz = half size
function posy(K, ctx, at, wx, wz, h, n, cols, o = {}) {
  const { r, pal } = ctx, nl = o.leaves ?? Math.max(2, Math.round(n / 2));
  for (let i = 0; i < nl; i++) {
    const x = at.x + (nl > 1 ? (i / (nl - 1) - 0.5) * 2 * wx * 0.8 : 0) + R(r, -0.05, 0.05), z = at.z + R(r, -wz, wz), s = h * R(r, 0.55, 0.8), a = R(r, -0.7, 0.7), c = leafTone(ctx);
    addQuad(K, V(x, at.y + s * 0.7, z), V(Math.cos(a) * s, 0, -Math.sin(a) * s), V(Math.sin(a) * 0.3 * s, s, Math.cos(a) * 0.3 * s), V(Math.sin(a) * 0.4, 0.7, 0.6).normalize(), r() < 0.5 ? CELLS.round : CELLS.leafB, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7], c, 0.1, 0.45, r() < 0.5);
  }
  for (let i = 0; i < n; i++) {
    const x = at.x + R(r, -wx, wx), z = at.z + R(r, -wz, wz * 1.6), y = at.y + h * R(r, 0.75, 1.25), fc = pickC(r, cols), k = R(r, 1.15, 1.45), s = (o.size || 0.085) * R(r, 0.8, 1.25);
    const m = V(R(r, -0.5, 0.5), R(r, 0.3, 0.8), 1).normalize(), [U, W] = planeAxes(m, r() * TAU);
    addQuad(K, V(x, y, z), U.multiplyScalar(s), W.multiplyScalar(s), V(m.x * 0.4, 0.8, 0.6).normalize(), CELLS.flower, [fc.r * k, fc.g * k, fc.b * k], null, 0.45, 0.45);
  }
}
// a bed of purple flower spikes rising out of grass
function lupines(K, parts, ctx, x, z, w) {
  const { r, pal } = ctx, cols = pal.lupine || [C('#7a5ac8')], pale = C('#efe4ff');
  tuftRing(K, ctx, ctx.lite ? 4 : 6, w * 0.38, { x, z, h: 0.34, in: 0.15 });
  for (let i = 0; i < (ctx.lite ? 5 : 8); i++) {
    const px = x + R(r, -w / 2, w / 2), pz = z + R(r, -0.22, 0.22), h = R(r, 0.3, 0.52), sh = R(r, 0.3, 0.44), fc = pickC(r, cols);
    parts.push(S(tube([V(px, 0, pz), V(px, h + sh * 0.4, pz)], [0.012, 0.007], { radial: 3, capEnd: false }), { smooth: true, color: pal.ivy, sway: 0.4, ao: false }));
    for (let k = 0; k < 2; k++) { const b = r() * Math.PI + k * Math.PI / 2; addQuad(K, V(px, h + sh * 0.5, pz), V(Math.cos(b) * sh * 0.2, 0, Math.sin(b) * sh * 0.2), V(0, sh / 2, 0), V(-Math.sin(b) * 0.5, 0.8, Math.cos(b) * 0.5).normalize(), CELLS.spike, [fc.r * 1.25, fc.g * 1.25, fc.b * 1.25], lerp3(fc, pale, 0.5, 1.35), 0.6, 0.8); }
  }
}
// a round leafy shrub (pots, barrels): a dark heart under a ball of leaf cards, flower heads on top
function shrub(K, parts, ctx, at, rad, flowersN) {
  const { r, pal } = ctx, base = pal.ivy;
  parts.push(leafCore(ctx, at, rad * 0.72, base, { sway: 0.3, swayY0: at.y - rad }));
  leafBall(K, ctx, at, rad, { size: rad * 0.62, base, light: pal.leafLight, dense: 6.5, sway: 0.35, swayY0: at.y - rad, low: -0.3 });
  for (let i = 0; i < flowersN; i++) {
    const a = r() * TAU, e = R(r, 0.15, 1.35), d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), fc = pickC(r, pal.blossom), k = R(r, 1.15, 1.45), s = R(r, 0.07, 0.1);
    const [U, W] = planeAxes(d, r() * TAU);
    addQuad(K, V(at.x + d.x * rad * 1.08, at.y + d.y * rad * 0.95, at.z + d.z * rad * 1.08), U.multiplyScalar(s), W.multiplyScalar(s), d.clone().lerp(V(0, 1, 0), 0.4).normalize(), CELLS.flower, [fc.r * k, fc.g * k, fc.b * k], null, 0.4, 0.4);
  }
}
// a lantern: glass (glows at night) in an iron cage under a peaked cap. y = its foot; the flame sits at y + 0.21
function lantern(ctx, x, y, z) {
  const { pal } = ctx, out = [];
  out.push(iron(ctx, cyl(0.1, 0.12, 0.045, 6, { x, y: y + 0.022, z }), true), iron(ctx, cyl(0.13, 0.115, 0.04, 6, { x, y: y + 0.41, z }), true));
  out.push(iron(ctx, place(new THREE.ConeGeometry(0.17, 0.15, 6), { x, y: y + 0.5, z }), false), iron(ctx, cyl(0.02, 0.02, 0.07, 5, { x, y: y + 0.6, z }), true));
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; out.push(iron(ctx, box(0.016, 0.36, 0.016, { x: x + Math.cos(a) * 0.105, y: y + 0.22, z: z + Math.sin(a) * 0.105 }))); }
  out.push(S(cyl(0.095, 0.085, 0.35, 6, { x, y: y + 0.215, z }), { color: pal.lampGlass, glow: 1, ao: false, smooth: true }));
  return out;
}
const chain = (ctx, x, y0, y1, z) => iron(ctx, cyl(0.017, 0.017, y0 - y1, 4, { x, y: (y0 + y1) / 2, z }), false);
const hook = (ctx, x, y, z) => iron(ctx, place(new THREE.TorusGeometry(0.08, 0.02, 4, 8, Math.PI * 1.4), { x, y, z }), true);
function cage(ctx, parts, x, y, z) {          // an iron hanging cage on a chain
  parts.push(chain(ctx, x, y, y - 0.5, z));
  const cy = y - 0.5 - 0.45;
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; parts.push(iron(ctx, box(0.02, 0.9, 0.02, { x: x + Math.cos(a) * 0.28, y: cy, z: z + Math.sin(a) * 0.28 }))); }
  for (const yy of [cy - 0.45, cy, cy + 0.45]) parts.push(iron(ctx, place(new THREE.TorusGeometry(0.28, 0.016, 4, 10), { x, y: yy, z, rx: Math.PI / 2 }), true));
  parts.push(iron(ctx, place(new THREE.ConeGeometry(0.31, 0.26, 8), { x, y: cy + 0.58, z }), true));
}
function signAt(ctx, parts, x, y, z0 = 0) {      // a painted board hanging from an iron arm
  const { pal, r } = ctx;
  parts.push(iron(ctx, box(0.05, 0.05, 1.15, { x, y, z: z0 + 0.57 })), iron(ctx, box(0.04, 0.55, 0.04, { x, y: y - 0.2, z: z0 + 0.14, rx: 0.8 })));
  for (const dz of [0.48, 1.02]) parts.push(iron(ctx, box(0.02, 0.12, 0.02, { x, y: y - 0.08, z: z0 + dz })));
  parts.push(wood(ctx, beam(0.07, 0.6, 0.78, { x, y: y - 0.44, z: z0 + 0.75 }, SURF.planks, { along: 2, tile: [0.8, 1.6] }), pal.woodDark, SURF.planks));
  for (const sx of [-1, 1]) parts.push(S(place(new THREE.CircleGeometry(0.19, 10), { x: x + sx * 0.04, y: y - 0.44, z: z0 + 0.75, ry: sx * Math.PI / 2 }), { smooth: true, color: pickC(r, [pal.gold, C('#c9b27a')]) }));
}

// ---- house fronts -----------------------------------------------------------------------------------------------------
// village: timber-framed, lime-washed panels, a thatched roof, a stone footing, shuttered windows with flower boxes
function cottage(ctx) {
  const { r, pal } = ctx, parts = [], K = newCards();
  const W = 6, D = 6, floors = r() < 0.7 ? 2 : 1, fh = 2.7, foot = 0.7, H = floors * fh + 0.4, jet = floors > 1 ? 0.24 : 0, T = pal.timber, y1 = foot + fh;
  const wallC = plasterC(ctx, pal.plaster);
  if (floors > 1) {
    parts.push(S(box(W, y1, D, { y: y1 / 2, z: -D / 2 }, [1, 2, 1]), { surf: SURF.plaster, color: wallC }));
    parts.push(S(box(W, H - y1, D + jet, { y: (H + y1) / 2, z: -D / 2 + jet / 2 }), { surf: SURF.plaster, color: wallC }));
  } else parts.push(S(box(W, H, D, { y: H / 2, z: -D / 2 }, [1, 2, 1]), { surf: SURF.plaster, color: wallC }));
  parts.push(stone(ctx, box(W + 0.14, foot, D + 0.14, { y: foot / 2, z: -D / 2 }), pal.stone, SURF.rubble));
  // the frame: corner posts, a sill beam on the footing, the jetty beam on its joist ends, a wall plate, studs and braces
  const nW = 3, bay = W / nW, door = 1;
  for (let f = 0; f < floors; f++) {
    const zf = f ? jet : 0, ya = f ? y1 : foot, yb = f || floors === 1 ? H : y1, hh = yb - ya;
    for (const sx of [-1, 1]) parts.push(wood(ctx, beam(0.26, hh, 0.28, { x: sx * (W / 2 - 0.1), y: ya + hh / 2, z: zf - 0.03 }, SURF.timber), T));
    for (let i = 1; i < nW; i++) parts.push(wood(ctx, beam(0.17, hh, 0.12, { x: -W / 2 + i * bay, y: ya + hh / 2, z: zf + 0.025 }, SURF.timber), T));
    parts.push(wood(ctx, beam(W, 0.2, 0.15, { y: yb - 0.1, z: zf + 0.035 }, SURF.timber), T));
    if (!f) parts.push(wood(ctx, beam(W, 0.16, 0.15, { y: foot + 0.08, z: 0.035 }, SURF.timber), T));
    else {
      parts.push(wood(ctx, beam(W + 0.06, 0.26, 0.18, { y: y1 + 0.13, z: jet + 0.04 }, SURF.timber), T));
      for (let x = -W / 2 + 0.2; x < W / 2; x += (W - 0.4) / 8) parts.push(wood(ctx, beam(0.15, 0.17, jet + 0.16, { x, y: y1 - 0.09, z: jet / 2 + 0.03 }, SURF.timber), T));
    }
    for (let i = 0; i < nW; i++) {
      const cx = -W / 2 + (i + 0.5) * bay, wy = ya + (f ? 0.85 : 0.75);
      if (!f && i === door) continue;
      if (f && r() < 0.35) {      // a braced panel instead of a window
        const sx = r() < 0.5 ? 1 : -1, bl = Math.hypot(bay - 0.3, hh - 0.3);
        parts.push(wood(ctx, beam(0.15, bl, 0.1, { x: cx, y: ya + hh / 2, z: zf + 0.02, rz: sx * Math.atan2(bay - 0.3, hh - 0.3) }, SURF.timber), T));
        continue;
      }
      const ww = R(r, 0.74, 0.92), wh = R(r, 0.95, 1.12);
      windowAt(ctx, parts, K, cx, wy, ww, wh, { shutters: f || r() < 0.5 ? pal.shutter : null, flowers: r() < 0.5, z: zf + 0.02, frame: T });
      parts.push(wood(ctx, beam(bay - 0.2, 0.1, 0.1, { x: cx, y: wy - 0.3, z: zf + 0.02 }, SURF.timber), T));
    }
  }
  for (const sx of [-1, 1]) {      // the end walls: sill, floor beam, wall plate and posts
    const xs = sx * (W / 2 + 0.02), dd = D + jet, zc = (-D + jet) / 2;
    parts.push(wood(ctx, beam(0.1, 0.16, D, { x: xs, y: foot + 0.08, z: -D / 2 }, SURF.timber), T), wood(ctx, beam(0.1, 0.2, dd, { x: xs, y: H - 0.1, z: zc }, SURF.timber), T));
    if (floors > 1) parts.push(wood(ctx, beam(0.1, 0.24, dd, { x: xs, y: y1 + 0.12, z: zc }, SURF.timber), T));
    for (const z of [-D + 0.12, -D * 0.5]) parts.push(wood(ctx, beam(0.1, H - foot, 0.22, { x: xs, y: (H + foot) / 2, z }, SURF.timber), T));
    if (floors > 1) parts.push(wood(ctx, beam(0.1, 2.5, 0.15, { x: xs, y: y1 + (H - y1) / 2, z: -D * 0.25, rx: 0.75 * sx }, SURF.timber), T));
  }
  const dx = -W / 2 + (door + 0.5) * bay;
  doorAt(ctx, parts, dx, 1.05, 2.05, { y: 0.16, z: 0.02, step: true, frame: T });
  roof(ctx, parts, W, D + jet, H, R(r, 0.76, 0.9), { kind: 'thatch', color: pal.thatch, over: 0.62, zc: (-D + jet) / 2, chimney: 0.7, gable: { color: wallC, timber: T } });
  if (r() < 0.45) signAt(ctx, parts, W / 2 - 0.6, fh + 0.5, jet);
  if (r() < 0.55) {      // a thatched porch over the door on two posts, a bench beside it
    const pw = 2.6, pd = 1.25, ph = 2.45, zp = jet + pd, pp = 0.5;
    for (const sx of [-1, 1]) {
      parts.push(wood(ctx, beam(0.17, ph, 0.17, { x: dx + sx * (pw / 2 - 0.1), y: ph / 2, z: zp - 0.1 }, SURF.timber), T));
      parts.push(wood(ctx, beam(0.1, 0.95, 0.1, { x: dx + sx * (pw / 2 - 0.1), y: ph - 0.36, z: zp - 0.46, rx: 0.8 }, SURF.timber), T));
      parts.push(wood(ctx, beam(0.12, 0.14, pd + 0.1, { x: dx + sx * (pw / 2 - 0.1), y: ph + 0.07 + Math.tan(pp) * pd / 2, z: zp - pd / 2 - 0.05, rx: pp }, SURF.timber), T));
    }
    parts.push(wood(ctx, beam(pw + 0.2, 0.17, 0.17, { x: dx, y: ph, z: zp - 0.1 }, SURF.timber), T));
    const sl = slope(ctx, { x0: dx - pw / 2 - 0.3, x1: dx + pw / 2 + 0.3, yr: ph + 0.12 + Math.tan(pp) * pd, zr: jet, sd: 1, pitch: pp, L: pd / Math.cos(pp), over: 0.3, T: 0.26, lay: SURF.thatch, kind: 'thatch', nx: ctx.lite ? 4 : 6, rows: [0, 0.35, 0.7, 1] });
    const pc = roofC(ctx, vary(pal.thatch, 1, -0.02).clone(), {});
    parts.push(S(sl.top, { smooth: true, surf: SURF.thatch, color: pc }), S(sl.ends, { surf: SURF.thatch, color: vary(pal.thatch, 1, -0.12).clone() }));
    parts.push(wood(ctx, beam(1.15, 0.08, 0.36, { x: dx + 1.95, y: 0.47, z: jet + 0.34 }, SURF.planks, { along: 0, tile: [0.8, 1.6] }), pal.woodLight, SURF.planks));
    for (const ox of [-0.45, 0.45]) parts.push(wood(ctx, beam(0.08, 0.44, 0.3, { x: dx + 1.95 + ox, y: 0.22, z: jet + 0.34 }, SURF.timber), pal.woodDark));
  }
  if (r() < 0.6) wallIvy(K, ctx, (r() < 0.5 ? -1 : 1) * (W / 2 - 0.75), 0.5, H - 0.1, 1.7, r() < 0.5, jet + 0.05);
  if (r() < 0.7) for (const sx of [-1, 1]) if (r() < 0.6) lupines(K, parts, ctx, dx + sx * 1.75, 0.5, 1.2);
  return finish(parts, K);
}
// Prince City: pale stone, an arcade of round arches at street level, tall windows above, a blue tile frieze, a balcony,
// a heavy cornice under a tiled roof, banners and vines
function townhouse(ctx) {
  const { r, pal } = ctx, parts = [], K = newCards();
  const W = 7.2, D = 6, floors = 3 + (r() < 0.4 ? 1 : 0), gh = 4.4, fh = 3.0, up = gh + 0.5, H = up + (floors - 1) * fh, zw = -1.6;
  const SL = pal.stoneLight, ST = pal.stone;
  parts.push(stone(ctx, box(W, H, D, { y: H / 2, z: zw - D / 2 }, [1, 3, 1]), SL));
  // arcade: piers and round arches standing 1.6 m out from the wall, a walk behind
  const nA = 3, aw = W / nA, rad = (aw - 0.55) / 2, top = gh - 0.6, spring = top - rad - 0.3;
  parts.push(stone(ctx, box(W, 0.6, 1.6, { y: gh - 0.3, z: -0.8 }), SL));
  for (let i = 0; i <= nA; i++) {
    const x = Math.max(-W / 2 + 0.28, Math.min(W / 2 - 0.28, -W / 2 + i * aw));
    parts.push(S(drum(0.23, 0.27, spring - 0.42, 10, { x, y: 0.3 + (spring - 0.42) / 2, z: -0.3 }, SURF.ashlar, { tile: [1.6, 1.6] }), { smooth: true, surf: SURF.ashlar, color: stoneC(ctx, SL) }));
    parts.push(stone(ctx, box(0.62, 0.3, 0.62, { x, y: 0.15, z: -0.3 }), ST), stone(ctx, box(0.5, 0.1, 0.5, { x, y: spring - 0.17, z: -0.3 }), ST), stone(ctx, box(0.64, 0.14, 0.64, { x, y: spring - 0.05, z: -0.3 }), ST));
  }
  for (let i = 0; i < nA; i++) {
    const cx = -W / 2 + (i + 0.5) * aw;
    const sh = new THREE.Shape(); sh.moveTo(-aw / 2, top - spring); sh.lineTo(-aw / 2, 0); sh.lineTo(-rad, 0);
    for (let k = 1; k < 12; k++) { const a = Math.PI - Math.PI * (k / 12); sh.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
    sh.lineTo(rad, 0); sh.lineTo(aw / 2, 0); sh.lineTo(aw / 2, top - spring); sh.lineTo(-aw / 2, top - spring);
    const g = new THREE.ShapeGeometry(sh); place(g, { x: cx, y: spring, z: 0.0 });
    parts.push(S(g, { smooth: true, surf: SURF.ashlar, color: stoneC(ctx, SL) }));
    parts.push(archRing(cx, spring, rad, 0.26, 0.02, 12, ST, ST.clone().multiplyScalar(0.92)));
    parts.push(stone(ctx, box(0.3, 0.44, 0.14, { x: cx, y: spring + rad + 0.13, z: 0.06 }), SL));
    if (i === 1 || r() < 0.4) doorAt(ctx, parts, cx, 1.2, 2.4, { z: zw + 0.02, color: pal.door, stone: ST });
    else windowAt(ctx, parts, K, cx, 0.9, aw * 0.45, 1.6, { z: zw + 0.02, arch: true, frame: pal.trim, stone: ST, glass: SURF.panes });
  }
  parts.push(S(box(W - 0.1, 0.05, 1.5, { y: top - 0.03, z: -0.82 }), { surf: SURF.planks, color: C('#5a4a3a') }));
  // upper floors: tall arched windows with stone sills, string courses
  for (let f = 1; f < floors; f++) {
    const y0 = up + (f - 1) * fh, n = 3;
    for (let i = 0; i < n; i++) windowAt(ctx, parts, K, -W / 2 + (i + 0.5) * W / n, y0 + 0.55, 0.85, 1.75, { z: zw, arch: true, frame: pal.trim, stone: ST, glass: SURF.panes, flowers: f === 2 && r() < 0.35 });
    if (f > 1) parts.push(stone(ctx, box(W + 0.1, 0.16, 0.2, { y: y0, z: zw + 0.1 }), ST));
  }
  // blue tile frieze over the arcade: glazed diamonds on blue between gold bands
  const fy = gh + 0.26;
  parts.push(S(glass(box(W, 0.42, 0.05, { y: fy, z: zw + 0.03 }), 0, fy, SURF.lattice, 0.84), { ao: false, surf: SURF.lattice, color: (p) => vary(pal.tile, 1, ctx.nz.n3(p.x * 3, p.y * 3, 0) * 0.05 + 0.08) }));
  for (const yy of [fy - 0.24, fy + 0.24]) parts.push(S(box(W, 0.06, 0.08, { y: yy, z: zw + 0.04 }), { color: pal.gold }));
  // a balcony on the first floor
  if (r() < 0.65) {
    const bw = 2.6, bx = (r() < 0.5 ? -1 : 1) * (W / 2 - bw / 2 - 0.3), by = up + 0.45;
    parts.push(stone(ctx, box(bw, 0.18, 0.9, { x: bx, y: by, z: zw + 0.45 }), ST));
    for (const sx of [-1, 1]) parts.push(stone(ctx, box(0.16, 0.34, 0.7, { x: bx + sx * (bw / 2 - 0.3), y: by - 0.24, z: zw + 0.35, rx: -0.5 }), ST));
    for (let x = bx - bw / 2 + 0.12; x <= bx + bw / 2 - 0.05; x += 0.24) parts.push(S(lathe([[0.05, 0], [0.075, 0.12], [0.04, 0.34], [0.07, 0.56], [0.05, 0.7]], 5, { x, y: by + 0.09, z: zw + 0.82 }), { smooth: true, color: stoneC(ctx, SL) }));
    for (const sx of [-1, 1]) parts.push(stone(ctx, box(0.16, 0.86, 0.16, { x: bx + sx * (bw / 2 - 0.02), y: by + 0.45, z: zw + 0.82 }), ST));
    parts.push(stone(ctx, box(bw + 0.1, 0.1, 0.18, { x: bx, y: by + 0.85, z: zw + 0.82 }), ST));
  }
  // cornice on brackets, and the edge of a tiled roof above it
  parts.push(stone(ctx, box(W + 0.3, 0.3, 0.6, { y: H + 0.05, z: zw + 0.15 }), ST));
  for (let x = -W / 2 + 0.3; x < W / 2; x += 0.6) parts.push(stone(ctx, box(0.16, 0.22, 0.34, { x, y: H - 0.2, z: zw + 0.2 }), ST));
  parts.push(stone(ctx, box(W + 0.4, 0.14, 0.75, { y: H + 0.27, z: zw + 0.2 }), SL));
  roof(ctx, parts, W + 0.3, D + 0.6, H + 0.34, 0.5, { kind: 'tile', color: pal.roof, zc: zw - D / 2 + 0.25, over: 0.1, verge: 0.05, chimney: 0.5, chimneyCol: ST, gable: { color: stoneC(ctx, SL), surf: SURF.ashlar } });
  // banners, vines with flowers, lanterns
  if (r() < 0.7) bannerAt(ctx, parts, (r() < 0.5 ? -1 : 1) * W / 6, H - 0.3, R(r, 2.6, 3.4), pickC(r, pal.bannerCol), 'star', zw);
  if (r() < 0.75) wallIvy(K, ctx, (r() < 0.5 ? -1 : 1) * (W / 2 - 0.7), gh + 0.2, H - 0.2, 1.5, true, zw);
  for (const sx of [-1, 1]) {      // lanterns on iron brackets on the outer piers
    const lx = sx * (W / 2 - 0.28);
    parts.push(iron(ctx, box(0.04, 0.04, 0.5, { x: lx, y: 3.05, z: 0.0 })), iron(ctx, box(0.03, 0.35, 0.03, { x: lx, y: 2.9, z: -0.15, rx: 0.7 })));
    parts.push(...lantern(ctx, lx, 2.45, 0.22));
  }
  if (r() < 0.45) {      // a red canvas awning slung out over one upper window
    const ax = (r() < 0.5 ? -1 : 1) * W / 3, g2 = new THREE.PlaneGeometry(1.6, 1.4, 6, 4), P = g2.attributes.position;
    for (let i = 0; i < P.count; i++) { const xx = P.getX(i), yy = P.getY(i); P.setZ(i, -Math.abs(Math.sin(xx * 2)) * 0.05 - (0.5 - yy / 1.4) ** 2 * 0.25); if (yy < -0.69) P.setY(i, yy + Math.abs(Math.sin(xx * 8)) * 0.1); }
    g2.computeVertexNormals(); place(g2, { rx: -Math.PI / 2 + 0.6 }); place(g2, { x: ax, y: up + 2.55, z: zw + 0.6 });
    const cc = pickC(r, pal.canvas);
    parts.push(S(doubleSide(g2.toNonIndexed()), { smooth: true, color: (q) => vary(cc, 1, ctx.nz.n3(q.x * 3, q.y * 3, q.z * 3) * 0.08), sway: 0.15, ao: false }));
    for (const sx of [-1, 1]) parts.push(iron(ctx, box(0.02, 0.02, 1.2, { x: ax + sx * 0.78, y: up + 2.2, z: zw + 0.6, rx: -0.6 })));
  }
  parts.push(chain(ctx, 0, top, top - 0.5, -0.8));
  parts.push(...lantern(ctx, 0, top - 1.05, -0.8));
  return finish(parts, K);
}
// industrial: a tall stone mill with rows of small-paned windows, a hoist beam and chain, slate roof, a timber loading
// canopy on posts at street level with crates under it, red gear banners
function mill(ctx) {
  const { r, pal } = ctx, parts = [], K = null;
  const W = 7.4, D = 7, floors = 3 + Math.floor(r() * 2), fh = 2.8, H = floors * fh + 0.6;
  parts.push(S(box(W, H, D, { y: H / 2, z: -D / 2 }, [1, 4, 1]), { surf: SURF.ashlar, color: stoneC(ctx, pal.stone, { soot: H, sootK: 0.07 }) }));
  parts.push(stone(ctx, box(W + 0.16, 0.5, D + 0.16, { y: 0.25, z: -D / 2 }), pal.stoneDark));
  const n = Math.max(2, Math.round(W / 1.7));
  for (let f = 0; f < floors; f++) {
    const y0 = 0.5 + f * fh;
    for (let i = 0; i < n; i++) { if (f === 0 && i === Math.floor(n / 2)) continue; windowAt(ctx, parts, K, -W / 2 + (i + 0.5) * W / n, y0 + 0.6, 0.75, 1.35, { z: 0.0, frame: pal.trim, stone: pal.stoneDark, glass: SURF.panes, dark: f > 0 && r() < 0.3 }); }
    if (f) parts.push(stone(ctx, box(W + 0.06, 0.14, 0.12, { y: y0, z: 0.06 }), pal.stoneDark));
  }
  for (const sx of [-1, 1]) for (let y = 0.7; y < H - 0.2; y += 0.8) parts.push(stone(ctx, box(0.5 + ((Math.round(y / 0.8)) % 2) * 0.22, 0.4, 0.1, { x: sx * (W / 2 - 0.25), y, z: 0.04 }), pal.stoneDark));      // quoins
  doorAt(ctx, parts, -W / 2 + (Math.floor(n / 2) + 0.5) * W / n, 1.6, 2.4, { color: pal.woodDark, stone: pal.stoneDark });
  // hoist beam with chain and hook
  const hx = R(r, -W / 3, W / 3);
  parts.push(wood(ctx, beam(0.22, 0.22, 1.5, { x: hx, y: H - 0.6, z: 0.55 }, SURF.timber), pal.woodDark), wood(ctx, beam(0.1, 0.8, 0.1, { x: hx, y: H - 1.0, z: 0.3, rx: -0.75 }, SURF.timber), pal.woodDark));
  parts.push(chain(ctx, hx, H - 0.7, H - 1.72, 1.2), hook(ctx, hx, H - 1.8, 1.2));
  roof(ctx, parts, W, D, H, 0.5, { kind: 'slate', color: pal.slate, over: 0.3, chimney: 0.5, gable: { color: stoneC(ctx, pal.stone), surf: SURF.ashlar } });
  // a timber gallery along the first floor with stairs down to the street
  const gal = r() < 0.4, WD = pal.woodDark, WL = pal.woodLight;
  if (gal) {
    const gw = 4.4, gx = (r() < 0.5 ? -1 : 1) * (W / 2 - gw / 2 - 0.2), gy = 3.0, gd = 1.6;
    parts.push(wood(ctx, beam(gw, 0.16, gd, { x: gx, y: gy, z: gd / 2 }, SURF.planks, { along: 0 }), WL, SURF.planks));
    for (const sx of [-1, 1]) { parts.push(wood(ctx, beam(0.2, gy, 0.2, { x: gx + sx * (gw / 2 - 0.1), y: gy / 2, z: gd - 0.1 }, SURF.timber), WD)); parts.push(wood(ctx, beam(0.12, 1.0, 0.12, { x: gx + sx * (gw / 2 - 0.1), y: gy - 0.45, z: gd - 0.5, rx: 0.8 }, SURF.timber), WD)); }
    for (let x = gx - gw / 2 + 0.1; x <= gx + gw / 2; x += 0.43) parts.push(wood(ctx, beam(0.06, 0.9, 0.06, { x, y: gy + 0.5, z: gd - 0.05 }, SURF.timber), WD));
    parts.push(wood(ctx, beam(gw, 0.08, 0.12, { x: gx, y: gy + 0.95, z: gd - 0.05 }, SURF.timber), WD));
    const sdir = gx > 0 ? -1 : 1, ns = 12;          // the stairs run along the front, down toward the middle of the house
    for (let k = 0; k < ns; k++) parts.push(wood(ctx, beam(0.32, 0.08, 1.0, { x: gx + sdir * (gw / 2 + 0.16 + k * 0.32), y: gy - (k + 1) * gy / (ns + 1), z: gd - 0.6 }, SURF.planks, { along: 2 }), WL, SURF.planks));
    const sl = Math.hypot(ns * 0.32, gy), sa = Math.atan2(gy, ns * 0.32);
    for (const zz of [gd - 1.1, gd - 0.1]) parts.push(wood(ctx, beam(sl, 0.2, 0.08, { x: gx + sdir * (gw / 2 + ns * 0.16), y: gy / 2, z: zz, rz: -sdir * sa }, SURF.timber), WD));
    parts.push(wood(ctx, beam(sl, 0.06, 0.06, { x: gx + sdir * (gw / 2 + ns * 0.16), y: gy / 2 + 0.95, z: gd - 0.1, rz: -sdir * sa }, SURF.timber), WD));
  }
  // loading canopy, a hoist chain under it
  if (!gal && r() < 0.8) {
    const cw = R(r, 3.4, 4.6), cx = R(r, -W / 2 + cw / 2, W / 2 - cw / 2), cd = 2.4, ch = 3.0, pc = 0.3;
    for (const sx of [-1, 1]) { parts.push(wood(ctx, beam(0.2, ch, 0.2, { x: cx + sx * (cw / 2 - 0.1), y: ch / 2, z: cd - 0.1 }, SURF.timber), WD)); parts.push(wood(ctx, beam(0.12, 1.2, 0.12, { x: cx + sx * (cw / 2 - 0.1), y: ch - 0.5, z: cd - 0.6, rx: 0.8 }, SURF.timber), WD)); parts.push(wood(ctx, beam(0.12, 0.14, cd + 0.2, { x: cx + sx * (cw / 2 - 0.1), y: ch + 0.1 + Math.tan(pc) * cd / 2, z: cd / 2 - 0.1, rx: pc }, SURF.timber), WD)); }
    parts.push(wood(ctx, beam(cw + 0.1, 0.2, 0.2, { x: cx, y: ch, z: cd - 0.1 }, SURF.timber), WD));
    const sl = slope(ctx, { x0: cx - cw / 2 - 0.2, x1: cx + cw / 2 + 0.2, yr: ch + 0.2 + Math.tan(pc) * cd, zr: 0, sd: 1, pitch: pc, L: cd / Math.cos(pc), over: 0.3, T: 0.07, lay: SURF.slate, kind: 'slate', nx: 2 });
    parts.push(S(sl.top, { smooth: true, surf: SURF.slate, color: roofC(ctx, pal.slate, {}) }), S(sl.ends, { color: vary(pal.slate, 1, -0.08).clone() }));
    parts.push(chain(ctx, cx, ch - 0.1, ch - 1.12, cd * 0.55), hook(ctx, cx, ch - 1.2, cd * 0.55));
    for (let i = 0; i < 2 + Math.floor(r() * 3); i++) { const s = R(r, 0.5, 0.8), x = cx + R(r, -cw / 2 + 0.4, cw / 2 - 0.4); parts.push(crate(ctx, s, { x, y: s / 2, z: R(r, 0.4, cd - 0.5), ry: R(r, -0.3, 0.3) })); }
  }
  if (r() < 0.6) bannerAt(ctx, parts, R(r, -W / 2 + 0.8, W / 2 - 0.8), H - 0.5, R(r, 3, 4.2), pal.bannerCol[0], 'gear');
  return finish(parts, K);
}
// a packing crate: boards with corner battens
function crate(ctx, s, at) {
  const { pal } = ctx, g = [wood(ctx, beam(s, s, s, {}, SURF.planks, { tile: [s * 1.6, 3.2], along: 0 }), pal.crate, SURF.planks)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.push(S(box(0.07, s + 0.02, 0.07, { x: sx * (s / 2 - 0.02), z: sz * (s / 2 - 0.02) }), { color: vary(pal.crate, 1, -0.08).clone() }));
  for (const q of g) { if (!q.attributes.aSurf) q.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 3), 3)); }
  return place(merge(g), at);
}
// Drinkhold: dark weathered timber, jettied upper floors leaning over the street, warm lit windows, a lantern, shingles
function dockhouse(ctx) {
  const { r, pal } = ctx, parts = [], K = null;
  const W = 5.8, D = 6, floors = 2 + (r() < 0.6 ? 1 : 0), fh = 2.6, T = pal.timber;
  let y = 0;
  for (let f = 0; f < floors; f++) {
    const zf = f * 0.45;
    if (!f) parts.push(stone(ctx, box(W, fh, D, { y: fh / 2, z: -D / 2 }), pal.stoneDark, SURF.rubble));
    else parts.push(S(box(W, fh, D, { y: y + fh / 2, z: -D / 2 + zf }), { surf: SURF.planks, color: woodC(ctx, pal.planks) }));
    // a beam at the floor line on brackets, corner posts
    parts.push(wood(ctx, beam(W + 0.12, 0.28, 0.3, { y: y + 0.06, z: zf + 0.05 }, SURF.timber), T));
    for (const sx of [-1, 1]) parts.push(wood(ctx, beam(0.26, fh, 0.24, { x: sx * (W / 2 - 0.1), y: y + fh / 2, z: zf + 0.06 }, SURF.timber), T));
    if (f) for (let x = -W / 2 + 0.5; x < W / 2; x += 1.2) parts.push(wood(ctx, beam(0.15, 0.75, 0.15, { x, y: y - 0.22, z: zf - 0.2, rx: 0.7 }, SURF.timber), T));
    const n = Math.max(2, Math.round(W / 2));
    for (let i = 0; i < n; i++) { if (f === 0 && i === 0) continue; windowAt(ctx, parts, K, -W / 2 + (i + 0.5) * W / n, y + 0.75, 0.8, 1.05, { z: zf, frame: T, shutters: r() < 0.3 ? T : null }); }
    y += fh;
  }
  doorAt(ctx, parts, -W / 2 + 0.5 * W / Math.max(2, Math.round(W / 2)), 1.0, 2.1, { color: pal.door, frame: T, z: 0.01 });
  const jutTop = (floors - 1) * 0.45;
  parts.push(wood(ctx, beam(W + 0.12, 0.22, 0.26, { y: y - 0.05, z: jutTop + 0.05 }, SURF.timber), T));
  roof(ctx, parts, W, D + jutTop, y, 0.95, { kind: 'slate', color: pal.shingle, over: 0.5, zc: (-D + jutTop) / 2, chimney: 0.6, rafters: T, gable: { color: woodC(ctx, pal.planks), surf: SURF.planks, timber: T } });
  // a lantern on a bracket, sometimes a hanging cage and a tattered awning over the ground floor
  const lx = W / 2 - 0.7;
  parts.push(iron(ctx, box(0.05, 0.05, 0.75, { x: lx, y: 2.5, z: 0.36 })), iron(ctx, box(0.035, 0.45, 0.035, { x: lx, y: 2.36, z: 0.14, rx: 0.8 })));
  parts.push(...lantern(ctx, lx, 1.95, 0.68));
  if (r() < 0.45) { const cx = -W / 2 + 1.2; parts.push(wood(ctx, beam(0.16, 0.16, 1.6, { x: cx, y: 4.4, z: 0.8 }, SURF.timber), T)); cage(ctx, parts, cx, 4.3, 1.45); }
  if (r() < 0.6) {
    const aw = R(r, 2.4, 3.6), ax = R(r, -W / 2 + aw / 2, W / 2 - aw / 2), g2 = new THREE.PlaneGeometry(aw, 1.6, 6, 3), P = g2.attributes.position;
    for (let i = 0; i < P.count; i++) { const xx = P.getX(i), yy = P.getY(i); P.setZ(i, Math.sin(xx * 3) * 0.05); if (yy < -0.79) P.setY(i, yy + Math.abs(Math.sin(xx * 7)) * 0.15); }
    g2.computeVertexNormals(); place(g2, { rx: -Math.PI / 2 + 0.5 }); place(g2, { x: ax, y: 2.3, z: 0.75 });
    const cc = pickC(r, pal.canvas);
    parts.push(S(doubleSide(g2.toNonIndexed()), { smooth: true, color: (p) => vary(cc, 1, ctx.nz.n3(p.x * 3, p.y * 3, p.z * 3) * 0.08), sway: 0.15, ao: false }));
    for (const sx of [-1, 1]) parts.push(wood(ctx, beam(0.05, 0.05, 1.7, { x: ax + sx * (aw / 2 - 0.05), y: 2.28, z: 0.75, rx: 0.5 }, SURF.timber), T));
  }
  return finish(parts, K);
}

// ---- street props -------------------------------------------------------------------------------------------------------
function lamppost(ctx) {      // a turned iron post on a stepped foot, a caged lantern on top (light + glow)
  const { pal } = ctx, parts = [];
  parts.push(iron(ctx, lathe([[0.3, 0], [0.3, 0.1], [0.22, 0.16], [0.2, 0.3], [0.15, 0.36], [0.13, 0.8], [0.16, 0.86], [0.1, 0.96], [0.075, 1.2], [0.06, 3.15], [0.11, 3.22], [0.07, 3.3], [0.2, 3.46], [0.2, 3.5]], 8), true));
  parts.push(...lantern(ctx, 0, 3.5, 0));
  parts.push(iron(ctx, box(0.62, 0.035, 0.035, { y: 3.02 })));
  for (const sx of [-1, 1]) parts.push(iron(ctx, box(0.05, 0.07, 0.05, { x: sx * 0.31, y: 3.02 })));
  void pal; return finish(parts, null);
}
function awning(ctx, w, d, o = {}) {      // striped canvas with a scalloped front edge
  const { r, pal } = ctx, aw = new THREE.PlaneGeometry(w, d, 10, 4), P = aw.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, -Math.abs(Math.sin(x * 4)) * 0.05 - (0.25 - (y / d) ** 2) * 0.3); if (y < -d / 2 + 0.01) P.setY(i, y + Math.abs(Math.sin(x * Math.PI / (w / 10))) * 0.12); }
  aw.computeVertexNormals(); place(aw, { rx: -Math.PI / 2 + (o.tilt ?? 0.35) });
  const a = pickC(r, pal.canvas), b = C('#e8dcc0'), sw = w / 10;
  return S(doubleSide(aw.toNonIndexed()), { smooth: true, color: (p) => vary(Math.floor((p.x + 50) / sw + 0.5) % 2 ? a : b, 1, ctx.nz.n3(p.x * 2, p.y * 2, p.z * 2) * 0.05), sway: 0.12, ao: false });
}
// a heap of fruit or vegetables in a shallow crate
function produce(ctx, parts, x, y, z, col) {
  const { r, pal } = ctx;
  parts.push(wood(ctx, beam(0.5, 0.16, 0.42, { x, y: y + 0.08, z }, SURF.planks, { along: 0, tile: [0.6, 1.6] }), pal.crate, SURF.planks));
  parts.push(S(place(new THREE.SphereGeometry(0.21, 7, 4, 0, TAU, 0, Math.PI / 2), { x, y: y + 0.12, z, sy: 0.55, sz: 0.85 }), { smooth: true, color: (p, n) => vary(col, 1, -0.1 + n.y * 0.06), ao: false }));
  for (let k = 0; k < (ctx.lite ? 4 : 6); k++) parts.push(S(place(new THREE.IcosahedronGeometry(0.065, 0), { x: x + R(r, -0.16, 0.16), y: y + 0.2 + R(r, 0, 0.05), z: z + R(r, -0.12, 0.12) }), { smooth: true, color: vary(col, 1, R(r, -0.04, 0.07)).clone(), ao: false }));
}
function stall(ctx) {        // market stall: trestle counter of produce under a striped awning on poles
  const { r, pal } = ctx, parts = [];
  const W = R(r, 2.0, 2.6), Dp = 1.0, WD = pal.woodDark;
  parts.push(wood(ctx, beam(W, 0.08, Dp, { y: 0.85 }, SURF.planks, { along: 0, tile: [1.0, 3.2] }), pal.woodLight, SURF.planks));
  for (const sx of [-1, 1]) { for (const sz of [-1, 1]) parts.push(wood(ctx, beam(0.07, 0.86, 0.07, { x: sx * (W / 2 - 0.12), y: 0.42, z: sz * (Dp / 2 - 0.1), rx: -sz * 0.12 }, SURF.timber), WD)); parts.push(wood(ctx, beam(0.05, 0.06, Dp - 0.2, { x: sx * (W / 2 - 0.12), y: 0.3 }, SURF.timber), WD)); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(wood(ctx, beam(0.065, sz > 0 ? 2.1 : 2.5, 0.065, { x: sx * (W / 2 - 0.03), y: sz > 0 ? 1.05 : 1.25, z: sz * (Dp / 2 + 0.15) }, SURF.timber), WD));
  for (const sz of [-1, 1]) parts.push(wood(ctx, beam(W, 0.05, 0.05, { y: sz > 0 ? 2.08 : 2.48, z: sz * (Dp / 2 + 0.15) }, SURF.timber), WD));
  parts.push(place(awning(ctx, W + 0.3, Dp + 0.7), { y: 2.32, z: 0.1 }));
  for (let i = 0; i < 4; i++) produce(ctx, parts, -W / 2 + 0.35 + i * (W - 0.7) / 3, 0.89, R(r, -0.15, 0.15), pickC(r, pal.produce));
  for (let i = 0; i < 2; i++) parts.push(crate(ctx, R(r, 0.36, 0.48), { x: R(r, -W / 2, W / 2), y: 0.2, z: R(r, 0.65, 0.95), ry: R(r, -0.4, 0.4) }));
  return finish(parts, null);
}
function wheel(ctx, parts, x, z, rad = 0.52) {
  const { pal } = ctx;
  parts.push(S(place(new THREE.TorusGeometry(rad, 0.055, 5, 16), { x, y: rad + 0.03, z }), { smooth: true, color: woodC(ctx, pal.woodDark) }));
  for (let i = 0; i < 4; i++) parts.push(wood(ctx, place(beam(0.05, rad * 1.9, 0.045, {}, SURF.timber), { rz: i / 4 * Math.PI }).translate(x, rad + 0.03, z), pal.woodLight));
  parts.push(iron(ctx, cyl(0.09, 0.09, 0.16, 8, { x, y: rad + 0.03, z, rx: Math.PI / 2 }), true));
}
function cart(ctx) {         // a two-wheeled handcart with sacks
  const { r, pal, nz } = ctx, parts = [];
  const L = R(r, 2.0, 2.6), Wd = 1.2, bedY = 0.75, WL = pal.woodLight, WD = pal.woodDark;
  parts.push(wood(ctx, beam(L, 0.08, Wd, { y: bedY }, SURF.planks, { along: 0, tile: [1.2, 3.2] }), WL, SURF.planks));
  for (const sz of [-1, 1]) { parts.push(wood(ctx, beam(L, 0.34, 0.06, { y: bedY + 0.2, z: sz * Wd / 2 }, SURF.planks, { along: 0, tile: [0.68, 3.2] }), WL, SURF.planks)); for (let x = -L / 2 + 0.15; x < L / 2; x += (L - 0.3) / 3) parts.push(wood(ctx, beam(0.07, 0.44, 0.05, { x, y: bedY + 0.2, z: sz * (Wd / 2 + 0.05) }, SURF.timber), WD)); }
  parts.push(wood(ctx, beam(0.06, 0.34, Wd, { x: -L / 2, y: bedY + 0.2 }, SURF.planks, { along: 2, tile: [0.68, 3.2] }), WL, SURF.planks));
  for (const sz of [-1, 1]) parts.push(wood(ctx, beam(1.7, 0.07, 0.07, { x: L / 2 + 0.78, y: bedY - 0.16, z: sz * 0.36, rz: -0.25 }, SURF.timber), WD));
  parts.push(wood(ctx, beam(0.06, 0.06, 0.8, { x: L / 2 + 1.56, y: bedY - 0.36 }, SURF.timber), WD));
  for (const sz of [-1, 1]) wheel(ctx, parts, 0, sz * (Wd / 2 + 0.1));
  parts.push(wood(ctx, beam(0.08, 0.08, Wd + 0.3, { y: 0.55 }, SURF.timber), WD));
  parts.push(wood(ctx, beam(0.08, 0.72, 0.08, { x: -L / 2 + 0.1, y: 0.36 }, SURF.timber), WD));
  for (let i = 0; i < 3 + Math.floor(r() * 3); i++) parts.push(S(place(blob(0.25, { detail: 1, amp: 0.16, noise: nz, off: i * 2 }), { x: R(r, -L / 2 + 0.3, L / 2 - 0.3), y: bedY + 0.24, z: R(r, -0.3, 0.3), sy: 0.72, ry: r() * 3 }), { smooth: true, color: (p) => vary(pal.sack, 1, nz.n3(p.x * 8, p.y * 8, p.z * 8) * 0.05) }));
  return finish(parts, null);
}
function well(ctx) {         // village well: round stone wall, two posts, a little shingled roof, bucket on a rope
  const { pal } = ctx, parts = [], T = pal.timber;
  parts.push(S(drum(0.88, 0.94, 0.86, 16, { y: 0.43 }, SURF.rubble, { tile: [1.6, 1.6], open: true }), { smooth: true, surf: SURF.rubble, color: stoneC(ctx, pal.stone) }));
  parts.push(S(drum(0.68, 0.68, 0.5, 14, { y: 0.63 }, SURF.rubble, { tile: [1.6, 1.6], open: true }).scale(-1, 1, 1), { smooth: true, surf: SURF.rubble, color: pal.stoneDark }));
  parts.push(S(lathe([[0.66, 0.84], [0.66, 0.9], [0.7, 0.96], [0.94, 0.96], [0.98, 0.9], [0.96, 0.84]], 16), { smooth: true, surf: SURF.ashlar, tile: 1.4, color: stoneC(ctx, pal.stoneLight) }));
  parts.push(S(place(new THREE.CircleGeometry(0.68, 12), { rx: -Math.PI / 2, y: 0.45 }), { smooth: true, color: C('#1a2226'), ao: false }));
  for (const sx of [-1, 1]) { parts.push(wood(ctx, beam(0.15, 2.15, 0.15, { x: sx * 0.84, y: 1.07 }, SURF.timber), T)); parts.push(wood(ctx, beam(0.1, 0.7, 0.1, { x: sx * 0.62, y: 2.0, rz: sx * 0.75 }, SURF.timber), T)); }
  parts.push(wood(ctx, beam(2.0, 0.12, 0.12, { y: 2.15 }, SURF.timber), T));
  parts.push(S(drum(0.085, 0.085, 1.56, 7, { y: 1.55, rz: Math.PI / 2 }, SURF.timber, { tile: [0.5, 1.6] }), { smooth: true, surf: SURF.timber, color: pal.woodLight }));
  parts.push(iron(ctx, box(0.03, 0.03, 0.3, { x: 0.95, y: 1.55, z: 0.13 })), iron(ctx, box(0.24, 0.035, 0.035, { x: 1.06, y: 1.55, z: 0.28 })));
  for (const sd of [1, -1]) { const sl = slope(ctx, { x0: -1.2, x1: 1.2, yr: 2.72, zr: 0, sd, pitch: 0.72, L: 0.7, over: 0.12, T: 0.06, lay: SURF.slate, kind: 'slate', nx: 1, plain: true }); parts.push(S(sl.top, { smooth: true, surf: SURF.slate, color: roofC(ctx, pal.shingle, {}) }), S(sl.ends, { color: vary(pal.shingle, 1, -0.1).clone() })); }
  for (const sx of [-1, 1]) { const sh = new THREE.Shape(); sh.moveTo(-0.53, 0); sh.lineTo(0.53, 0); sh.lineTo(0, 0.46); sh.lineTo(-0.53, 0); const g = new THREE.ShapeGeometry(sh); place(g, { ry: sx * Math.PI / 2 }); place(g, { x: sx * 1.0, y: 2.21 }); parts.push(S(sx > 0 ? g : doubleSide(g.toNonIndexed()), { surf: SURF.planks, color: woodC(ctx, pal.woodDark) })); }
  parts.push(S(cyl(0.012, 0.012, 0.56, 4, { y: 1.26 }), { color: C('#b8a070') }), S(drum(0.14, 0.11, 0.22, 8, { y: 0.92 }, SURF.planks, { tile: [0.3, 3.2] }), { smooth: true, surf: SURF.planks, color: pal.woodDark }));
  return finish(parts, null);
}
function planter(ctx) {       // big terracotta pot with a flowering shrub (city)
  const { r, pal, nz } = ctx, parts = [], K = newCards();
  parts.push(S(lathe([[0.2, 0], [0.26, 0.02], [0.33, 0.3], [0.36, 0.5], [0.34, 0.56], [0.4, 0.58], [0.41, 0.64], [0.35, 0.66], [0.3, 0.6]], 12), { smooth: true, color: (p) => vary(pal.terracotta, 1, nz.n3(p.x * 5, p.y * 5, p.z * 5) * 0.05 + (Math.abs(p.y - 0.34) < 0.03 ? -0.07 : 0)) }));
  shrub(K, parts, ctx, V(R(r, -0.03, 0.03), 0.98, R(r, -0.03, 0.03)), R(r, 0.38, 0.46), ctx.lite ? 6 : 9);
  return finish(parts, K);
}
function bench(ctx) {         // a stone bench on carved feet
  const { pal } = ctx, parts = [];
  parts.push(stone(ctx, box(1.86, 0.13, 0.52, { y: 0.455 }), pal.stoneLight), stone(ctx, box(1.7, 0.06, 0.44, { y: 0.36 }), pal.stone));
  for (const sx of [-1, 1]) { parts.push(stone(ctx, box(0.26, 0.34, 0.42, { x: sx * 0.68, y: 0.17 }), pal.stone)); parts.push(stone(ctx, box(0.34, 0.07, 0.48, { x: sx * 0.68, y: 0.035 }), pal.stone)); }
  return finish(parts, null);
}
function mooring(ctx) {       // quay clutter: bollards, coiled rope, a net, a crate (docks)
  const { r, pal, nz } = ctx, parts = [];
  for (const x of [-0.6, 0.7]) { parts.push(S(wrapped(lathe([[0.19, 0], [0.18, 0.72], [0.14, 0.78], [0.2, 0.86], [0.2, 0.98], [0.1, 1.04], [0, 1.04]], 9, { x }), SURF.timber, 1.1, 1.0), { smooth: true, surf: SURF.timber, color: woodC(ctx, pal.timber) })); parts.push(iron(ctx, cyl(0.2, 0.2, 0.05, 9, { x, y: 0.6 }), true)); }
  for (let k = 0; k < 4; k++) parts.push(S(place(new THREE.TorusGeometry(0.3 - k * 0.045, 0.04, 4, 10), { x: 0, y: 0.045 + k * 0.07, z: 0.5, rx: Math.PI / 2 }), { smooth: true, color: vary(C('#a88a5a'), 1, (k % 2) * 0.04).clone() }));
  parts.push(S(place(blob(0.42, { detail: 1, amp: 0.28, noise: nz, off: 3, sy: 0.3 }), { x: 0.2, y: 0.1, z: -0.4 }), { smooth: true, color: (p) => vary(C('#6a6050'), 1, nz.n3(p.x * 9, p.y * 9, p.z * 9) * 0.07) }));
  if (r() < 0.7) parts.push(crate(ctx, 0.6, { x: -0.3, y: 0.3, z: -0.6, ry: 0.3 }));
  return finish(parts, null);
}
function crane(ctx) {         // timber dock crane, its arm and hanging cage out over the water (behind the piece, -z)
  const { pal } = ctx, parts = [], T = pal.timber;
  parts.push(wood(ctx, beam(0.4, 6.5, 0.4, { y: 3.25 }, SURF.timber), T));
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) parts.push(wood(ctx, place(beam(0.18, 2.4, 0.18, { y: 1.0, z: 0.7, rx: 0.55 }, SURF.timber), { ry: a }), T));
  for (const a of [0, Math.PI / 2]) parts.push(wood(ctx, place(beam(0.22, 0.16, 2.9, { y: 0.08 }, SURF.timber), { ry: a }), T));
  parts.push(wood(ctx, beam(0.3, 0.3, 4.4, { y: 6.2, z: -1.7 }, SURF.timber), T));
  parts.push(wood(ctx, beam(0.18, 2.6, 0.18, { y: 5.0, z: -1.0, rx: 0.75 }, SURF.timber), T));
  for (const y of [5.6, 6.5]) parts.push(iron(ctx, box(0.46, 0.08, 0.46, { y })));
  parts.push(chain(ctx, 0, 6.05, 4.7, -3.6));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; parts.push(iron(ctx, box(0.03, 0.9, 0.03, { x: Math.cos(a) * 0.35, y: 4.0, z: -3.6 + Math.sin(a) * 0.35 }))); }
  parts.push(wood(ctx, beam(0.75, 0.1, 0.75, { y: 3.55, z: -3.6 }, SURF.planks, { along: 0 }), pal.woodDark, SURF.planks), iron(ctx, place(new THREE.ConeGeometry(0.42, 0.3, 6), { y: 4.55, z: -3.6 }), false));
  return finish(parts, null);
}
function fence(ctx) {          // a short run of post-and-rail fence with flowers behind it (village)
  const { r, pal } = ctx, parts = [], K = newCards();
  for (let i = 0; i < 4; i++) { const h = R(r, 0.92, 1.1), x = -1.5 + i; parts.push(wood(ctx, beam(0.13, h, 0.12, { x, y: h / 2 - 0.02, rz: R(r, -0.06, 0.06), rx: R(r, -0.04, 0.04) }, SURF.timber), pal.woodDark)); parts.push(wood(ctx, beam(0.17, 0.05, 0.16, { x, y: h }, SURF.timber), pal.woodDark)); }
  for (const y of [0.42, 0.8]) parts.push(wood(ctx, beam(3.2, 0.1, 0.05, { y, z: 0.075, rz: R(r, -0.025, 0.025) }, SURF.timber), pal.woodLight));
  lupines(K, parts, ctx, 0, -0.35, 2.6);
  return finish(parts, K);
}
function flowerbed(ctx) {      // a half barrel of flowers (village, city)
  const { r, pal } = ctx, parts = [], K = newCards();
  parts.push(S(wrapped(lathe([[0.3, 0], [0.37, 0.02], [0.43, 0.26], [0.42, 0.5], [0.38, 0.5], [0.38, 0.44]], 12), SURF.planks, 2.0, 0.5, { tile: [0.25, 3.2] }), { smooth: true, surf: SURF.planks, color: woodC(ctx, pal.wood) }));
  for (const [y, rr] of [[0.1, 0.4], [0.4, 0.435]]) parts.push(iron(ctx, place(new THREE.TorusGeometry(rr, 0.018, 4, 12), { y, rx: Math.PI / 2 }), true));
  parts.push(S(place(new THREE.CircleGeometry(0.39, 10), { rx: -Math.PI / 2, y: 0.45 }), { smooth: true, color: C('#3a2c20') }));
  shrub(K, parts, ctx, V(0, 0.7, 0), R(r, 0.3, 0.36), ctx.lite ? 7 : 11);
  return finish(parts, K);
}
function vergetree(ctx) {      // a broad leafy tree on the village verge
  const { r, pal } = ctx, parts = [], K = newCards();
  const h = R(r, 3.4, 4.2), t = trunk(ctx, h, 0.38, 0.24, [R(r, -0.3, 0.3), R(r, -0.3, 0.3)], pal.bark, { rootLen: 0.8, moss: 0.6 });
  parts.push(...t.parts);
  const leaf = pickC(r, pal.leaf), cs = [], nb = 3 + Math.floor(r() * 2);
  for (let i = 0; i < nb; i++) {
    const a = i / nb * TAU + R(r, -0.4, 0.4), b = branch(ctx, t.top.clone().add(V(0, -0.3, 0)), V(Math.cos(a), R(r, 0.6, 1.0), Math.sin(a)), R(r, 1.4, 2.0), 0.15, pal.bark);
    parts.push(b.geo); cs.push([b.end.x, b.end.y + 0.45, b.end.z, R(r, 1.2, 1.55)]);
  }
  cs.push([t.top.x, t.top.y + 2.1, t.top.z, R(r, 1.55, 1.9)]);
  for (let i = 0; i < 2; i++) { const a = r() * TAU; cs.push([t.top.x + Math.cos(a) * 1.4, t.top.y + R(r, 1.0, 2.1), t.top.z + Math.sin(a) * 1.4, R(r, 0.95, 1.2)]); }
  parts.push(...canopy(ctx, K, cs, leaf));
  return finish(parts, K);
}
function hay(ctx) {            // straw bales tied with twine, one leaning on another, loose straw round them
  const { r, pal, nz } = ctx, parts = [], K = newCards(), col = pal.thatch || C('#a07c4a');
  const bale = (at) => {
    const g = new THREE.BoxGeometry(0.92, 0.42, 0.46, 4, 2, 2), P = g.attributes.position, U = g.attributes.uv, N = g.attributes.normal, a = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), end = Math.abs(N.getX(i)) > 0.5;
      a[i * 3] = end ? U.getX(i) * 0.3 : (Math.abs(N.getY(i)) > 0.5 ? z : y) / 1.1 + 0.2; a[i * 3 + 1] = end ? U.getY(i) * 0.12 + 0.4 : x / 2.2; a[i * 3 + 2] = SURF.thatch;
      const k = 1 + nz.n3(x * 3 + (at.x || 0), y * 3, z * 3) * 0.035; P.setXYZ(i, x * k, y * (1 + (0.25 - (x / 0.92) ** 2) * 0.12), z * k);
    }
    g.setAttribute('aSurf', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals(); place(g, at);
    parts.push(S(g, { surf: SURF.thatch, color: (p, n) => vary(col, 1, nz.n3(p.x * 2, p.y * 2, p.z * 2) * 0.05 + (Math.abs(n.x) > 0.7 ? -0.07 : 0.02)) }));
    for (const dx of [-0.24, 0.24]) parts.push(S(place(box(0.02, 0.45, 0.49, { x: dx }), at), { color: C('#6a5030') }));
  };
  const two = ctx.v % 2 === 0, ry = R(r, -0.4, 0.4);
  bale({ y: 0.22, ry });
  if (two) bale({ x: Math.sin(ry) * 0.2 + 0.28 * Math.cos(ry), y: 0.5, z: Math.cos(ry) * 0.2 - 0.28 * Math.sin(ry), ry: ry + 0.5, rz: 0.5 });
  for (let i = 0; i < 6; i++) {      // loose straw
    const a = r() * TAU, d = R(r, 0.4, 0.62), h = R(r, 0.14, 0.24), out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x).multiplyScalar(h * 0.9), base = V(out.x * d, 0, out.z * d), c = [col.r * 1.3, col.g * 1.3, col.b * 1.3];
    addStrip(K, [{ l: base.clone().sub(side), r: base.clone().add(side), t: 0.03, n: V(0, 1, 0), c: [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75], sway: 0 }, { l: base.clone().sub(side).add(V(out.x * h * 0.5, h, out.z * h * 0.5)), r: base.clone().add(side).add(V(out.x * h * 0.5, h, out.z * h * 0.5)), t: 1, n: V(0, 1, 0), c, sway: 0.3 }], CELLS.grass, r() < 0.5);
  }
  return finish(parts, K);
}
function tent(ctx) {           // a market tent: canvas roof on four poles, a trestle of goods under it (docks, market)
  const { r, pal, nz } = ctx, parts = [];
  const W = R(r, 2.6, 3.2), D = 2.4, H = 2.3;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const ph = H + (sz < 0 ? 0.4 : 0); parts.push(S(drum(0.05, 0.055, ph, 6, { x: sx * W / 2, y: ph / 2, z: sz * D / 2 }, SURF.timber, { tile: [0.4, 1.6] }), { smooth: true, surf: SURF.timber, color: pal.woodDark })); }
  const g = new THREE.PlaneGeometry(W + 0.4, D + 0.5, 8, 6), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, -Math.cos(x / (W / 2 + 0.2) * 1.4) * 0.15 + Math.sin(x * 3 + y * 2) * 0.03 + (Math.abs(x) > W / 2 ? -0.25 : 0)); if (y < -(D + 0.5) / 2 + 0.01 || y > (D + 0.5) / 2 - 0.01) P.setY(i, y * (1 + Math.abs(Math.sin(x * 6)) * 0.05)); }
  g.computeVertexNormals(); place(g, { rx: -Math.PI / 2 + 0.17 }); place(g, { y: H + 0.32 });
  const cc = pickC(r, pal.canvas);
  parts.push(S(doubleSide(g.toNonIndexed()), { smooth: true, color: (q) => vary(cc, 1, nz.n3(q.x * 2, q.y * 2, q.z * 2) * 0.1), sway: 0.12, ao: false }));
  parts.push(wood(ctx, beam(W - 0.4, 0.08, 0.8, { y: 0.85, z: 0.3 }, SURF.planks, { along: 0, tile: [0.8, 3.2] }), pal.woodLight, SURF.planks));
  for (const sx of [-1, 1]) parts.push(wood(ctx, beam(0.08, 0.85, 0.7, { x: sx * (W / 2 - 0.4), y: 0.42, z: 0.3 }, SURF.timber), pal.woodDark));
  for (let i = 0; i < 3; i++) produce(ctx, parts, -W / 2 + 0.75 + i * (W - 1.5) / 2, 0.89, 0.3, pickC(r, pal.produce));
  parts.push(S(drum(0.25, 0.22, 0.6, 10, { x: -W / 2 + 0.3, y: 0.3, z: -0.6 }, SURF.planks, { tile: [0.4, 3.2] }), { smooth: true, surf: SURF.planks, color: woodC(ctx, pal.wood) }));
  for (const y of [0.12, 0.48]) parts.push(iron(ctx, place(new THREE.TorusGeometry(0.245, 0.015, 4, 10), { x: -W / 2 + 0.3, y, z: -0.6, rx: Math.PI / 2 }), true));
  return finish(parts, null);
}
function quaytable(ctx) {      // a drinking table on the quay with benches, mugs and a candle lantern (docks)
  const { r, pal } = ctx, parts = [], T = pal.timber;
  parts.push(wood(ctx, beam(1.8, 0.08, 0.8, { y: 0.78 }, SURF.planks, { along: 0, tile: [0.8, 3.2] }), pal.planks, SURF.planks));
  for (const sx of [-1, 1]) { parts.push(wood(ctx, beam(0.1, 0.78, 0.6, { x: sx * 0.75, y: 0.39 }, SURF.timber), T)); }
  parts.push(wood(ctx, beam(1.4, 0.07, 0.08, { y: 0.3 }, SURF.timber), T));
  for (const sz of [-1, 1]) { parts.push(wood(ctx, beam(1.7, 0.07, 0.3, { y: 0.45, z: sz * 0.65 }, SURF.planks, { along: 0, tile: [0.6, 3.2] }), pal.planks, SURF.planks)); for (const sx of [-1, 1]) parts.push(wood(ctx, beam(0.08, 0.45, 0.25, { x: sx * 0.7, y: 0.22, z: sz * 0.65 }, SURF.timber), T)); }
  for (let i = 0; i < 3; i++) { const x = R(r, -0.7, 0.7), z = R(r, -0.25, 0.25); parts.push(S(cyl(0.06, 0.055, 0.16, 8, { x, y: 0.9, z }), { smooth: true, color: woodC(ctx, pal.wood) }), iron(ctx, box(0.02, 0.09, 0.05, { x: x + 0.07, y: 0.9, z }))); }
  parts.push(...lantern(ctx, 0, 0.82, 0));
  return finish(parts, null);
}
function citystairs(ctx) {     // stone steps climbing along the street front to an upper door, with a balustrade (Prince City)
  const { pal } = ctx, parts = [], K = newCards();
  const W = 4.0, n = 16, rise = 0.24, run = 0.24, zw = -1.6, SL = pal.stoneLight, ST = pal.stone;
  parts.push(stone(ctx, box(W, 12, 6, { y: 6, z: zw - 3 }, [1, 3, 1]), SL));
  for (let k = 0; k < n; k++) parts.push(stone(ctx, box(run + 0.02, (k + 1) * rise, 1.4, { x: -W / 2 + run / 2 + k * run, y: (k + 1) * rise / 2, z: zw + 0.7 }), k % 2 ? SL : vary(SL, 1, -0.03).clone()));
  parts.push(stone(ctx, box(W - n * run, n * rise, 1.4, { x: W / 2 - (W - n * run) / 2, y: n * rise / 2, z: zw + 0.7 }), SL));
  const sa = Math.atan2(rise, run), sl = Math.hypot(n * run, n * rise);
  parts.push(stone(ctx, box(sl, 0.12, 0.2, { x: -W / 2 + n * run / 2, y: n * rise / 2 + 1.0, z: zw + 1.35, rz: sa }), ST));
  for (let k = 1; k < n; k += 2) parts.push(S(lathe([[0.05, 0], [0.075, 0.12], [0.04, 0.38], [0.07, 0.64], [0.05, 0.8]], 5, { x: -W / 2 + k * run, y: (k + 1) * rise, z: zw + 1.35 }), { smooth: true, color: stoneC(ctx, SL) }));
  const tx = W / 2 - (W - n * run) / 2;
  parts.push(stone(ctx, box(W - n * run, 0.12, 0.2, { x: tx, y: n * rise + 0.95, z: zw + 1.35 }), ST));
  for (const dx of [-0.1, 0.1 + (W - n * run) / 2 - 0.2]) parts.push(stone(ctx, box(0.18, 1.0, 0.18, { x: tx - (W - n * run) / 2 + 0.1 + dx + 0.1, y: n * rise + 0.5, z: zw + 1.35 }), ST));
  doorAt(ctx, parts, tx, 1.1, 2.3, { y: n * rise, z: zw, color: pal.door, stone: ST });
  windowAt(ctx, parts, K, -0.6, 6.2, 0.9, 1.8, { z: zw, arch: true, frame: pal.trim, stone: ST, glass: SURF.panes });
  windowAt(ctx, parts, K, -0.6, 9.2, 0.9, 1.8, { z: zw, arch: true, frame: pal.trim, stone: ST, glass: SURF.panes, flowers: true });
  parts.push(stone(ctx, box(W + 0.3, 0.3, 0.6, { y: 12.05, z: zw + 0.15 }), ST));
  wallIvy(K, ctx, 1.0, 4.4, 11.6, 1.6, true, zw);
  return finish(parts, K);
}

// ---- the far end of the street (shell backdrop, one per style) -------------------------------------------------------------
// far windows: plain lit panes, the leading drawn by the glass layer
function farWindow(ctx, parts, x, y, z, w, h, lay, glow, ry = 0) {
  const g = new THREE.PlaneGeometry(w, h); glass(g, 0, -h / 2, lay); place(g, { ry }); place(g, { x, y, z });
  parts.push(S(g, { smooth: true, surf: lay, color: ctx.pal.pane, glow, ao: false }));
}
// Each returns geometry built around x = 0, standing from z = 0 back (-z); the shell places it at the street's end.
export function streetEnd(ctx, kind, streetW) {
  const { r, nz, pal } = ctx, parts = [];
  const W = streetW;
  const blockRow = (z, h0, h1, colA, roofC0, plaster) => {      // a row of simple far houses on each side of the street
    for (const sx of [-1, 1]) for (let x = W / 2 + 1; x < W / 2 + 26; ) {
      const w = R(r, 4, 7), h = R(r, h0, h1), d = 6, cx = sx * (x + w / 2), wc = vary(colA, 1, R(r, -0.08, 0.05)).clone();
      parts.push(S(box(w, h, d, { x: cx, y: h / 2, z: z - d / 2 }), { surf: plaster ? SURF.plaster : SURF.ashlar, color: plaster ? plasterC(ctx, wc) : stoneC(ctx, wc) }));
      roof(ctx, parts, w, d, h, plaster ? 0.8 : 0.5, { x: cx, zc: z - d / 2, kind: plaster ? 'thatch' : 'tile', color: vary(roofC0, 1, R(r, -0.06, 0.05)).clone(), lite: true, over: 0.4, gable: { color: wc, surf: plaster ? SURF.plaster : SURF.ashlar } });
      for (let k = 0; k < 4; k++) farWindow(ctx, parts, sx * (x + R(r, 0.6, w - 0.6)), R(r, 1.5, h - 1), z + 0.03, 0.6, 0.85, SURF.lattice, 1);
      x += w + R(r, 0, 0.6);
    }
  };
  if (kind === 'arch') {        // Prince City: an arched bridge with an open colonnade across the street, a domed palace beyond
    const bh = 8.0, span = W + 2, deck = bh + 1.1, SL = pal.stoneLight, ST = pal.stone;
    for (const sx of [-1, 1]) parts.push(stone(ctx, box(3, deck + 4.6, 3, { x: sx * (span / 2 + 1.5), y: (deck + 4.6) / 2, z: -1.5 }, [1, 3, 1]), SL));
    const sh = new THREE.Shape(); sh.moveTo(-span / 2, 0); sh.lineTo(-span / 2, deck); sh.lineTo(span / 2, deck); sh.lineTo(span / 2, 0);
    for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; sh.lineTo(Math.cos(a) * span / 2 * 0.92, bh * Math.sin(a) ** 0.7); }
    sh.lineTo(-span / 2, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false, curveSegments: 6 }); place(g, { z: -3 });
    parts.push(stone(ctx, g, SL));
    parts.push(stone(ctx, box(span + 0.4, 0.35, 3.4, { y: deck + 0.17, z: -1.5 }), ST));
    const nC = 9;
    for (let i = 0; i < nC; i++) {
      const x = -span / 2 + 0.6 + i * (span - 1.2) / (nC - 1);
      for (const z of [-0.3, -2.7]) { parts.push(S(drum(0.2, 0.23, 2.8, 8, { x, y: deck + 1.75, z }, SURF.ashlar, { tile: [1.6, 1.6] }), { smooth: true, surf: SURF.ashlar, color: stoneC(ctx, SL) })); parts.push(stone(ctx, box(0.5, 0.25, 0.5, { x, y: deck + 3.25, z }), ST)); }
    }
    for (const z of [-0.3, -2.7]) parts.push(stone(ctx, box(span + 0.4, 0.6, 0.5, { y: deck + 3.65, z }), SL));
    roof(ctx, parts, span + 0.6, 3.6, deck + 3.95, 0.4, { zc: -1.5, kind: 'tile', color: pal.roof, lite: true, over: 0.25 });
    for (let x = -span / 2 + 1.0; x < span / 2 - 0.5; x += 0.4) parts.push(S(cyl(0.05, 0.07, 0.75, 5, { x, y: deck + 0.72, z: 0.15 }), { smooth: true, color: stoneC(ctx, SL) }));
    parts.push(stone(ctx, box(span, 0.12, 0.2, { y: deck + 1.12, z: 0.15 }), ST));
    // the domed palace far behind, on a terrace, seen through the arch
    const pz = W < 12 ? -30 : -62, py = 5;   // closer when the arch spans a side street
    parts.push(stone(ctx, box(40, py, 24, { y: py / 2, z: pz }), ST));
    parts.push(stone(ctx, box(30, 13, 16, { y: py + 6.5, z: pz }), SL));
    for (let f = 0; f < 3; f++) for (let x = -13.5; x <= 13.6; x += 2.25) farWindow(ctx, parts, x, py + 2.5 + f * 4, pz + 8.03, 0.9, 2.0, SURF.panes, 0.6);
    parts.push(stone(ctx, box(31, 0.6, 17, { y: py + 13.2, z: pz }), ST));
    parts.push(S(drum(7.5, 8, 6, 20, { y: py + 16.5, z: pz }, SURF.ashlar), { smooth: true, surf: SURF.ashlar, color: stoneC(ctx, SL) }));
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; farWindow(ctx, parts, Math.cos(a) * 7.82, py + 16.5, pz + Math.sin(a) * 7.82, 0.7, 2.4, SURF.panes, 0.6, -a + Math.PI / 2); }
    const dome = new THREE.SphereGeometry(8, 20, 10, 0, TAU, 0, Math.PI / 2); place(dome, { y: py + 19.5, z: pz, sy: 1.15 });
    parts.push(S(dome, { smooth: true, color: (p) => vary(pal.dome, 1, (Math.floor((Math.atan2(p.z - pz, p.x) + 4) * 20 / TAU) % 2) * 0.05) }));
    parts.push(S(cyl(0.4, 0.9, 5, 8, { y: py + 30.5, z: pz }), { smooth: true, color: pal.gold }));
    for (const sx of [-1, 1]) { parts.push(S(drum(1.6, 1.8, 24, 10, { x: sx * 17, y: py + 12, z: pz + 6 }, SURF.ashlar), { smooth: true, surf: SURF.ashlar, color: stoneC(ctx, SL) })); parts.push(S(place(new THREE.SphereGeometry(2.2, 10, 6, 0, TAU, 0, Math.PI / 2), { x: sx * 17, y: py + 24, z: pz + 6, sy: 1.4 }), { smooth: true, color: pal.dome })); parts.push(S(cyl(0.15, 0.3, 2.5, 6, { x: sx * 17, y: py + 28, z: pz + 6 }), { smooth: true, color: pal.gold })); }
    blockRow(-10, 10, 16, SL, pal.roof, false);
  } else if (kind === 'factory') {   // industrial: mill blocks stepping up and back, a gate arch the street runs into, pipes, smoking stacks
    const fz = -6, pipeC = pal.ironLight || C('#6a6e72');
    const tier = (w, h, d, z, rows, x = 0) => {
      parts.push(S(box(w, h, d, { x, y: h / 2, z: z - d / 2 }, [1, 3, 1]), { surf: SURF.ashlar, color: stoneC(ctx, vary(pal.stone, 1, -0.03 * rows).clone(), { soot: h, sootK: 0.06 }) }));
      for (let f = 0; f < rows; f++) for (let wx = x - w / 2 + 1.2; wx < x + w / 2 - 0.8; wx += 1.8) {
        if (z === fz && Math.abs(wx) < 4.2 && f < 2) continue;
        farWindow(ctx, parts, wx, 2.2 + f * 3, z + 0.03, 0.75, 1.5, SURF.panes, r() < 0.55 ? 1 : 0.1);
      }
      roof(ctx, parts, w + 0.2, d + 0.2, h, 0.5, { x, zc: z - d / 2, kind: 'slate', color: pal.slate, lite: true, over: 0.3, gable: { color: stoneC(ctx, pal.stone), surf: SURF.ashlar } });
    };
    tier(W + 16, 12, 8, fz, 3);
    tier(W + 4, 21, 10, fz - 12, 6);
    tier(16, 29, 10, fz - 26, 9, -4);
    tier(12, 24, 9, fz - 24, 7, 14);
    // the gate: a dark tunnel through the front block under a stone arch
    parts.push(S(box(6.4, 7, 0.1, { y: 3.5, z: fz + 0.04 }), { color: C('#1e1a16') }));
    for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; parts.push(stone(ctx, box(0.7, 0.9, 0.5, { x: Math.cos(a) * 3.55, y: 5.6 + Math.sin(a) * 2.1, z: fz + 0.2, rz: a - Math.PI / 2 }), k % 2 ? pal.stoneDark : vary(pal.stoneDark, 1, 0.04).clone())); }
    for (const sx of [-1, 1]) parts.push(stone(ctx, box(0.8, 5.6, 0.5, { x: sx * 3.55, y: 2.8, z: fz + 0.2 }), pal.stoneDark));
    // smoking stacks behind
    for (const [x, h] of [[-9, 38], [-4, 44], [8, 34], [13, 40]]) { parts.push(S(drum(1.0, 1.5, h, 12, { x, y: h / 2, z: fz - 20 }, SURF.brick), { smooth: true, surf: SURF.brick, color: (q) => vary(pal.brick, 1, nz.n3(q.x, q.y * 0.3, q.z) * 0.05 - smooth(h * 0.6, h, q.y) * 0.1) })); parts.push(S(cyl(1.25, 1.25, 1.2, 12, { x, y: h, z: fz - 20 }), { smooth: true, color: pal.stoneDark })); if (ctx.smoke) ctx.smoke.push([x, h + 0.8, fz - 20, 3.5]); }
    // big pipes: one crossing high over the street, one climbing the tier behind and bending over
    const pipe = (g) => S(g, { smooth: true, color: pipeC });
    parts.push(pipe(place(new THREE.CylinderGeometry(0.55, 0.55, W + 20, 10), { y: 15, z: fz - 11.5, rz: Math.PI / 2 })));
    parts.push(pipe(place(new THREE.CylinderGeometry(0.55, 0.55, 15, 10), { x: W / 2 + 6, y: 7.5, z: fz - 11.5 })));
    parts.push(pipe(place(new THREE.CylinderGeometry(0.4, 0.4, W + 6, 8), { y: 13, z: fz + 0.6, rz: Math.PI / 2 })));
    for (const sx of [-1, 1]) parts.push(pipe(place(new THREE.CylinderGeometry(0.4, 0.4, 13, 8), { x: sx * (W / 2 + 3), y: 6.5, z: fz + 0.6 })));
    for (let x = -W / 2 - 2; x <= W / 2 + 2; x += 3) parts.push(iron(ctx, place(new THREE.TorusGeometry(0.45, 0.06, 4, 10), { x, y: 13, z: fz + 0.6, ry: Math.PI / 2 }), true));
  } else if (kind === 'church') {    // village: the lane runs on between hedges toward a stone church tower and hills
    // at the end of a side street the church stands just behind the houses closing it, its tower rising over their roofs
    const side = W < 12, tz = side ? -9 : -26, tx = side ? R(r, -2, 2) : -4, th = side ? 15 : 13;
    parts.push(stone(ctx, box(4, th, 4, { x: tx, y: th / 2, z: tz }, [1, 3, 1]), pal.stone, SURF.rubble, { tile: 3 }));
    parts.push(stone(ctx, box(4.3, 0.3, 4.3, { x: tx, y: th - 4.4, z: tz }), pal.stoneLight), stone(ctx, box(4.4, 0.35, 4.4, { x: tx, y: th + 0.1, z: tz }), pal.stoneLight));
    { const sp = new THREE.ConeGeometry(3.1, 7, 4, 1, true), U = sp.attributes.uv, a = new Float32Array(U.count * 3); for (let i = 0; i < U.count; i++) { a[i * 3] = U.getX(i) * 8; a[i * 3 + 1] = -U.getY(i) * 4.6; a[i * 3 + 2] = SURF.slate; } sp.setAttribute('aSurf', new THREE.BufferAttribute(a, 3)); place(sp, { x: tx, y: th + 3.7, z: tz, ry: Math.PI / 4 }); parts.push(S(sp, { surf: SURF.slate, color: roofC(ctx, pal.slate, {}) })); }
    parts.push(S(cyl(0.05, 0.05, 1.2, 4, { x: tx, y: th + 7.6, z: tz }), { color: pal.gold }));
    for (let k = 0; k < 2; k++) { const lx = tx + (k - 0.5) * 1.3; parts.push(S(box(0.7, 1.6, 0.05, { x: lx, y: th - 2.6, z: tz + 2.03 }), { color: C('#1e1a16') })); parts.push(archRing(lx, th - 1.8, 0.35, 0.16, tz + 2.04, 5, pal.stoneLight, pal.stoneLight.clone().multiplyScalar(0.92))); }
    parts.push(stone(ctx, box(6, 6, 12, { x: tx, y: 3, z: tz - 8 }), pal.stone, SURF.rubble, { tile: 3 }));
    { const q = []; roof(ctx, q, 12, 6, 6, 0.8, { kind: 'slate', color: pal.slate, lite: true, over: 0.3, zc: 0, gable: { color: stoneC(ctx, pal.stone), surf: SURF.rubble } }); for (const g of q) parts.push(place(g, { ry: Math.PI / 2, x: tx, z: tz - 8 })); }
    if (!side) blockRow(-6, 4, 6, pal.plaster, pal.thatch, true);
  } else if (kind === 'hilltown') {   // Drinkhold: houses stacked up a hill to a castle, smoke, a stone bridge
    const hillH = (x, z) => Math.max(0, -8 + 0.8 * Math.sqrt(Math.max(0, 44 * 44 - (x / 1.5) ** 2 - (z + 62) ** 2)));
    for (let i = 0; i < 120; i++) {
      const d = R(r, 14, 56), x = R(r, -1, 1) * (12 + d * 0.9), z = -d, y = hillH(x, z) - 0.4;
      const w = R(r, 3, 6), h = R(r, 4, 8), wc = vary(pal.planks, 1, R(r, -0.1, 0.05)).clone();
      parts.push(place(S(box(w, h, 4, { y: h / 2 }), { surf: SURF.planks, color: woodC(ctx, wc) }), { x, y, z }));
      { const q = []; roof(ctx, q, w, 4, h, R(r, 0.8, 1.0), { kind: 'slate', color: vary(pal.shingle, 1, R(r, -0.05, 0.05)).clone(), lite: true, over: 0.35, zc: 0, gable: { color: woodC(ctx, wc), surf: SURF.planks } }); for (const g of q) parts.push(place(g, { x, y, z })); }
      for (let k = 0; k < 2; k++) farWindow(ctx, parts, x + R(r, -w / 3, w / 3), y + R(r, 1.2, h - 1), z + 2.03, 0.55, 0.7, SURF.lattice, 1);
    }
    // a stone bridge over the river on the water side
    { const bz = -12, x0 = W / 2 + 1.5, x1 = W / 2 + 34, SD = pal.stoneDark;
      parts.push(stone(ctx, box(x1 - x0, 1.0, 4, { x: (x0 + x1) / 2, y: 4.6, z: bz }), SD, SURF.rubble));
      for (let x = x0 + 4; x < x1; x += 8) parts.push(stone(ctx, box(1.6, 6, 4.2, { x, y: 1.6, z: bz }), SD, SURF.rubble));
      for (let x = x0; x < x1; x += 1.6) parts.push(stone(ctx, box(0.3, 0.7, 0.3, { x, y: 5.45, z: bz + 1.9 }), SD));
      parts.push(stone(ctx, box(x1 - x0, 0.15, 0.36, { x: (x0 + x1) / 2, y: 5.85, z: bz + 1.9 }), SD)); }
    const cy = 26, cz = -66;
    parts.push(stone(ctx, box(16, 10, 8, { y: cy + 5, z: cz }), pal.stoneDark, SURF.rubble, { tile: 4 }));
    for (const [x, h] of [[-7, 18], [-1, 24], [6, 16]]) { parts.push(S(drum(1.8, 2, h, 10, { x, y: cy + h / 2, z: cz }, SURF.rubble, { tile: [4, 4] }), { smooth: true, surf: SURF.rubble, color: stoneC(ctx, pal.stoneDark) })); parts.push(S(place(new THREE.ConeGeometry(2.4, 5, 10), { x, y: cy + h + 2.5, z: cz }), { smooth: true, color: pal.slate })); }
    const hill = new THREE.SphereGeometry(44, 20, 10, 0, TAU, 0, Math.PI / 2); place(hill, { y: -8, z: -62, sx: 1.5, sy: 0.8 });
    parts.push(S(hill, { smooth: true, ao: false, color: (p) => vary(C('#4a5236'), 1, nz.n3(p.x * 0.08, p.y * 0.08, p.z * 0.08) * 0.12 + (p.y > 22 ? -0.06 : 0)) }));
  }
  return finish(parts, null);
}
// Far rows: cheap simple houses that carry the street on past the fight (both ends of the main street, the side street,
// and a block closing each far end). One merged geometry along +x from 0 to len, fronts facing +z at z = 0, built back to -z.
// kind: cottage (plaster, timber bands, thatch), town (tall stone, cornice), mill (tall plain stone, low slate roof), dock (dark wood, jetties).
export function farRow(ctx, kind, len, opts = {}) {
  const { r, pal } = ctx, parts = [];
  const K = {
    cottage: { h: [4.2, 5.6], w: [5, 7.5], d: 6, pitch: 0.8, wall: pal.plaster || C('#e8dcc4'), wallSurf: SURF.plaster, roof: pal.thatch || C('#a07c4a'), roofKind: 'thatch', band: pal.timber, glass: SURF.lattice, over: 0.55 },
    town: { h: [8, 12], w: [6, 8.5], d: 8, pitch: 0.42, wall: pal.stoneLight || pal.stone, wallSurf: SURF.ashlar, roof: pal.roof || pal.slate, roofKind: 'tile', cornice: pal.stone, glass: SURF.panes, over: 0.35 },
    mill: { h: [9, 14], w: [7, 10], d: 9, pitch: 0.3, wall: pal.stone, wallSurf: SURF.ashlar, roof: pal.slate || pal.roof, roofKind: 'slate', cornice: pal.stoneDark || pal.stone, glass: SURF.panes, over: 0.3 },
    dock: { h: [7, 10], w: [5, 7], d: 6, pitch: 0.85, wall: pal.planks || C('#4a3a2a'), wallSurf: SURF.planks, roof: pal.shingle || pal.slate || C('#4a4440'), roofKind: 'slate', band: pal.timber, jetty: true, glass: SURF.lattice, over: 0.45 },
  }[kind] || {};
  const door = pal.door || pal.woodDark || C('#4a3424');
  for (let x = opts.start || 0; x < len; ) {
    const w = Math.min(R(r, K.w[0], K.w[1]), len - x + 0.5), h = R(r, K.h[0], K.h[1]), d = K.d + R(r, -0.5, 1), z0 = -R(r, 0, 0.35), cx = x + w / 2;
    if (w < 2.5) break;
    const wc = vary(K.wall, 1, R(r, -0.09, 0.06)).clone(), wallC = K.wallSurf === SURF.plaster ? plasterC(ctx, wc) : K.wallSurf === SURF.planks ? woodC(ctx, wc) : stoneC(ctx, wc);
    parts.push(S(box(w, h, d, { x: cx, y: h / 2, z: z0 - d / 2 }), { surf: K.wallSurf, color: wallC }));
    roof(ctx, parts, w, d, h, K.pitch * R(r, 0.85, 1.15), { x: cx, zc: z0 - d / 2, kind: K.roofKind, color: vary(K.roof, 1, R(r, -0.07, 0.05)).clone(), lite: true, over: K.over, gable: { color: wallC, surf: K.wallSurf } });
    if (r() < 0.5) parts.push(S(box(0.7, 1.9, 0.7, { x: cx + R(r, -w / 3, w / 3), y: h + (d / 2) * Math.tan(K.pitch) * 0.7, z: z0 - d * 0.5 }), { surf: SURF.rubble, color: pal.chimney || pal.stoneDark || C('#6a6058') }));
    const floors = Math.max(1, Math.floor((h - 0.6) / 3.1)), cols = Math.max(1, Math.round(w / 2.2));
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      const wx = x + (c + 0.5) * w / cols, wy = 1.6 + f * 3.1;
      if (f === 0 && c === Math.floor(cols / 2)) { parts.push(S(box(1.1, 2.1, 0.08, { x: wx, y: 1.05, z: z0 + 0.04 }), { surf: SURF.planks, tile: [1.76, 3.2], color: door })); continue; }
      farWindow(ctx, parts, wx, wy, z0 + 0.03, 0.8, 1.15, K.glass, r() < 0.6 ? 0.7 : 0.15);
    }
    if (K.band) for (let f = 1; f <= floors; f++) parts.push(S(box(w + 0.02, 0.2, 0.08, { x: cx, y: f * 3.1 - 0.3, z: z0 + 0.04 }), { color: K.band }));
    if (K.band && kind === 'cottage') for (let c = 0; c <= cols; c++) parts.push(S(box(0.18, h, 0.07, { x: Math.min(x + w - 0.09, Math.max(x + 0.09, x + c * w / cols)), y: h / 2, z: z0 + 0.035 }), { color: K.band }));
    if (K.cornice) parts.push(S(box(w + 0.3, 0.35, 0.4, { x: cx, y: h - 0.2, z: z0 + 0.1 }), { surf: SURF.ashlar, color: K.cornice }));
    if (K.jetty && h > 6) parts.push(S(box(w, 0.3, 0.9, { x: cx, y: 3.2, z: z0 + 0.3 }), { color: pal.timber || K.wall }));
    x += w + (r() < 0.25 ? R(r, 0.3, 1.2) : 0.02);
  }
  return parts.length ? finish(parts, null) : null;
}

export const MODELS = { cottage, townhouse, mill, dockhouse, lamppost, stall, cart, well, planter, bench, mooring, crane, fence, flowerbed, vergetree, tent, quaytable, citystairs, hay };
