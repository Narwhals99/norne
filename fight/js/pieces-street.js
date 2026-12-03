// Streets kit pieces, built in code from Jake's street pictures: "Generic village" (timber-framed houses with thatch,
// market stall, flowers), "Prince City" (pale stone arcades, blue tile friezes, banners, balconies, vines), "Generic
// industrial area" (tall stone mills, loading canopies, iron lamps, red gear banners) and "Drinkhold" (dark jettied
// timber houses, lanterns, awnings, quays). House fronts have their front at z = 0 and the building behind (-z); the
// generator stands them in rows along both sides of the street, facing it.
import * as THREE from 'three';
import { part, merge, tube, V, rough, place, vary, mix, smooth, C, blob, doubleSide, strip } from './geo.js';

const TAU = Math.PI * 2;
const R = (r, a, b) => a + (b - a) * r();
const pickC = (r, list) => list[Math.floor(r() * list.length)];
const box = (w, h, d, at = {}, seg) => place(new THREE.BoxGeometry(w, h, d, ...(seg || [1, 1, 1])), at);
const cyl = (r0, r1, h, n, at = {}) => place(new THREE.CylinderGeometry(r0, r1, h, n, 1), at);
const solid = (geo, c, o = {}) => part(geo, Object.assign({ flat: true, color: c }, o));

// colour helpers: masonry shows the piece texture (aTex 1), plaster a little of it, timber none
function stoneC(ctx, base, k = 1) { const { nz } = ctx; return (p) => vary(base, 1, (nz.n3(p.x * 0.9, p.y * 0.9, p.z * 0.9) * 0.07 + nz.n3(p.x * 4, p.y * 4, p.z * 4) * 0.03) * k - smooth(1.2, 0, p.y) * 0.08); }
function plasterC(ctx, base) { const { nz } = ctx; return (p) => vary(base, 1, nz.n3(p.x * 0.6, p.y * 0.6, p.z * 0.6) * 0.06 - smooth(1.0, 0, p.y) * 0.12 + Math.min(0, nz.n3(p.x * 2.5, p.y * 1.2, p.z * 2.5)) * 0.06); }
function woodC(ctx, base) { const { nz } = ctx; return (p) => vary(base, 1, nz.n3(p.x * 6, p.y * 6, p.z * 6) * 0.06 + nz.n3(p.x * 1.2, p.y * 1.2, p.z * 1.2) * 0.04); }
const stonePart = (ctx, geo, base, tex = 1) => part(geo, { flat: true, color: stoneC(ctx, base), tex, texScale: 0.26 });
const woodPart = (ctx, geo, base) => part(geo, { flat: true, color: woodC(ctx, base) });

// ---- facade parts ------------------------------------------------------------------------------------------------------
// a window: recessed pane (glows at night), frame, sill, optional arched head, shutters, flower box
function windowAt(ctx, parts, x, y, w, h, o = {}) {
  const { r, pal } = ctx;
  const z = o.z || 0;
  const pane = pal.pane, frame = o.frame || pal.trim;
  const shape = new THREE.Shape(); shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0);
  if (o.arch) { shape.lineTo(w / 2, h - w / 2); for (let i = 1; i < 8; i++) { const a = Math.PI * i / 8; shape.lineTo(Math.cos(a) * w / 2, h - w / 2 + Math.sin(a) * w / 2); } shape.lineTo(-w / 2, h - w / 2); }
  else { shape.lineTo(w / 2, h); shape.lineTo(-w / 2, h); }
  shape.lineTo(-w / 2, 0);
  const g = new THREE.ShapeGeometry(shape, 3); place(g, { x, y, z: z + 0.02 });
  parts.push(part(g, { color: (p) => mix(pane, pal.paneHi, smooth(y, y + h, p.y) * 0.5 + (r() < 0.02 ? 0.3 : 0)), glow: o.dark ? 0.15 : 1, ao: false }));
  // mullions
  parts.push(solid(box(0.04, h * 0.92, 0.04, { x, y: y + h * 0.46, z: z + 0.04 }), frame));
  if (!o.arch || h > 1) parts.push(solid(box(w, 0.04, 0.04, { x, y: y + h * 0.55, z: z + 0.04 }), frame));
  // frame and sill
  parts.push(solid(box(w + 0.16, 0.1, 0.2, { x, y: y - 0.05, z: z + 0.08 }), o.sill || frame));
  if (!o.arch) parts.push(solid(box(w + 0.16, 0.1, 0.12, { x, y: y + h + 0.05, z: z + 0.05 }), frame));
  for (const sx of [-1, 1]) parts.push(solid(box(0.08, h, 0.1, { x: x + sx * (w / 2 + 0.04), y: y + h / 2, z: z + 0.05 }), frame));
  if (o.shutters) for (const sx of [-1, 1]) {
    const sw = w * 0.5, c = o.shutters;
    parts.push(woodPart(ctx, box(sw, h, 0.05, { x: x + sx * (w / 2 + sw / 2 + 0.06), y: y + h / 2, z: z + 0.06, ry: sx * R(r, 0.05, 0.4) }), c));
  }
  if (o.flowers) {
    parts.push(woodPart(ctx, box(w + 0.1, 0.18, 0.22, { x, y: y - 0.12, z: z + 0.2 }), pal.woodDark));
    for (let i = 0; i < 5; i++) parts.push(part(place(blob(0.09, { detail: 0, amp: 0.3, noise: ctx.nz, off: x * 3 + i }), { x: x + (i / 4 - 0.5) * w, y: y + 0.0, z: z + 0.22 }), { flat: true, color: i % 3 ? pal.ivy : pickC(r, pal.blossom), sway: 0.2, ao: false }));
  }
}
function doorAt(ctx, parts, x, w, h, o = {}) {
  const { pal } = ctx;
  for (let i = 0; i < 4; i++) parts.push(woodPart(ctx, box(w / 4 - 0.01, h, 0.06, { x: x - w / 2 + w / 8 + i * w / 4, y: h / 2, z: (o.z || 0) + 0.02 }), vary(o.color || pal.door, 1, (i % 2) * 0.04 - 0.02).clone()));
  parts.push(solid(box(w - 0.1, 0.06, 0.03, { x, y: h * 0.25, z: (o.z || 0) + 0.06 }), pal.iron), solid(box(w - 0.1, 0.06, 0.03, { x, y: h * 0.75, z: (o.z || 0) + 0.06 }), pal.iron));
  parts.push(solid(box(w + 0.24, 0.16, 0.16, { x, y: h + 0.08, z: (o.z || 0) + 0.06 }), o.frame || pal.trim));
  for (const sx of [-1, 1]) parts.push(solid(box(0.12, h, 0.14, { x: x + sx * (w / 2 + 0.06), y: h / 2, z: (o.z || 0) + 0.05 }), o.frame || pal.trim));
  if (o.step) parts.push(stonePart(ctx, box(w + 0.5, 0.16, 0.5, { x, y: 0.08, z: (o.z || 0) + 0.25 }), pal.stoneDark));
}
// gable roof along the street: front slope seen from the street, eaves overhang, rows of tiles / thatch
function gableRoof(ctx, parts, W, D, y0, pitch, o = {}) {
  const { r, nz, pal } = ctx;
  const over = o.over ?? 0.5, ridgeH = (D / 2) * Math.tan(pitch), thick = o.thatch ? 0.35 : 0.12;
  const col = o.color || pal.roof;
  for (const sd of [1, -1]) {
    const len = Math.hypot(D / 2 + over, ridgeH + over * Math.tan(pitch));
    const slab = new THREE.BoxGeometry(W + over * 2, thick, len, o.thatch ? 10 : 4, 1, o.thatch ? 6 : 6);
    const P = slab.attributes.position;
    if (o.thatch) for (let i = 0; i < P.count; i++) { const x = P.getX(i), yy = P.getY(i), z = P.getZ(i); P.setXYZ(i, x + nz.n3(x * 2, z * 2, 1) * 0.08, yy + (yy > 0 ? Math.abs(nz.n3(x * 1.5, z * 1.5, 4)) * 0.18 : 0), z + (z > len / 2 - 0.05 ? nz.n3(x * 3, 2, 2) * 0.18 : 0)); }
    slab.computeVertexNormals();
    place(slab, { rx: sd * pitch });
    place(slab, { y: y0 + ridgeH / 2 - over * Math.tan(pitch) / 2 + thick / 2, z: -D / 2 + sd * (D / 4 + over / 2) });
    parts.push(part(slab, { flat: true, color: (p, n) => {
      if (o.thatch) return vary(col, 1, nz.n3(p.x * 5, p.y * 9, p.z * 2) * 0.1 + (n.y < 0 ? -0.18 : 0) + nz.n3(p.x * 0.7, p.y, p.z * 0.7) * 0.06);
      const row = Math.floor((p.y - y0) / 0.22 + p.z * 0.0);
      return vary(col, 1, ((row % 2) ? 0.03 : -0.03) + nz.n3(p.x * 2, p.y * 4, p.z * 2) * 0.06 + (n.y < 0 ? -0.15 : 0));
    } }));
    if (!o.thatch) for (let k = 0.3; k < len; k += 0.42) {      // tile courses on the street side
      if (sd < 0) break;
      const t = k / len, y = y0 + ridgeH - t * (ridgeH + over * Math.tan(pitch)), zz = -D / 2 + t * (D / 2 + over);
      parts.push(solid(box(W + over * 2, 0.05, 0.08, { y: y + thick * 0.9, z: zz, rx: pitch }), vary(col, 1, -0.1).clone()));
    }
  }
  if (o.thatch) {      // thick rounded thatch at the eave and along the ridge
    const ey = y0 - over * Math.tan(pitch) + thick * 0.5, ez = over * 0.92;
    const eave = new THREE.CylinderGeometry(0.3, 0.3, W + over * 2, 8, 6); eave.rotateZ(Math.PI / 2);
    const P = eave.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i); P.setY(i, P.getY(i) * (1 + nz.n3(x * 2.5, 1, 3) * 0.25)); P.setZ(i, P.getZ(i) * 0.8); }
    place(eave, { y: ey, z: ez });
    parts.push(part(eave, { flat: true, color: (p, n) => vary(col, 1, (n.y < -0.2 ? -0.22 : 0.02) + nz.n3(p.x * 6, p.y * 6, 1) * 0.08) }));
    const ridge = new THREE.CylinderGeometry(0.28, 0.28, W + over * 2 - 0.2, 7, 1); ridge.rotateZ(Math.PI / 2); place(ridge, { y: y0 + ridgeH + thick * 0.6, z: -D / 2 });
    parts.push(part(ridge, { flat: true, color: vary(col, 1, -0.06).clone() }));
  }
  // gable end walls (triangles) so the side shows a roof shape
  for (const sx of [-1, 1]) {
    const sh = new THREE.Shape(); sh.moveTo(-D / 2, 0); sh.lineTo(D / 2, 0); sh.lineTo(0, ridgeH); sh.lineTo(-D / 2, 0);
    const g = new THREE.ShapeGeometry(sh); place(g, { ry: sx * Math.PI / 2 }); place(g, { x: sx * W / 2, y: y0, z: -D / 2 });
    parts.push(part(sx > 0 ? g : doubleSide(g.toNonIndexed()), { color: o.gable || pal.plaster, tex: o.gableTex || 0.3 }));
  }
  if (o.chimney) { const cx = R(r, -W / 3, W / 3); parts.push(stonePart(ctx, box(0.6, ridgeH + 1.3, 0.6, { x: cx, y: y0 + (ridgeH + 1.3) / 2, z: -D * 0.35 }), pal.chimney || pal.stoneDark)); parts.push(solid(box(0.72, 0.12, 0.72, { x: cx, y: y0 + ridgeH + 1.35, z: -D * 0.35 }), pal.stoneDark)); if (ctx.smoke) ctx.smoke.push([cx, y0 + ridgeH + 1.5, -D * 0.35, 1]); }
  return ridgeH;
}
function bannerAt(ctx, parts, x, y, len, col, emblem, z0 = 0) {
  const { pal, nz } = ctx;
  parts.push(solid(cyl(0.03, 0.03, 1.3, 5, { x, y: y + 0.05, z: z0 + 0.65, rx: Math.PI / 2 }), pal.iron));
  const W = 0.75, g = new THREE.PlaneGeometry(W, len, 6, 10), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const xx = P.getX(i), yy = P.getY(i); P.setZ(i, Math.sin(xx * 7 + nz.n2(xx, yy)) * 0.03); if (yy < -len / 2 + 0.01) P.setY(i, yy - (1 - Math.abs(xx) / (W / 2)) * 0.3); }
  g.computeVertexNormals(); place(g, { ry: Math.PI / 2 }); place(g, { x, y: y - len / 2, z: z0 + 0.82 });
  parts.push(part(doubleSide(g.toNonIndexed()), { ao: false, sway: 0.25, color: (p) => {
    const u = (p.z - z0 - 0.82) / (W / 2), v = (p.y - (y - len / 2)) / (len / 2);
    if (Math.abs(u) > 0.82 || v > 0.92) return pal.gold;
    const d = Math.hypot(u, (v - 0.2) * 1.2);
    const on = emblem === 'gear' ? (Math.abs(d - 0.42) < 0.08 || (d < 0.42 && (Math.abs(u) < 0.07 || Math.abs(v - 0.2) < 0.06))) : emblem === 'star' ? (d < 0.12 || (d < 0.5 && Math.abs(Math.sin(Math.atan2(v - 0.2, u) * 4)) > 0.92)) : d < 0.25;
    return on ? pal.gold : vary(col, 1, nz.n3(p.y * 4, p.z * 4, 0) * 0.05).clone();
  } }));
}
function vinesAt(ctx, parts, x, y0, y1, w, flowers, z0 = 0) {
  const { r, nz, pal } = ctx;
  for (let i = 0; i < 16; i++) {
    const t = r(), y = y0 + (y1 - y0) * Math.pow(t, 0.7), xx = x + R(r, -w / 2, w / 2) * (1 - t * 0.4);
    parts.push(part(place(blob(R(r, 0.16, 0.32), { detail: 0, amp: 0.35, noise: nz, off: i + x }), { x: xx, y, z: z0 + 0.14, sz: 0.5 }), { flat: true, color: vary(pal.ivy, 1, R(r, -0.08, 0.06)).clone(), sway: 0.25, ao: false }));
    if (flowers && r() < 0.45) parts.push(part(place(blob(0.1, { detail: 0, amp: 0.3, noise: nz, off: i * 2 }), { x: xx + R(r, -0.1, 0.1), y: y - 0.1, z: z0 + 0.25 }), { flat: true, color: pickC(r, pal.blossom), sway: 0.3, ao: false }));
  }
  // trailing strands down from the top
  for (let i = 0; i < 6; i++) { const xx = x + R(r, -w / 2, w / 2), L = R(r, 0.6, 1.6); parts.push(part(strip([V(xx, y1, z0 + 0.16), V(xx + 0.05, y1 - L / 2, z0 + 0.2), V(xx, y1 - L, z0 + 0.18)], (t) => 0.08 * (1 - t * 0.5), V(1, 0, 0)), { color: pal.ivy, sway: 0.5, ao: false })); }
}

function lupines(ctx, parts, x, z, w) {      // a bed of purple flower spikes and leafy clumps
  const { r, nz, pal } = ctx;
  for (let i = 0; i < 5; i++) parts.push(part(place(blob(R(r, 0.16, 0.26), { detail: 0, amp: 0.35, noise: nz, off: x + i }), { x: x + R(r, -w / 2, w / 2), y: 0.15, z: z + R(r, -0.2, 0.2), sy: 0.7 }), { flat: true, color: vary(pal.ivy, 1, R(r, -0.05, 0.08)).clone(), sway: 0.2 }));
  for (let i = 0; i < 9; i++) {
    const px = x + R(r, -w / 2, w / 2), pz = z + R(r, -0.25, 0.25), h = R(r, 0.45, 0.8), c = pickC(r, pal.lupine || [C('#7a5ac8')]);
    parts.push(part(place(new THREE.ConeGeometry(0.06, h * 0.55, 5), { x: px, y: h * 0.72, z: pz }), { flat: true, color: vary(c, 1, R(r, -0.06, 0.06)).clone(), sway: 0.4, ao: false }));
    parts.push(part(cyl(0.012, 0.012, h * 0.5, 3, { x: px, y: h * 0.25, z: pz }), { color: pal.ivy, sway: 0.3 }));
  }
}
function cage(ctx, parts, x, y, z) {          // an iron hanging cage on a chain
  const { pal } = ctx;
  for (let k = 0; k < 6; k++) parts.push(solid(place(new THREE.TorusGeometry(0.04, 0.01, 3, 6), { x, y: y - k * 0.08, z, ry: (k % 2) * Math.PI / 2 }), pal.iron));
  const cy = y - 0.5 - 0.45;
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; parts.push(solid(box(0.02, 0.9, 0.02, { x: x + Math.cos(a) * 0.28, y: cy, z: z + Math.sin(a) * 0.28 }), pal.iron)); }
  for (const yy of [cy - 0.45, cy, cy + 0.45]) parts.push(solid(place(new THREE.TorusGeometry(0.28, 0.015, 3, 10), { x, y: yy, z, rx: Math.PI / 2 }), pal.iron));
  parts.push(solid(place(new THREE.ConeGeometry(0.3, 0.25, 8), { x, y: cy + 0.57, z }), pal.iron));
}

// ---- house fronts -----------------------------------------------------------------------------------------------------
// village: timber-framed, white panels, thatched roof, stone footing, shuttered windows with flower boxes
function cottage(ctx) {
  const { r, pal } = ctx; const parts = [];
  const W = 6, D = 6, floors = r() < 0.7 ? 2 : 1, fh = 2.7, H = floors * fh + 0.4;
  parts.push(part(box(W, H, D, { y: H / 2, z: -D / 2 }, [4, 4, 1]), { flat: true, color: plasterC(ctx, pal.plaster), tex: 0.07, texScale: 0.26 }));
  parts.push(stonePart(ctx, box(W + 0.12, 0.7, D + 0.12, { y: 0.35, z: -D / 2 }), pal.stone));
  // timber frame on the front: corner posts, floor beams, studs, braces
  const T = pal.timber, zf = 0.05;
  for (const sx of [-1, 1]) parts.push(woodPart(ctx, box(0.24, H, 0.12, { x: sx * (W / 2 - 0.12), y: H / 2, z: zf }), T));
  for (let f = 0; f <= floors; f++) parts.push(woodPart(ctx, box(W, 0.2, 0.14, { y: 0.7 + f * fh - (f === floors ? 0.4 : 0), z: zf }), T));
  const nW = Math.max(2, Math.round(W / 2.2));
  for (let f = 0; f < floors; f++) {
    const y0 = 0.8 + f * fh;
    for (let i = 1; i < nW; i++) parts.push(woodPart(ctx, box(0.16, fh - 0.2, 0.1, { x: -W / 2 + i * W / nW, y: y0 + fh / 2 - 0.1, z: zf }), T));
    for (let i = 0; i < nW; i++) {
      const cx = -W / 2 + (i + 0.5) * W / nW;
      if (f === 0 && i === Math.floor(nW / 2)) continue;
      if (r() < 0.35 && f > 0) { const sx = r() < 0.5 ? 1 : -1; const bl = Math.hypot(W / nW, fh) * 0.82; parts.push(woodPart(ctx, box(0.13, bl, 0.08, { x: cx, y: y0 + fh / 2 - 0.1, z: zf + 0.01, rz: sx * Math.atan2(W / nW, fh) }), T)); continue; }
      windowAt(ctx, parts, cx, y0 + 0.7, R(r, 0.7, 0.9), R(r, 0.9, 1.1), { shutters: f > 0 || r() < 0.5 ? pal.shutter : null, flowers: r() < 0.5, z: 0.02, frame: T });
    }
  }
  doorAt(ctx, parts, -W / 2 + (Math.floor(nW / 2) + 0.5) * W / nW, 1.05, 2.1, { step: true, frame: T });
  gableRoof(ctx, parts, W, D, H, R(r, 0.75, 0.9), { thatch: true, color: pal.thatch, over: 0.6, chimney: r() < 0.7, gable: pal.plaster });
  if (r() < 0.45) signAt(ctx, parts, W / 2 - 0.6, fh + 0.3);
  const dx = -W / 2 + (Math.floor(nW / 2) + 0.5) * W / nW;
  if (r() < 0.55) {      // a thatched porch over the door on two posts, a bench and flowers by it
    const pw = 2.6, pd = 1.1, ph = 2.5;
    for (const sx of [-1, 1]) { parts.push(woodPart(ctx, box(0.16, ph, 0.16, { x: dx + sx * (pw / 2 - 0.1), y: ph / 2, z: pd - 0.1 }), T)); parts.push(woodPart(ctx, box(0.1, 0.9, 0.1, { x: dx + sx * (pw / 2 - 0.1), y: ph - 0.35, z: pd - 0.45, rx: 0.8 }), T)); }
    parts.push(woodPart(ctx, box(pw, 0.16, 0.16, { x: dx, y: ph, z: pd - 0.1 }), T));
    const roof = new THREE.BoxGeometry(pw + 0.5, 0.28, pd + 0.6, 6, 1, 3), P = roof.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); P.setY(i, y + (y > 0 ? Math.abs(ctx.nz.n3(x * 2, z * 2, 7)) * 0.12 : 0)); }
    roof.computeVertexNormals(); place(roof, { x: dx, y: ph + 0.4, z: pd / 2, rx: 0.42 });
    parts.push(part(roof, { flat: true, color: (q, n) => vary(pal.thatch, 1, ctx.nz.n3(q.x * 6, q.y * 9, q.z * 3) * 0.1 + (n.y < 0 ? -0.2 : 0)) }));
    parts.push(woodPart(ctx, box(1.1, 0.08, 0.35, { x: dx + 1.0, y: 0.45, z: 0.3 }), pal.woodLight), woodPart(ctx, box(0.08, 0.45, 0.3, { x: dx + 0.6, y: 0.22, z: 0.3 }), pal.woodDark), woodPart(ctx, box(0.08, 0.45, 0.3, { x: dx + 1.4, y: 0.22, z: 0.3 }), pal.woodDark));
  }
  if (r() < 0.6) vinesAt(ctx, parts, (r() < 0.5 ? -1 : 1) * (W / 2 - 0.8), 0.6, H - 0.2, 1.6, r() < 0.5, 0.06);
  if (r() < 0.7) for (const sx of [-1, 1]) if (r() < 0.6) lupines(ctx, parts, dx + sx * 1.7, 0.45, 1.2);
  return merge(parts);
}
function signAt(ctx, parts, x, y) {
  const { pal, r } = ctx;
  parts.push(solid(box(0.05, 0.05, 1.1, { x, y, z: 0.55 }), pal.iron), solid(box(0.05, 0.5, 0.05, { x, y: y - 0.22, z: 0.12, rx: 0.8 }), pal.iron));
  parts.push(woodPart(ctx, box(0.06, 0.6, 0.75, { x, y: y - 0.42, z: 0.75 }), pal.woodDark));
  parts.push(part(box(0.07, 0.4, 0.5, { x, y: y - 0.42, z: 0.75 }), { flat: true, color: pickC(r, [pal.gold, C('#c9b27a')]) }));
}
// Prince City: pale stone, an arcade of round arches at street level, tall windows above, a blue tile frieze, a balcony,
// a heavy cornice, banners and vines
function townhouse(ctx) {
  const { r, pal } = ctx; const parts = [];
  const W = 7.2, D = 6, floors = 3 + (r() < 0.4 ? 1 : 0), gh = 4.4, fh = 3.0, up = gh + 0.5, H = up + (floors - 1) * fh, zw = -1.6;
  parts.push(stonePart(ctx, box(W, H, D, { y: H / 2, z: zw - D / 2 }, [3, 4, 1]), pal.stoneLight));
  // arcade: piers and round arches standing 1.6 m out from the wall, a vaulted walk behind
  const nA = 3, aw = W / nA, rad = (aw - 0.55) / 2, top = gh - 0.6, spring = top - rad - 0.3;
  parts.push(stonePart(ctx, box(W, 0.6, 1.6, { y: gh - 0.3, z: -0.8 }), pal.stoneLight));
  for (let i = 0; i <= nA; i++) {
    const x = Math.max(-W / 2 + 0.28, Math.min(W / 2 - 0.28, -W / 2 + i * aw));
    parts.push(stonePart(ctx, cyl(0.24, 0.27, spring - 0.3, 8, { x, y: 0.3 + (spring - 0.3) / 2, z: -0.3 }), pal.stoneLight));
    parts.push(stonePart(ctx, box(0.6, 0.3, 0.6, { x, y: 0.15, z: -0.3 }), pal.stone));
    parts.push(stonePart(ctx, box(0.62, 0.22, 0.62, { x, y: spring - 0.05, z: -0.3 }), pal.stone));
  }
  for (let i = 0; i < nA; i++) {
    const cx = -W / 2 + (i + 0.5) * aw;
    const sh = new THREE.Shape(); sh.moveTo(-aw / 2, top - spring); sh.lineTo(-aw / 2, 0); sh.lineTo(-rad, 0);
    for (let k = 1; k < 12; k++) { const a = Math.PI - Math.PI * (k / 12); sh.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
    sh.lineTo(rad, 0); sh.lineTo(aw / 2, 0); sh.lineTo(aw / 2, top - spring); sh.lineTo(-aw / 2, top - spring);
    const g = new THREE.ShapeGeometry(sh, 4); place(g, { x: cx, y: spring, z: 0.0 });
    parts.push(part(g, { color: stoneC(ctx, pal.stoneLight), tex: 1, texScale: 0.32 }));
    // voussoir ring round the arch
    const ring = new THREE.Shape(); ring.moveTo(rad + 0.24, 0);
    for (let k = 1; k <= 16; k++) { const a = Math.PI * k / 16; ring.lineTo(Math.cos(a) * (rad + 0.24), Math.sin(a) * (rad + 0.24)); }
    ring.lineTo(-rad, 0); for (let k = 15; k >= 1; k--) { const a = Math.PI * k / 16; ring.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } ring.lineTo(rad, 0); ring.lineTo(rad + 0.24, 0);
    const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.08, bevelEnabled: false, curveSegments: 2 }); place(rg, { x: cx, y: spring, z: 0 });
    parts.push(part(rg, { flat: true, color: (p) => vary(pal.stone, 1, (Math.floor(Math.atan2(p.y - spring, p.x - cx) * 16 / Math.PI) % 2) * 0.05) }));
    parts.push(stonePart(ctx, box(0.3, 0.42, 0.14, { x: cx, y: spring + rad + 0.12, z: 0.06 }), pal.stoneLight));
    if (i === 1 || r() < 0.4) doorAt(ctx, parts, cx, 1.2, 2.4, { z: zw + 0.02, color: pal.door, frame: pal.stone });
    else windowAt(ctx, parts, cx, 0.9, aw * 0.45, 1.6, { z: zw + 0.02, arch: true, frame: pal.trim });
  }
  parts.push(part(box(W, 0.05, 1.6, { y: top - 0.02, z: -0.8 }), { color: C('#5a4a3a') }));
  // upper floors: tall arched windows with stone sills, string courses
  for (let f = 1; f < floors; f++) {
    const y0 = up + (f - 1) * fh, n = 3;
    for (let i = 0; i < n; i++) windowAt(ctx, parts, -W / 2 + (i + 0.5) * W / n, y0 + 0.55, 0.85, 1.75, { z: zw, arch: true, frame: pal.trim, sill: pal.stone, flowers: f === 2 && r() < 0.35 });
    if (f > 1) parts.push(stonePart(ctx, box(W + 0.1, 0.16, 0.2, { y: y0, z: zw + 0.1 }), pal.stone));
  }
  // blue tile frieze over the arcade: gold diamonds on blue, gold trim above and below
  const fy = gh + 0.26;
  parts.push(part(box(W, 0.42, 0.05, { y: fy, z: zw + 0.03 }), { ao: false, color: (p) => vary(pal.tile, 1, ctx.nz.n3(p.x * 3, p.y * 3, 0) * 0.05) }));
  for (const yy of [fy - 0.23, fy + 0.23]) parts.push(solid(box(W, 0.05, 0.07, { y: yy, z: zw + 0.04 }), pal.gold));
  for (let x = -W / 2 + 0.3; x < W / 2; x += 0.6) {
    parts.push(solid(box(0.2, 0.2, 0.03, { x, y: fy, z: zw + 0.065, rz: Math.PI / 4 }), pal.gold));
    parts.push(solid(box(0.08, 0.08, 0.03, { x: x + 0.3, y: fy, z: zw + 0.065, rz: Math.PI / 4 }), pal.tileLight || pal.stoneLight));
  }
  // a balcony on the first floor
  if (r() < 0.65) {
    const bw = 2.6, bx = (r() < 0.5 ? -1 : 1) * (W / 2 - bw / 2 - 0.3), by = up + 0.45;
    parts.push(stonePart(ctx, box(bw, 0.18, 0.9, { x: bx, y: by, z: zw + 0.45 }), pal.stone));
    for (let x = bx - bw / 2 + 0.1; x <= bx + bw / 2 - 0.05; x += 0.22) parts.push(stonePart(ctx, cyl(0.05, 0.065, 0.72, 4, { x, y: by + 0.45, z: zw + 0.82 }), pal.stoneLight));
    parts.push(stonePart(ctx, box(bw, 0.1, 0.16, { x: bx, y: by + 0.85, z: zw + 0.82 }), pal.stone));
  }
  // cornice and parapet
  parts.push(stonePart(ctx, box(W + 0.3, 0.3, 0.6, { y: H + 0.05, z: zw + 0.15 }), pal.stone));
  parts.push(stonePart(ctx, box(W + 0.4, 0.14, 0.75, { y: H + 0.27, z: zw + 0.2 }), pal.stoneLight));
  parts.push(part(box(W, 1.2, 0.2, { y: H + 0.9, z: zw + 0.1 }), { flat: true, color: (p) => vary(pal.roof, 1, (Math.floor(p.x / 0.3) % 2) * 0.04) }));
  // banners, vines with flowers, a lantern in the middle arch
  if (r() < 0.7) bannerAt(ctx, parts, (r() < 0.5 ? -1 : 1) * W / 6, H - 0.3, R(r, 2.6, 3.4), pickC(r, pal.bannerCol), 'star', zw);
  if (r() < 0.75) vinesAt(ctx, parts, (r() < 0.5 ? -1 : 1) * (W / 2 - 0.7), gh + 0.2, H - 0.2, 1.4, true, zw);
  for (const sx of [-1, 1]) {      // lanterns on iron brackets on the outer piers
    const lx = sx * (W / 2 - 0.28);
    parts.push(solid(box(0.04, 0.04, 0.5, { x: lx, y: 3.05, z: 0.0 }), pal.iron), solid(box(0.03, 0.35, 0.03, { x: lx, y: 2.9, z: -0.15, rx: 0.7 }), pal.iron));
    parts.push(...lantern(ctx, lx, 2.45, 0.22));
  }
  if (r() < 0.45) {      // a red canvas awning slung out over one upper window
    const ax = (r() < 0.5 ? -1 : 1) * W / 3, g2 = new THREE.PlaneGeometry(1.6, 1.4, 6, 4), P = g2.attributes.position;
    for (let i = 0; i < P.count; i++) { const xx = P.getX(i), yy = P.getY(i); P.setZ(i, -Math.abs(Math.sin(xx * 2)) * 0.05 - (0.5 - yy / 1.4) ** 2 * 0.25); if (yy < -0.69) P.setY(i, yy + Math.abs(Math.sin(xx * 8)) * 0.1); }
    g2.computeVertexNormals(); place(g2, { rx: -Math.PI / 2 + 0.6 }); place(g2, { x: ax, y: up + 2.55, z: zw + 0.6 });
    const cc = pickC(r, pal.canvas);
    parts.push(part(doubleSide(g2.toNonIndexed()), { color: (q) => vary(cc, 1, ctx.nz.n3(q.x * 3, q.y * 3, q.z * 3) * 0.08), sway: 0.15, ao: false }));
    for (const sx of [-1, 1]) parts.push(solid(box(0.02, 0.02, 1.2, { x: ax + sx * 0.78, y: up + 2.2, z: zw + 0.6, rx: -0.6 }), pal.iron));
  }
  parts.push(solid(cyl(0.01, 0.01, 0.5, 3, { y: top - 0.25, z: -0.8 }), pal.iron));
  parts.push(...lantern(ctx, 0, top - 1.05, -0.8));
  return merge(parts);
}
// industrial: a tall stone mill with rows of small-paned windows, a hoist beam and chain, slate roof, a timber loading
// canopy on posts at street level with crates under it, red gear banners
function mill(ctx) {
  const { r, pal } = ctx; const parts = [];
  const W = 7.4, D = 7, floors = 3 + Math.floor(r() * 2), fh = 2.8, H = floors * fh + 0.6;
  parts.push(stonePart(ctx, box(W, H, D, { y: H / 2, z: -D / 2 }, [3, 4, 1]), pal.stone));
  for (let f = 0; f < floors; f++) {
    const y0 = 0.5 + f * fh, n = Math.max(2, Math.round(W / 1.7));
    for (let i = 0; i < n; i++) { if (f === 0 && i === Math.floor(n / 2)) continue; windowAt(ctx, parts, -W / 2 + (i + 0.5) * W / n, y0 + 0.6, 0.75, 1.35, { z: 0.0, frame: pal.trim, dark: f > 0 && r() < 0.3 }); }
    if (f) parts.push(stonePart(ctx, box(W, 0.14, 0.12, { y: y0, z: 0.06 }), pal.stoneDark));
  }
  doorAt(ctx, parts, -W / 2 + (Math.floor(Math.max(2, Math.round(W / 1.7)) / 2) + 0.5) * W / Math.max(2, Math.round(W / 1.7)), 1.6, 2.4, { color: pal.woodDark, frame: pal.stoneDark });
  // hoist beam with chain and hook
  const hx = R(r, -W / 3, W / 3);
  parts.push(woodPart(ctx, box(0.22, 0.22, 1.4, { x: hx, y: H - 0.6, z: 0.6 }), pal.woodDark));
  for (let k = 0; k < 10; k++) parts.push(solid(place(new THREE.TorusGeometry(0.05, 0.012, 3, 6), { x: hx, y: H - 0.8 - k * 0.09, z: 1.2, ry: (k % 2) * Math.PI / 2 }), pal.iron));
  parts.push(solid(place(new THREE.TorusGeometry(0.08, 0.02, 3, 8, Math.PI * 1.4), { x: hx, y: H - 1.8, z: 1.2 }), pal.iron));
  gableRoof(ctx, parts, W, D, H, 0.5, { color: pal.slate, over: 0.3, chimney: r() < 0.5, gable: pal.stone, gableTex: 1 });
  // a timber gallery along the first floor with stairs down to the street
  const gal = r() < 0.4;
  if (gal) {
    const gw = 4.4, gx = (r() < 0.5 ? -1 : 1) * (W / 2 - gw / 2 - 0.2), gy = 3.0, gd = 1.6;
    parts.push(woodPart(ctx, box(gw, 0.16, gd, { x: gx, y: gy, z: gd / 2 }), pal.woodLight));
    for (const sx of [-1, 1]) { parts.push(woodPart(ctx, box(0.2, gy, 0.2, { x: gx + sx * (gw / 2 - 0.1), y: gy / 2, z: gd - 0.1 }), pal.woodDark)); parts.push(woodPart(ctx, box(0.12, 1.0, 0.12, { x: gx + sx * (gw / 2 - 0.1), y: gy - 0.45, z: gd - 0.5, rx: 0.8 }), pal.woodDark)); }
    for (let x = gx - gw / 2 + 0.1; x <= gx + gw / 2; x += 0.4) parts.push(woodPart(ctx, box(0.06, 0.9, 0.06, { x, y: gy + 0.5, z: gd - 0.05 }), pal.woodDark));
    parts.push(woodPart(ctx, box(gw, 0.08, 0.12, { x: gx, y: gy + 0.95, z: gd - 0.05 }), pal.woodDark));
    const sdir = gx > 0 ? -1 : 1, n = 12;          // the stairs run along the front, down toward the middle of the house
    for (let k = 0; k < n; k++) parts.push(woodPart(ctx, box(0.32, 0.08, 1.0, { x: gx + sdir * (gw / 2 + 0.16 + k * 0.32), y: gy - (k + 1) * gy / (n + 1), z: gd - 0.6 }), pal.woodLight));
    const sl = Math.hypot(n * 0.32, gy), sa = Math.atan2(gy, n * 0.32);
    for (const zz of [gd - 1.1, gd - 0.1]) parts.push(woodPart(ctx, box(sl, 0.2, 0.08, { x: gx + sdir * (gw / 2 + n * 0.16), y: gy / 2, z: zz, rz: -sdir * sa }), pal.woodDark));
    parts.push(woodPart(ctx, box(sl, 0.06, 0.06, { x: gx + sdir * (gw / 2 + n * 0.16), y: gy / 2 + 0.95, z: gd - 0.1, rz: -sdir * sa }), pal.woodDark));
  }
  // loading canopy, a hoist chain under it
  if (!gal && r() < 0.8) {
    const cw = R(r, 3.4, 4.6), cx = R(r, -W / 2 + cw / 2, W / 2 - cw / 2), cd = 2.4, ch = 3.0;
    for (const sx of [-1, 1]) { parts.push(woodPart(ctx, box(0.2, ch, 0.2, { x: cx + sx * (cw / 2 - 0.1), y: ch / 2, z: cd - 0.1 }), pal.woodDark)); parts.push(woodPart(ctx, box(0.12, 1.2, 0.12, { x: cx + sx * (cw / 2 - 0.1), y: ch - 0.5, z: cd - 0.6, rx: 0.8 }), pal.woodDark)); }
    parts.push(woodPart(ctx, box(cw, 0.2, 0.2, { x: cx, y: ch, z: cd - 0.1 }), pal.woodDark));
    for (let z = -0.1; z < cd + 0.3; z += 0.3) parts.push(part(box(cw + 0.3, 0.06, 0.34, { x: cx, y: ch + 0.86 - (z + 0.1) * 0.31, z, rx: 0.3 }), { flat: true, color: vary(pal.slate, 1, R(r, -0.06, 0.06)).clone() }));
    for (let k = 0; k < 12; k++) parts.push(solid(place(new THREE.TorusGeometry(0.05, 0.012, 3, 6), { x: cx, y: ch - 0.1 - k * 0.09, z: cd * 0.55, ry: (k % 2) * Math.PI / 2 }), pal.iron));
    parts.push(solid(place(new THREE.TorusGeometry(0.09, 0.022, 3, 8, Math.PI * 1.4), { x: cx, y: ch - 1.2, z: cd * 0.55 }), pal.iron));
    for (let i = 0; i < 2 + Math.floor(r() * 3); i++) { const s = R(r, 0.5, 0.8), x = cx + R(r, -cw / 2 + 0.4, cw / 2 - 0.4); parts.push(woodPart(ctx, box(s, s, s, { x, y: s / 2, z: R(r, 0.4, cd - 0.5), ry: R(r, -0.3, 0.3) }), pal.crate)); }
  }
  if (r() < 0.6) bannerAt(ctx, parts, R(r, -W / 2 + 0.8, W / 2 - 0.8), H - 0.5, R(r, 3, 4.2), pal.bannerCol[0], 'gear');
  return merge(parts);
}
// Drinkhold: dark weathered timber, jettied upper floors leaning over the street, warm lit windows, a lantern, shingles
function dockhouse(ctx) {
  const { r, pal } = ctx; const parts = [];
  const W = 5.8, D = 6, floors = 2 + (r() < 0.6 ? 1 : 0), fh = 2.6;
  let y = 0;
  for (let f = 0; f < floors; f++) {
    const jut = f * 0.45, zf = jut;
    parts.push(part(box(W, fh, D, { y: y + fh / 2, z: -D / 2 + zf }, [3, 2, 1]), { flat: true, color: f === 0 ? stoneC(ctx, pal.stoneDark) : woodC(ctx, pal.planks), tex: f === 0 ? 1 : 0 }));
    // vertical boards / posts and a beam at the floor line
    if (f > 0) for (let x = -W / 2 + 0.2; x < W / 2; x += 0.42) parts.push(woodPart(ctx, box(0.05, fh, 0.04, { x, y: y + fh / 2, z: zf + 0.02 }), vary(pal.planks, 1, -0.1).clone()));
    parts.push(woodPart(ctx, box(W + 0.1, 0.26, 0.3, { y: y + 0.05, z: zf + 0.05 }), pal.timber));
    for (const sx of [-1, 1]) parts.push(woodPart(ctx, box(0.24, fh, 0.24, { x: sx * (W / 2 - 0.1), y: y + fh / 2, z: zf + 0.06 }), pal.timber));
    if (f > 0) for (let x = -W / 2 + 0.5; x < W / 2; x += 1.4) parts.push(woodPart(ctx, box(0.14, 0.7, 0.14, { x, y: y - 0.2, z: zf - 0.2, rx: 0.7 }), pal.timber));
    const n = Math.max(2, Math.round(W / 2));
    for (let i = 0; i < n; i++) { if (f === 0 && i === 0) continue; windowAt(ctx, parts, -W / 2 + (i + 0.5) * W / n, y + 0.75, 0.8, 1.05, { z: zf, frame: pal.timber, shutters: r() < 0.3 ? pal.timber : null }); }
    y += fh;
  }
  doorAt(ctx, parts, -W / 2 + 0.5 * W / Math.max(2, Math.round(W / 2)), 1.0, 2.1, { color: pal.door, frame: pal.timber });
  const jutTop = (floors - 1) * 0.45;
  const g = []; gableRoof(ctx, g, W, D, y, 0.95, { color: pal.shingle, over: 0.5, chimney: r() < 0.6, gable: pal.planks });
  for (const p of g) parts.push(place(p, { z: jutTop }));
  if (ctx.smoke && ctx.smoke.length) ctx.smoke[ctx.smoke.length - 1][2] += jutTop;
  // a lantern on a bracket, sometimes a tattered awning over the ground floor
  const lx = W / 2 - 0.7;
  parts.push(solid(box(0.05, 0.05, 0.7, { x: lx, y: 2.5, z: 0.35 }), pal.iron));
  parts.push(...lantern(ctx, lx, 1.95, 0.68));
  if (r() < 0.45) { const cx = -W / 2 + 1.2; parts.push(woodPart(ctx, box(0.16, 0.16, 1.6, { x: cx, y: 4.4, z: 0.8 }), pal.timber)); cage(ctx, parts, cx, 4.3, 1.45); }
  if (r() < 0.6) {
    const aw = R(r, 2.4, 3.6), ax = R(r, -W / 2 + aw / 2, W / 2 - aw / 2), g2 = new THREE.PlaneGeometry(aw, 1.6, 6, 3), P = g2.attributes.position;
    for (let i = 0; i < P.count; i++) { const xx = P.getX(i), yy = P.getY(i); P.setZ(i, Math.sin(xx * 3) * 0.05); if (yy < -0.79) P.setY(i, yy + Math.abs(Math.sin(xx * 7)) * 0.15); }
    g2.computeVertexNormals(); place(g2, { rx: -Math.PI / 2 + 0.5 }); place(g2, { x: ax, y: 2.3, z: 0.75 });
    const cc = pickC(r, pal.canvas);
    parts.push(part(doubleSide(g2.toNonIndexed()), { color: (p) => vary(cc, 1, ctx.nz.n3(p.x * 3, p.y * 3, p.z * 3) * 0.08), sway: 0.15, ao: false }));
  }
  return merge(parts);
}
function lantern(ctx, x, y, z) {
  const { pal } = ctx; const out = [];
  out.push(solid(cyl(0.11, 0.13, 0.05, 6, { x, y: y + 0.42, z }), pal.iron), solid(place(new THREE.ConeGeometry(0.12, 0.14, 6), { x, y: y + 0.51, z }), pal.iron), solid(cyl(0.12, 0.12, 0.04, 6, { x, y: y + 0.02, z }), pal.iron));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; out.push(solid(box(0.015, 0.38, 0.015, { x: x + Math.cos(a) * 0.11, y: y + 0.22, z: z + Math.sin(a) * 0.11 }), pal.iron)); }
  out.push(part(cyl(0.095, 0.095, 0.34, 6, { x, y: y + 0.21, z }), { color: pal.lampGlass, glow: 1, ao: false }));
  return out;
}

// ---- street props -------------------------------------------------------------------------------------------------------
function lamppost(ctx) {      // iron post on a stepped foot, a caged lantern on top (light + glow)
  const { pal } = ctx; const parts = [];
  parts.push(solid(cyl(0.22, 0.28, 0.3, 8, { y: 0.15 }), pal.iron), solid(cyl(0.13, 0.17, 0.5, 8, { y: 0.55 }), pal.iron));
  parts.push(solid(cyl(0.065, 0.08, 2.6, 8, { y: 2.0 }), pal.iron));
  for (const y of [1.0, 3.25]) parts.push(solid(cyl(0.1, 0.1, 0.08, 8, { y }), pal.iron));
  parts.push(solid(cyl(0.2, 0.08, 0.2, 8, { y: 3.4 }), pal.iron));
  parts.push(...lantern(ctx, 0, 3.5, 0).map((g) => place(g, {})));
  parts.push(solid(place(new THREE.ConeGeometry(0.26, 0.2, 8), { y: 4.12 }), pal.iron));
  return merge(parts);
}
function stall(ctx) {        // market stall: trestle counter of produce under a striped awning on poles
  const { r, pal, nz } = ctx; const parts = [];
  const W = R(r, 2.0, 2.6), Dp = 1.0;
  parts.push(woodPart(ctx, box(W, 0.08, Dp, { y: 0.85 }), pal.woodLight));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(woodPart(ctx, box(0.07, 0.85, 0.07, { x: sx * (W / 2 - 0.1), y: 0.42, z: sz * (Dp / 2 - 0.08) }), pal.woodDark));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(woodPart(ctx, box(0.06, sz > 0 ? 2.1 : 2.5, 0.06, { x: sx * (W / 2 - 0.05), y: sz > 0 ? 1.05 : 1.25, z: sz * (Dp / 2 + 0.15) }), pal.woodDark));
  const aw = new THREE.PlaneGeometry(W + 0.3, Dp + 0.7, 8, 4), P = aw.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, -Math.abs(Math.sin(x * 4)) * 0.06); if (y < -(Dp + 0.7) / 2 + 0.01) P.setY(i, y + Math.abs(Math.sin(x * 9)) * 0.1); }
  aw.computeVertexNormals(); place(aw, { rx: -Math.PI / 2 + 0.35 }); place(aw, { y: 2.3, z: 0.1 });
  const a = pickC(r, pal.canvas), b = C('#e8dcc0');
  parts.push(part(doubleSide(aw.toNonIndexed()), { color: (p) => (Math.floor((p.x + 5) / 0.3) % 2 ? a : b), sway: 0.12, ao: false }));
  for (let i = 0; i < 4; i++) {            // crates of fruit and veg
    const x = -W / 2 + 0.35 + i * (W - 0.7) / 3, fc = pickC(r, pal.produce);
    parts.push(woodPart(ctx, box(0.48, 0.16, 0.42, { x, y: 0.97, z: R(r, -0.15, 0.15) }), pal.crate));
    for (let k = 0; k < 7; k++) parts.push(part(place(new THREE.IcosahedronGeometry(0.06, 0), { x: x + R(r, -0.17, 0.17), y: 1.08, z: R(r, -0.12, 0.12) }), { flat: true, color: vary(fc, 1, R(r, -0.05, 0.05)).clone(), ao: false }));
  }
  for (let i = 0; i < 2; i++) parts.push(woodPart(ctx, box(0.5, 0.35, 0.4, { x: R(r, -W / 2, W / 2), y: 0.17, z: R(r, 0.6, 0.9), ry: R(r, -0.4, 0.4) }), pal.crate));
  void nz;
  return merge(parts);
}
function cart(ctx) {         // a two-wheeled handcart or a four-wheeled wagon bed with sacks
  const { r, pal, nz } = ctx; const parts = [];
  const L = R(r, 2.0, 2.6), Wd = 1.2, bedY = 0.75;
  parts.push(woodPart(ctx, box(L, 0.08, Wd, { y: bedY }), pal.woodLight));
  for (const sz of [-1, 1]) parts.push(woodPart(ctx, box(L, 0.36, 0.06, { y: bedY + 0.2, z: sz * Wd / 2 }), pal.woodLight));
  parts.push(woodPart(ctx, box(0.06, 0.36, Wd, { x: -L / 2, y: bedY + 0.2 }), pal.woodLight));
  for (const sz of [-1, 1]) parts.push(woodPart(ctx, box(1.6, 0.07, 0.07, { x: L / 2 + 0.75, y: bedY - 0.15, z: sz * 0.35, rz: -0.25 }), pal.woodDark));
  const wheel = (x, z) => {
    parts.push(woodPart(ctx, place(new THREE.TorusGeometry(0.5, 0.05, 5, 16), { x, y: 0.55, z }), pal.woodDark));
    for (let i = 0; i < 8; i++) parts.push(woodPart(ctx, place(box(0.04, 0.95, 0.04), { rz: i / 8 * Math.PI }).translate(x, 0.55, z), pal.woodDark));
    parts.push(solid(cyl(0.08, 0.08, 0.14, 8, { x, y: 0.55, z, rx: Math.PI / 2 }), pal.iron));
  };
  for (const sz of [-1, 1]) wheel(0, sz * (Wd / 2 + 0.08));
  parts.push(woodPart(ctx, box(0.08, 0.5, 0.08, { x: -L / 2 + 0.1, y: 0.25 }), pal.woodDark));
  for (let i = 0; i < 3 + Math.floor(r() * 3); i++) parts.push(part(place(blob(0.24, { detail: 1, amp: 0.18, noise: nz, off: i * 2 }), { x: R(r, -L / 2 + 0.3, L / 2 - 0.3), y: bedY + 0.25, z: R(r, -0.3, 0.3), sy: 0.75 }), { color: (p) => vary(pal.sack, 1, nz.n3(p.x * 8, p.y * 8, p.z * 8) * 0.06) }));
  return merge(parts);
}
function well(ctx) {         // village well: round stone wall, two posts, a little shingled roof, bucket on a rope
  const { pal, nz } = ctx; const parts = [];
  const ring = new THREE.CylinderGeometry(0.85, 0.9, 0.85, 14, 2, true); place(ring, { y: 0.42 });
  parts.push(part(rough(ring, 0.03, nz, 3), { flat: true, color: stoneC(ctx, pal.stone), tex: 1 }));
  parts.push(stonePart(ctx, place(new THREE.TorusGeometry(0.86, 0.1, 5, 14), { y: 0.86, rx: Math.PI / 2 }), pal.stoneLight));
  parts.push(part(cyl(0.78, 0.78, 0.02, 12, { y: 0.55 }), { color: C('#1a2226'), ao: false }));
  for (const sx of [-1, 1]) parts.push(woodPart(ctx, box(0.14, 2.1, 0.14, { x: sx * 0.8, y: 1.05 }), pal.timber));
  parts.push(woodPart(ctx, cyl(0.07, 0.07, 1.7, 6, { y: 1.6, rz: Math.PI / 2 }), pal.woodLight));
  for (const sz of [-1, 1]) parts.push(part(box(2.0, 0.07, 0.9, { y: 2.25, z: sz * 0.36, rx: sz * 0.6 }), { flat: true, color: (p) => vary(pal.shingle, 1, (Math.floor(p.y / 0.12) % 2) * 0.05) }));
  parts.push(solid(cyl(0.012, 0.012, 0.6, 3, { y: 1.3 }), C('#b8a070')), woodPart(ctx, cyl(0.13, 0.11, 0.2, 8, { y: 0.95 }), pal.woodDark));
  return merge(parts);
}
function planter(ctx) {       // big terracotta pot with a flowering shrub (city)
  const { r, pal, nz } = ctx; const parts = [];
  parts.push(part(cyl(0.38, 0.28, 0.6, 10, { y: 0.3 }), { flat: true, color: (p) => vary(pal.terracotta, 1, nz.n3(p.x * 5, p.y * 5, p.z * 5) * 0.06) }));
  parts.push(solid(place(new THREE.TorusGeometry(0.38, 0.04, 4, 12), { y: 0.6, rx: Math.PI / 2 }), vary(pal.terracotta, 1, 0.05).clone()));
  for (let i = 0; i < 7; i++) { const a = r() * TAU, d = R(r, 0, 0.25); parts.push(part(place(blob(R(r, 0.18, 0.3), { detail: 1, amp: 0.35, noise: nz, off: i * 2 }), { x: Math.cos(a) * d, y: 0.75 + R(r, 0, 0.35), z: Math.sin(a) * d }), { flat: true, color: vary(pal.ivy, 1, R(r, -0.05, 0.05)).clone(), sway: 0.3 })); }
  for (let i = 0; i < 9; i++) { const a = r() * TAU, d = R(r, 0.1, 0.35); parts.push(part(place(blob(0.07, { detail: 0, amp: 0.3, noise: nz, off: i }), { x: Math.cos(a) * d, y: R(r, 0.8, 1.15), z: Math.sin(a) * d }), { flat: true, color: pickC(r, pal.blossom), sway: 0.35, ao: false })); }
  return merge(parts);
}
function bench(ctx) {         // stone bench (city) or wooden bench
  const { pal } = ctx; const parts = [];
  parts.push(stonePart(ctx, box(1.8, 0.14, 0.5, { y: 0.45 }), pal.stoneLight));
  for (const sx of [-1, 1]) parts.push(stonePart(ctx, box(0.3, 0.4, 0.45, { x: sx * 0.7, y: 0.2 }), pal.stone));
  return merge(parts);
}
function mooring(ctx) {       // quay clutter: bollards, coiled rope, a net, crates (docks)
  const { r, pal, nz } = ctx; const parts = [];
  for (const x of [-0.6, 0.7]) { parts.push(woodPart(ctx, cyl(0.16, 0.18, 1.0, 8, { x, y: 0.5 }), pal.timber)); parts.push(solid(cyl(0.2, 0.2, 0.06, 8, { x, y: 1.0 }), pal.iron)); }
  for (let k = 0; k < 4; k++) parts.push(solid(place(new THREE.TorusGeometry(0.28 - k * 0.04, 0.035, 4, 12), { x: 0, y: 0.04 + k * 0.06, z: 0.5, rx: Math.PI / 2 }), C('#a88a5a')));
  parts.push(part(place(blob(0.4, { detail: 1, amp: 0.3, noise: nz, off: 3, sy: 0.3 }), { x: 0.2, y: 0.1, z: -0.4 }), { color: C('#6a6050') }));
  if (r() < 0.7) parts.push(woodPart(ctx, box(0.6, 0.6, 0.6, { x: -0.3, y: 0.3, z: -0.6, ry: 0.3 }), pal.crate));
  return merge(parts);
}
function crane(ctx) {         // timber dock crane, its arm and hanging cage out over the water (behind the piece, -z)
  const { pal } = ctx; const parts = [];
  parts.push(woodPart(ctx, box(0.4, 6.5, 0.4, { y: 3.25 }), pal.timber));
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) parts.push(woodPart(ctx, place(box(0.18, 2.4, 0.18, { y: 1.0, z: 0.7, rx: 0.55 }), { ry: a }), pal.timber));
  parts.push(woodPart(ctx, box(0.3, 0.3, 4.4, { y: 6.2, z: -1.7 }), pal.timber));
  parts.push(woodPart(ctx, box(0.18, 2.6, 0.18, { y: 5.0, z: -1.0, rx: 0.75 }), pal.timber));
  for (let k = 0; k < 14; k++) parts.push(solid(place(new THREE.TorusGeometry(0.05, 0.012, 3, 6), { y: 6.0 - k * 0.1, z: -3.6, ry: (k % 2) * Math.PI / 2 }), pal.iron));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; parts.push(solid(box(0.03, 0.9, 0.03, { x: Math.cos(a) * 0.35, y: 4.0, z: -3.6 + Math.sin(a) * 0.35 }), pal.iron)); }
  parts.push(woodPart(ctx, box(0.75, 0.1, 0.75, { y: 3.55, z: -3.6 }), pal.woodDark), solid(place(new THREE.ConeGeometry(0.4, 0.3, 6), { y: 4.55, z: -3.6 }), pal.iron));
  return merge(parts);
}

// ---- the far end of the street (shell backdrop, one per style) -------------------------------------------------------------
// Each returns geometry built around x = 0, standing from z = 0 back (-z); the shell places it at the street's end.
export function streetEnd(ctx, kind, streetW) {
  const { r, nz, pal } = ctx; const parts = [];
  const W = streetW;
  const blockRow = (z, h0, h1, colA, roofC, tex = 1) => {      // a row of simple far houses on each side of the street
    for (const sx of [-1, 1]) for (let x = W / 2 + 1; x < W / 2 + 26; ) {
      const w = R(r, 4, 7), h = R(r, h0, h1), d = 6;
      parts.push(part(box(w, h, d, { x: sx * (x + w / 2), y: h / 2, z: z - d / 2 }), { flat: true, color: stoneC(ctx, vary(colA, 1, R(r, -0.08, 0.05)).clone()), tex }));
      parts.push(solid(place(new THREE.ConeGeometry(Math.max(w, d) * 0.72, R(r, 1.6, 3), 4), { x: sx * (x + w / 2), y: h + 1, z: z - d / 2, ry: Math.PI / 4, sz: d / w }), roofC));
      for (let k = 0; k < 4; k++) parts.push(part(box(0.5, 0.7, 0.05, { x: sx * (x + R(r, 0.6, w - 0.6)), y: R(r, 1.5, h - 1), z: z + 0.03 }), { color: pal.pane, glow: 1, ao: false }));
      x += w + R(r, 0, 0.6);
    }
  };
  if (kind === 'arch') {        // Prince City: an arched bridge with an open colonnade across the street, a domed palace beyond
    const bh = 8.0, span = W + 2, deck = bh + 1.1;
    for (const sx of [-1, 1]) parts.push(stonePart(ctx, box(3, deck + 4.6, 3, { x: sx * (span / 2 + 1.5), y: (deck + 4.6) / 2, z: -1.5 }), pal.stoneLight));
    const sh = new THREE.Shape(); sh.moveTo(-span / 2, 0); sh.lineTo(-span / 2, deck); sh.lineTo(span / 2, deck); sh.lineTo(span / 2, 0);
    for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; sh.lineTo(Math.cos(a) * span / 2 * 0.92, bh * Math.sin(a) ** 0.7); }
    sh.lineTo(-span / 2, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 3, bevelEnabled: false, curveSegments: 6 }); place(g, { z: -3 });
    parts.push(part(g, { flat: true, color: stoneC(ctx, pal.stoneLight), tex: 1, texScale: 0.26 }));
    parts.push(stonePart(ctx, box(span + 0.4, 0.35, 3.4, { y: deck + 0.17, z: -1.5 }), pal.stone));
    const nC = 9;
    for (let i = 0; i < nC; i++) {
      const x = -span / 2 + 0.6 + i * (span - 1.2) / (nC - 1);
      for (const z of [-0.3, -2.7]) { parts.push(stonePart(ctx, cyl(0.2, 0.22, 2.8, 8, { x, y: deck + 1.75, z }), pal.stoneLight)); parts.push(stonePart(ctx, box(0.5, 0.25, 0.5, { x, y: deck + 3.25, z }), pal.stone)); }
    }
    for (const z of [-0.3, -2.7]) parts.push(stonePart(ctx, box(span + 0.4, 0.6, 0.5, { y: deck + 3.65, z }), pal.stoneLight));
    parts.push(part(place(new THREE.BoxGeometry(span + 1, 0.15, 3.8), { y: deck + 4.3, z: -1.5, rx: 0.0 }), { flat: true, color: (p) => vary(pal.roof, 1, (Math.floor(p.x / 0.3) % 2) * 0.05) }));
    for (let x = -span / 2 + 1.0; x < span / 2 - 0.5; x += 0.35) parts.push(stonePart(ctx, cyl(0.05, 0.07, 0.75, 6, { x, y: deck + 0.72, z: 0.15 }), pal.stoneLight));
    parts.push(stonePart(ctx, box(span, 0.12, 0.2, { y: deck + 1.12, z: 0.15 }), pal.stone));
    // the domed palace far behind, on a terrace, seen through the arch
    const pz = W < 12 ? -30 : -62, py = 5;   // closer when the arch spans a side street
    parts.push(stonePart(ctx, box(40, py, 24, { y: py / 2, z: pz }), pal.stone));
    parts.push(stonePart(ctx, box(30, 13, 16, { y: py + 6.5, z: pz }), pal.stoneLight));
    for (let f = 0; f < 3; f++) for (let x = -13.5; x <= 13.6; x += 2.25) parts.push(part(box(0.9, 2.0, 0.05, { x, y: py + 1.5 + f * 4, z: pz + 8.03 }), { color: pal.pane, glow: 0.6, ao: false }));
    parts.push(stonePart(ctx, box(31, 0.6, 17, { y: py + 13.2, z: pz }), pal.stone));
    parts.push(stonePart(ctx, cyl(7.5, 8, 6, 20, { y: py + 16.5, z: pz }), pal.stoneLight));
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; parts.push(part(box(0.7, 2.4, 0.05, { x: Math.cos(a) * 7.62, y: py + 16.5, z: pz + Math.sin(a) * 7.62, ry: -a + Math.PI / 2 }), { color: pal.pane, glow: 0.6, ao: false })); }
    const dome = new THREE.SphereGeometry(8, 20, 10, 0, TAU, 0, Math.PI / 2); place(dome, { y: py + 19.5, z: pz, sy: 1.15 });
    parts.push(part(dome, { color: (p) => vary(pal.dome, 1, (Math.floor((Math.atan2(p.z - pz, p.x) + 4) * 20 / TAU) % 2) * 0.05) }));
    parts.push(solid(cyl(0.4, 0.9, 5, 8, { y: py + 30.5, z: pz }), pal.gold));
    for (const sx of [-1, 1]) { parts.push(stonePart(ctx, cyl(1.6, 1.8, 24, 10, { x: sx * 17, y: py + 12, z: pz + 6 }), pal.stoneLight)); parts.push(solid(place(new THREE.SphereGeometry(2.2, 10, 6, 0, TAU, 0, Math.PI / 2), { x: sx * 17, y: py + 24, z: pz + 6, sy: 1.4 }), pal.dome)); parts.push(solid(cyl(0.15, 0.3, 2.5, 6, { x: sx * 17, y: py + 28, z: pz + 6 }), pal.gold)); }
    blockRow(-10, 10, 16, pal.stoneLight, pal.roof);
  } else if (kind === 'factory') {   // industrial: mill blocks stepping up and back, a gate arch the street runs into, pipes, smoking stacks
    const fz = -6, pipeC = pal.ironLight || C('#6a6e72');
    const tier = (w, h, d, z, rows, x = 0) => {
      parts.push(stonePart(ctx, box(w, h, d, { x, y: h / 2, z: z - d / 2 }), vary(pal.stone, 1, -0.03 * rows).clone()));
      for (let f = 0; f < rows; f++) for (let wx = x - w / 2 + 1.2; wx < x + w / 2 - 0.8; wx += 1.8) {
        if (z === fz && Math.abs(wx) < 4.2 && f < 2) continue;
        parts.push(part(box(0.75, 1.4, 0.05, { x: wx, y: 2.2 + f * 3, z: z + 0.03 }), { color: pal.pane, glow: r() < 0.55 ? 1 : 0.1, ao: false }));
      }
      const roof = gableRoofSimple(w + 0.6, d + 0.6, h, 0.5, pal.slate); place(roof, { x, z: z - d / 2 });
      parts.push(part(roof, { flat: true, color: (q) => vary(pal.slate, 1, (Math.floor(q.y / 0.35) % 2) * 0.04) }));
    };
    tier(W + 16, 12, 8, fz, 3);
    tier(W + 4, 21, 10, fz - 12, 6);
    tier(16, 29, 10, fz - 26, 9, -4);
    tier(12, 24, 9, fz - 24, 7, 14);
    // the gate: a dark tunnel through the front block under a stone arch
    parts.push(part(box(6.4, 7, 0.1, { y: 3.5, z: fz + 0.04 }), { color: C('#1e1a16') }));
    for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; parts.push(stonePart(ctx, box(0.7, 0.9, 0.5, { x: Math.cos(a) * 3.55, y: 5.6 + Math.sin(a) * 2.1, z: fz + 0.2, rz: a - Math.PI / 2 }), pal.stoneDark)); }
    for (const sx of [-1, 1]) parts.push(stonePart(ctx, box(0.8, 5.6, 0.5, { x: sx * 3.55, y: 2.8, z: fz + 0.2 }), pal.stoneDark));
    // smoking stacks behind
    for (const [x, h] of [[-9, 38], [-4, 44], [8, 34], [13, 40]]) { parts.push(part(cyl(1.0, 1.5, h, 12, { x, y: h / 2, z: fz - 20 }), { flat: true, color: (q) => vary(pal.brick, 1, (Math.floor(q.y / 0.5) % 2) * 0.04 + nz.n3(q.x, q.y * 0.3, q.z) * 0.05) })); parts.push(solid(cyl(1.25, 1.25, 1.2, 12, { x, y: h, z: fz - 20 }), pal.stoneDark)); if (ctx.smoke) ctx.smoke.push([x, h + 0.8, fz - 20, 3.5]); }
    // big pipes: one crossing high over the street, one climbing the tier behind and bending over
    parts.push(solid(place(new THREE.CylinderGeometry(0.55, 0.55, W + 20, 10), { y: 15, z: fz - 11.5, rz: Math.PI / 2 }), pipeC));
    parts.push(solid(place(new THREE.CylinderGeometry(0.55, 0.55, 15, 10), { x: W / 2 + 6, y: 7.5, z: fz - 11.5 }), pipeC));
    parts.push(solid(place(new THREE.CylinderGeometry(0.4, 0.4, W + 6, 8), { y: 13, z: fz + 0.6, rz: Math.PI / 2 }), pipeC));
    for (const sx of [-1, 1]) parts.push(solid(place(new THREE.CylinderGeometry(0.4, 0.4, 13, 8), { x: sx * (W / 2 + 3), y: 6.5, z: fz + 0.6 }), pipeC));
    for (let x = -W / 2 - 2; x <= W / 2 + 2; x += 3) parts.push(solid(place(new THREE.TorusGeometry(0.45, 0.06, 4, 10), { x, y: 13, z: fz + 0.6, ry: Math.PI / 2 }), pal.iron));
  } else if (kind === 'church') {    // village: the lane runs on between hedges toward a stone church tower and hills
    // at the end of a side street the church stands just behind the houses closing it, its tower rising over their roofs
    const side = W < 12, tz = side ? -9 : -26, tx = side ? R(r, -2, 2) : -4, th = side ? 15 : 13;
    parts.push(stonePart(ctx, box(4, th, 4, { x: tx, y: th / 2, z: tz }), pal.stone));
    parts.push(solid(place(new THREE.ConeGeometry(3.2, 7, 4), { x: tx, y: th + 3.5, z: tz, ry: Math.PI / 4 }), pal.slate));
    for (let k = 0; k < 3; k++) parts.push(part(box(0.7, 1.4, 0.05, { x: tx + (k - 1) * 1.1, y: th - 3, z: tz + 2.03 }), { color: C('#1e1a16') }));
    parts.push(stonePart(ctx, box(6, 6, 12, { x: tx, y: 3, z: tz - 8 }), pal.stone));
    parts.push(solid(gableRoofSimple(6, 12, 6, 0.7, pal.slate), pal.slate)); place(parts[parts.length - 1], { x: tx, z: tz - 8, ry: Math.PI / 2 });
    if (!side) blockRow(-6, 4, 6, pal.plaster, pal.thatch, 0.3);
  } else if (kind === 'hilltown') {   // Drinkhold: houses stacked up a hill to a castle, smoke, a stone bridge
    const hillH = (x, z) => Math.max(0, -8 + 0.8 * Math.sqrt(Math.max(0, 44 * 44 - (x / 1.5) ** 2 - (z + 62) ** 2)));
    for (let i = 0; i < 120; i++) {
      const d = R(r, 14, 56), x = R(r, -1, 1) * (12 + d * 0.9), z = -d, y = hillH(x, z) - 0.4;
      const w = R(r, 3, 6), h = R(r, 4, 8);
      parts.push(part(box(w, h, 4, { x, y: y + h / 2, z }), { flat: true, color: woodC(ctx, vary(pal.planks, 1, R(r, -0.1, 0.05)).clone()) }));
      parts.push(solid(place(new THREE.ConeGeometry(w * 0.75, R(r, 2, 3.5), 4), { x, y: y + h + 1.2, z, ry: Math.PI / 4 }), pal.shingle));
      for (let k = 0; k < 2; k++) parts.push(part(box(0.5, 0.6, 0.05, { x: x + R(r, -w / 3, w / 3), y: y + R(r, 1.2, h - 1), z: z + 2.03 }), { color: pal.pane, glow: 1, ao: false }));
    }
    // a stone bridge over the river on the water side
    { const bz = -12, x0 = W / 2 + 1.5, x1 = W / 2 + 34;
      parts.push(stonePart(ctx, box(x1 - x0, 1.0, 4, { x: (x0 + x1) / 2, y: 4.6, z: bz }), pal.stoneDark));
      for (let x = x0 + 4; x < x1; x += 8) { parts.push(stonePart(ctx, box(1.6, 6, 4.2, { x, y: 1.6, z: bz }), pal.stoneDark)); }
      for (let x = x0; x < x1; x += 0.8) parts.push(stonePart(ctx, box(0.25, 0.7, 0.25, { x, y: 5.45, z: bz + 1.9 }), pal.stoneDark));
      parts.push(stonePart(ctx, box(x1 - x0, 0.15, 0.3, { x: (x0 + x1) / 2, y: 5.85, z: bz + 1.9 }), pal.stoneDark)); }
    const cy = 26, cz = -66;
    parts.push(stonePart(ctx, box(16, 10, 8, { y: cy + 5, z: cz }), pal.stoneDark));
    for (const [x, h] of [[-7, 18], [-1, 24], [6, 16]]) { parts.push(stonePart(ctx, cyl(1.8, 2, h, 10, { x, y: cy + h / 2, z: cz }), pal.stoneDark)); parts.push(solid(place(new THREE.ConeGeometry(2.4, 5, 10), { x, y: cy + h + 2.5, z: cz }), pal.slate)); }
    const hill = new THREE.SphereGeometry(44, 20, 10, 0, TAU, 0, Math.PI / 2); place(hill, { y: -8, z: -62, sx: 1.5, sy: 0.8 });
    parts.push(part(hill, { ao: false, color: (p) => vary(C('#4a5236'), 1, nz.n3(p.x * 0.08, p.y * 0.08, p.z * 0.08) * 0.12 + (p.y > 22 ? -0.06 : 0)) }));
  }
  return merge(parts);
}
// Far rows: cheap simple houses that carry the street on past the fight (both ends of the main street, the side street,
// and a block closing each far end). One merged geometry along +x from 0 to len, fronts facing +z at z = 0, built back to -z.
// kind: cottage (plaster, timber bands, thatch), town (tall stone, cornice), mill (tall plain stone, low slate roof), dock (dark wood, jetties).
export function farRow(ctx, kind, len, opts = {}) {
  const { r, pal } = ctx; const parts = [];
  const K = {
    cottage: { h: [4.2, 5.6], w: [5, 7.5], d: 6, pitch: 0.75, wall: pal.plaster || C('#e8dcc4'), roof: pal.thatch || C('#a07c4a'), band: pal.timber, plaster: true },
    town: { h: [8, 12], w: [6, 8.5], d: 8, pitch: 0.42, wall: pal.stoneLight || pal.stone, roof: pal.roof || pal.slate, cornice: pal.stone },
    mill: { h: [9, 14], w: [7, 10], d: 9, pitch: 0.3, wall: pal.stone, roof: pal.slate || pal.roof, cornice: pal.stoneDark || pal.stone },
    dock: { h: [7, 10], w: [5, 7], d: 6, pitch: 0.8, wall: pal.woodDark || C('#4a3a2a'), roof: pal.slate || C('#4a4440'), band: pal.timber, jetty: true },
  }[kind] || {};
  const pane = pal.pane || C('#ffcf80'), door = pal.door || pal.woodDark || C('#4a3424');
  for (let x = opts.start || 0; x < len; ) {
    const w = Math.min(R(r, K.w[0], K.w[1]), len - x + 0.5), h = R(r, K.h[0], K.h[1]), d = K.d + R(r, -0.5, 1), z0 = -R(r, 0, 0.35), cx = x + w / 2;
    if (w < 2.5) break;
    const wc = vary(K.wall, 1, R(r, -0.09, 0.06)).clone();
    parts.push(part(box(w, h, d, { x: cx, y: h / 2, z: z0 - d / 2 }), { flat: true, color: K.plaster ? plasterC(ctx, wc) : stoneC(ctx, wc), tex: K.plaster ? 0 : 1, texScale: 0.26 }));
    const roof = gableRoofSimple(w + 0.5, d + 0.7, h, K.pitch * R(r, 0.85, 1.15)); place(roof, { x: cx, z: z0 - d / 2 });
    parts.push(solid(roof, vary(K.roof, 1, R(r, -0.08, 0.06)).clone()));
    if (r() < 0.5) parts.push(solid(box(0.7, 1.6, 0.7, { x: cx + R(r, -w / 3, w / 3), y: h + (d / 2) * Math.tan(K.pitch) * 0.6, z: z0 - d * 0.6 }), pal.chimney || pal.stoneDark || C('#6a6058')));
    const floors = Math.max(1, Math.floor((h - 0.6) / 3.1)), cols = Math.max(1, Math.round(w / 2.2));
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      const wx = x + (c + 0.5) * w / cols, wy = 1.6 + f * 3.1;
      if (f === 0 && c === Math.floor(cols / 2)) { parts.push(solid(box(1.1, 2.1, 0.08, { x: wx, y: 1.05, z: z0 + 0.04 }), door)); continue; }
      parts.push(part(box(0.8, 1.15, 0.06, { x: wx, y: wy, z: z0 + 0.03 }), { color: pane, glow: r() < 0.6 ? 0.7 : 0.15, ao: false }));
    }
    if (K.band) for (let f = 1; f <= floors; f++) parts.push(solid(box(w + 0.02, 0.18, 0.08, { x: cx, y: f * 3.1 - 0.3, z: z0 + 0.04 }), K.band));
    if (K.cornice) parts.push(solid(box(w + 0.3, 0.35, 0.4, { x: cx, y: h - 0.2, z: z0 + 0.1 }), K.cornice));
    if (K.jetty && h > 6) parts.push(solid(box(w, 0.3, 0.9, { x: cx, y: 3.2, z: z0 + 0.3 }), pal.timber || K.wall));
    x += w + (r() < 0.25 ? R(r, 0.3, 1.2) : 0.02);
  }
  return parts.length ? merge(parts) : null;
}

function gableRoofSimple(W, D, y0, pitch, col) {
  const h = (D / 2) * Math.tan(pitch), sh = new THREE.Shape(); sh.moveTo(-D / 2, 0); sh.lineTo(D / 2, 0); sh.lineTo(0, h); sh.lineTo(-D / 2, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false }); g.translate(0, 0, -W / 2); g.rotateY(Math.PI / 2); g.translate(0, y0, 0);
  void col; return g;
}

function fence(ctx) {          // a short run of post-and-rail fence (village)
  const { r, pal } = ctx; const parts = [];
  for (let i = 0; i < 4; i++) parts.push(woodPart(ctx, box(0.12, R(r, 0.9, 1.1), 0.12, { x: -1.5 + i, y: 0.5, rz: R(r, -0.06, 0.06) }), pal.woodDark));
  for (const y of [0.45, 0.85]) parts.push(woodPart(ctx, box(3.2, 0.09, 0.06, { y, z: 0.07, rz: R(r, -0.03, 0.03) }), pal.woodLight));
  lupines(ctx, parts, 0, -0.35, 2.6);
  return merge(parts);
}
function flowerbed(ctx) {      // a half barrel of flowers (village, city)
  const { r, pal, nz } = ctx; const parts = [];
  parts.push(woodPart(ctx, cyl(0.42, 0.36, 0.5, 10, { y: 0.25 }), pal.wood));
  for (const y of [0.1, 0.4]) parts.push(solid(place(new THREE.TorusGeometry(0.41, 0.02, 3, 12), { y, rx: Math.PI / 2 }), pal.iron));
  for (let i = 0; i < 6; i++) { const a = r() * TAU, d = R(r, 0, 0.25); parts.push(part(place(blob(R(r, 0.15, 0.24), { detail: 1, amp: 0.3, noise: nz, off: i }), { x: Math.cos(a) * d, y: 0.6 + R(r, 0, 0.15), z: Math.sin(a) * d }), { flat: true, color: vary(pal.ivy, 1, R(r, -0.05, 0.06)).clone(), sway: 0.3 })); }
  for (let i = 0; i < 12; i++) { const a = r() * TAU, d = R(r, 0.05, 0.35); parts.push(part(place(blob(0.06, { detail: 0, amp: 0.3, noise: nz, off: i * 3 }), { x: Math.cos(a) * d, y: R(r, 0.65, 0.85), z: Math.sin(a) * d }), { flat: true, color: pickC(r, pal.blossom), sway: 0.35, ao: false })); }
  return merge(parts);
}
function vergetree(ctx) {      // a broad leafy tree on the village verge
  const { r, nz, pal } = ctx; const parts = [];
  const H = R(r, 5.5, 7);
  parts.push(part(tube([V(0, 0, 0), V(0.1, H * 0.35, 0.05), V(-0.1, H * 0.6, 0)], [0.38, 0.26, 0.18], { radial: 8, noise: nz, wob: 0.05 }), { color: (q) => vary(pal.bark || C('#5a4636'), 1, nz.n3(q.x * 5, q.y * 2, q.z * 5) * 0.1) }));
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + r(); parts.push(part(tube([V(0, H * 0.5, 0), V(Math.cos(a) * 1.4, H * 0.7, Math.sin(a) * 1.4)], [0.14, 0.07], { radial: 6 }), { color: pal.bark || C('#5a4636') })); }
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU, d = R(r, 0.3, 2.0), y = H * 0.7 + R(r, -0.4, 1.6);
    parts.push(part(place(blob(R(r, 1.1, 1.7), { detail: 2, amp: 0.25, noise: nz, off: i * 3.1 }), { x: Math.cos(a) * d, y, z: Math.sin(a) * d, sy: 0.8 }), { color: (q, n) => vary(pickC(ctx.r, pal.leaf || [C('#5d8a3a')]), 1, nz.n3(q.x * 2, q.y * 2, q.z * 2) * 0.1 + n.y * 0.06 - 0.03), sway: (q) => smooth(H * 0.5, H + 1.5, q.y) * 0.6 }));
  }
  return merge(parts);
}
function tent(ctx) {           // a market tent: canvas roof on four poles, a trestle of goods under it (docks, market)
  const { r, pal, nz } = ctx; const parts = [];
  const W = R(r, 2.6, 3.2), D = 2.4, H = 2.3;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(woodPart(ctx, cyl(0.05, 0.05, H + (sz < 0 ? 0.4 : 0), 5, { x: sx * W / 2, y: (H + (sz < 0 ? 0.4 : 0)) / 2, z: sz * D / 2 }), pal.woodDark));
  const g = new THREE.PlaneGeometry(W + 0.4, D + 0.5, 8, 6), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, -Math.cos(x / (W / 2 + 0.2) * 1.4) * 0.15 + Math.sin(x * 3 + y * 2) * 0.03 + (Math.abs(x) > W / 2 ? -0.25 : 0)); if (y < -(D + 0.5) / 2 + 0.01 || y > (D + 0.5) / 2 - 0.01) P.setY(i, y * (1 + Math.abs(Math.sin(x * 6)) * 0.05)); }
  g.computeVertexNormals(); place(g, { rx: -Math.PI / 2 + 0.17 }); place(g, { y: H + 0.32 });
  const cc = pickC(r, pal.canvas);
  parts.push(part(doubleSide(g.toNonIndexed()), { color: (q) => vary(cc, 1, nz.n3(q.x * 2, q.y * 2, q.z * 2) * 0.1), sway: 0.12, ao: false }));
  parts.push(woodPart(ctx, box(W - 0.4, 0.08, 0.8, { y: 0.85, z: 0.3 }), pal.woodLight));
  for (const sx of [-1, 1]) parts.push(woodPart(ctx, box(0.08, 0.85, 0.7, { x: sx * (W / 2 - 0.4), y: 0.42, z: 0.3 }), pal.woodDark));
  for (let i = 0; i < 5; i++) { const x = -W / 2 + 0.6 + i * (W - 1.2) / 4; parts.push(part(place(blob(0.13, { detail: 0, amp: 0.3, noise: nz, off: i }), { x, y: 0.98, z: 0.3 }), { flat: true, color: pickC(r, pal.produce) })); }
  parts.push(woodPart(ctx, cyl(0.25, 0.25, 0.6, 8, { x: -W / 2 + 0.3, y: 0.3, z: -0.6 }), pal.wood));
  return merge(parts);
}
function quaytable(ctx) {      // a drinking table on the quay with benches, mugs and a candle lantern (docks)
  const { r, pal } = ctx; const parts = [];
  parts.push(woodPart(ctx, box(1.8, 0.08, 0.8, { y: 0.78 }), pal.planks));
  for (const sx of [-1, 1]) parts.push(woodPart(ctx, box(0.1, 0.78, 0.6, { x: sx * 0.75, y: 0.39 }), pal.timber));
  for (const sz of [-1, 1]) { parts.push(woodPart(ctx, box(1.7, 0.07, 0.3, { y: 0.45, z: sz * 0.65 }), pal.planks)); for (const sx of [-1, 1]) parts.push(woodPart(ctx, box(0.08, 0.45, 0.25, { x: sx * 0.7, y: 0.22, z: sz * 0.65 }), pal.timber)); }
  for (let i = 0; i < 3; i++) parts.push(woodPart(ctx, cyl(0.06, 0.055, 0.16, 7, { x: R(r, -0.7, 0.7), y: 0.9, z: R(r, -0.25, 0.25) }), pal.wood));
  parts.push(...lantern(ctx, 0, 0.82, 0).map((g) => place(g, {})));
  return merge(parts);
}
function citystairs(ctx) {     // stone steps climbing along the street front to an upper door, with a balustrade (Prince City)
  const { pal } = ctx; const parts = [];
  const W = 4.0, n = 16, rise = 0.24, run = 0.24, zw = -1.6;
  parts.push(stonePart(ctx, box(W, 12, 6, { y: 6, z: zw - 3 }), pal.stoneLight));
  for (let k = 0; k < n; k++) parts.push(stonePart(ctx, box(run + 0.02, (k + 1) * rise, 1.4, { x: -W / 2 + run / 2 + k * run, y: (k + 1) * rise / 2, z: zw + 0.7 }), pal.stoneLight));
  parts.push(stonePart(ctx, box(W - n * run, n * rise, 1.4, { x: W / 2 - (W - n * run) / 2, y: n * rise / 2, z: zw + 0.7 }), pal.stoneLight));
  const sa = Math.atan2(rise, run), sl = Math.hypot(n * run, n * rise);
  parts.push(stonePart(ctx, box(sl, 0.12, 0.2, { x: -W / 2 + n * run / 2, y: n * rise / 2 + 1.0, z: zw + 1.35, rz: sa }), pal.stone));
  for (let k = 1; k < n; k += 2) parts.push(stonePart(ctx, cyl(0.05, 0.07, 0.8, 6, { x: -W / 2 + k * run, y: (k + 1) * rise + 0.4, z: zw + 1.35 }), pal.stoneLight));
  const tx = W / 2 - (W - n * run) / 2;
  const before = parts.length;
  doorAt(ctx, parts, tx, 1.1, 2.3, { z: zw - 0.0, color: pal.door, frame: pal.stone });
  for (const q of parts.slice(before)) place(q, { y: n * rise });
  windowAt(ctx, parts, -0.6, 6.2, 0.9, 1.8, { z: zw, arch: true, frame: pal.trim, sill: pal.stone });
  windowAt(ctx, parts, -0.6, 9.2, 0.9, 1.8, { z: zw, arch: true, frame: pal.trim, sill: pal.stone, flowers: true });
  parts.push(stonePart(ctx, box(W + 0.3, 0.3, 0.6, { y: 12.05, z: zw + 0.15 }), pal.stone));
  vinesAt(ctx, parts, 1.0, 4.4, 11.6, 1.6, true, zw);
  return merge(parts);
}

export const MODELS = { cottage, townhouse, mill, dockhouse, lamppost, stall, cart, well, planter, bench, mooring, crane, fence, flowerbed, vergetree, tent, quaytable, citystairs };
