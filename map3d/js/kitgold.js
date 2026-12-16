// The golden look's own pieces (kit.js LOOKS.golden), used by the stone layout (kitstone.js) for a republic of engineers who
// build in gold and white marble and run their city on the sun, the wind and the water. A borough's features (`f`) ask for them:
//   assembly     the seat of the republic down the borough's length: a forum on a marble platform, a gold-domed rotunda for the
//                assembly at the end nearer the sea, a domed court at the other, colonnades down both sides, a column with a gilt
//                figure in the middle. It stands for the city from far off
//   turbines     wind turbines along the borough's sea shore: white columns, gold rotors turned to the sea wind
//   solar        a solar tower with a glowing receiver, and a field of mirrors in rings on its far side from the sun, each one
//                turned to throw the sun up at the receiver
//   furnace      a solar furnace: a great concave mirror facing the sun, mirrors before it throwing the sun into it, the furnace at
//                its focus
//   wheels       water wheels along the borough's quays
//   observatory  a stepped marble acropolis on the borough's highest ground, a domed observatory on top, little temples below
//   spring       a fountain court: a great basin with a gilt column, colonnades round three sides
//   guild        a guild hall: a gold palace round a court, a gold dome over it, a marble portico, a square in front
//   arena        a gold stadium
//   jungle       giant canopy trees, walkways strung between their crowns (graphics level: skybridges)
//   colossus     a gilt colossus on a marble plinth
// Turbine blades and water wheels turn with the graphics level's sway (towns.js turns style 23 like a windmill's sails).
// The painting (x4[0], drawn by the building shader: goldFS below, called from kitstone.js STONE_FS): 20 gold walls (a marble
// colonnade along the ground floor, windows in marble frames under pediments, a frieze under the cornice), gold tile roofs, flat
// roofs planted as gardens or laid with sun panels; 21 white marble with gold; 22 a mirror; 23 a machine; 24 a solar tower or
// furnace; 25 a gold stadium; + 0.5 a ribbed gold dome. Gold has a sheen: the sun and the sky in it. Nothing here knows any place
// by name.
import { Build } from './trees.js';
import { sides } from './kit.js';
import { WINDMILL_HUB } from './kitfort.js';

const TAU = Math.PI * 2;
export const TURBINE_W = 0.5;                                      // a turbine is drawn this wide for 1 tall (its blades turn in true proportions)
const sheet = (b, A, B, C, D, part) => { b.quad(A, B, C, D, part); b.quad(A, D, C, B, part); };
const column = (b, x, z, w, y0, y1, part = 3) => sides(b, x - w / 2, y0, z - w / 2, x + w / 2, y1, z + w / 2, part);

// ---- models: parts 0 wall, 1 roof (gold), 2 dark, 3 trim (white marble). Front +z ----------------------------------------------
export function goldModels() {
  const M = {};
  let b = new Build();                                             // a wind turbine: a marble column, a gold housing, three blades turning about the hub
  {
    const X = (v) => v / TURBINE_W, hub = WINDMILL_HUB;
    b.box(X(-0.05), 0, X(-0.05), X(0.05), 0.035, X(0.05), 0);
    b.tube(X(0.032), 0.035, X(0.02), hub - 0.03, 8, 0);
    b.tube(X(0.028), hub - 0.03, X(0.028), hub - 0.015, 8, 1);
    b.box(X(-0.018), hub - 0.016, X(-0.05), X(0.018), hub + 0.02, X(0.045), 1);
    b.box(X(-0.012), hub - 0.012, X(0.045), X(0.012), hub + 0.012, X(0.062), 1);
    for (let k = 0; k < 3; k++) {
      const a = Math.PI / 2 + k * TAU / 3, ux = Math.cos(a), uy = Math.sin(a), sx = -uy, sy = ux, z = X(0.066);
      const P = (t, s) => [X(ux * t + sx * s), hub + uy * t + sy * s, z];
      sheet(b, P(0.01, -0.012), P(0.25, -0.004), P(0.25, 0.004), P(0.01, 0.014), 3);
    }
  }
  M.turbine = b;
  b = new Build();                                                 // a water wheel: rims, spokes and paddles about an axle along z, on two marble piers
  {
    const hub = WINDMILL_HUB, R = 0.24, N = 14, zw = 0.07, at = (a, rr, z) => [Math.cos(a) * rr, hub + Math.sin(a) * rr, z];
    for (const z of [-zw, zw]) for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU; sheet(b, at(a0, R * 0.86, z), at(a1, R * 0.86, z), at(a1, R, z), at(a0, R, z), 3); }
    for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * TAU; sheet(b, at(a, R * 0.78, -zw), at(a, R * 1.08, -zw), at(a, R * 1.08, zw), at(a, R * 0.78, zw), 3); }
    for (let i = 0; i < 6; i++) for (const z of [-zw, zw]) {
      const a = i / 6 * TAU, c = Math.cos(a), s = Math.sin(a), px = -s * 0.008, py = c * 0.008;
      sheet(b, [c * 0.02 - px, hub + s * 0.02 - py, z], [c * R * 0.87 - px, hub + s * R * 0.87 - py, z], [c * R * 0.87 + px, hub + s * R * 0.87 + py, z], [c * 0.02 + px, hub + s * 0.02 + py, z], 3);
    }
    b.box(-0.02, hub - 0.02, -zw - 0.06, 0.02, hub + 0.02, zw + 0.06, 2);
    for (const z of [-zw - 0.06, zw + 0.06]) b.box(-0.05, 0.25, z - 0.025, 0.05, hub + 0.03, z + 0.025, 0);
  }
  M.wheel = b;
  // a mirror on a 45 degree tilt through its middle: its scale in y and z sets the true tilt (y: cos, z: sin of the facing's
  // height above the level), its yaw the way it looks. Front mirror, back dark
  b = new Build();
  b.quad([-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5], 0);
  b.quad([-0.5, -0.5, 0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, -0.5, 0.5], 2);
  M.helio = b;
  b = new Build();                                                 // a solar tower: a marble base, a tapering shaft, the receiver (trim: it glows), a gold crown
  b.box(-0.5, 0, -0.5, 0.5, 0.05, 0.5, 0);
  b.tube(0.34, 0.05, 0.22, 0.8, 8, 0);
  b.tube(0.3, 0.8, 0.3, 0.82, 8, 1);
  b.tube(0.27, 0.82, 0.27, 0.93, 12, 3);
  b.tube(0.31, 0.93, 0.31, 0.945, 12, 1); b.tube(0.31, 0.945, 0.0, 1.0, 12, 1);
  M.soltower = b;
  b = new Build();                                                 // a stoa: a colonnade on a step before a back range, a roof leaning up to the back
  sides(b, -0.5, 0, -0.5, 0.5, 0.82, -0.2, 0);
  b.box(-0.5, 0, -0.5, 0.5, 0.06, 0.5, 3);
  for (let i = 0; i <= 12; i++) column(b, -0.48 + i * 0.08, 0.4, 0.05, 0.06, 0.74);
  sides(b, -0.5, 0.74, 0.34, 0.5, 0.82, 0.46, 3);
  b.quad([-0.52, 0.82, 0.5], [0.52, 0.82, 0.5], [0.52, 1.0, -0.52], [-0.52, 1.0, -0.52], 1);
  b.tri([0.5, 0.82, 0.46], [0.5, 0.82, -0.5], [0.5, 1.0, -0.5], 0); b.tri([-0.5, 0.82, -0.5], [-0.5, 0.82, 0.46], [-0.5, 1.0, -0.5], 0);
  M.stoa = b;
  b = new Build();                                                 // an observatory: a drum, a ribbed dome, its shutter open to the sky, a telescope out of it
  b.tube(0.5, 0, 0.5, 0.54, 16, 0); b.tube(0.53, 0.54, 0.53, 0.58, 16, 3); b.disc(0.53, 0.58, 16, 3);
  {
    const R = 0.48, y0 = 0.58, h = 0.42, K = 5;
    for (let k = 0; k < K; k++) {
      const p0 = k / K * Math.PI / 2, p1 = (k + 1) / K * Math.PI / 2;
      b.tube(Math.max(0.03, R * Math.cos(p0)), y0 + h * Math.sin(p0), k === K - 1 ? 0.03 : R * Math.cos(p1), y0 + h * Math.sin(p1), 16, 1);
      const r0 = (R + 0.01) * Math.cos(p0), r1 = (R + 0.01) * Math.cos(p1), w = 0.07;
      b.quad([-w, y0 + h * Math.sin(p0), r0], [w, y0 + h * Math.sin(p0), r0], [w, y0 + h * Math.sin(p1), r1], [-w, y0 + h * Math.sin(p1), r1], 2);
    }
  }
  b.tube(0.045, 0.62, 0.045, 1.04, 6, 1, 0, 0.08, 0, 0.46);
  M.observatory = b;
  b = new Build();                                                 // a giant of the jungle: a tall bare trunk, a flat spreading crown
  b.tube(0.05, 0, 0.035, 0.74, 6, 2);
  b.tube(0.1, 0.66, 0.5, 0.78, 9, 1); b.tube(0.5, 0.78, 0.44, 0.88, 9, 1); b.tube(0.44, 0.88, 0.0, 0.96, 9, 1);
  b.tube(0.06, 0.74, 0.3, 0.84, 7, 1, 0.22, 0.12, 0.22, 0.12); b.tube(0.3, 0.84, 0.0, 0.99, 7, 1, 0.22, 0.12, 0.2, 0.1);
  M.kapok = b;
  b = new Build();                                                 // a solar furnace's great mirror: a concave dish of facets facing +z, braced behind
  {
    const N = 8, P = (i, j) => { const x = i / N - 0.5, y = j / N, rr = x * x + (y - 0.5) * (y - 0.5); return [x, y, rr * 0.5 - 0.1]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { b.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), 0); b.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), 2); }
    b.box(-0.04, 0, -0.2, 0.04, 0.56, -0.1, 2);
    for (const x of [-0.42, 0.42]) b.box(x - 0.025, 0, -0.04, x + 0.025, 0.12, 0.06, 2);
  }
  M.dish = b;
  return M;
}
// wall top of each model (model units): the shader paints floors up to it
export const GWT = { stoa: 0.82, observatory: 0.54 };

/* The features. api: what the stone layout shares with them (kitstone.js layoutStone). Four steps, called in order: landmarks
   (before the streets: the forum, turbines, the solar tower and its mirrors, the furnace, the acropolis, the fountain court, guild
   halls, the stadium, the colossus, the jungle in the parks), boulevards and streets (nothing yet), after (houses stand: water
   wheels on the quays, giant trees on the free ground). Only boroughs that ask for a feature draw anything from the random
   stream, so every other city lays out as before. */
export function goldFeatures(api) {
  const { L, r, hAt, wet, Z, add, fix, part, keep, take, isFree, occAt, owns, ownAt, findSpot, siteNear, banner, pole, paved, clear, ground, dryBox, WT } = api;
  const faceTo = (dx, dz) => Math.atan2(dx, dz), alongTo = (dx, dz) => Math.atan2(-dz, dx);
  const pickc = (arr) => arr[Math.floor(r() * arr.length) % arr.length];
  const has = (f) => Z.some((Q) => Q.f.includes(f));
  const takeDisc = (x, z, R, v) => { take(x, z, 1, 0, R, R, v); take(x, z, Math.SQRT1_2, Math.SQRT1_2, R, R, v); };
  const cumOf = (p) => { const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return c; };
  const marble = L.white, gold = L.gold, leaf = L.leaf;
  // the sun (terrain.js sets it; the mirrors are turned by it, so a new sun would want them turned again)
  const S0 = api.sun || [-0.72, 0.62, 0.30], SL = Math.hypot(...S0), SUN = S0.map((v) => v / SL), SH = Math.hypot(SUN[0], SUN[2]), SX = SUN[0] / SH, SZ = SUN[2] / SH;
  // a mirror at (x, z) throwing the sun at the point T (x, y, z): normal halfway between the sun and T, a post under it
  function mirror(x, z, T, w, len, far, extra = {}) {
    const g = hAt(x, z), sy0 = len * 0.5, c0 = 0.007 + sy0;
    let tx = T[0] - x, ty = T[1] - (g + c0), tz = T[2] - z; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    let nx = SUN[0] + tx, ny = SUN[1] + ty, nz = SUN[2] + tz; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const nh = Math.hypot(nx, nz) || 1e-6, el = Math.atan2(ny, nh), sy = len * Math.cos(el), sz = len * Math.sin(el), c = 0.007 + sy / 2;
    fix('helio', x, z, faceTo(nx / nh, nz / nh), [w, sy, sz], [0.62, 0.66, 0.70], gold, { yoff: c, far, x4: [22, r(), 0, 0], ...extra });
    fix('block', x, z, 0, [0.0022, c, 0.0022], [0.30, 0.27, 0.22], [0.30, 0.27, 0.22], { far: Math.min(far, 1.8), x4: [0, 0, 0, 0] });
  }

  // ---- the seat of the republic: the forum, the assembly's rotunda, the court, the colonnades
  function assembly(Q) {
    const [ux, uz] = Q.F.dir(1, 0), vx = -uz, vz = ux;
    let at = null, k = 1;
    for (; k > 0.5; k -= 0.075) {                                  // the whole ensemble on the driest stretch down the middle, shrunk to fit
      let best = null;
      for (let u = -Q.zn.a * 0.6; u <= Q.zn.a * 0.6 + 1e-6; u += 0.02) for (const v of [0, -0.03, 0.03]) {
        const [x, z] = Q.F.out(u, v);
        if (!dryBox(x, z, ux, uz, 0.45 * k, 0.12 * k)) continue;
        const sc = -Math.abs(u) - Math.abs(v) * 2; if (!best || sc > best.sc) best = { x, z, sc };
      }
      if (best) { at = [best.x, best.z]; break; }
    }
    if (!at) return;
    // the assembly at the end nearer the open sea, the court at the other
    const seaAt = (sg) => { let n = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = at[0] + ux * sg * 0.7 + Math.cos(a) * 0.4, z = at[1] + uz * sg * 0.7 + Math.sin(a) * 0.4; if (hAt(x, z) < -0.05) n++; } return n; };
    const sg = seaAt(1) >= seaAt(-1) ? 1 : -1, fx = ux * sg, fz = uz * sg, gx = vx * sg, gz = vz * sg;
    const [x0, z0] = at, P = (a, bb) => [x0 + fx * a * k + gx * bb * k, z0 + fz * a * k + gz * bb * k];
    keep.at = [x0, z0]; keep.rad = 0.46 * k;
    const [lo, hi] = ground(x0, z0, fx, fz, 0.43 * k, 0.12 * k), top = hi + 0.012, yOn = (p) => top - hAt(p[0], p[1]);
    take(x0, z0, fx, fz, 0.47 * k, 0.13 * k, 3);
    // the assembly (a rotunda of columns round a drum, a gold dome) and the forum's platform first: the first three parts are what
    // stays of the city from across the world
    const rh = 0.4 * k, rot = P(0.27, 0), podH = 0.012;
    part('rotunda', ...rot, 0, [0.21 * k, rh, 0.21 * k], marble, L.dome, [21.5, r(), 0.15, WT.rotunda * rh], yOn(rot) + podH);
    part('block', x0, z0, alongTo(fx, fz), [0.86 * k, top - lo + 0.004, 0.24 * k], marble, marble, [9, r(), 0, 0], lo - 0.004 - hAt(x0, z0));
    part('block', ...rot, alongTo(fx, fz), [0.25 * k, podH, 0.25 * k], marble, marble, [9, r(), 0, 0], yOn(rot));
    for (const e of [-1, 1]) { const p = P(e * 0.445, 0); part('steps', ...p, faceTo(fx * e, fz * e), [0.12 * k, top - hAt(...p), 0.03 * k], marble, marble, [9, r(), 0, 0]); }
    const por = P(0.145, 0); part('portico', ...por, faceTo(-fx, -fz), [0.12 * k, 0.11 * k, 0.05 * k], marble, gold, [21, r(), 0, 0], yOn(por));
    // the court: a domed hall facing the forum down its length, a portico before it
    const ch = 0.28 * k, ct = P(-0.27, 0);
    part('church', ...ct, faceTo(fx, fz), [0.21 * k, ch, 0.21 * k], marble, L.dome, [21.5, r(), 0.2, Math.min(0.068, WT.church * ch)], yOn(ct));
    const cp = P(-0.145, 0); part('portico', ...cp, faceTo(fx, fz), [0.1 * k, 0.09 * k, 0.04 * k], marble, gold, [21, r(), 0, 0], yOn(cp));
    // colonnades down both sides of the forum, facing in; a column with a gilt figure in the middle; statues; banners
    for (const sd of [-1, 1]) { const p = P(0, sd * 0.098); part('stoa', ...p, faceTo(-gx * sd, -gz * sd), [0.24 * k, 0.055 * k, 0.04 * k], marble, gold, [21, r(), 0.2, GWT.stoa * 0.055 * k], yOn(p)); }
    const cm = P(0, 0); part('column', ...cm, 0, [0.024 * k, 0.12 * k, 0.024 * k], marble, gold, [21, r(), 0, 0], yOn(cm));
    for (const a of [-0.09, 0.09]) for (const sd of [-1, 1]) { const p = P(a, sd * 0.05); fix('statue', ...p, faceTo(-gx * sd, -gz * sd), [0.012, 0.03, 0.012], marble, gold, { yoff: yOn(p), far: 1.6, x4: [21, r(), 0, 0] }); }
    for (const a of [-0.12, 0.12]) for (const sd of [-1, 1]) pole(...P(a, sd * 0.065), 0.1 + top - hAt(...P(a, sd * 0.065)), L.flag);
    // the borough's heart beside the forum, on the side with more land
    const side = wet(...P(0, 0.2)) && !wet(...P(0, -0.2)) ? -1 : 1;
    Q.hub = P(0, side * 0.19); Q.front = [fx, fz];
    clear.push([x0, z0, 0.47 * k]);
  }

  // ---- wind turbines along the shore, all turned to the wind off the sea
  function turbines(Q) {
    const spots = [];
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * TAU, dx = Math.cos(a), dz = Math.sin(a);
      let d = 0, last = null; const far = Q.reach + api.GROW + 0.5;
      for (; d < far; d += 0.01) { const x = Q.zn.x + dx * d, z = Q.zn.z + dz * d; if (wet(x, z)) break; last = [x, z]; }
      if (!last || d >= far) continue;
      // open sea a little way out (a river is shallow there), and on all sides of the shore
      if (hAt(Q.zn.x + dx * (d + 0.25), Q.zn.z + dz * (d + 0.25)) > -0.04) continue;
      let sea = 0; for (let k = 0; k < 12; k++) { const b2 = k / 12 * TAU; if (hAt(last[0] + Math.cos(b2) * 0.4, last[1] + Math.sin(b2) * 0.4) < -0.05) sea++; }
      if (sea < 3) continue;
      spots.push({ x: last[0] - dx * 0.05, z: last[1] - dz * 0.05, dx, dz, a });
    }
    if (!spots.length) return;
    let wx = 0, wz = 0; for (const s of spots) { wx += s.dx; wz += s.dz; }
    const wl = Math.hypot(wx, wz) || 1; wx /= wl; wz /= wl;           // the wind comes in off the sea
    const chosen = [];
    const wa = Math.atan2(wz, wx), off = (a) => { const d = (((a - wa) % TAU) + TAU) % TAU; return Math.min(d, TAU - d); };
    for (const s of spots.sort((p, q) => off(p.a) - off(q.a))) {
      if (chosen.length >= 10) break;
      if (chosen.some((c) => Math.hypot(c[0] - s.x, c[1] - s.z) < 0.17)) continue;
      const own = ownAt(s.x, s.z); if (own >= 0 && own !== Q.i) continue;
      if (wet(s.x, s.z) || !dryBox(s.x, s.z, 1, 0, 0.025, 0.025) || !isFree(s.x, s.z, 1, 0, 0.03, 0.03)) continue;
      chosen.push([s.x, s.z]);
    }
    // a second row behind the first, staggered
    for (const [x0, z0] of chosen.slice(0, 8)) {
      const x = x0 - wx * 0.15 - wz * 0.085, z = z0 - wz * 0.15 + wx * 0.085;
      if (!owns(Q, x, z) || wet(x, z) || !dryBox(x, z, 1, 0, 0.025, 0.025) || !isFree(x, z, 1, 0, 0.03, 0.03) || chosen.some((c) => Math.hypot(c[0] - x, c[1] - z) < 0.15)) continue;
      chosen.push([x, z]);
    }
    for (const [x, z] of chosen) {
      const h = 0.3 + r() * 0.05;
      add('turbine', x, z, faceTo(wx, wz) + (r() - 0.5) * 0.06, [h * TURBINE_W, h, h * TURBINE_W], marble, [0.97, 0.95, 0.90], { lock: true, pri: 2, rad: 0.04, yoff: -0.004, x4: [23, r(), 1.5 + r() * 0.4, 0] });
      takeDisc(x, z, 0.03, 3); clear.push([x, z, 0.06]);
    }
  }

  // ---- the solar tower and its field of mirrors, away from the sun
  function solar(Q) {
    const ext = Math.abs(SX * Math.cos(Q.zn.ang) + SZ * Math.sin(Q.zn.ang)) * Q.zn.a + Math.abs(-SX * Math.sin(Q.zn.ang) + SZ * Math.cos(Q.zn.ang)) * Q.zn.b;
    const sp = findSpot(Q, 0.035, 0.035, (x, z) => -Math.abs((x - Q.zn.x) * SX + (z - Q.zn.z) * SZ - ext * 0.45), 0.04);
    if (!sp) return;
    const tx = sp.x, tz = sp.z, th = 0.46, T = [tx, hAt(tx, tz) + th * 0.875, tz];
    add('soltower', tx, tz, r() * TAU, [0.05, th, 0.05], marble, gold, { lock: true, pri: 2.4, rad: 0.04, x4: [24, r(), 0, 0] });
    takeDisc(tx, tz, 0.04, 3); clear.push([tx, tz, 0.06]);
    // rings of mirrors, staggered, out to the borough's edge
    let n = 0;
    for (let i = 0, rho = 0.08; rho < 0.62 && n < 260; i++, rho += 0.034) {
      const dth = 0.034 / rho;
      for (let th0 = -1.25 + (i % 2) * dth * 0.5; th0 <= 1.25 && n < 260; th0 += dth) {
        const c = Math.cos(th0), s = Math.sin(th0), dx = -SX * c + SZ * s, dz = -SZ * c - SX * s;
        const x = tx + dx * rho, z = tz + dz * rho;
        if (!owns(Q, x, z) || wet(x, z) || !isFree(x, z, 1, 0, 0.013, 0.013)) continue;
        mirror(x, z, T, 0.026, 0.021, 3.2);
        take(x, z, 1, 0, 0.012, 0.012, 3); n++;
      }
    }
  }

  // ---- the solar furnace: the great mirror facing the sun, the furnace at its focus, mirrors before it
  function furnace(Q) {
    const sp = siteNear(Q.zn.x, Q.zn.z, 1, 0, 0.2, 0.2, 0.5, Q); if (!sp) return;
    const [cx, cz] = sp, dx = cx - SX * 0.1, dz = cz - SZ * 0.1, dw = 0.32, dh = 0.28;
    const [lo] = ground(cx, cz, 1, 0, 0.2, 0.2);
    add('dish', dx, dz, faceTo(SX, SZ), [dw, dh, dw], [0.62, 0.66, 0.70], gold, { pri: 2, rad: 0.1, yoff: lo - hAt(dx, dz), x4: [22, r(), 1, 0] });
    const T = [dx + SX * 0.016, lo + dh * 0.5, dz + SZ * 0.016], fx = dx + SX * 0.13, fz = dz + SZ * 0.13;
    add('soltower', fx, fz, 0, [0.03, dh * 0.56, 0.03], marble, gold, { pri: 1.8, rad: 0.02, yoff: lo - hAt(fx, fz), x4: [24, r(), 0, 0] });
    // rows of mirrors on the ground before it, each throwing the sun into the dish
    for (let row = 0; row < 3; row++) for (let j = -3; j <= 3; j++) {
      const d = 0.24 + row * 0.045, x = dx + SX * d - SZ * j * 0.036, z = dz + SZ * d + SX * j * 0.036;
      if (wet(x, z) || !isFree(x, z, 1, 0, 0.014, 0.014)) continue;
      mirror(x, z, T, 0.03, 0.026, 2.6); take(x, z, 1, 0, 0.015, 0.015, 3);
    }
    take(cx, cz, 1, 0, 0.21, 0.21, 3); clear.push([cx, cz, 0.24]);
  }

  // ---- the acropolis: three marble terraces on the borough's highest ground, the observatory on top, little temples, a stair
  function observatory(Q) {
    const sp = findSpot(Q, 0.18, 0.14, (x, z) => hAt(x, z) * 4 - Math.hypot(x - Q.zn.x, z - Q.zn.z) * 0.4, 0.02);
    if (!sp) return;
    const { x, z, ux, uz } = sp, vx = -uz, vz = ux, cx = api.cx0 - x, cz = api.cz0 - z;
    // the stair faces the rest of the city
    const fronts = [[ux, uz, 0.18], [-ux, -uz, 0.18], [vx, vz, 0.14], [-vx, -vz, 0.14]];
    const [fx, fz, hf] = fronts.reduce((b, f) => (f[0] * cx + f[1] * cz > b[0] * cx + b[1] * cz ? f : b));
    const [lo, hi] = ground(x, z, ux, uz, 0.18, 0.14), H = 0.028, base = hi + 0.004;
    take(x, z, ux, uz, 0.19, 0.15, 3);
    const lv = [[0.36, 0.28], [0.26, 0.2], [0.16, 0.13]];
    lv.forEach(([a, bb], i) => add('block', x, z, alongTo(ux, uz), [a, base - lo + H * (i + 1) + 0.004, bb], marble, marble, { lock: true, rad: a / 2, yoff: lo - hAt(x, z) - 0.004, x4: [9, r(), 0, 0] }));
    const topY = base + H * 3;
    add('observatory', x, z, faceTo(-SX, -SZ), [0.1, 0.13, 0.1], marble, L.dome, { lock: true, rad: 0.05, yoff: topY - hAt(x, z), x4: [21.5, r(), 0.25, GWT.observatory * 0.13] });
    // little temples on the middle terrace's front corners, facing out
    const sx2 = -fz, sz2 = fx, mid = hf === 0.18 ? 0.13 : 0.1, wide = hf === 0.18 ? 0.1 : 0.13;
    for (const sd of [-1, 1]) {
      const px = x + fx * mid * 0.62 + sx2 * sd * wide * 0.78, pz = z + fz * mid * 0.62 + sz2 * sd * wide * 0.78;
      add('portico', px, pz, faceTo(fx, fz), [0.05, 0.055, 0.034], marble, gold, { pri: 1.3, yoff: base + H * 2 - hAt(px, pz), x4: [21, r(), 0, 0] });
    }
    // the stair up the front, from the foot of the lowest terrace to the top
    const d0 = hf, d2 = hf === 0.18 ? 0.08 : 0.065, sxp = x + fx * (d0 + d2) / 2, szp = z + fz * (d0 + d2) / 2;
    add('steps', sxp, szp, faceTo(fx, fz), [0.05, topY - hAt(sxp, szp), d0 - d2 + 0.03], marble, marble, { pri: 1.4, x4: [9, r(), 0, 0] });
    paved(x + fx * (hf + 0.04), z + fz * (hf + 0.04), fx, fz, 0.03, 0.05);
    Q.hub = [x + fx * (hf + 0.08), z + fz * (hf + 0.08)];
    clear.push([x, z, 0.2]);
  }

  // ---- the fountain court: a great basin, a gilt column in it, colonnades round three sides
  function spring(Q) {
    const sp = findSpot(Q, 0.11, 0.09, (x, z) => -Math.hypot(x - Q.zn.x, z - Q.zn.z), 0.08);
    if (!sp) return;
    const { x, z, ux, uz } = sp, vx = -uz, vz = ux;
    take(x, z, ux, uz, 0.12, 0.1, 3);
    add('pool', x, z, 0, [0.12, 0.012, 0.12], L.water, marble, { pri: 1.2, rad: 0.06, x4: [0, 0, 0, 0] });
    add('column', x, z, r() * TAU, [0.016, 0.085, 0.016], marble, gold, { pri: 1.6, x4: [21, r(), 0, 0] });
    add('stoa', x - ux * 0.09, z - uz * 0.09, faceTo(ux, uz), [0.19, 0.045, 0.035], marble, gold, { pri: 1.4, rad: 0.05, x4: [21, r(), 0.2, GWT.stoa * 0.045] });
    for (const sd of [-1, 1]) add('stoa', x + vx * sd * 0.078 - ux * 0.005, z + vz * sd * 0.078 - uz * 0.005, faceTo(-vx * sd, -vz * sd), [0.15, 0.04, 0.03], marble, gold, { pri: 1.3, rad: 0.04, x4: [21, r(), 0.2, GWT.stoa * 0.04] });
    for (const sd of [-1, 1]) fix('palm', x + ux * 0.085 + vx * sd * 0.075, z + uz * 0.085 + vz * sd * 0.075, r() * TAU, [0.03, 0.05, 0.03], [0.42, 0.33, 0.22], leaf, { far: 1.9 });
    paved(x + ux * 0.04, z + uz * 0.04, ux, uz, 0.08, 0.075);
    Q.hub = [x + ux * 0.13, z + uz * 0.13]; Q.square = sp;
  }

  // ---- a guild hall: a gold palace round a court under a gold dome, a marble portico, its square in front
  function guild(Q) {
    const hub = Q.hub || [Q.zn.x, Q.zn.z];
    const sp = findSpot(Q, 0.16, 0.1, (x, z) => -Math.abs(Math.hypot(x - hub[0], z - hub[1]) - 0.26), 0.06);
    if (!sp) return;
    const { x, z, ux, uz } = sp, sg = (hub[0] - x) * ux + (hub[1] - z) * uz >= 0 ? 1 : -1, fx = ux * sg, fz = uz * sg;
    take(x, z, ux, uz, 0.165, 0.1, 3);
    const hx = x - fx * 0.05, hz = z - fz * 0.05, H = 0.12, [lo] = ground(hx, hz, fx, fz, 0.08, 0.09);
    add('palazzo', hx, hz, faceTo(fx, fz), [0.17, H, 0.15], pickc(L.stone), pickc(L.tile), { pri: 1.8, rad: 0.08, yoff: lo - hAt(hx, hz), x4: [20, r(), 0.35, 0.86 * H] });
    add('drum', hx, hz, 0, [0.06, 0.2, 0.06], pickc(L.stone), L.dome, { pri: 1.9, rad: 0.03, yoff: lo - hAt(hx, hz), x4: [20.5, r(), 0.3, 0.4 * 0.2] });
    const px = x + fx * 0.045, pz = z + fz * 0.045;
    add('portico', px, pz, faceTo(fx, fz), [0.1, 0.09, 0.04], marble, gold, { pri: 1.5, yoff: lo - hAt(px, pz), x4: [21, r(), 0, 0] });
    for (const sd of [-1, 1]) banner(hx + fx * 0.077 - fz * sd * 0.065, hz + fz * 0.077 + fx * sd * 0.065, faceTo(fx, fz), lo + 0.09, 0.014, 0.036, L.flag);
    paved(x + fx * 0.115, z + fz * 0.115, fx, fz, 0.045, 0.09);
    for (const sd of [-1, 1]) fix('palm', x + fx * 0.14 - fz * sd * 0.08, z + fz * 0.14 + fx * sd * 0.08, r() * TAU, [0.028, 0.045, 0.028], [0.42, 0.33, 0.22], leaf, { far: 1.8 });
  }

  // ---- the gold stadium: gold arcades in three tiers, the stands full, banners round the top
  function arena(Q) {
    const hub = Q.hub || [Q.zn.x, Q.zn.z];
    let k = 1.2, sp = findSpot(Q, 0.24 * k, 0.19 * k, (x, z) => -Math.hypot(x - hub[0], z - hub[1]) * 0.3, 0.0);
    if (!sp) { k = 0.95; sp = findSpot(Q, 0.24 * k, 0.19 * k, (x, z) => -Math.hypot(x - hub[0], z - hub[1]) * 0.3, 0.0); }
    if (!sp) return;
    take(sp.x, sp.z, sp.ux, sp.uz, 0.27 * k, 0.22 * k, 3);
    const yaw = alongTo(sp.ux, sp.uz), [lo] = ground(sp.x, sp.z, sp.ux, sp.uz, 0.23 * k, 0.18 * k), y0 = lo - hAt(sp.x, sp.z) - 0.003, H = 0.13 * k;
    add('colosseum', sp.x, sp.z, yaw, [0.46 * k, H, 0.36 * k], L.stone[0], L.seats, { lock: true, rad: 0.2 * k, yoff: y0, x4: [25, r(), 0.2, 0.78 * H] });
    add('oval', sp.x, sp.z, yaw, [0.46 * 0.56 * k, 1, 0.36 * 0.56 * k], L.field, L.field, { lock: true, rad: 0.1 * k, yoff: y0 + 0.12 * H + 0.001, x4: [11, 0, 0, 0] });
    const top = lo + 0.86 * H, E = (a, f) => [sp.x + sp.ux * Math.cos(a) * 0.235 * k * f - sp.uz * Math.sin(a) * 0.184 * k * f, sp.z + sp.uz * Math.cos(a) * 0.235 * k * f + sp.ux * Math.sin(a) * 0.184 * k * f];
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU, [px, pz] = E(a, 1), fl = L.flag;
      fix('block', px, pz, 0, [0.0025, 0.05, 0.0025], marble, marble, { yoff: top - hAt(px, pz), far: 2.6, lv: 'banners' });
      banner(px, pz, a, top + 0.02, 0.014, 0.026, i % 2 ? fl : [fl[1], fl[0], fl[2]], 2.6);
    }
    // gilt figures at the four gates
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU, [px, pz] = E(a, 1.2); fix('statue', px, pz, faceTo(px - sp.x, pz - sp.z), [0.014, 0.04, 0.014], marble, gold, { far: 1.8, x4: [21, r(), 0, 0] }); }
    const ringP = []; for (let i = 0; i <= 32; i++) { const [px, pz] = E(i / 32 * TAU, 1.15); ringP.push(px, pz); }
    api.cobbles.push({ p: ringP, w0: 0.035, w1: 0.035 });
    Q.arena = sp;
  }

  // ---- giant canopy trees; in a park, walkways strung between their crowns
  function jungle(Q, park) {
    const n = Math.round(Q.zn.a * Q.zn.b * (park ? 130 : 24)), trees = [], canopy = L.canopy || [leaf];
    for (let t = 0; t < n * 4 && trees.length < n; t++) {
      const u = (r() * 2 - 1) * (Q.zn.a + (park ? 0 : api.GROW * 0.5)), v = (r() * 2 - 1) * (Q.zn.b + (park ? 0 : api.GROW * 0.5));
      if (park && !Q.F.inside(u, v, 0.03)) continue;
      const [x, z] = Q.F.out(u, v);
      if (wet(x, z) || occAt(x, z) !== 0 || (!park && !owns(Q, x, z)) || !isFree(x, z, 1, 0, 0.018, 0.018)) continue;
      if (trees.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.055)) continue;
      const h = 0.14 + r() * 0.09;
      add('kapok', x, z, r() * TAU, [h * 0.8, h, h * 0.8], [0.36, 0.30, 0.24], pickc(canopy).map((c) => c * (0.9 + r() * 0.2)), { pri: 0.95, rad: 0.04, x4: [0, 0, 0, 0] });
      take(x, z, 1, 0, 0.016, 0.016, 2); trees.push([x, z, h]);
    }
    if (!park) return;
    const linked = new Set();
    trees.forEach((A, i) => {
      let bj = -1, bd = 0.17;
      trees.forEach((B, j) => { if (j === i || linked.has(Math.min(i, j) + ':' + Math.max(i, j))) return; const d = Math.hypot(A[0] - B[0], A[1] - B[1]); if (d < bd) { bd = d; bj = j; } });
      if (bj < 0) return;
      linked.add(Math.min(i, bj) + ':' + Math.max(i, bj));
      const B = trees[bj], mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, y = (hAt(A[0], A[1]) + A[2] * 0.66 + hAt(B[0], B[1]) + B[2] * 0.66) / 2;
      fix('block', mx, mz, alongTo(B[0] - A[0], B[1] - A[1]), [bd, 0.0025, 0.006], gold, gold, { yoff: y - hAt(mx, mz), far: 1.6, x4: [0, 0, 0, 0], lv: 'skybridges' });
    });
  }

  // ---- a gilt colossus on a marble plinth
  function colossus(Q) {
    const sp = findSpot(Q, 0.035, 0.035, (x, z) => -Math.hypot(x - Q.zn.x, z - Q.zn.z), 0.12); if (!sp) return;
    add('statue', sp.x, sp.z, faceTo(api.cx0 - sp.x, api.cz0 - sp.z), [0.05, 0.17, 0.05], marble, gold, { lock: true, pri: 2, rad: 0.03, x4: [21, r(), 0, 0] });
    takeDisc(sp.x, sp.z, 0.04, 3); paved(sp.x, sp.z, 1, 0, 0.045, 0.045);
  }

  function landmarks() {
    for (const Q of Z) if (Q.f.includes('assembly') && !keep.at) assembly(Q);
    for (const Q of Z) if (Q.f.includes('turbines')) turbines(Q);
    for (const Q of Z) if (Q.f.includes('solar')) solar(Q);
    for (const Q of Z) if (Q.f.includes('furnace')) furnace(Q);
    for (const Q of Z) if (Q.f.includes('observatory')) observatory(Q);
    for (const Q of Z) if (Q.f.includes('spring')) spring(Q);
    for (const Q of Z) if (Q.f.includes('arena')) arena(Q);
    for (const Q of Z) if (Q.f.includes('guild')) guild(Q);
    for (const Q of Z) if (Q.f.includes('colossus')) colossus(Q);
    for (const Q of Z) if (Q.f.includes('jungle') && Q.f.includes('park')) jungle(Q, true);
  }
  function boulevards() {}
  function streets() {}
  function after() {
    // ---- water wheels in the water off the quays, turning with the stream
    for (const Q of Z) if (Q.f.includes('wheels')) {
      const near = api.fixedList().filter((o) => o.m === 'bigship' || o.m === 'barge' || o.m === 'crane'), put = [];
      for (const st of api.streetsList()) if ((st.kind === 'quay' || st.kind === 'prom') && st.Q === Q && st.side) {
        const p = st.p, cum = cumOf(p), len = cum[cum.length - 1];
        for (let s = 0.06 + r() * 0.06; s < len - 0.05 && put.length < 7; s += 0.18 + r() * 0.08) {
          const a = api.along(p, cum, s), wx = a[3] * st.side, wz = -a[2] * st.side;
          let d = 0.04; while (d < 0.15 && !api.wetAt(a[0] + wx * d, a[1] + wz * d)) d += 0.01;
          if (d >= 0.15) continue;
          const x = a[0] + wx * (d + 0.04), z = a[1] + wz * (d + 0.04);
          if (!api.wetAt(x, z) || put.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.22)) continue;
          if (near.some((o) => Math.hypot(o.x - x, o.z - z) < 0.2) || api.bridges.some((bg) => Math.hypot(bg.x - x, bg.z - z) < 0.3)) continue;
          const D = 0.24, wy = api.waterAt(x, z);
          fix('wheel', x, z, faceTo(wx, wz), [D, D, D], marble, gold, { wet: true, yoff: wy + 0.01 - WINDMILL_HUB * D - hAt(x, z), far: 2.4, x4: [23, r(), -0.7, 0] });
          put.push([x, z]);
        }
      }
    }
    // ---- giant trees on the free ground of the boroughs that keep their jungle
    for (const Q of Z) if (Q.f.includes('jungle') && !Q.f.includes('park')) jungle(Q, false);
  }
  return { landmarks, boulevards, streets, after, has };
}

/* ---- the painting (GLSL, inside kitstone.js STONE_FS, before stoneLook): goldLook(col) paints styles 20 and up. G0, ST: a stone
   house's ground floor and upper floors. Every pattern fades to the colour it averages to once it is too small to see; the gold's
   sheen and the mirrors' sky are there at every graphics level (they are what makes them gold and glass), the painted detail from
   the level that paints buildings, a mirror's twinkle at Max (glints). */
export const goldFS = (G0, ST) => /* glsl */`
const vec3 MARBLE = vec3(0.95, 0.93, 0.88), GOLD = vec3(0.93, 0.74, 0.34);
// polished gold throws back the sun and the sky: added to the lit colour (k: how polished)
vec3 goldSheen(vec3 g, vec3 n, float k){
  vec3 v = normalize(vW - uCam), r = reflect(v, n);
  float s = max(dot(r, uSun), 0.0), sun = mix(1.0, vLm.r, 0.85) * (1.0 - 0.6 * cloudShade(vW.xz)) * smoothstep(0.0, 0.15, dot(n, uSun));
  if (sun > 0.0 && s > 0.2) sun *= sunShadow(vW, n);
  vec3 sky = mix(vec3(0.50, 0.55, 0.62), vec3(0.80, 0.87, 0.96), clamp(r.y * 0.6 + 0.4, 0.0, 1.0));
  return g * k * (sky * 0.3 + sunColour() * (pow(s, 4.0) * 0.36 + pow(s, 30.0) * 1.1) * sun);
}
// what a mirror shows: the sky, the sun, the land below the horizon
vec3 skyIn(vec3 r){
  float s = max(dot(r, uSun), 0.0);
  vec3 c = r.y > 0.0 ? mix(vec3(0.72, 0.80, 0.88), vec3(0.36, 0.54, 0.82), sqrt(r.y)) : mix(vec3(0.72, 0.80, 0.88), vec3(0.30, 0.36, 0.26), min(1.0, -r.y * 4.0));
  return c + vec3(1.0, 0.92, 0.74) * (pow(s, 300.0) * 3.0 + pow(s, 16.0) * 0.14);
}
// gold sheets in courses, each a shade of its own, fine seams
vec3 goldPanels(vec3 col, vec2 q, float fw){
  float row = q.y / 0.009, ri = floor(row), bx = q.x / 0.016 + mod(ri, 2.0) * 0.5, bi = floor(bx);
  float seam = max(band(min(fract(row), 1.0 - fract(row)) * 0.009, 0.00025, fw), band(min(fract(bx), 1.0 - fract(bx)) * 0.016, 0.00025, fw));
  return col * (0.95 + 0.1 * hash(vec2(bi, ri))) * (1.0 - 0.22 * seam);
}
// a wall, gold (civic: white marble, its trim gold): q across and up the face (world units), w its width, fw what a pixel covers
vec3 goldFacade(vec3 col, vec2 q, float w, float fw, float seed, bool civic){
  const float G0 = ${G0.toFixed(3)}, ST = ${ST.toFixed(3)};
  vec3 acc = civic ? GOLD * 0.95 : MARBLE, glass = vec3(0.05, 0.09, 0.10), lamp = vec3(0.98, 0.78, 0.46), shade = col * 0.34;
  float nearB = 1.0 - smoothstep(0.0022, 0.0045, fw), nearS = 1.0 - smoothstep(0.0009, 0.002, fw), H = vX.w;
  vec3 base = col;
  if (nearS > 0.0) base = mix(col, civic ? ashlar(col, q * 2.0, fw * 2.0) * 1.04 : goldPanels(col, q, fw), nearS * 0.7);
  if (H <= 0.001) return base;
  vec3 farC = mix(base, glass, civic ? 0.08 : 0.12);
  if (nearB <= 0.0) return farC;
  float nb = max(1.0, floor(w / 0.022 + 0.3)), bw = w / nb;
  float px = (q.x + w * 0.5) / bw, pi = floor(px), u = (fract(px) - 0.5) * bw, y = q.y, hb = hash(vec2(pi, seed));
  vec3 det = base, fill = glass, ovc = vec3(0.0); float open = 0.0, ova = 0.0, lampOn = 0.0;
  if (y > H) {                                                       // above the wall top (a drum): tall arched openings in frames
    float dd = archD(vec2(u, mod(y - H, 0.03) - 0.004), bw * 0.26, 0.02);
    open = cover(dd, fw); fill = col * 0.2; det = mix(det, acc, cover(dd - 0.0012, fw) * nearS);
  } else if (H < G0 + ST * 0.7) {                                    // one tall storey (a court, a hall): tall arched windows between pilasters
    float dd = archD(vec2(u, y - H * 0.16), bw * 0.22, H * 0.62);
    lampOn = step(hb, vX.z); open = cover(dd, fw);
    fill = mix(glass * 1.3, lamp, lampOn * 0.7); sGlow += lamp * 0.3 * open * lampOn * nearB;
    det = mix(det, acc, cover(dd - 0.0013, fw) * nearS);
    det = mix(det, acc, cover(bw * 0.06 - (bw * 0.5 - abs(u)), fw) * nearS);
    det = mix(det, acc, cover(abs(y - H + 0.002) - 0.002, fw) * nearS);
  } else if (y < G0) {                                               // the ground floor: a colonnade before a shaded loggia, shops and doors in it
    float edge = bw * 0.5 - abs(u), cw = bw * 0.11, top = G0 * 0.84;
    float colm = cover(edge - cw, fw);
    if (y < top) {
      bool shop = hb < 0.55;
      float dd = shop ? boxD(vec2(u, y - G0 * 0.33), vec2(bw * 0.22, G0 * 0.3)) : archD(vec2(u, y), bw * 0.17, G0 * 0.62);
      lampOn = step(hash(vec2(pi + 1.3, seed)), vX.z + 0.25);
      float o = cover(dd, fw);
      vec3 inner = mix(shade, shop ? mix(glass * 1.5, lamp, lampOn) : vec3(0.32, 0.20, 0.10), o);
      if (shop) sGlow += lamp * 0.3 * o * lampOn * nearB * (1.0 - colm);
      det = mix(inner, acc * (0.9 + 0.1 * smoothstep(0.0, cw, edge)), colm);
      det = mix(det, acc, cover(abs(y - top + 0.0012) - 0.0012, fw) * cover(edge - cw - 0.0012, fw) * nearS);
    } else det = acc;
    det = mix(det, acc * 0.88, cover(y - 0.0025, fw));
  } else if (y > H - 0.007) {                                        // the entablature: architrave, a frieze of rosettes, dentils, the cornice
    float t = (y - H + 0.007) / 0.007;
    det = t > 0.72 ? acc : t < 0.22 ? acc * 0.94 : (civic ? GOLD : MARBLE * 0.97);
    if (t > 0.22 && t < 0.72) {
      float c = length(vec2((fract(q.x / 0.004) - 0.5) * 0.004, y - (H - 0.0037)));
      det = mix(det, civic ? MARBLE : col * 1.05, cover(c - 0.0011, fw) * nearS);
    }
    det = mix(det, det * 0.55, band(abs(fract(q.x / 0.0016) - 0.5) * 0.0016, 0.00025, fw) * step(0.72, t) * step(t, 0.84) * nearS);
  } else {                                                           // the floors above: tall windows in frames under pediments, pilasters between
    float top = H - 0.007, nf = max(1.0, floor((top - G0) / ST + 0.4)), sh = (top - G0) / nf;
    float fi = floor((y - G0) / sh), v = fract((y - G0) / sh) * sh;
    float hw = bw * 0.19, wy = sh * 0.2, wh = sh * 0.52, hr = hash(vec2(pi * 1.7 + 3.1, fi * 2.3 + seed));
    float dd = boxD(vec2(u, v - wy - wh * 0.5), vec2(hw, wh * 0.5));
    lampOn = step(hash(vec2(pi + 9.0, fi * 1.31 + seed)), vX.z);
    open = cover(dd, fw); fill = mix(glass, lamp, lampOn); sGlow += lamp * 0.4 * open * lampOn * nearB;
    det = mix(det, acc, cover(dd - 0.001, fw) * nearS);
    det = mix(det, acc, cover(abs(v - 0.0005) - 0.0005, fw) * nearS);
    if (uOrn > 0.5 && nearS > 0.0) {
      float pv = v - wy - wh - 0.0007;
      float ped = mod(pi + fi, 2.0) < 1.0 ? max(abs(u) * 0.55 + pv - hw * 0.5, -pv) : max(length(vec2(u, pv + hw * 0.6)) - hw * 1.15, -pv);
      det = mix(det, acc, cover(ped, fw) * nearS);
      det = mix(det, civic ? acc : col * 1.12, cover(bw * 0.045 - (bw * 0.5 - abs(u)), fw) * nearS);
      if (hr > 0.6) {                                                // a planter on the sill, the jungle spilling down the wall
        float hang = (wy - v) / 0.0045, vine = step(0.0, hang + 0.15) * step(abs(u), hw * 1.25) * step(hang, 0.3 + 0.7 * vnoise(vec2(u * 2600.0 + seed, fi * 3.0)));
        vec3 lf = mix(vec3(0.16, 0.38, 0.14), vec3(0.95, 0.55, 0.22), smoothstep(0.62, 0.78, vnoise(q * 3000.0 + seed * 2.0)));
        ovc = lf; ova = vine * nearS;
      }
    }
  }
  det = mix(mix(det, fill, open), ovc, ova);
  return mix(farC, det, nearB);
}
vec3 goldLook(vec3 col){
  float sty = floor(vX.x + 0.01), seed = vX.y * 53.0, g = vP.w;
  bool wall = abs(vMN.y) < 0.6, dome = fract(vX.x + 0.01) > 0.26, fz = abs(vMN.z) > abs(vMN.x), flatTop = vMN.y > 0.99, lo = uDetail < 0.5;
  // every derivative first, while all the pixels of a quad still run together
  vec2 q = vec2(fz ? vLoc.x : vLoc.z, vLoc.y) / g, pp = vP.xy, rq = vLoc.xz / g;
  float fwq = max(fwidth(q.x), fwidth(q.y)) + 1e-6, fwy = fwidth(q.y), fxz = length(fwidth(vLoc.xz)) / g, fpp = max(fwidth(pp.x), fwidth(pp.y)) + 1e-6;
  float ry = vLoc.y / g / 0.0085 + vX.y * 3.0, fry = fwidth(ry), sy = vP.y * 40.0, fsy = fwidth(sy), frq = max(fwidth(rq.x), fwidth(rq.y)) + 1e-6;
  float fa = length(fwidth(vP.xz)) / max(length(vP.xz), 1e-3) * 2.546 + 1e-4, fb = fwidth(vP.y * 7.0) + 1e-4;
  vec2 fs = vW.xz / 0.016; float ffs = max(fwidth(fs.x), fwidth(fs.y));
  float ao = 0.80 + 0.20 * smoothstep(0.0, 0.5, vP.y), polish = 0.0;
  vec3 n = normalize(vN), res = col, eye = normalize(vW - uCam);
  if (sty == 22.0) {                                                 // a mirror: the sky in its facets, gold frames, a dark back
    if (vPart < 0.5) {
      float N = vX.z < 0.5 ? 2.0 : 8.0; vec2 c = vX.z < 0.5 ? pp + 0.5 : vec2(pp.x + 0.5, pp.y);
      vec2 e = abs(fract(c * N) - 0.5) / N; float k = 1.0 - smoothstep(0.08, 0.25, fpp * N);
      float gap = (vX.z < 0.5 ? cover(min(0.5 - abs(c.x - 0.5), 0.5 - abs(c.y - 0.5)) - 0.06, fpp) : 0.0);
      gap = max(gap, band(min(e.x, e.y), 0.012, fpp) * k * (lo ? 0.0 : 1.0));
      vec3 sky = skyIn(reflect(eye, n)) * (0.92 + 0.08 * hash(floor(c * N) + seed));
      float tw = uMax.z * step(0.993, fract(hash(vec2(seed, 1.7)) + uTime * 0.045));   // Max: a mirror catches the eye now and then
      res = mix(sky * 0.08, GOLD * 0.8, gap); sGlow += (sky * 0.9 + vec3(1.0, 0.9, 0.7) * 2.5 * tw) * (1.0 - gap);
    } else if (vPart > 2.5) { res = GOLD * ao; polish = 0.6; }
    else if (vX.z > 0.5) {                                           // a great mirror's back: gilt, braced in a grid of struts
      vec2 g = abs(fract(vec2(vP.x + 0.5, vP.y) * 4.0) - 0.5); float bar = lo ? 0.0 : 1.0 - smoothstep(0.03, 0.06, min(g.x, g.y));
      res = GOLD * (0.85 - 0.3 * bar) * ao; polish = 0.7;
    } else res = MARBLE * 0.8 * ao;                                  // a heliostat's back and post: whitewashed
  } else if (sty == 23.0) {                                          // a machine: a marble column banded in gold, a gold housing, blades or a wheel
    if (vPart < 0.5) { float bb = lo ? 0.0 : band(abs(fract(vP.y * 7.0) - 0.5), 0.05, fb); res = mix(col, GOLD * ao, bb); polish = bb * 0.8; }
    else if (vPart < 1.5) { res = GOLD * ao; polish = 1.0; }
    else if (vPart > 2.5) { res = vR * ao; polish = vR.b < 0.6 ? 1.0 : 0.2; }
  } else if (sty == 24.0) {                                          // a solar tower: the receiver white hot, a fluted marble shaft, gold bands
    if (vPart > 2.5) {
      float sh = 0.85 + 0.15 * sin(uTime * 2.0 + vP.y * 60.0 + atan(vP.z, vP.x) * 6.0);
      res = vec3(1.0, 0.88, 0.6); sGlow += vec3(1.0, 0.80, 0.46) * 1.25 * sh;
    } else if (vPart > 0.5 && vPart < 1.5) { res = GOLD * ao; polish = 1.0; }
    else if (vPart < 0.5) {
      float fl = lo ? 0.0 : step(0.5, fract(atan(vP.z, vP.x) * 16.0 / 6.2832)) * (1.0 - smoothstep(0.1, 0.25, fa * 4.0));
      float bb = lo ? 0.0 : band(abs(fract(vP.y * 7.0) - 0.5), 0.04, fb);
      res = mix(col * (1.0 - 0.07 * fl), GOLD * ao, bb); polish = bb;
    }
  } else if (sty == 25.0) {                                          // the gold stadium: arcades in three tiers, its fans in gold, white and green
    if (wall && vPart < 0.5) {
      float w = 3.1416 * (vS.x + vS.z) * 0.5; vec2 q2 = vec2((atan(vP.z, vP.x) / 6.2832 + 0.5) * w, q.y);
      res = lo ? col * 0.93 : stoneWall(col, q2, w, max(fwy, fxz) + 1e-6, 8.0, seed); polish = 0.5;
    } else if (vPart > 0.5 && vPart < 1.5) {
      float fy = fract(sy), k = (1.0 - smoothstep(0.25, 0.6, fsy)) * (lo ? 0.0 : 1.0);
      vec2 cell = vec2(floor((atan(vP.z, vP.x) / 6.2832 + 0.5) * 240.0), floor(sy));
      float h = hash(cell + seed), h2 = hash(cell * 1.7 + 3.0);
      vec3 pc = h2 < 0.38 ? vec3(0.95, 0.76, 0.30) : h2 < 0.62 ? vec3(0.95, 0.94, 0.90) : h2 < 0.78 ? vec3(0.14, 0.44, 0.22) : h2 < 0.9 ? vec3(0.45, 0.30, 0.20) : vec3(0.70, 0.55, 0.40);
      vec3 c = mix(mix(col * 0.7, col, step(0.15, fy)), pc, step(h, 0.72) * step(0.2, fy) * step(fy, 0.8));
      res = mix(mix(col, vec3(0.80, 0.68, 0.42), 0.35), c, k);
    } else if (vPart > 2.5) { res = wall ? MARBLE * ao : col; polish = wall ? 0.0 : 0.7; }
  } else {                                                           // 20 gold, 21 marble and gold
    bool civic = sty == 21.0;
    if (vPart > 2.5) { if (wall || civic) res = MARBLE * ao; else { res = col; polish = 0.7; } }
    else if (vPart > 0.5 && vPart < 1.5) {
      if (flatTop) {                                                 // a flat roof: a garden in the sky, or sun panels in gold frames
        float gk = (1.0 - smoothstep(0.25, 0.6, frq / 0.006)) * (lo ? 0.0 : 1.0);
        float rk = hash(vec2(seed, 7.1));
        if (rk < 0.35) {
          float nn = vnoise(vW.xz * 900.0 + seed), fl = smoothstep(0.72, 0.8, vnoise(vW.xz * 2600.0 + seed * 3.0));
          res = mix(col, mix(col * (0.65 + 0.6 * nn), vec3(0.92, 0.40, 0.55), fl * 0.8), gk);
          res = mix(res, MARBLE * 0.9, band(min(abs(rq.x), abs(rq.y)), 0.0011, frq) * gk);
        } else if (rk < 0.6) {                                      // mirror panels in gold frames
          vec2 cl = abs(fract(rq / 0.006) - 0.5) * 0.006;
          float fr = band(min(cl.x, cl.y), 0.00045, frq) * gk;
          vec3 sky = skyIn(reflect(eye, n));
          res = mix(vec3(0.04, 0.06, 0.10), GOLD * 0.85, fr); sGlow += sky * 0.62 * (1.0 - fr); polish = fr;
        } else {                                                     // gold leaf, laid in sheets
          vec2 cl = abs(fract(rq / vec2(0.016, 0.009)) - 0.5) * vec2(0.016, 0.009);
          vec3 gl = GOLD * (0.92 + 0.12 * hash(vec2(seed, 3.3))) * ao; res = mix(gl, gl * 0.8, band(min(cl.x, cl.y), 0.0003, frq) * gk); polish = 0.9;
        }
      } else if (dome && vP.y > 0.57) {                              // a gold dome: raised ribs, a marble lantern
        float rib = smoothstep(0.44 - fa, 0.44 + fa, abs(fract(atan(vP.z, vP.x) * 16.0 / 6.2832) - 0.5)) * (1.0 - smoothstep(0.08, 0.2, fa)) * (lo ? 0.0 : 1.0);
        res = vP.y > 0.93 ? MARBLE : col * (1.0 + 0.16 * rib); polish = vP.y > 0.93 ? 0.2 : 1.0;
      } else {                                                       // gold tiles in courses
        float k = (1.0 - smoothstep(0.3, 0.6, fry)) * (lo ? 0.0 : 1.0);
        res = col * (1.0 - 0.13 * smoothstep(0.7, 1.0, fract(ry)) * k) * (0.95 + 0.1 * vnoise(vW.xz * 70.0 + vX.y * 10.0)); polish = 0.8;
      }
    } else if (wall && vPart < 0.5) {
      float w = fz ? vS.x : vS.z;
      res = lo ? col * 0.93 : goldFacade(col, q, w, fwq, seed, civic); polish = civic ? 0.15 : 0.55;
    } else if (vPart < 0.5) {                                        // the top of a step or a platform: flagstones
      vec2 ff = abs(fract(fs + vec2(0.0, 0.5 * mod(floor(fs.x), 2.0))) - 0.5); float k = (1.0 - smoothstep(0.15, 0.4, ffs)) * (lo ? 0.0 : 1.0);
      res = col * (1.0 - 0.1 * k * smoothstep(0.44 - ffs, 0.47 + ffs, max(ff.x, ff.y)));
    }
  }
  if (polish > 0.0) { sGlow += goldSheen(res, n, polish); res *= 1.0 - 0.3 * polish; }
  return res;
}
`;
