// The garrison look's own pieces, used by the stone layout (kitstone.js) for a frontier city: an army's star fort and its camp, and a
// quarter of the bug folk, who build in clay. A borough's features (`f`) ask for them:
//   starfort  a bastioned fort: five arrowhead bastions, a dry ditch, ravelins in front of the curtains, a covered way and glacis;
//             inside, barracks round a drill yard, the commander's house, a watchtower, a wagon park. The fort stands for the city
//             from far off
//   camp      the rest of the borough becomes an army camp: rows of tents in blocks, officers' marquees, wagons in lines, and the
//             supply train coming up the main road
//   windmills tower mills on the borough's far edge (their sails turn with the graphics level's sway)
//   hives     the bug folk's clay towers, grown together in clusters above the roofs
//   strip     the casino strip: a boulevard down the borough's length lined with palms, casino palaces on both sides (domes,
//             towers, arcades of glowing glass, strings of bulbs), tall glowing signs (dice, a spade, cards, a beetle in a laurel,
//             a star), crowds of gamblers on the pavements
//   oasis     a pool among palms, with a caravan inn beside it
//   kilns     the bug folk's furnaces, squat clay domes with smoke
// Soldiers drill in the fort's yard and march in columns through the garrison's streets.
// The bug folk's houses (the `hive` neighbourhood look) are clay boxes leaning in a little under a rounded parapet, some domed,
// painted by the building shader (kitstone.js STONE_FS, style 12): daub, round and six-sided windows in dark frames, teal doors,
// a frieze of honeycomb under the parapet. Nothing here knows any place by name.
import { Build } from './trees.js';
import { sides } from './kit.js';

const TAU = Math.PI * 2;

// a triangle or quad turned so its front looks along o
function tri(b, A, B, C, part, o) {
  const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
  const d = (uy * vz - uz * vy) * o[0] + (uz * vx - ux * vz) * o[1] + (ux * vy - uy * vx) * o[2];
  if (d >= 0) b.tri(A, B, C, part); else b.tri(A, C, B, part);
}
const quad = (b, A, B, C, D, part, o) => { tri(b, A, B, C, part, o); tri(b, A, C, D, part, o); };
// both sides
const sheet = (b, A, B, C, D, part) => { b.quad(A, B, C, D, part); b.quad(A, D, C, B, part); };

// ---- the star fort's plan, in units of the distance from the middle to a bastion's tip. The front (+z) faces a curtain's middle
// (the gate); every other curtain has a ravelin in front of it. Angles are measured from +x towards +z.
export const FORT = { n: 5, R: 1.48 };                             // R: farthest reach (the glacis' foot), for the model's scale
function fortPlan() {
  const n = FORT.n, pol = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  const dS = 0.31, rS = 0.76, dF = 0.37, rF = 0.64;                // a bastion: shoulders and flank feet either side of its tip
  const axes = []; for (let i = 0; i < n; i++) axes.push(Math.PI / 2 + Math.PI / n + i * TAU / n);
  const P = [];                                                    // the top of the scarp, round the bastions and curtains
  for (const t of axes) P.push(pol(t - dF, rF), pol(t - dS, rS), pol(t, 1), pol(t + dS, rS), pol(t + dF, rF));
  // the inner edge of the rampart walk: each curtain's line moved in, joined across the bastions' gorges
  const W = 0.12, Q = [];
  const line = (A, B, d) => { const dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz); return { p: [A[0] - dz / l * d, A[1] + dx / l * d], d: [dx / l, dz / l] }; };
  const meet = (L1, L2) => { const den = L1.d[0] * L2.d[1] - L1.d[1] * L2.d[0]; if (Math.abs(den) < 1e-9) return L1.p; const t = ((L2.p[0] - L1.p[0]) * L2.d[1] - (L2.p[1] - L1.p[1]) * L2.d[0]) / den; return [L1.p[0] + L1.d[0] * t, L1.p[1] + L1.d[1] * t]; };
  // (a line's normal (-dz, dx) points inwards for points listed with the angle rising)
  const curt = (i) => line(P[i * 5 + 4], P[((i + 1) % n) * 5], W);
  for (let i = 0; i < n; i++) Q.push(meet(curt((i + n - 1) % n), curt(i)));
  // the counterscarp: the bastions' faces moved out by the ditch, and round each ravelin
  const S = 0.06, D = 0.17, DR = 0.1, rav = [];
  const face = (A, B, d) => line(A, B, -d);
  const C = [];
  for (let i = 0; i < n; i++) {
    const k = i * 5, j = ((i + 1) % n) * 5, Lb = face(P[k + 1], P[k + 2], S + D), La = face(P[k + 2], P[k + 3], S + D), Ln = face(P[j + 1], P[j + 2], S + D);
    C.push(meet(Lb, La));
    const mid = (axes[i] + axes[(i + 1) % n] + (i === n - 1 ? TAU : 0)) / 2, gate = Math.abs(Math.cos(mid)) < 1e-6 && Math.sin(mid) > 0;
    if (gate) { C.push(meet(La, Ln)); continue; }
    const T = pol(mid, 1.1), B1 = pol(mid - 0.26, 0.8), B2 = pol(mid + 0.26, 0.8);
    rav.push([B1, T, B2]);
    const R1 = face(B1, T, S * 0.8 + DR), R2 = face(T, B2, S * 0.8 + DR);
    C.push(meet(La, R1), meet(R1, R2), meet(R2, Ln));
  }
  return { P, Q, C, rav, axes, S, W };
}
// a closed outline moved out (d > 0) or in, corners mitred
function offset(poly, d) {
  const n = poly.length;
  return poly.map((p, i) => {
    const a = poly[(i + n - 1) % n], c = poly[(i + 1) % n];
    const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [c[0] - p[0], c[1] - p[1]], l1 = Math.hypot(...e1), l2 = Math.hypot(...e2);
    const n1 = [e1[1] / l1, -e1[0] / l1], n2 = [e2[1] / l2, -e2[0] / l2];
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1]; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = Math.min(3, 1 / Math.max(0.2, mx * n1[0] + mz * n1[1]));
    return [p[0] + mx * d * k, p[1] + mz * d * k];
  });
}
// how far out along angle a a closed outline lies (the farthest crossing)
function reachAt(poly, a) {
  const ux = Math.cos(a), uz = Math.sin(a); let best = 0;
  for (let i = 0; i < poly.length; i++) {
    const A = poly[i], B = poly[(i + 1) % poly.length], ex = B[0] - A[0], ez = B[1] - A[1], den = ux * ez - uz * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = (A[0] * ez - A[1] * ex) / den, s = (A[0] * uz - A[1] * ux) / den;
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.max(best, t);
  }
  return best;
}
const angOf = (p) => { const a = Math.atan2(p[1], p[0]); return a < 0 ? a + TAU : a; };
// a band of ground between two outlines round the middle (y0 on the inner, y1 on the outer), cut at every corner of either
function band(b, inner, y0, outer, y1, part, extra = 72) {
  const as = new Set(); for (const p of inner.concat(outer)) as.add(+angOf(p).toFixed(6)); for (let i = 0; i < extra; i++) as.add(+(i / extra * TAU).toFixed(6));
  const A = [...as].sort((p, q) => p - q);
  for (let i = 0; i < A.length; i++) {
    const a0 = A[i], a1 = i + 1 < A.length ? A[i + 1] : A[0] + TAU;
    const r00 = reachAt(inner, a0), r01 = reachAt(inner, a1), r10 = reachAt(outer, a0), r11 = reachAt(outer, a1);
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    quad(b, [c0 * r00, y0, s0 * r00], [c1 * r01, y0, s1 * r01], [c1 * r11, y1, s1 * r11], [c0 * r10, y1, s0 * r10], part, [0, 1, 0]);
  }
}
// the faces of a wall between two outlines of the same corners (top at y1 on `a`, foot at y0 on `c`), looking along o(i)
function skirt(b, a, y1, c, y0, part, out) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length, ex = a[j][0] - a[i][0], ez = a[j][1] - a[i][1], l = Math.hypot(ex, ez) || 1;
    quad(b, [a[i][0], y1, a[i][1]], [a[j][0], y1, a[j][1]], [c[j][0], y0, c[j][1]], [c[i][0], y0, c[i][1]], part, [ez / l * out, 0, -ex / l * out]);
  }
}

function starFort() {
  const b = new Build(), { P, Q, C, rav, S } = fortPlan();
  const H = 0.8, PH = 1.0, HC = 0.22;                              // the rampart walk, the parapet's top, the covered way
  const Pi = offset(P, -0.035), Po = offset(P, S), Qi = offset(Q, -0.1);
  const Cw = offset(C, 0.07), Cg = offset(C, 0.3);
  skirt(b, P, PH, Po, 0, 0, 1);                                    // the scarp: stone, battered, from the parapet down into the ditch
  band(b, Pi, PH, P, PH, 3, 0);                                    // the parapet's top
  skirt(b, Pi, PH, Pi, H, 3, -1);                                  // its inner face
  band(b, Q, H, Pi, H, 1);                                         // the rampart walk (earth, grassed)
  skirt(b, Q, H, Qi, 0, 1, -1);                                    // the rampart's inner slope down to the parade
  band(b, Po, 0.004, C, 0.004, 2);                                 // the ditch's floor
  skirt(b, C, HC, C, 0, 0, -1);                                    // the counterscarp
  band(b, C, HC, Cw, HC, 1, 0);                                    // the covered way
  band(b, Cw, HC, Cg, 0, 1);                                       // the glacis, falling away to the open ground
  for (const T of rav) {                                           // the ravelins: low triangles in the ditch
    const top = T, foot = offset(T.slice().reverse(), S * 0.8).reverse(), y = H * 0.82;
    skirt(b, top, y, foot, 0, 0, -1);
    tri(b, [top[0][0], y, top[0][1]], [top[1][0], y, top[1][1]], [top[2][0], y, top[2][1]], 1, [0, 1, 0]);
  }
  // to the model's unit box: the plan fits within -0.5 .. 0.5, the parapet's top at 1
  const k = 0.5 / FORT.R;
  for (let i = 0; i < b.p.length; i += 3) { b.p[i] *= k; b.p[i + 2] *= k; }
  for (let i = 0; i < b.n.length; i += 3) { const nx = b.n[i] / k, nz = b.n[i + 2] / k, ny = b.n[i + 1], l = Math.hypot(nx, ny, nz) || 1; b.n[i] = nx / l; b.n[i + 1] = ny / l; b.n[i + 2] = nz / l; }
  return b;
}
// where things stand in the fort, in the plan's units (the layout turns and scales them)
export function fortSpots() {
  const { P, Q, axes } = fortPlan();
  return { P, Q, axes, walk: 0.8, inner: offset(Q, -0.1) };
}

export const WINDMILL_HUB = 0.74, WINDMILL_W = 0.42;               // the sails turn about this height (vertex shader); a mill is drawn this wide for 1 tall
export function fortModels() {
  const M = {};
  M.starfort = starFort();
  let b = new Build();                                             // a gatehouse astride the rampart: an arch through it, a low roof
  b.box(-0.5, 0, -0.5, 0.5, 0.72, 0.5, 0); b.box(-0.54, 0.72, -0.54, 0.54, 0.8, 0.54, 3);
  b.quad([-0.54, 0.8, 0.54], [0.54, 0.8, 0.54], [0.2, 1.0, 0], [-0.2, 1.0, 0], 1); b.quad([0.54, 0.8, -0.54], [-0.54, 0.8, -0.54], [-0.2, 1.0, 0], [0.2, 1.0, 0], 1);
  b.tri([0.54, 0.8, 0.54], [0.54, 0.8, -0.54], [0.2, 1.0, 0], 1); b.tri([-0.54, 0.8, -0.54], [-0.54, 0.8, 0.54], [-0.2, 1.0, 0], 1);
  for (const z of [0.505, -0.505]) {
    const o = [0, 0, Math.sign(z)], pts = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; pts.push([Math.cos(a) * 0.2, 0.34 + Math.sin(a) * 0.2, z]); }
    quad(b, [-0.2, 0, z], [0.2, 0, z], [0.2, 0.34, z], [-0.2, 0.34, z], 2, o);
    for (let i = 0; i < 6; i++) tri(b, [0, 0.34, z], pts[i], pts[i + 1], 2, o);
  }
  M.gatehouse = b;
  b = new Build();                                                 // an army tent: a ridge along x, a door flap at the front (+x)
  quad(b, [-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0], [-0.5, 1, 0], 1, [0, 1, 1]);
  quad(b, [0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, 0], [0.5, 1, 0], 1, [0, 1, -1]);
  tri(b, [0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, 0], 1, [1, 0, 0]); tri(b, [-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0], 1, [-1, 0, 0]);
  tri(b, [0.505, 0, 0.22], [0.505, 0, -0.22], [0.505, 0.62, 0], 2, [1, 0, 0]);
  M.atent = b;
  b = new Build();                                                 // a covered supply wagon, the team in front (+x)
  b.box(-0.42, 0.2, -0.24, 0.26, 0.42, 0.24, 0);
  {
    const N = 6, arc = (x) => { const p = []; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI; p.push([x, 0.42 + Math.sin(a) * 0.58, Math.cos(a) * 0.27]); } return p; };
    const A = arc(-0.46), B2 = arc(0.22);
    for (let i = 0; i < N; i++) quad(b, A[i], B2[i], B2[i + 1], A[i + 1], 1, [0, Math.sin((i + 0.5) / N * Math.PI), Math.cos((i + 0.5) / N * Math.PI)]);
    for (let i = 0; i < N; i++) { tri(b, [-0.46, 0.42, 0], A[i], A[i + 1], 1, [-1, 0, 0]); tri(b, [0.22, 0.42, 0], B2[i], B2[i + 1], 1, [1, 0, 0]); }
  }
  for (const x of [-0.28, 0.12]) for (const z of [0.25, -0.25]) quad(b, [x - 0.13, 0, z], [x + 0.13, 0, z], [x + 0.13, 0.26, z], [x - 0.13, 0.26, z], 2, [0, 0, Math.sign(z)]);
  b.box(0.42, 0, -0.14, 0.9, 0.3, 0.14, 2);
  M.wagon = b;
  b = new Build();                                                 // a tower mill: the sails face +z; they turn about the hub (sway)
  b.tube(0.5, 0, 0.36, 0.72, 8, 0); b.tube(0.4, 0.72, 0.0, 0.92, 8, 1);
  quad(b, [-0.1, 0, 0.49], [0.1, 0, 0.49], [0.1, 0.22, 0.47], [-0.1, 0.22, 0.47], 2, [0, 0, 1]);
  b.box(-0.04, 0.7, 0.3, 0.04, 0.78, 0.52, 2);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a), sx = -uy, sy = ux, hy = WINDMILL_HUB, z = 0.53;
    const P0 = (t, s) => [(ux * t + sx * s) / WINDMILL_W, hy + uy * t + sy * s, z];    // (in units of the mill's height)
    sheet(b, P0(0.05, 0.0), P0(0.5, 0.0), P0(0.5, 0.09), P0(0.05, 0.075), 3);
  }
  M.windmill = b;
  b = new Build();                                                 // the bug folk's clay house: walls leaning in a little, a rounded parapet, a flat roof sunk behind it
  {
    const t = 0.47, p = 0.43, i2 = 0.41;
    const ring = (h, y) => [[-h, y, h], [h, y, h], [h, y, -h], [-h, y, -h]];
    const r0 = ring(0.5, 0), r1 = ring(t, 0.86), r2 = ring(p, 1.0), r3 = ring(i2, 0.93);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4, o = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]][k];
      quad(b, r0[k], r0[j], r1[j], r1[k], 0, o);
      quad(b, r1[k], r1[j], r2[j], r2[k], 3, [o[0], 1, o[2]]);
      quad(b, r2[k], r2[j], r3[j], r3[k], 3, [-o[0], 0.3, -o[2]]);
    }
    quad(b, r3[0], r3[1], r3[2], r3[3], 1, [0, 1, 0]);
  }
  M.cell = b;
  b = new Build();                                                 // a domed clay house, its door to the front
  { const pr = [[0.5, 0], [0.49, 0.3], [0.42, 0.58], [0.27, 0.84], [0.0, 1.0]]; for (let i = 0; i < pr.length - 1; i++) b.tube(pr[i][0], pr[i][1], pr[i + 1][0], pr[i + 1][1], 8, 0, 0, 0, 0, 0, 0.39); }
  quad(b, [-0.1, 0, 0.5], [0.1, 0, 0.5], [0.1, 0.36, 0.48], [-0.1, 0.36, 0.48], 2, [0, 0, 1]);
  M.mound = b;
  b = new Build();                                                 // a clay tower of the bug folk, in swelling rings like a hive
  {
    const pr = []; for (let i = 0; i <= 9; i++) { const y = i / 9, r = 0.5 * Math.pow(Math.max(0, 1 - Math.pow(y, 2.4)), 0.55) * (i % 2 ? 1.0 : 0.93); pr.push([Math.max(r, 0), y]); }
    pr[9][0] = 0; for (let i = 0; i < 9; i++) b.tube(pr[i][0], pr[i][1], pr[i + 1][0], pr[i + 1][1], 7, 0);
  }
  M.hive2 = b;
  b = new Build();                                                 // a pool in the sand: water, and a bank shelving down to it
  {
    const N = 12, rim = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, rr = 0.4 * (0.82 + 0.18 * Math.sin(i * 2.3) + 0.08 * Math.cos(i * 4.1)); rim.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    for (let i = 0; i < N; i++) {
      const A = rim[i], B = rim[(i + 1) % N];
      tri(b, [0, 0.5, 0], [A[0], 0.5, A[1]], [B[0], 0.5, B[1]], 0, [0, 1, 0]);
      quad(b, [A[0], 0.5, A[1]], [B[0], 0.5, B[1]], [B[0] * 1.25, 1.0, B[1] * 1.25], [A[0] * 1.25, 1.0, A[1] * 1.25], 1, [0, 1, 0]);
    }
  }
  M.pond = b;
  b = new Build();                                                 // a tower's crown: a drum, an onion dome, a spire
  b.tube(0.42, 0, 0.42, 0.45, 10, 0);
  { const pr = [[0.42, 0.45], [0.5, 0.55], [0.52, 0.64], [0.44, 0.75], [0.26, 0.86], [0.08, 0.93], [0.0, 0.95]]; for (let i = 0; i < pr.length - 1; i++) b.tube(pr[i][0], pr[i][1], pr[i + 1][0], pr[i + 1][1], 10, 1); }
  b.tube(0.03, 0.93, 0.0, 1.0, 4, 1);
  M.onion = b;
  b = new Build();                                                 // a casino's domed drum: a drum, a cornice, a dome, a lantern (162 triangles)
  b.tube(0.5, 0, 0.5, 0.4, 12, 0); b.tube(0.53, 0.4, 0.53, 0.44, 12, 3); b.disc(0.53, 0.44, 12, 3);
  { const pr = [[0.45, 0.44], [0.43, 0.6], [0.36, 0.75], [0.24, 0.88], [0.05, 0.96]]; for (let i = 0; i < pr.length - 1; i++) b.tube(pr[i][0], pr[i][1], pr[i + 1][0], pr[i + 1][1], 12, 1); }
  b.tube(0.05, 0.96, 0.0, 1.0, 6, 1);
  M.drum = b;
  b = new Build(); b.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 0); M.sign = b;   // a sign board: both broad faces painted (style 16)
  // people, a hand's breadth tall: a body and a head (front +x). A column of soldiers three abreast, an officer ahead; a crowd
  // milling about. Their parts give them four colours: 0 coat, 1 hat or hood, 2 dark, 3 pale
  // (14 triangles a figure: a body, its shoulders, a head that comes to a point; a figure is a few pixels tall at the closest)
  const fig = (b2, x, z, hw, part, head) => {
    sides(b2, x - hw, 0, z - hw, x + hw, 0.7, z + hw, part); b2.quad([x - hw, 0.7, z + hw], [x + hw, 0.7, z + hw], [x + hw, 0.7, z - hw], [x - hw, 0.7, z - hw], part);
    const k = hw * 0.65, P = [[x - k, 0.7, z + k], [x + k, 0.7, z + k], [x + k, 0.7, z - k], [x - k, 0.7, z - k]], T = [x, 1.0, z];
    for (let i = 0; i < 4; i++) tri(b2, P[i], P[(i + 1) % 4], T, head, [(P[i][0] + P[(i + 1) % 4][0]) / 2 - x, 0.3, (P[i][2] + P[(i + 1) % 4][2]) / 2 - z]);
  };
  b = new Build();
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) fig(b, 0.3 - i * 0.16, (j - 1) * 0.3, 0.05, 0, 1);
  fig(b, 0.46, 0, 0.055, 3, 1);
  M.troop = b;
  b = new Build();
  { let sd = 7; const rr = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 10; i++) { const a = rr() * TAU, d = Math.sqrt(rr()) * 0.42; fig(b, Math.cos(a) * d, Math.sin(a) * d, 0.05 + rr() * 0.015, Math.floor(rr() * 4), rr() < 0.5 ? 2 : 1); } }
  M.crowd = b;
  return M;
}
// wall top of each model (model units): the shader paints floors up to it
export const FWT = { cell: 0.86, gatehouse: 0.72, drum: 0.4 };

/* The features. api: what the stone layout shares with them (kitstone.js layoutStone). Four steps, called in order: landmarks
   (before the streets: the fort, the oasis), boulevards (the avenues are laid, the street grids not yet: the strip and its
   casinos), streets (the grids are laid, the houses not yet: the hive towers), after (houses stand: the camp, wagons, windmills,
   kilns, palms, crowds, signs, soldiers, banners). */
export function fortFeatures(api) {
  const { L, r, hAt, wet, Z, add, fix, part, keep, take, isFree, occAt, owns, ownAt, findSpot, siteNear, banner, pole, paved, cobbles, smoke, clear } = api;
  const has = (f) => Z.some((Q) => Q.f.includes(f));
  const faceTo = (dx, dz) => Math.atan2(dx, dz), alongTo = (dx, dz) => Math.atan2(-dz, dx);
  const pickc = (arr) => arr[Math.floor(r() * arr.length) % arr.length];
  const takeDisc = (x, z, R, v) => { take(x, z, 1, 0, R, R, v); take(x, z, Math.SQRT1_2, Math.SQRT1_2, R, R, v); };
  const canvas = L.canvas || [0.90, 0.87, 0.78];
  const fort = { at: null };

  function landmarks() {
    // ---- the star fort: its gate faces the rest of the city; it stands back on the borough's far side, the camp between it and the town
    for (const Q of Z) if (Q.f.includes('starfort') && !keep.at) {
      let fx = api.cx0 - Q.zn.x, fz = api.cz0 - Q.zn.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
      const sx = fz, sz = -fx;                                     // the model's +x, as the building shader turns it
      const RT = 0.42, D = RT * FORT.R * 2;                        // bastion tips 0.42 out; the whole fort, glacis and all
      const [ux, uz] = Q.F.dir(1, 0), ext = Math.abs(fx * ux + fz * uz) * Q.zn.a + Math.abs(-fx * uz + fz * ux) * Q.zn.b;
      const back = Math.max(0, ext - D / 2 * 0.86);
      const cx = Q.zn.x - fx * back, cz = Q.zn.z - fz * back;
      const L2W = (x, z) => [cx + (x * sx + z * fx) * RT, cz + (x * sz + z * fz) * RT];   // plan units to the world
      let lo = 1e9; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; for (const d of [0, 0.3, 0.6, 1.0, 1.3]) lo = Math.min(lo, hAt(...L2W(Math.cos(a) * d, Math.sin(a) * d))); }
      const yaw = faceTo(fx, fz), HW = 0.058;                       // the parapet's top above the ground
      keep.at = [cx, cz]; keep.rad = D / 2; fort.at = { cx, cz, fx, fz, sx, sz, RT, D, lo, L2W, Q };
      const stone = L.fort || L.stone[1], grass = L.grass || [0.47, 0.50, 0.30];
      part('starfort', cx, cz, yaw, [D, HW, D], stone, grass, [14, r(), 0, 0], lo - hAt(cx, cz));
      takeDisc(cx, cz, D / 2, 3);
      clear.push([cx, cz, D / 2 + 0.05]);
      const sp = fortSpots(), top = lo + HW * 0.8;
      const yOn = (p) => top - hAt(p[0], p[1]);
      // the gate in the front curtain, a bridge over the ditch, and the road on in to the drill yard
      const gate = L2W(0, 0.58), bridgeEnd = L2W(0, 1.0), gx = (gate[0] + bridgeEnd[0]) / 2, gz = (gate[1] + bridgeEnd[1]) / 2;
      fix('gatehouse', ...gate, yaw, [0.05, 0.07, 0.06], stone, L.tile[0], { yoff: lo - hAt(...gate), far: 2.0, x4: [9, r(), 0.2, FWT.gatehouse * 0.07] });
      fix('block', gx, gz, yaw, [0.034, 0.016, Math.hypot(bridgeEnd[0] - gate[0], bridgeEnd[1] - gate[1])], stone, stone, { yoff: lo + 0.004 - hAt(gx, gz), far: 2.0, x4: [9, r(), 0, 0] });
      Q.hub = L2W(0, 1.4); Q.front = [fx, fz];
      paved(...L2W(0, 1.2), fx, fz, 0.2 * RT, 0.05);
      // inside: the drill yard in the middle, barracks along the curtains, the commander's house at the back facing the gate
      const yard = L2W(0, 0.02);
      paved(...yard, fx, fz, 0.26 * RT, 0.3 * RT); paved(...L2W(0, 0.42), fx, fz, 0.14 * RT, 0.03);
      for (let i = 0; i < FORT.n; i++) {
        const A = sp.inner[i], B = sp.inner[(i + 1) % FORT.n], mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2, ml = Math.hypot(mx, mz);
        if (Math.abs(mx / ml) < 0.05 && mz > 0) continue;                   // the gate's curtain: the wagon park instead
        const ex = B[0] - A[0], ez = B[1] - A[1], el = Math.hypot(ex, ez), inx = -mx / ml, inz = -mz / ml;
        for (const t of [-0.22, 0.22]) {
          const p = [mx + ex / el * t * el * 0.5 + inx * 0.1, mz + ez / el * t * el * 0.5 + inz * 0.1], w = L2W(...p);
          const wx = ex * sx + ez * fx, wz = ex * sz + ez * fz, wl = Math.hypot(wx, wz);
          const o = add('town', w[0], w[1], alongTo(wx / wl, wz / wl), [el * RT * 0.42, 0.072, 0.034], stone, pickc(L.tile), { pri: 1.5, x4: [9, r(), L.lit, 0.84 * 0.072] });
          o.yoff = lo - hAt(...w);
        }
      }
      const hq = L2W(0, -0.36);
      add('palazzo', ...hq, yaw, [0.1, 0.07, 0.075], L.white || stone, pickc(L.tile), { pri: 1.6, yoff: lo - hAt(...hq), x4: [4, r(), 0.3, 0.86 * 0.07] });
      const fp = L2W(0, -0.14); pole(fp[0], fp[1], 0.13, L.flag, 2.0);
      // the watchtower on the bastion that points out into the open, the city's mark from afar
      const wt = L2W(0, -0.62);
      part('campanile', ...wt, yaw, [0.04, 0.2, 0.04], stone, pickc(L.tile), [4, r(), 0.2, 0.74 * 0.2], yOn(wt) - 0.004);
      // a sentry box and a flag on every bastion
      for (const t of sp.axes) {
        const tip = L2W(Math.cos(t) * 0.94, Math.sin(t) * 0.94);
        fix('tower', tip[0], tip[1], 0, [0.016, 0.03, 0.016], stone, pickc(L.tile), { yoff: yOn(tip), far: 1.9, x4: [9, r(), 0, 0] });
        const fq = L2W(Math.cos(t) * 0.72, Math.sin(t) * 0.72); pole(fq[0], fq[1], 0.07, L.flag, 1.9);
        // the pole stands on the rampart walk
        api.lastPoles(2).forEach((o) => { o.yoff += top - 0.008 - hAt(fq[0], fq[1]); });
      }
      // the wagon park inside the gate
      for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
        const p = L2W(sd * (0.13 + k * 0.075), 0.3);
        fix('wagon', ...p, alongTo(fx, fz), [0.028, 0.02, 0.016], L.wood, canvas, { yoff: lo - hAt(...p), far: 1.8 });
      }
      // a powder magazine and a stable in the gorges of the back bastions
      for (const sd of [-1, 1]) { const p = L2W(sd * 0.34, -0.2); const o = add('shed', ...p, faceTo(-sd * sx, -sd * sz), [0.05, 0.04, 0.03], stone, pickc(L.tile), { pri: 1.2, x4: [9, r(), 0, 0] }); o.yoff = lo - hAt(...p); }
    }
    // ---- the oasis: a pool among palms, a caravan inn beside it
    for (const Q of Z) if (Q.f.includes('oasis')) {
      const zn = Q.zn, hl = Math.min(0.2, zn.a * 0.45), hw = Math.min(0.15, zn.b * 0.45);
      const sp = findSpot(Q, hl, hw, (x, z) => -Math.hypot(x - zn.x, z - zn.z), 0.05);
      if (!sp) continue;
      const yaw = alongTo(sp.ux, sp.uz), [, hi] = api.ground(sp.x, sp.z, sp.ux, sp.uz, hl * 1.25, hw * 1.25);
      add('pond', sp.x, sp.z, yaw, [hl * 2, 0.01, hw * 2], L.water, L.sand || [0.80, 0.70, 0.52], { pri: 1.5, rad: Math.max(hl, hw), yoff: hi - hAt(sp.x, sp.z) - 0.004, x4: [0, 0, 0, 0] });
      take(sp.x, sp.z, sp.ux, sp.uz, hl * 1.3, hw * 1.3, 3);
      for (let k = 0; k < 26; k++) {
        const a = k / 26 * TAU + r() * 0.2, d = 1.18 + r() * 0.45, x = sp.x + (sp.ux * Math.cos(a) * hl - sp.uz * Math.sin(a) * hw) * d, z = sp.z + (sp.uz * Math.cos(a) * hl + sp.ux * Math.sin(a) * hw) * d;
        if (wet(x, z) || occAt(x, z) === 2) continue;
        const sc = 0.05 + r() * 0.03;
        add('palm', x, z, r() * TAU, [sc, sc * (1.1 + r() * 0.3), sc], [0.42, 0.33, 0.22], [0.24, 0.42, 0.18], { pri: 0.6, rad: 0.02, x4: [0, 0, 0, 0] });
      }
      Q.hub = [sp.x + sp.ux * (hl + 0.12), sp.z + sp.uz * (hl + 0.12)];
      const inn = siteNear(sp.x - sp.ux * (hl + 0.14), sp.z - sp.uz * (hl + 0.14), sp.ux, sp.uz, 0.07, 0.07, 0.3, Q);
      if (inn) {
        const sub = Q.sub || {}, [ilo] = api.ground(inn[0], inn[1], sp.ux, sp.uz, 0.07, 0.07);
        add('palazzo', inn[0], inn[1], faceTo(sp.ux, sp.uz), [0.14, 0.06, 0.14], pickc(sub.stone || L.stone), pickc(sub.tile || L.flat), { pri: 1.6, yoff: ilo - hAt(inn[0], inn[1]), x4: [sub.style || 7, r(), 0.3, 0.86 * 0.06] });
        take(inn[0], inn[1], sp.ux, sp.uz, 0.075, 0.075, 3);
      }
    }
  }

  function boulevards() {
    // ---- the casino strip: a wide boulevard straight down the borough's length, casino palaces along both sides (laid before the
    // street grids, which then keep off the casinos' lots)
    for (const Q of Z) if (Q.f.includes('strip')) {
      const p = []; for (let u = -Q.zn.a - api.GROW; u <= Q.zn.a + api.GROW + 1e-6; u += 0.04) p.push(Q.F.out(u, 0));
      for (const run of api.clipOwn(p, Q)) { const st = api.street(run, 0.03, 'main', Q, { strip: true }); if (st) casinos(st, Q); }
    }
  }
  function streets() {
    // ---- the hive towers: clusters of two to four, grown together, standing out above the roofs
    for (const Q of Z) if (Q.f.includes('hives')) {
      const n = Math.max(3, Math.round(Q.zn.a * Q.zn.b * 26));
      for (let k = 0; k < n; k++) {
        const u = (r() * 2 - 1) * Q.zn.a * 0.9, v = (r() * 2 - 1) * Q.zn.b * 0.9, [x, z] = Q.F.out(u, v);
        const sp = siteNear(x, z, 1, 0, 0.035, 0.035, 0.15, Q); if (!sp) continue;
        hiveCluster(sp[0], sp[1], Q, 1);
      }
    }
  }
  function hiveCluster(x, z, Q, k) {
    const sub = Q.sub || {}, m = 2 + Math.floor(r() * 3), base = 0.13 + r() * 0.1;
    let lo = 1e9; for (const [dx, dz] of [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]]) lo = Math.min(lo, hAt(x + dx, z + dz));
    const col = pickc(sub.stone || L.stone);
    for (let i = 0; i < m; i++) {
      const a = r() * TAU, d = i === 0 ? 0 : 0.016 + r() * 0.012, hx = x + Math.cos(a) * d, hz = z + Math.sin(a) * d, h = (i === 0 ? base : base * (0.45 + r() * 0.4)) * k, w = h * (0.32 + r() * 0.08);
      add('hive2', hx, hz, r() * TAU, [w, h, w], col.map((c) => c * (0.8 + r() * 0.08)), col, { pri: i === 0 ? 2 : 1.1, yoff: lo - hAt(hx, hz) - 0.002, x4: [12.5, r(), 0.25, h], rad: w * 0.6 });
    }
    take(x, z, 1, 0, 0.032, 0.032, 2);
  }

  const cumOf = (p) => { const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return c; };
  const C = L.casino || {};
  // lots along both sides of a strip, each a casino as wide as its lot and as deep as the borough lets it be
  function casinos(st, Q) {
    const p = st.p, cum = cumOf(p), len = cum[cum.length - 1];
    for (const sg of [-1, 1]) {
      let s = 0.03 + r() * 0.05;
      while (s < len - 0.12) {
        const w = Math.min(0.2 + r() * 0.14, len - s - 0.02), c = api.along(p, cum, s + w / 2), nx = -c[3] * sg, nz = c[2] * sg, off = st.hw + 0.022;
        const room = api.reach(c[0] + nx * off, c[1] + nz * off, nx, nz, w / 2, 0.34), d = Math.min(0.32, room - 0.012);
        const x = c[0] + nx * (off + d / 2), z = c[1] + nz * (off + d / 2);
        if (d < 0.15 || w < 0.16 || !owns(Q, x, z) || !api.dryBox(x, z, nx, nz, d / 2, w / 2) || !isFree(x, z, nx, nz, d / 2, w / 2)) { s += 0.04; continue; }
        casino(x, z, -nx, -nz, w, d);
        // a tall sign on a post at the kerb, its faces along the street
        const px = c[0] + nx * (st.hw + 0.008) + c[2] * w * 0.3 * (r() < 0.5 ? -1 : 1), pz = c[1] + nz * (st.hw + 0.008) + c[3] * w * 0.3 * (r() < 0.5 ? -1 : 1), ph = 0.1 + r() * 0.08;
        fix('block', px, pz, 0, [0.004, ph, 0.004], [0.30, 0.24, 0.16], [0.30, 0.24, 0.16], { far: 1.9, x4: [0, 0, 0, 0] });
        sign(px, pz, faceTo(c[2], c[3]), hAt(px, pz) + ph, 0.05 + r() * 0.02, 0.05 + r() * 0.03, 1.9);
        s += w + 0.018 + r() * 0.03;
      }
    }
  }
  // a glowing sign: an emblem (0 dice, 1 a spade, 2 a beetle in a laurel, 3 a fan of cards, 4 a star) in bulbs on a dark board
  const sign = (x, z, yaw, y, w, h, far = 1.9, k = Math.floor(r() * 5)) =>
    fix('sign', x, z, yaw, [w, h, 0.004], pickc(C.board || [[0.30, 0.06, 0.12]]), pickc(C.neon || [[1.0, 0.78, 0.30]]), { yoff: y - hAt(x, z), far, x4: [16, r(), k, 0] });
  // one casino on a lot w wide (along the street) and d deep, its front to (fx, fz)
  function casino(x, z, fx, fz, w, d) {
    const sx = -fz, sz = fx, P = (a, bb) => [x + fx * a + sx * bb, z + fz * a + sz * bb], yaw = faceTo(fx, fz);
    const [lo] = api.ground(x, z, fx, fz, d / 2, w / 2), stone = pickc(C.stone || L.stone), dome = pickc(C.dome || L.tile), q = r();
    const yo = (pt) => lo - hAt(pt[0], pt[1]) - 0.003, { G0, ST } = api;
    const block = (pt, ww, dd, h, pri = 1.8) => add('terrace', pt[0], pt[1], yaw, [ww, h / 0.9, dd], stone, stone.map((c) => c * 0.8), { yoff: yo(pt), pri, x4: [15, r(), 0.3, h], H: h, base: lo });
    const onion = (pt, rw, h, y = 0) => add('onion', pt[0], pt[1], r() * TAU, [rw, h, rw], stone, dome, { yoff: yo(pt) + y, pri: 1.9, rad: rw, x4: [15.5, r(), 0.3, h * 0.45] });
    take(x, z, fx, fz, d / 2 + 0.004, w / 2 + 0.004, 3);
    let signY = lo + G0 + ST * 1.5, signW = w * 0.34;
    if (q < 0.4) {                                                 // a palace: two wings on the street, a great dome between and behind
      const H = G0 + ST * (2 + Math.floor(r() * 2));
      for (const sd of [-1, 1]) block(P(d / 2 - 0.045, sd * w * 0.3), w * 0.4, 0.09, H);
      const rw = Math.min(w * 0.56, d * 0.8), rh = rw * (1.05 + r() * 0.3);
      add('drum', ...P(-d * 0.08, 0), r() * TAU, [rw, rh, rw], stone, dome, { yoff: yo(P(-d * 0.08, 0)), pri: 2.4, rad: rw * 0.6, x4: [15.5, r(), 0.3, FWT.drum * rh] });
      add('portico', ...P(d / 2 - 0.03, 0), yaw, [w * 0.2, G0 * 1.4, 0.05], stone, dome, { yoff: yo(P(d / 2 - 0.03, 0)), pri: 1.4, x4: [15, r(), 0.3, 0] });
      signY = lo + G0 * 1.5 + 0.004; signW = w * 0.22;
      if (r() < 0.6) for (const sd of [-1, 1]) onion(P(d / 2 - 0.02, sd * (w / 2 - 0.02)), 0.032, 0.07, H);
    } else if (q < 0.72) {                                         // a tower on a podium, crowned by an onion dome
      const Hp = G0 + ST, Ht = G0 + ST * (6 + Math.floor(r() * 4)), tw = Math.min(w * 0.5, d * 0.55);
      block(P(d * 0.18, 0), w * 0.96, d * 0.6, Hp, 1.4);
      block(P(-d * 0.2, 0), tw, tw, Ht, 2.4);
      onion(P(-d * 0.2, 0), tw * 0.62, tw * 0.9, Ht + 0.004);
      signY = lo + Hp + 0.004; signW = w * 0.5;
    } else {                                                       // a great drum ringed with lights under a dome, towers at its corners
      const rw = Math.min(w, d) * 0.92, rh = rw * (0.75 + r() * 0.2);
      add('drum', ...P(0, 0), r() * TAU, [rw, rh, rw], stone, dome, { yoff: yo(P(0, 0)), pri: 2.4, rad: rw * 0.6, x4: [15.5, r(), 0.3, FWT.drum * rh] });
      for (const sd of [-1, 1]) onion(P(d / 2 - 0.03, sd * (w / 2 - 0.03)), 0.04, 0.11);
      signY = lo + rh * 0.42; signW = rw * 0.5;
    }
    // the big sign over the way in, facing the street
    const sp = P(d / 2 + 0.006, 0); sign(sp[0], sp[1], yaw, signY, signW, signW * (0.55 + r() * 0.3), 2.0);
  }

  function after() {
    const F = fort.at;
    // ---- the camp: tents in blocks on the rest of the fort's borough, beyond a drill field round the glacis
    for (const Q of Z) if (Q.f.includes('camp') && F) {
      const fx = F.fx, fz = F.fz, sx = F.sx, sz = F.sz, A = Q.zn.a + api.GROW, B = Q.zn.b + api.GROW, ext = Math.hypot(A, B);
      const TX = 0.03, TZ = 0.036, field = F.D / 2 + 0.08;
      let n = 0;
      for (let a = -ext; a <= ext; a += TZ) {
        const row = Math.round((a + ext) / TZ);
        if (row % 4 === 3) continue;                                // a lane after every three rows
        for (let s = -ext; s <= ext; s += TX) {
          const col = Math.round((s + ext) / TX); if (col % 6 === 5) continue;
          const x = Q.zn.x + fx * a + sx * s, z = Q.zn.z + fz * a + sz * s;
          if (Math.hypot(x - F.cx, z - F.cz) < field || !owns(Q, x, z) || !Q.F.inside(...Q.loc(x, z), 0.02) || occAt(x, z) !== 0 || wet(x, z)) continue;
          if (!isFree(x, z, fx, fz, 0.014, 0.012)) continue;
          const big = (row % 4 === 0 && col % 6 === 0);
          if (big) fix('tent', x, z, r() * TAU, [0.03, 0.026, 0.03], canvas, canvas, { far: 2.0 });
          else fix('atent', x, z, alongTo(sx, sz) + (row % 2 ? Math.PI : 0), [0.017, 0.011, 0.015], canvas, canvas.map((c) => c * (0.95 + r() * 0.06)), { far: 1.7 });
          take(x, z, fx, fz, 0.011, 0.01, 2); n++;
        }
      }
      // wagons drawn up in lines at the camp's edge
      for (let k = 0; k < 10; k++) {
        const s = (k - 4.5) * 0.034, a = field - 0.04, x = F.cx + fx * a + sx * s, z = F.cz + fz * a + sz * s;
        if (!owns(Q, x, z) || occAt(x, z) > 1 || wet(x, z)) continue;
        fix('wagon', x, z, alongTo(sx, sz), [0.028, 0.02, 0.016], L.wood, canvas, { far: 1.8 });
      }
    }
    // ---- the supply train coming up the main road to the fort's gate
    if (F) {
      const Q = F.Q, hub = Q.hub;
      let best = null;
      for (const st of api.streetsList()) if (st.kind === 'main' && st.p.length > 3) {
        const e = st.p[st.p.length - 1], s0 = st.p[0], d = Math.min(Math.hypot(e[0] - hub[0], e[1] - hub[1]), Math.hypot(s0[0] - hub[0], s0[1] - hub[1]));
        if (d < 0.05 && (!best || api.polyLen(st.p) > api.polyLen(best.p))) best = st;
      }
      if (best) {
        const p = Math.hypot(best.p[0][0] - hub[0], best.p[0][1] - hub[1]) < 0.05 ? best.p : best.p.slice().reverse(), cum = [0];
        for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
        for (let s = 0.12, k = 0; s < Math.min(cum[cum.length - 1] - 0.05, 0.75) && k < 12; s += 0.04, k++) {
          const a = api.along(p, cum, s), x = a[0] - a[3] * 0.008, z = a[1] + a[2] * 0.008;
          fix('wagon', x, z, alongTo(-a[2], -a[3]), [0.028, 0.02, 0.016], L.wood, canvas, { far: 1.8 });
        }
      }
    }
    // ---- windmills in the open just beyond the borough's far edge, sails to the wind
    for (const Q of Z) if (Q.f.includes('windmills')) {
      const out = api.outline(Q.zn, -(api.GROW + 0.07), 24), spots = [];
      out.sort((p, q) => Math.hypot(q[0] - api.cx0, q[1] - api.cz0) - Math.hypot(p[0] - api.cx0, p[1] - api.cz0));
      for (const p of out) {
        if (spots.length >= 5) break;
        if (spots.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.2)) continue;
        const sp = siteNear(p[0], p[1], 1, 0, 0.05, 0.05, 0.1); if (!sp || ownAt(sp[0], sp[1]) >= 0) continue;
        spots.push(sp); clear.push([sp[0], sp[1], 0.08]);
        const h = 0.24 + r() * 0.04;
        add('windmill', sp[0], sp[1], faceTo(-0.5, -0.86) + (r() - 0.5) * 0.4, [h * WINDMILL_W, h, h * WINDMILL_W], L.mill || L.white, pickc(L.tile), { pri: 1.7, rad: 0.04, x4: [13, r(), 0, 0] });
        take(sp[0], sp[1], 1, 0, 0.04, 0.04, 3);
      }
    }
    // ---- kilns in the bug folk's works, smoking
    for (const Q of Z) if (Q.f.includes('kilns')) {
      const n = Math.max(3, Math.round(Q.zn.a * Q.zn.b * 20)), sub = Q.sub || {};
      for (let k = 0; k < n; k++) {
        const u = (r() * 2 - 1) * Q.zn.a, v = (r() * 2 - 1) * Q.zn.b, [x, z] = Q.F.out(u, v);
        if (wet(x, z) || !owns(Q, x, z)) continue;
        const sp = siteNear(x, z, 1, 0, 0.026, 0.026, 0.12, Q); if (!sp) continue;
        const h = 0.07 + r() * 0.04, w = 0.05 + r() * 0.012, col = pickc(sub.stone || L.stone).map((c) => c * 0.82);
        add('hive2', sp[0], sp[1], r() * TAU, [w, h, w], col, col, { pri: 1.4, x4: [12.5, r(), 0.6, h] });
        take(sp[0], sp[1], 1, 0, 0.026, 0.026, 2);
        smoke.push([sp[0], hAt(sp[0], sp[1]) + h, sp[1], r()]);
      }
    }
    // ---- the strips: palms down both sides (graphics level: avenue trees), gamblers milling on the pavements, signs on the smaller houses
    for (const st of api.streetsList()) if (st.strip) {
      const p = st.p, cum = cumOf(p), len = cum[cum.length - 1];
      for (let s = 0.02; s < len - 0.02; s += 0.05) for (const sd of [-1, 1]) {
        const a = api.along(p, cum, s), x = a[0] - a[3] * sd * (st.hw + 0.006), z = a[1] + a[2] * sd * (st.hw + 0.006);
        if (wet(x, z) || occAt(x, z) > 1) continue;
        fix('palm', x, z, r() * TAU, [0.03, 0.05, 0.03], [0.42, 0.33, 0.22], [0.22, 0.42, 0.18], { far: 1.9, lv: 'avenueTrees' });
      }
      for (let s = 0.03; s < len - 0.03; s += 0.035) {
        const a = api.along(p, cum, s), o = (r() * 2 - 1) * (st.hw - 0.006), x = a[0] - a[3] * o, z = a[1] + a[2] * o;
        if (r() < 0.35) continue;
        fix('crowd', x, z, r() * TAU, [0.03, 0.01, 0.03], pickc(C.robes || [[0.45, 0.10, 0.16]]), pickc(C.robes || [[0.62, 0.48, 0.30]]), { far: 1.4 });
      }
    }
    for (const o of api.housesList()) if (o.zone && o.zone.f.includes('strip') && o.front && r() < 0.4) {
      const [fx, fz] = o.front, x = o.x + fx * (o.s[2] / 2 + 0.003), z = o.z + fz * (o.s[2] / 2 + 0.003);
      sign(x, z, faceTo(fx, fz), o.base + o.H * 0.55, Math.min(o.s[0] * 0.6, 0.045), 0.03, 1.8);
    }
    // ---- soldiers: drilling in the fort's yard, marching in columns down the garrison's main streets
    if (F) {
      for (let k = 0; k < 4; k++) {
        const p = F.L2W((k % 2 ? 1 : -1) * 0.12, (k < 2 ? -0.06 : 0.1)), dir = k % 2 ? 1 : -1;
        fix('troop', ...p, alongTo(F.sx * dir, F.sz * dir), [0.05, 0.012, 0.024], L.coat || [0.16, 0.22, 0.46], [0.10, 0.09, 0.08], { yoff: F.lo - hAt(...p), far: 1.6 });
      }
      for (const st of api.streetsList()) if (st.kind === 'main' && !st.strip) {
        const p = st.p, cum = cumOf(p), len = cum[cum.length - 1];
        for (let s = 0.1 + r() * 0.2; s < len - 0.08; s += 0.35 + r() * 0.3) {
          const a = api.along(p, cum, s), Q = api.zoneAt(a[0], a[1]); if (!Q || Q.sub) continue;
          const sd = r() < 0.5 ? 1 : -1;
          fix('troop', a[0], a[1], alongTo(a[2] * sd, a[3] * sd), [0.05, 0.012, 0.024], L.coat || [0.16, 0.22, 0.46], [0.10, 0.09, 0.08], { far: 1.5 });
        }
      }
    }
    // ---- banners on poles along the main streets of a people who fly them so (`poles`)
    for (const st of api.streetsList()) if (st.kind === 'main' && !st.strip) {
      const p = st.p, cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      for (let s = 0.06; s < cum[cum.length - 1] - 0.03; s += 0.14) {
        const a = api.along(p, cum, s), Q = api.zoneAt(a[0], a[1]); if (!Q || !Q.sub || !Q.sub.poles) continue;
        const sd = r() < 0.5 ? -1 : 1, x = a[0] - a[3] * sd * (st.hw + 0.006), z = a[1] + a[2] * sd * (st.hw + 0.006);
        if (occAt(x, z) <= 1 && !wet(x, z)) pole(x, z, 0.08, Q.sub.flag, 1.9);
      }
    }
  }
  return { landmarks, boulevards, streets, after, has };
}
