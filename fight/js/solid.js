// Shared building blocks for kits whose solid parts wear the surface sheet (js/surface.js): Streets and the Tavern.
// S() = a solid part with a surface layer, beam() = a box with the layer along its length, drum() / lathe() / wrapped()
// = turned shapes, finish() = merge parts (and leaf cards) into a piece. Moved here from pieces-street.js (round 14).
import * as THREE from 'three';
import { part, merge, place, vary, smooth } from './geo.js';
import { SOLID_UV } from './foliage.js';
import { SURF, TILE, SURF_GAIN } from './surface.js';
import { cardsGeo } from './pieces-forest.js';

export const TAU = Math.PI * 2;
export const R = (r, a, b) => a + (b - a) * r();
export const pickC = (r, list) => list[Math.floor(r() * list.length)];
export const box = (w, h, d, at = {}, seg) => place(new THREE.BoxGeometry(w, h, d, ...(seg || [1, 1, 1])), at);
export const cyl = (r0, r1, h, n, at = {}) => place(new THREE.CylinderGeometry(r0, r1, h, n, 1), at);

// ---- parts -----------------------------------------------------------------------------------------------------------------
// A solid part. o: color (Color | fn(p, n)), surf (a surface layer), tile ([across, along] metres, default the layer's
// own), turn (the layer runs sideways), smooth (rounded shading; default faceted), glow, sway, ao.
// A geometry that already carries aSurf keeps it (beams, roofs, glass); the rest are mapped flat-on, by world position.
export function S(geo, o = {}) {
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
export function beam(w, h, d, at, lay, o = {}) {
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
export function wrapped(g, lay, round, tall, o = {}) {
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
export const drum = (r0, r1, h, n, at, lay, o = {}) => place(wrapped(new THREE.CylinderGeometry(r0, r1, h, n, 1, !!o.open), lay, TAU * Math.max(r0, r1), h, o), at);
// a turned shape from a profile [[radius, y], ...]
export const lathe = (prof, n, at = {}) => place(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), n), at);
// merge solid parts and leaf cards into the finished piece
export function finish(parts, K) {
  const list = parts.filter(Boolean), cg = K ? cardsGeo(K) : null;
  if (cg) list.push(cg);
  for (const g of list) if (!g.attributes.aSurf) g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  const g = merge(list), T = g.attributes.aTex, U = g.attributes.uv;
  for (let i = 0; i < T.count; i++) if (T.getX(i) < 0.5) U.setXY(i, SOLID_UV[0], SOLID_UV[1]);
  return g;
}

// colours: the sheet carries the fine detail, so these only add broad weathering
export function stoneC(ctx, base, o = {}) { const { nz } = ctx, b = base.clone(); return (p) => vary(b, 1, nz.n3(p.x * 0.45, p.y * 0.45, p.z * 0.45) * 0.05 - smooth(1.3, 0, p.y) * 0.07 - (o.soot ? smooth(o.soot * 0.4, o.soot, p.y) * o.sootK : 0)); }
export function plasterC(ctx, base) { const { nz } = ctx, b = base.clone(); return (p) => vary(b, 1, nz.n3(p.x * 0.5, p.y * 0.5, p.z * 0.5) * 0.035 - smooth(1.6, 0.5, p.y) * 0.08); }
export function woodC(ctx, base) { const { nz } = ctx, b = base.clone(); return (p) => vary(b, 1, nz.n3(p.x * 1.4, p.y * 1.4, p.z * 1.4) * 0.05); }
export const wood = (ctx, g, base, lay = SURF.timber) => S(g, { surf: lay, color: woodC(ctx, base) });
export const stone = (ctx, g, base, lay = SURF.ashlar, o = {}) => S(g, Object.assign({ surf: lay, color: stoneC(ctx, base) }, o));
export const iron = (ctx, g, smoothed) => S(g, { color: ctx.pal.iron, smooth: smoothed });
