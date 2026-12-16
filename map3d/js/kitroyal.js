// The `daro` look's own pieces, used by the stone layout (kitstone.js) for a fallen kingdom's old royal capital on a lake: weathered
// sandstone round a royal keep under green copper roofs, walled by an old king, grand but damaged, and gone quiet. A borough's
// features (`f`) ask for them:
//   greenkeep  the royal keep: a square donjon under a steep roof, round towers at its corners under cones, a gate tower; an inner
//              ward of walls and towers round it, its gatehouse facing the way in; a paved forecourt with a statue and banners.
//              The keep's roofs are green copper, so it stands for the city from far off
//   walls      the borough walled round: curtains with battlements, round towers under conical roofs, a gatehouse wherever an
//              avenue passes through (some barricaded with stakes), stretches patched with newer stone, a breach or two choked
//              with rubble and a stockade
//   catacombs  a royal burial ground: a walled garden of cypresses round a domed mausoleum over the stairs down
//   circles    odd circles in the lanes' yards: rings of runes scorched into the ground with a faint violet glow, standing stones
//   strand     a fishers' beach: boats drawn up on the sand, nets drying on poles
//   shrines    small shrines with green domes along the water's edge
// The houses are painted by the building shader (kitstone.js STONE_FS, style 17): big weathered ashlar patched with newer stone,
// soot under the cornice, heavy doors, tall arched windows, many shuttered or boarded up, few lit. Some stand roofless (the look's
// `ruin` share by borough kind). Nothing here knows any place by name.
import { Build } from './trees.js';
import { sides } from './kit.js';

const TAU = Math.PI * 2;

// a triangle or quad turned so its front looks along o; a sheet seen from both sides
function tri(b, A, B, C, part, o) {
  const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
  const d = (uy * vz - uz * vy) * o[0] + (uz * vx - ux * vz) * o[1] + (ux * vy - uy * vx) * o[2];
  if (d >= 0) b.tri(A, B, C, part); else b.tri(A, C, B, part);
}
const quad = (b, A, B, C, D, part, o) => { tri(b, A, B, C, part, o); tri(b, A, C, D, part, o); };
const sheet = (b, A, B, C, D, part) => { b.quad(A, B, C, D, part); b.quad(A, D, C, B, part); };

export function royalModels() {
  const M = {};
  let b = new Build();                                             // the royal keep (front +z; 241 triangles)
  sides(b, -0.3, 0, -0.3, 0.3, 0.6, 0.3, 0); sides(b, -0.33, 0.6, -0.33, 0.33, 0.64, 0.33, 3);
  {                                                                // a steep hipped roof, a short ridge along x
    const o = 0.33, y0 = 0.64, y1 = 0.9, g = 0.07;
    quad(b, [-o, y0, o], [o, y0, o], [g, y1, 0], [-g, y1, 0], 1, [0, 1, 1]); quad(b, [o, y0, -o], [-o, y0, -o], [-g, y1, 0], [g, y1, 0], 1, [0, 1, -1]);
    tri(b, [o, y0, o], [o, y0, -o], [g, y1, 0], 1, [1, 1, 0]); tri(b, [-o, y0, -o], [-o, y0, o], [-g, y1, 0], 1, [-1, 1, 0]);
  }
  for (const [x, z] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) {
    b.tube(0.13, 0, 0.13, 0.7, 10, 0, x, z, x, z); b.tube(0.15, 0.7, 0.15, 0.74, 10, 3, x, z, x, z); b.tube(0.15, 0.74, 0, 1.0, 10, 1, x, z, x, z);
  }
  sides(b, -0.11, 0, 0.3, 0.11, 0.46, 0.44, 0);                    // the gate tower, its door, a pyramid roof
  {
    const y0 = 0.46, y1 = 0.6, A = [-0.125, y0, 0.285], B = [0.125, y0, 0.285], C = [0.125, y0, 0.455], D = [-0.125, y0, 0.455], T = [0, y1, 0.37];
    tri(b, D, C, T, 1, [0, 1, 1]); tri(b, B, A, T, 1, [0, 1, -1]); tri(b, C, B, T, 1, [1, 1, 0]); tri(b, A, D, T, 1, [-1, 1, 0]);
  }
  quad(b, [-0.05, 0, 0.441], [0.05, 0, 0.441], [0.05, 0.17, 0.441], [-0.05, 0.17, 0.441], 2, [0, 0, 1]);
  M.greenkeep = b;
  b = new Build();                                                 // a stretch of curtain wall along x: battlements on its outer side (+z), a low parapet behind
  b.box(-0.5, 0, -0.5, 0.5, 0.82, 0.5, 0);
  for (let i = 0; i < 4; i++) { const x0 = -0.5 + i * 0.25 + 0.045; b.box(x0, 0.82, 0.16, x0 + 0.16, 1.0, 0.5, 3); }
  b.box(-0.5, 0.82, -0.5, 0.5, 0.9, -0.36, 3);
  M.curtain = b;
  b = new Build();                                                 // a round wall tower: a cornice, a conical roof
  b.tube(0.5, 0, 0.5, 0.72, 10, 0); b.tube(0.56, 0.72, 0.56, 0.78, 10, 3); b.tube(0.56, 0.78, 0, 1.0, 10, 1);
  M.rtower = b;
  b = new Build();                                                 // a house fallen to a shell: four walls broken off at uneven heights, no roof, rubble inside
  {
    const T = [[1.0, 0.8, 0.93], [0.88, 1.0, 0.7], [0.74, 0.9, 1.0], [0.95, 0.68, 0.84]], th = 0.07;
    const C = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]];
    for (let k = 0; k < 4; k++) {
      const A = C[k], B = C[(k + 1) % 4], ex = B[0] - A[0], ez = B[1] - A[1], o = [-ez, 0, ex];   // outward
      for (let j = 0; j < 3; j++) {
        const t0 = j / 3, t1 = (j + 1) / 3, h = T[k][j];
        const a = [A[0] + ex * t0, A[1] + ez * t0], c = [A[0] + ex * t1, A[1] + ez * t1], ai = [a[0] - o[0] * th, a[1] - o[2] * th], ci = [c[0] - o[0] * th, c[1] - o[2] * th];
        quad(b, [a[0], 0, a[1]], [c[0], 0, c[1]], [c[0], h, c[1]], [a[0], h, a[1]], 0, o);
        quad(b, [ai[0], 0, ai[1]], [ci[0], 0, ci[1]], [ci[0], h, ci[1]], [ai[0], h, ai[1]], 3, [-o[0], 0, -o[2]]);
        quad(b, [a[0], h, a[1]], [c[0], h, c[1]], [ci[0], h, ci[1]], [ai[0], h, ai[1]], 3, [0, 1, 0]);
      }
    }
    quad(b, [-0.43, 0.06, 0.43], [0.43, 0.06, 0.43], [0.43, 0.06, -0.43], [-0.43, 0.06, -0.43], 2, [0, 1, 0]);
  }
  M.shell = b;
  b = new Build();                                                 // a barricade of stakes: a beam along x, crossed stakes through it
  b.box(-0.5, 0.42, -0.06, 0.5, 0.56, 0.06, 0);
  for (let k = 0; k < 5; k++) {
    const x = -0.4 + k * 0.2;
    sheet(b, [x - 0.03, 0, -0.5], [x + 0.03, 0, -0.5], [x + 0.03, 1, 0.5], [x - 0.03, 1, 0.5], 0);
    sheet(b, [x - 0.03, 0, 0.5], [x + 0.03, 0, 0.5], [x + 0.03, 1, -0.5], [x - 0.03, 1, -0.5], 0);
  }
  M.barricade = b;
  b = new Build();                                                 // a fishing boat drawn up on the sand, bow to +x
  {
    const k0 = [-0.4, 0, 0], k1 = [0.38, 0, 0], bow = [0.5, 1.12, 0];
    for (const s of [1, -1]) {
      const g0 = [-0.46, 1, 0.3 * s], g1 = [0.18, 1, 0.36 * s];
      quad(b, g0, g1, k1, k0, 0, [0, -0.3, s]); tri(b, g1, bow, k1, 0, [0.6, -0.2, s]);
    }
    tri(b, [-0.46, 1, 0.3], [-0.46, 1, -0.3], k0, 0, [-1, 0, 0]);
    quad(b, [-0.44, 0.8, 0.27], [0.17, 0.8, 0.33], [0.17, 0.8, -0.33], [-0.44, 0.8, -0.27], 2, [0, 1, 0]);
    tri(b, [0.17, 0.8, 0.33], [0.44, 0.86, 0], [0.17, 0.8, -0.33], 2, [0, 1, 0]);
  }
  M.skiff = b;
  b = new Build();                                                 // nets hung to dry between two poles (along x)
  sides(b, -0.5, 0, -0.025, -0.45, 1, 0.025, 2); sides(b, 0.45, 0, -0.025, 0.5, 1, 0.025, 2);
  sheet(b, [-0.45, 0.3, 0], [0.45, 0.3, 0], [0.45, 0.96, 0], [-0.45, 0.96, 0], 0);
  M.nets = b;
  return M;
}
// wall top of each model (model units): the shader paints floors up to it
export const RWT = { greenkeep: 0.6, shell: 0.95 };

/* The features. api: what the stone layout shares with them (kitstone.js layoutStone), as for the garrison's (kitfort.js). Four steps,
   called in order: landmarks (before the streets: the keep and its ward, the ring the walls will stand on, the burial ground, the
   yards the circles will lie in), boulevards (the avenues are laid: the keep's four avenues out through the walls), streets (the
   grids are laid: the walls, with a gate wherever an avenue crosses them), after (houses stand: the circles, the boats, the
   shrines). Nothing is laid, and no random number drawn, unless a borough asks for it. */
export function royalFeatures(api) {
  const { L, r, hAt, wet, Z, add, fix, part, keep, take, occAt, owns, findSpot, siteNear, banner, pole, paved } = api;
  const faceTo = (dx, dz) => Math.atan2(dx, dz), alongTo = (dx, dz) => Math.atan2(-dz, dx);
  const S = L.style || 17;
  const royal = { ward: null, rings: [], circles: [], sand: [] };
  const stone = () => L.stone[Math.floor(r() * L.stone.length) % L.stone.length];
  const slate = L.slate || L.tile[0];

  function landmarks() {
    for (const Q of Z) if (Q.f.includes('greenkeep') && !keep.at) greenKeep(Q);
    for (const Q of Z) if (Q.f.includes('walls')) ringOf(Q);
    for (const Q of Z) if (Q.f.includes('catacombs')) catacombs(Q);
    for (const Q of Z) if (Q.f.includes('strand')) {                  // the sand the boats lie on is kept clear of houses
      const s = shore(Q, 36); royal.sand.push(s);
      for (const p of s) take(p.x - p.ux * 0.025, p.z - p.uz * 0.025, p.ux, p.uz, 0.035, 0.03, 3);
    }
    for (const Q of Z) if (Q.f.includes('circles')) for (let k = 0; k < 3; k++) {
      const sp = findSpot(Q, 0.034, 0.034, () => r(), 0.1); if (!sp) break;
      take(sp.x, sp.z, 1, 0, 0.038, 0.038, 3); royal.circles.push([sp.x, sp.z]);
    }
  }

  // ---- the keep in its ward: the ward faces the borough's axis that looks most towards the way in over the bridge (else the
  // city's middle)
  function greenKeep(Q) {
    const bg = api.bridges[0], tx = bg ? bg.x : api.cx0, tz = bg ? bg.z : api.cz0;
    let best = null;
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const [dx, dz] = Q.F.dir(du, dv), d = dx * (tx - Q.zn.x) + dz * (tz - Q.zn.z); if (!best || d > best.d) best = { d, fx: dx, fz: dz }; }
    const { fx, fz } = best, sx = -fz, sz = fx, HW = 0.2;
    const at = siteNear(Q.zn.x, Q.zn.z, fx, fz, HW + 0.03, HW + 0.03, 0.3, Q) || [Q.zn.x, Q.zn.z];
    const [x, z] = at, P = (a, bb) => [x + fx * a + sx * bb, z + fz * a + sz * bb], yaw = faceTo(fx, fz);
    let lo = 1e9; for (const a of [-1, 0, 1]) for (const bb of [-1, 0, 1]) lo = Math.min(lo, hAt(...P(a * HW, bb * HW)));
    keep.at = [x, z]; keep.rad = HW * 1.45;
    take(x, z, fx, fz, HW + 0.07, HW + 0.07, 3);                          // open ground round the ward
    const st = L.keepStone || L.stone[0], kh = 0.46, y = (p) => lo - 0.004 - hAt(p[0], p[1]);
    part('greenkeep', x, z, yaw, [0.3, kh, 0.3], st, L.copper, [S, r(), 0.12, RWT.greenkeep * kh], lo - hAt(x, z) - 0.004);
    // the ward's walls, a round tower at each corner, the gatehouse in the middle of the front
    const wh = 0.085, th = 0.024;
    for (const [a0, b0, a1, b1] of [[HW, -HW, HW, HW], [-HW, HW, -HW, -HW], [HW, HW, -HW, HW], [-HW, -HW, HW, -HW]]) {
      const n = 5, ox = Math.sign(a0 + a1) * fx + Math.sign(b0 + b1) * sx, oz = Math.sign(a0 + a1) * fz + Math.sign(b0 + b1) * sz;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, a = a0 + (a1 - a0) * t, bb = b0 + (b1 - b0) * t;
        if (a0 === HW && a1 === HW && Math.abs(bb) < 0.06) continue;           // the gate
        const p = P(a, bb), len = Math.hypot(a1 - a0, b1 - b0) / n;
        part('curtain', ...p, faceTo(ox, oz), [len + 0.004, wh, th], st, st, [S, r(), 0, 0], y(p));
      }
    }
    for (const a of [-1, 1]) for (const bb of [-1, 1]) { const p = P(a * HW, bb * HW); part('rtower', ...p, r() * TAU, [0.05, 0.13, 0.05], st, slate, [S + 0.5, r(), 0, 0], y(p)); }
    const g = P(HW, 0);
    part('gatehouse', ...g, yaw, [0.075, 0.1, 0.05], st, slate, [S, r(), 0, 0], y(g));
    banner(...P(HW + 0.026, 0), yaw, lo + 0.09, 0.016, 0.04, L.flag, 2.4);
    // the forecourt: paved, the builder king's statue, banners on poles
    const fc = P(HW + 0.15, 0);
    take(...fc, fx, fz, 0.11, 0.15, 3); paved(...fc, fx, fz, 0.11, 0.15);
    fix('statue', ...fc, yaw, [0.022, 0.055, 0.022], L.bridge, L.bronze, { far: 1.8, x4: [9, r(), 0, 0] });
    for (const a of [-0.07, 0.07]) for (const sd of [-1, 1]) pole(...P(HW + 0.15 + a, sd * 0.13), 0.1, L.flag);
    Q.hub = P(HW + 0.28, 0); Q.front = [fx, fz];
    royal.ward = { x, z, fx, fz, sx, sz, HW, Q };
  }

  // ---- the ring the town walls will stand on, a little inside the borough's edge: kept clear now, so the street grids stop at it
  function ringOf(Q) {
    const raw = api.outline(Q.zn, 0.03, 12), pts = [];
    const cum = [0]; for (let i = 1; i <= raw.length; i++) { const a = raw[i - 1], b = raw[i % raw.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const len = cum[cum.length - 1], n = Math.max(12, Math.round(len / 0.09));
    for (let k = 0, j = 0; k < n; k++) {
      const s = k / n * len; while (cum[j + 1] < s) j++;
      const a = raw[j], b = raw[(j + 1) % raw.length], t = (s - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    for (let k = 0; k < n; k++) {
      const a = pts[k], b = pts[(k + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
      take((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / l, (b[1] - a[1]) / l, l / 2 + 0.01, 0.03, 3);
    }
    royal.rings.push({ Q, pts });
  }

  // ---- the royal burial ground behind the keep: low walls, a cypress avenue to a domed mausoleum, tombs
  function catacombs(Q) {
    const w = royal.ward, tx = w ? w.x - w.fx * 0.45 : Q.zn.x, tz = w ? w.z - w.fz * 0.45 : Q.zn.z;
    const hl = 0.1, hw = 0.075, sp = findSpot(Q, hl, hw, (x, z) => -Math.hypot(x - tx, z - tz), 0.08);
    if (!sp) return;
    take(sp.x, sp.z, sp.ux, sp.uz, hl + 0.012, hw + 0.012, 3);
    const P = (a, bb) => [sp.x + sp.ux * a - sp.uz * bb, sp.z + sp.uz * a + sp.ux * bb], st = L.stone[3] || L.stone[0];
    const wall = (a0, b0, a1, b1) => { const p = P((a0 + a1) / 2, (b0 + b1) / 2), dx = sp.ux * (a1 - a0) - sp.uz * (b1 - b0), dz = sp.uz * (a1 - a0) + sp.ux * (b1 - b0); fix('block', p[0], p[1], alongTo(dx, dz), [Math.hypot(dx, dz) + 0.006, 0.016, 0.006], st, st, { far: 2.2, x4: [9, r(), 0, 0] }); };
    wall(-hl, -hw, hl, -hw); wall(-hl, hw, hl, hw); wall(-hl, -hw, -hl, hw); wall(hl, -hw, hl, -0.025); wall(hl, 0.025, hl, hw);
    paved(...P(0.02, 0), sp.ux, sp.uz, hl - 0.02, 0.01);
    const m = P(-hl + 0.045, 0);
    add('drum', ...m, faceTo(sp.ux, sp.uz), [0.06, 0.075, 0.06], st, L.copper, { pri: 1.8, rad: 0.035, x4: [9, r(), 0, 0] });
    for (let a = -hl + 0.09; a < hl - 0.01; a += 0.03) for (const bb of [-0.02, 0.02]) { const p = P(a, bb); fix('tree', ...p, 0, [0.012, 0.065, 0.012], [0.24, 0.18, 0.13], L.cypress, { far: 2.0 }); }
    for (let a = -hl + 0.09; a < hl - 0.02; a += 0.024) for (const bb of [-hw + 0.02, -0.045, 0.045, hw - 0.02]) {
      const p = P(a + (r() - 0.5) * 0.006, bb); fix('block', ...p, faceTo(sp.ux, sp.uz), [0.012, 0.007 + r() * 0.005, 0.007], L.stone[2] || st, st, { far: 1.4, x4: [9, r(), 0, 0] });
    }
  }

  function boulevards() {
    // ---- four avenues from the keep's ward out along the borough's axes, through the walls and on into the neighbours
    const w = royal.ward; if (!w) return;
    const Q = w.Q;
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [dx, dz] = Q.F.dir(du, dv), along = Math.abs(dx * w.fx + dz * w.fz) > 0.7;
      if (along && dx * w.fx + dz * w.fz > 0) continue;                    // the front has its forecourt and the street from the hub
      const p = [], ext = (du ? Q.zn.a : Q.zn.b) + api.GROW * 0.85;
      for (let d = w.HW + 0.05; d <= ext; d += 0.03) { const x = Q.zn.x + dx * d, z = Q.zn.z + dz * d; if (wet(x, z)) break; p.push([x + (w.x - Q.zn.x), z + (w.z - Q.zn.z)]); }
      api.street(p, 0.016, 'main', Q);
    }
  }

  // where two segments cross
  function cross(a, b, c, d) {
    const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + rx * t, a[1] + rz * t, rx, rz] : null;
  }

  function streets() {
    // ---- the town walls on their ring: a gatehouse between two towers wherever an avenue passes, towers along the way, patched
    // stretches, a breach or two
    for (const { Q, pts } of royal.rings) {
      const n = pts.length, gates = [];
      for (const st of api.streetsList()) if (st.kind === 'main') for (let i = 1; i < st.p.length; i++) for (let k = 0; k < n; k++) {
        const h = cross(st.p[i - 1], st.p[i], pts[k], pts[(k + 1) % n]);
        if (h && gates.every((g) => Math.hypot(g.x - h[0], g.z - h[1]) > 0.16)) gates.push({ x: h[0], z: h[1], dx: h[2], dz: h[3], k });
      }
      const nearGate = (x, z, d) => gates.some((g) => Math.hypot(g.x - x, g.z - z) < d);
      const out = (x, z) => { let ox = x - Q.zn.x, oz = z - Q.zn.z; const l = Math.hypot(ox, oz) || 1; return [ox / l, oz / l]; };
      const ground = (p) => hAt(p[0], p[1]);
      const wh = 0.095, th = 0.026;
      // two breaches, well away from the gates and each other
      const breach = new Set();
      for (let t = 0; t < 40 && breach.size < 2; t++) {
        const k = Math.floor(r() * n), p = pts[k];
        if (nearGate(p[0], p[1], 0.45) || [...breach].some((j) => Math.abs(j - k) < n / 4)) continue;
        breach.add(k);
      }
      let patch = 0, pcol = null;
      for (let k = 0; k < n; k++) {
        const a = pts[k], b = pts[(k + 1) % n], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (wet(mx, mz) || nearGate(mx, mz, 0.065)) continue;
        let [ox, oz] = [b[1] - a[1], -(b[0] - a[0])]; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
        if (ox * (mx - Q.zn.x) + oz * (mz - Q.zn.z) < 0) { ox = -ox; oz = -oz; }
        const lo = Math.min(ground(a), ground(b));
        if (breach.has(k)) {                                        // fallen in: a heap of rubble, a stockade across the gap
          for (let i = 0; i < 6; i++) { const t = r(), x = a[0] + (b[0] - a[0]) * t + ox * (r() - 0.5) * 0.04, z = a[1] + (b[1] - a[1]) * t + oz * (r() - 0.5) * 0.04, s = 0.012 + r() * 0.014; fix('block', x, z, r() * TAU, [s, s * (0.4 + r() * 0.5), s * 0.8], stone(), stone(), { far: 2.0, x4: [S, r(), 0, 0] }); }
          fix('barricade', mx - ox * 0.02, mz - oz * 0.02, alongTo(b[0] - a[0], b[1] - a[1]), [len, 0.03, 0.01], L.wood, L.wood, { far: 2.0, x4: [0, 0, 0, 0] });
          continue;
        }
        if (patch <= 0 && r() < 0.16) { patch = 1 + Math.floor(r() * 3); pcol = L.newStone || stone(); }
        const col = patch-- > 0 ? pcol : L.wallStone || L.stone[0];
        add('curtain', mx, mz, faceTo(ox, oz), [len + 0.006, wh, th], col, col, { lock: true, rad: len / 2, yoff: lo - 0.004 - hAt(mx, mz), x4: [S, r(), 0, 0] });
        if (k % 3 === 0 && !nearGate(a[0], a[1], 0.09)) add('rtower', a[0], a[1], r() * TAU, [0.055, 0.145, 0.055], L.wallStone || L.stone[0], slate, { lock: true, rad: 0.025, yoff: ground(a) - 0.004 - hAt(a[0], a[1]), x4: [S + 0.5, r(), 0, 0] });
      }
      for (const g of gates) {
        const l = Math.hypot(g.dx, g.dz) || 1, ux = g.dx / l, uz = g.dz / l, [ox, oz] = out(g.x, g.z), sg = ux * ox + uz * oz > 0 ? 1 : -1, c = L.wallStone || L.stone[0];
        add('gatehouse', g.x, g.z, faceTo(ux, uz), [0.08, 0.125, 0.06], c, slate, { lock: true, rad: 0.04, yoff: -0.004, x4: [S, r(), 0, 0] });
        for (const sd of [-1, 1]) { const x = g.x - uz * sd * 0.055, z = g.z + ux * sd * 0.055; add('rtower', x, z, r() * TAU, [0.06, 0.16, 0.06], c, slate, { lock: true, rad: 0.028, yoff: -0.004, x4: [S + 0.5, r(), 0, 0] }); }
        banner(g.x + ux * sg * 0.032, g.z + uz * sg * 0.032, faceTo(ux * sg, uz * sg), hAt(g.x, g.z) + 0.105, 0.016, 0.04, L.flag, 2.2);
        if (r() < 0.5) {                                            // barricaded: stakes across most of the way out
          const bx = g.x + ux * sg * 0.075, bz = g.z + uz * sg * 0.075;
          fix('barricade', bx - uz * 0.012, bz + ux * 0.012, alongTo(-uz, ux), [0.05, 0.022, 0.012], L.wood, L.wood, { far: 1.8, x4: [0, 0, 0, 0] });
        }
      }
    }
  }

  // shore points of a borough: walking out from its edge, the last dry step before the water (and which way is out)
  function shore(Q, n) {
    const res = [];
    for (const p of api.outline(Q.zn, -api.GROW, n)) {
      const nx = p[0] - Q.zn.x, nz = p[1] - Q.zn.z, nl = Math.hypot(nx, nz) || 1, ux = nx / nl, uz = nz / nl;
      for (let d = -0.35; d < 0.3; d += 0.012) {
        const x = p[0] + ux * d, z = p[1] + uz * d;
        if (wet(x, z)) { if (d > -0.33) res.push({ x: x - ux * 0.012, z: z - uz * 0.012, ux, uz }); break; }
      }
    }
    return res;
  }

  function after() {
    // ---- the odd circles in the lanes' yards
    for (const [x, z] of royal.circles) {
      const d = 0.05 + r() * 0.014;
      fix('oval', x, z, r() * TAU, [d, 1, d], L.scorch || [0.17, 0.14, 0.13], L.glow || [0.66, 0.42, 1.0], { yoff: 0.003, far: 2.2, x4: [18, r(), 0, 0] });
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * TAU + r() * 0.3, px = x + Math.cos(a) * d * 0.64, pz = z + Math.sin(a) * d * 0.64;
        fix('block', px, pz, a, [0.0045, 0.012 + r() * 0.006, 0.0035], L.darkStone || [0.30, 0.29, 0.28], L.darkStone || [0.30, 0.29, 0.28], { far: 1.5, x4: [0, 0, 0, 0] });
      }
    }
    // ---- smoke still rising from a few burnt-out houses
    const shells = api.housesList().filter((o) => o.m === 'shell' && o.zone && o.zone.g === 'warren');
    for (let k = 0; k < Math.min(4, shells.length); k++) { const o = shells[Math.floor(r() * shells.length)]; api.smoke.push([o.x, o.base + o.H * 0.4, o.z, r()]); }
    // ---- the fishers' beaches: boats drawn up on the sand, nets drying behind them
    for (const s of royal.sand) for (const p of s) {
      if (r() > 0.7) continue;
      const bx = p.x - p.ux * 0.01, bz = p.z - p.uz * 0.01;
      fix('skiff', bx, bz, alongTo(p.ux, p.uz) + (r() - 0.5) * 0.6, [0.042, 0.011, 0.017], L.wood, L.wood, { far: 1.6, x4: [0, 0, 0, 0] });
      const nx = p.x - p.ux * 0.045, nz = p.z - p.uz * 0.045;
      if (r() < 0.35 && !wet(nx, nz)) fix('nets', nx, nz, alongTo(-p.uz, p.ux), [0.045, 0.02, 0.004], L.net, L.wood, { far: 1.4, x4: [0, 0, 0, 0] });
    }
    // ---- shrines along the water's edge, a few hundred paces apart
    for (const Q of Z) if (Q.f.includes('shrines')) {
      const done = [];
      for (const s of shore(Q, 40)) for (const d of [0.045, 0.085]) {      // on the bank, or behind a beach's sand
        const x = s.x - s.ux * d, z = s.z - s.uz * d;
        if (done.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.3) || wet(x, z) || occAt(x, z) > 1 || !owns(Q, x, z)) continue;
        fix('pavilion', x, z, r() * TAU, [0.024, 0.03, 0.024], L.white || L.stone[0], L.copper, { far: 1.9, x4: [9, r(), 0, 0] });
        take(x, z, 1, 0, 0.016, 0.016, 3); done.push([x, z]); break;
      }
    }
  }

  return { landmarks, boulevards, streets, after };
}
