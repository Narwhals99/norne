// The stone look: a grand capital of pale limestone (kit.js LOOKS entries with `layout: 'stone'`). Where kit.js builds a crowded
// timber town of winding streets, this builds a planned city: each borough on a street grid of its own turned to its own axis,
// avenues from the bridges and the roads in to the boroughs' hearts, squares with fountains, the gaps between boroughs built up
// too, stone embankments wherever the city meets the water, and landmarks with models of their own (a domed seat of government
// on a podium, a stone stadium, domed churches and bell towers, grand bridges, a lighthouse, cranes and big ships at the docks).
// A borough may belong to another people (`lk`): it then builds in that people's own way. Painted detail (arcades, arched
// windows, tile friezes, flowers on the balconies, brickwork) is drawn by the building shader in towns.js from each building's
// style (x4[0]: 3 arcaded stone, 4 stone with doors and shop fronts, 5 brick, 6 a banner, 7 plain plaster, 8 tiers of arches, and
// more below; + 0.5 for a ribbed dome) and wall top (x4[3], world units). A frontier garrison's own pieces (a star fort, a camp, a
// casino strip, the bug folk's clay town) come from kitfort.js; a golden republic's (its forum, turbines, mirrors, water wheels)
// from kitgold.js. Nothing here knows any place by name.
import { rng, strSeed, NOISE, LIGHT } from './util.js';
import { Build } from './trees.js';
import { frame, outline } from './cities.js';
import { LOOKS, faceTo, alongTo, pick, STOREY, sides, gable, spline, meander, polyLen, along } from './kit.js';
import { fortFeatures, fortModels, FWT, WINDMILL_HUB } from './kitfort.js';
import { royalFeatures, royalModels, RWT } from './kitroyal.js';
import { goldFeatures, goldModels, GWT, goldFS } from './kitgold.js';

const TAU = Math.PI * 2;
export const G0 = 0.046, ST = 0.036;                             // a stone house's ground floor and upper floors, world units (the shader paints the same)

// ---- models: parts 0 wall, 1 roof, 2 dark, 3 trim stone. Front +z, width x, up y ------------------------------------------------
// a hipped roof over a rectangle (half sizes hw across x, hd along z) from y0 up to a ridge along x of half length rd at y1
function hip(b, hw, hd, y0, y1, rd, part = 1) {
  b.quad([-hw, y0, hd], [hw, y0, hd], [rd, y1, 0], [-rd, y1, 0], part);
  b.quad([hw, y0, -hd], [-hw, y0, -hd], [-rd, y1, 0], [rd, y1, 0], part);
  b.tri([hw, y0, hd], [hw, y0, -hd], [rd, y1, 0], part);
  b.tri([-hw, y0, -hd], [-hw, y0, hd], [-rd, y1, 0], part);
}
// walls facing inwards (a courtyard)
function inner(b, x0, y0, z0, x1, y1, z1, part) {
  b.quad([x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], part);
  b.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], part);
  b.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], part);
  b.quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], part);
}
// a cone or band seen from inside (a stadium's stands)
function bowl(b, r0, y0, r1, y1, seg, part) {
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
    b.quad([Math.cos(a0) * r0, y0, Math.sin(a0) * r0], [Math.cos(a1) * r0, y0, Math.sin(a1) * r0], [Math.cos(a1) * r1, y1, Math.sin(a1) * r1], [Math.cos(a0) * r1, y1, Math.sin(a0) * r1], part);
  }
}
// a flat ring (annulus) facing up
function ring(b, r0, r1, y, seg, part) {
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
    b.quad([Math.cos(a0) * r1, y, Math.sin(a0) * r1], [Math.cos(a0) * r0, y, Math.sin(a0) * r0], [Math.cos(a1) * r0, y, Math.sin(a1) * r0], [Math.cos(a1) * r1, y, Math.sin(a1) * r1], part);
  }
}
// a dome: quarter circle of radius R from y0 up h, in bands
function dome(b, R, y0, h, seg, bands, part, top = 0) {
  for (let k = 0; k < bands; k++) {
    const p0 = k / bands * Math.PI / 2, p1 = (k + 1) / bands * Math.PI / 2;
    const r0 = Math.max(top, R * Math.cos(p0)), r1 = k === bands - 1 ? top : Math.max(top, R * Math.cos(p1));
    b.tube(r0, y0 + h * Math.sin(p0), r1, y0 + h * Math.sin(p1), seg, part);
  }
}
const column = (b, x, z, w, y0, y1, part = 3) => sides(b, x - w / 2, y0, z - w / 2, x + w / 2, y1, z + w / 2, part);

// wall top of each model (model units): the shader paints floors up to it and the frieze under it
export const WT = { town: 0.84, villa: 0.84, terrace: 0.9, palazzo: 0.86, campanile: 0.74, church: 0.40, rotunda: 0.38, shed: 0.7, skybridge: 0.75, temple: 0.62, ...FWT, ...RWT, ...GWT };

export function stoneModels() {
  const M = {};
  let b = new Build();                                           // town house: a cornice and a low hipped roof of tiles
  sides(b, -0.5, 0, -0.5, 0.5, 0.84, 0.5, 0); sides(b, -0.535, 0.84, -0.535, 0.535, 0.885, 0.535, 3);
  hip(b, 0.535, 0.535, 0.885, 1.0, 0.14);
  M.town = b; M.villa = b;
  b = new Build();                                               // a flat roof behind a parapet: palace wings, mills, the houses of the hill folk
  sides(b, -0.5, 0, -0.5, 0.5, 0.9, 0.5, 0); sides(b, -0.52, 0.9, -0.52, 0.52, 1.0, 0.52, 3);
  inner(b, -0.46, 0.94, -0.46, 0.46, 1.0, 0.46, 3);
  b.quad([-0.52, 1, 0.52], [0.52, 1, 0.52], [0.46, 1, 0.46], [-0.46, 1, 0.46], 3); b.quad([0.52, 1, -0.52], [-0.52, 1, -0.52], [-0.46, 1, -0.46], [0.46, 1, -0.46], 3);
  b.quad([0.52, 1, 0.52], [0.52, 1, -0.52], [0.46, 1, -0.46], [0.46, 1, 0.46], 3); b.quad([-0.52, 1, -0.52], [-0.52, 1, 0.52], [-0.46, 1, 0.46], [-0.46, 1, -0.46], 3);
  b.quad([-0.46, 0.94, 0.46], [0.46, 0.94, 0.46], [0.46, 0.94, -0.46], [-0.46, 0.94, -0.46], 1);
  M.terrace = b;
  b = new Build();                                               // palazzo: four ranges round a courtyard under one hipped roof
  sides(b, -0.5, 0, -0.5, 0.5, 0.86, 0.5, 0); inner(b, -0.2, 0, -0.2, 0.2, 0.86, 0.2, 0); sides(b, -0.53, 0.86, -0.53, 0.53, 0.9, 0.53, 3);
  {
    const o = 0.53, m = 0.36, i = 0.2, y0 = 0.9, y1 = 1.0;
    b.quad([-o, y0, o], [o, y0, o], [m, y1, m], [-m, y1, m], 1); b.quad([o, y0, -o], [-o, y0, -o], [-m, y1, -m], [m, y1, -m], 1);
    b.quad([o, y0, o], [o, y0, -o], [m, y1, -m], [m, y1, m], 1); b.quad([-o, y0, -o], [-o, y0, o], [-m, y1, m], [-m, y1, -m], 1);
    b.quad([-m, y1, m], [m, y1, m], [i, y0, i], [-i, y0, i], 1); b.quad([m, y1, -m], [-m, y1, -m], [-i, y0, -i], [i, y0, -i], 1);
    b.quad([m, y1, m], [m, y1, -m], [i, y0, -i], [i, y0, i], 1); b.quad([-m, y1, -m], [-m, y1, m], [-i, y0, i], [-i, y0, -i], 1);
    b.quad([-i, 0.004, i], [i, 0.004, i], [i, 0.004, -i], [-i, 0.004, -i], 3);
  }
  M.palazzo = b;
  b = new Build();                                               // bell tower: shaft, open belfry, cornice, pyramid roof
  sides(b, -0.5, 0, -0.5, 0.5, 0.88, 0.5, 0); sides(b, -0.56, 0.88, -0.56, 0.56, 0.92, 0.56, 3);
  b.tri([-0.56, 0.92, 0.56], [0.56, 0.92, 0.56], [0, 1, 0], 1); b.tri([0.56, 0.92, -0.56], [-0.56, 0.92, -0.56], [0, 1, 0], 1);
  b.tri([0.56, 0.92, 0.56], [0.56, 0.92, -0.56], [0, 1, 0], 1); b.tri([-0.56, 0.92, -0.56], [-0.56, 0.92, 0.56], [0, 1, 0], 1);
  M.campanile = b;
  b = new Build();                                               // domed church: nave along z, transept, drum, ribbed dome, lantern
  sides(b, -0.2, 0, -0.5, 0.2, 0.40, 0.5, 0); gable(b, 0.2, 0.40, 0.56, 0.23, 0.52, 0.5);
  sides(b, -0.42, 0, -0.18, 0.42, 0.40, 0.18, 0); hip(b, 0.44, 0.2, 0.40, 0.53, 0.3);
  b.tube(0.16, 0.40, 0.16, 0.6, 12, 0); b.tube(0.18, 0.6, 0.18, 0.62, 12, 3); dome(b, 0.17, 0.62, 0.24, 12, 4, 1, 0.035);
  b.tube(0.04, 0.86, 0.04, 0.93, 8, 0); b.tube(0.05, 0.93, 0, 1.0, 8, 1);
  b.quad([-0.06, 0, 0.501], [0.06, 0, 0.501], [0.06, 0.2, 0.501], [-0.06, 0.2, 0.501], 2);
  M.church = b;
  b = new Build();                                               // the great rotunda: a ring of columns round a drum, an attic, a ribbed dome and a lantern
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; column(b, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.04, 0.02, 0.36); }
  b.tube(0.42, 0, 0.42, 0.40, 20, 0); b.tube(0.55, 0, 0.55, 0.02, 20, 3); b.disc(0.55, 0.02, 20, 3);
  b.tube(0.55, 0.36, 0.55, 0.42, 20, 3); ring(b, 0.40, 0.55, 0.42, 20, 3);
  b.tube(0.40, 0.42, 0.40, 0.52, 20, 0); b.tube(0.42, 0.52, 0.42, 0.54, 20, 3);
  dome(b, 0.40, 0.54, 0.33, 20, 6, 1, 0.06);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; column(b, Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0.016, 0.87, 0.94); }
  b.tube(0.05, 0.87, 0.05, 0.94, 8, 2); b.tube(0.08, 0.94, 0.0, 1.0, 8, 1);
  M.rotunda = b;
  b = new Build();                                               // a temple front: steps, six columns, entablature, pediment
  sides(b, -0.5, 0, -0.5, 0.5, 0.08, 0.5, 3); b.quad([-0.5, 0.08, 0.5], [0.5, 0.08, 0.5], [0.5, 0.08, -0.5], [-0.5, 0.08, -0.5], 3);
  for (let i = 0; i < 6; i++) column(b, -0.42 + i * 0.168, 0.36, 0.07, 0.08, 0.72);
  for (const x of [-0.42, 0.42]) column(b, x, -0.1, 0.07, 0.08, 0.72);
  sides(b, -0.5, 0.72, -0.5, 0.5, 0.82, 0.5, 3); gable(b, 0.5, 0.82, 1.0, 0.53, 0.53, 0.5);
  M.portico = b;
  b = new Build();                                               // a temple all round: podium, columns on every side, a cella inside, pediments both ends
  sides(b, -0.5, 0, -0.5, 0.5, 0.14, 0.5, 3); b.quad([-0.5, 0.14, 0.5], [0.5, 0.14, 0.5], [0.5, 0.14, -0.5], [-0.5, 0.14, -0.5], 3);
  for (let i = 0; i < 6; i++) { const x = -0.42 + i * 0.168; column(b, x, 0.44, 0.06, 0.14, 0.62); column(b, x, -0.44, 0.06, 0.14, 0.62); }
  for (let i = 1; i < 5; i++) { const z = -0.44 + i * 0.176; column(b, -0.42, z, 0.06, 0.14, 0.62); column(b, 0.42, z, 0.06, 0.14, 0.62); }
  sides(b, -0.3, 0.14, -0.32, 0.3, 0.62, 0.32, 0); sides(b, -0.5, 0.62, -0.5, 0.5, 0.72, 0.5, 3); gable(b, 0.5, 0.72, 1.0, 0.53, 0.53, 0.5);
  M.temple = b;
  b = new Build();                                               // a stone stadium: arcaded outer wall, stands sloping to the field, a top ring
  b.tube(0.5, 0, 0.5, 0.78, 28, 0); b.tube(0.52, 0.78, 0.52, 0.86, 28, 3); ring(b, 0.44, 0.52, 0.86, 28, 3);
  bowl(b, 0.28, 0.12, 0.44, 0.86, 28, 1); bowl(b, 0.28, 0.0, 0.28, 0.12, 28, 3);
  M.colosseum = b;
  b = new Build(); b.disc(0.5, 0, 24, 0); M.oval = b;            // a stadium's field, or a lawn
  b = new Build();                                               // warehouse: long, low gable to the front, a big door
  sides(b, -0.5, 0, -0.5, 0.5, 0.7, 0.5, 0); gable(b, 0.5, 0.7, 1.0, 0.54, 0.52, 0.5);
  b.quad([-0.2, 0, 0.502], [0.2, 0, 0.502], [0.2, 0.42, 0.502], [-0.2, 0.42, 0.502], 2);
  M.shed = b;
  b = new Build();                                               // a factory chimney, tapering, a dark band at the top
  b.tube(0.5, 0, 0.36, 0.92, 8, 3); b.tube(0.42, 0.92, 0.42, 1.0, 8, 2);
  M.stack = b;
  b = new Build();                                               // a covered bridge between upper floors across a street (along x)
  sides(b, -0.5, 0, -0.5, 0.5, 0.75, 0.5, 0); hip(b, 0.52, 0.55, 0.75, 1.0, 0.5);
  b.quad([-0.5, 0, -0.5], [0.5, 0, -0.5], [0.5, 0, 0.5], [-0.5, 0, 0.5], 3);
  M.skybridge = b;
  b = new Build();                                               // a hanging banner (front +z) under a rod
  b.quad([-0.5, 0, 0.02], [0.5, 0, 0.02], [0.5, 0.97, 0.02], [-0.5, 0.97, 0.02], 0); b.quad([0.5, 0, -0.02], [-0.5, 0, -0.02], [-0.5, 0.97, -0.02], [0.5, 0.97, -0.02], 0);
  sides(b, -0.56, 0.96, -0.08, 0.56, 1.0, 0.08, 2);
  M.banner = b;
  b = new Build();                                               // a striped awning over a shop front (the wall at z = 0)
  b.quad([-0.5, 0.25, 1], [0.5, 0.25, 1], [0.5, 1, 0], [-0.5, 1, 0], 1); b.quad([-0.5, 0, 1], [0.5, 0, 1], [0.5, 0.25, 1], [-0.5, 0.25, 1], 1);
  M.awning = b;
  b = new Build();                                               // a statue on a plinth
  sides(b, -0.5, 0, -0.5, 0.5, 0.45, 0.5, 3); b.quad([-0.5, 0.45, 0.5], [0.5, 0.45, 0.5], [0.5, 0.45, -0.5], [-0.5, 0.45, -0.5], 3);
  b.tube(0.24, 0.45, 0.16, 0.9, 6, 1); b.tube(0.14, 0.9, 0.0, 1.0, 6, 1);
  M.statue = b;
  b = new Build();                                               // a victory column: base, shaft, capital, a gilded figure
  b.tube(0.5, 0, 0.5, 0.1, 8, 3); b.tube(0.3, 0.1, 0.25, 0.84, 8, 3); b.tube(0.36, 0.84, 0.36, 0.88, 8, 3); b.tube(0.18, 0.88, 0.04, 1.0, 6, 1);
  M.column = b;
  b = new Build();                                               // lighthouse: a tapering tower, a gallery, the lamp room, a cap
  b.tube(0.5, 0, 0.34, 0.78, 10, 3); b.tube(0.46, 0.78, 0.46, 0.81, 10, 3); b.disc(0.46, 0.81, 10, 3);
  b.tube(0.28, 0.81, 0.28, 0.92, 10, 0); b.tube(0.34, 0.92, 0.0, 1.0, 10, 1);
  M.lighthouse = b;
  b = new Build();                                               // a big merchant ship, bow to +x: three masts, square sails
  {
    const P = (x, y, z) => [x, y, z];
    const hb = [[0.5, 0.17, 0], [0.36, 0.0, 0]], st = 0.16;
    b.quad(P(-0.46, 0, 0.11), P(0.3, 0, 0.13), P(0.3, st, 0.17), P(-0.46, 0.2, 0.15), 0); b.quad(P(0.3, 0, -0.13), P(-0.46, 0, -0.11), P(-0.46, 0.2, -0.15), P(0.3, st, -0.17), 0);
    b.quad(P(0.3, 0, 0.13), hb[1], hb[0], P(0.3, st, 0.17), 0); b.quad(hb[1], P(0.3, 0, -0.13), P(0.3, st, -0.17), hb[0], 0);
    b.quad(P(-0.46, 0, -0.11), P(-0.46, 0, 0.11), P(-0.46, 0.2, 0.15), P(-0.46, 0.2, -0.15), 0);
    b.quad(P(-0.46, 0.15, 0.15), P(0.3, 0.13, 0.17), P(0.3, 0.13, -0.17), P(-0.46, 0.15, -0.15), 2); b.tri(P(0.3, 0.13, 0.17), hb[0], P(0.3, 0.13, -0.17), 2);
    sides(b, -0.46, 0.15, -0.14, -0.28, 0.27, 0.14, 0);
    for (const [x, h] of [[-0.2, 0.86], [0.06, 0.98], [0.3, 0.8]]) {
      sides(b, x - 0.012, 0.13, -0.012, x + 0.012, h, 0.012, 2);
      for (const [y0, y1, w] of [[0.3, 0.52, 0.2], [0.56, h - 0.08, 0.15]]) { b.quad([x + 0.02, y0, -w], [x + 0.02, y0, w], [x + 0.03, y1, w * 0.85], [x + 0.03, y1, -w * 0.85], 1); b.quad([x + 0.02, y0, w], [x + 0.02, y0, -w], [x + 0.03, y1, -w * 0.85], [x + 0.03, y1, w * 0.85], 1); }
    }
  }
  M.bigship = b;
  b = new Build();                                               // a clay tower of the bug folk: a rounded cone
  b.tube(0.5, 0, 0.44, 0.45, 8, 0); b.tube(0.44, 0.45, 0.26, 0.84, 8, 0); b.tube(0.26, 0.84, 0.0, 1.0, 8, 0);
  M.hive = b;
  b = new Build();                                               // a beach parasol
  b.tube(0.04, 0, 0.04, 0.7, 4, 2); b.tube(0.5, 0.62, 0.0, 0.8, 8, 1);
  M.parasol = b;
  b = new Build();                                               // a bandstand: platform, eight posts, a little dome
  b.tube(0.5, 0, 0.5, 0.08, 8, 3); b.disc(0.5, 0.08, 8, 3);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.39; column(b, Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.05, 0.08, 0.58); }
  b.tube(0.5, 0.58, 0.5, 0.64, 8, 3); dome(b, 0.48, 0.64, 0.36, 8, 3, 1);
  M.pavilion = b;
  b = new Build();                                               // a towering redwood
  b.tube(0.09, 0, 0.05, 0.5, 6, 2); b.tube(0.34, 0.22, 0.0, 1.0, 7, 1); b.tube(0.27, 0.48, 0.0, 1.0, 7, 1, 0, 0, 0, 0, 0.45);
  M.redwood = b;
  b = new Build();                                               // a flight of steps up to a podium (rising to the back, -z)
  for (let i = 0; i < 4; i++) sides(b, -0.5, 0, -0.5, 0.5, (i + 1) / 4, 0.5 - i / 4, 3);
  for (let i = 0; i < 4; i++) b.quad([-0.5, (i + 1) / 4, 0.5 - i / 4], [0.5, (i + 1) / 4, 0.5 - i / 4], [0.5, (i + 1) / 4, 0.25 - i / 4], [-0.5, (i + 1) / 4, 0.25 - i / 4], 3);
  M.steps = b;
  M.bridge5 = grandBridge();
  return Object.assign(M, fortModels(), royalModels(), goldModels());
}
// a stone bridge of five arches with cutwaters on the piers: x runs across the river (-0.5 to 0.5), the deck is 1 above the water
function grandBridge() {
  const b = new Build(), N = 48, piers = [-0.24, -0.08, 0.08, 0.24], pw = 0.028, ends = 0.42, crown = 0.62;
  const spans = [[-ends, piers[0] - pw]]; for (let i = 0; i < piers.length - 1; i++) spans.push([piers[i] + pw, piers[i + 1] - pw]); spans.push([piers[piers.length - 1] + pw, ends]);
  const under = (x) => {
    for (const [a, c] of spans) if (x > a && x < c) { const m = (a + c) / 2, s = (c - a) / 2, t = (x - m) / s; return crown * Math.sqrt(Math.max(0, 1 - t * t)) * (0.75 + 0.25 * (1 - Math.abs(m) * 2)); }
    return -0.6;
  };
  const xs = []; for (let i = 0; i <= N; i++) xs.push(-0.5 + i / N);
  for (const [a, c] of spans) xs.push(a + 1e-4, c - 1e-4);
  xs.sort((p, q) => p - q);
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i], x1 = xs[i + 1]; if (x1 - x0 < 1e-5) continue;
    const u0 = under(x0), u1 = under(x1);
    b.quad([x0, u0, 0.5], [x1, u1, 0.5], [x1, 1, 0.5], [x0, 1, 0.5], 3);
    b.quad([x1, u1, -0.5], [x0, u0, -0.5], [x0, 1, -0.5], [x1, 1, -0.5], 3);
    if (u0 > -0.5 || u1 > -0.5) b.quad([x0, u0, -0.5], [x1, u1, -0.5], [x1, u1, 0.5], [x0, u0, 0.5], 3);
  }
  for (const p of piers) for (const sg of [-1, 1]) {                        // cutwaters: pointed buttresses up to the deck
    const z = 0.5 * sg, tip = [p, 0.78, z + 0.22 * sg];
    b.tri([p - pw, -0.6, z], [p + pw, -0.6, z], tip, 3); b.tri([p + pw, -0.6, z], [p + pw, 0.78, z], tip, 3); b.tri([p - pw, 0.78, z], [p - pw, -0.6, z], tip, 3);
    if (sg < 0) { b.tri([p + pw, -0.6, z], [p - pw, -0.6, z], tip, 3); }
  }
  b.quad([-0.5, 1, 0.42], [0.5, 1, 0.42], [0.5, 1, -0.42], [-0.5, 1, -0.42], 0);
  b.box(-0.5, 1, 0.42, 0.5, 1.22, 0.5, 3); b.box(-0.5, 1, -0.5, 0.5, 1.22, -0.42, 3);
  return b;
}

// ---- the layout ---------------------------------------------------------------------------------------------------------------
// building kinds: street grid pitch across (pv) and along (pu) a borough, street half width, house width, depth and floors, the share of
// palazzi, the models, the gap between houses, the setback from the street
const KINDS = {
  grand: { pv: 0.31, pu: 0.44, hw: 0.013, w: [0.07, 0.1], d: [0.07, 0.14], fl: [4, 5], pal: 0.3, m: [['town', 0.55], ['terrace', 0.45]], gap: 0 },
  dense: { pv: 0.28, pu: 0.4, hw: 0.012, w: [0.06, 0.09], d: [0.065, 0.13], fl: [3, 5], pal: 0.07, m: [['town', 0.72], ['terrace', 0.28]], gap: 0 },
  homes: { pv: 0.26, pu: 0.38, hw: 0.011, w: [0.06, 0.09], d: [0.06, 0.1], fl: [2, 3], pal: 0, m: [['town', 0.85], ['terrace', 0.15]], gap: 0.006, yard: 0.02 },
  villas: { rings: true, pitch: 0.3, hw: 0.011, w: [0.08, 0.11], d: [0.07, 0.1], fl: [2, 3], pal: 0, m: [['villa', 1]], gap: 0.05, back: 0.025, yard: 0.04 },
  works: { pv: 0.32, pu: 0.44, hw: 0.014, w: [0.11, 0.2], d: [0.08, 0.15], fl: [2, 4], pal: 0, m: [['terrace', 0.6], ['shed', 0.4]], gap: 0.008 },
  port: { pv: 0.29, pu: 0.44, hw: 0.013, w: [0.12, 0.2], d: [0.07, 0.11], fl: [2, 3], pal: 0, m: [['shed', 0.65], ['town', 0.35]], gap: 0.006 },
  park: { none: true },
  base: { none: true },                                             // an army's ground: its fort and camp (kitfort.js) fill it
  // the poor quarters of an old city: narrow crooked lanes that end in yards, small tall houses pressed together
  warren: { pv: 0.17, pu: 0.21, hw: 0.0075, w: [0.045, 0.07], d: [0.045, 0.08], fl: [2, 4], pal: 0, m: [['town', 0.85], ['terrace', 0.15]], gap: 0, maze: true },
};
const PAVE = { grand: 1, dense: 1, port: 0.9, works: 0.85, homes: 0.5, base: 0.75, warren: 0.35 };   // how much of a borough's open ground is paved
const GROW = 0.32;                                                // ground between boroughs, up to this far out, is built up too

/* One city in the stone look. ctx: { W, bankDist, waterY, G } (G: the graphics level's table, levels.js: banners, avenue trees,
   skybridges). Gives back what layoutKit does. */
/* The distance to the nearest river bank (below zero: in the water), on a raster over the city: a layout asks it hundreds of
   thousands of times and the exact test (towns.js) walks river segments each time. Same rivers, same widths; beyond reach it
   says reach, and outside the raster it asks the exact test. */
function bankRaster(rivers, exact, x0, z0, x1, z1, step = 0.02, reach = 0.6) {
  const nx = Math.ceil((x1 - x0) / step) + 2, nz = Math.ceil((z1 - z0) / step) + 2, d = new Float32Array(nx * nz).fill(reach);
  for (const rv of rivers || []) {
    if (rv.k === 'channel') continue;
    const p = rv.p, n = p.length / 3;
    for (let i = 0; i < n - 1; i++) {
      const ax = p[i * 3], az = p[i * 3 + 1], bx = p[i * 3 + 3], bz = p[i * 3 + 4], hw = (rv.w0 + (rv.w1 - rv.w0) * (i / (n - 1))) / 2, m = hw + reach;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - m - x0) / step)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + m - x0) / step));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - m - z0) / step)), j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz) + m - z0) / step));
      if (i0 > i1 || j0 > j1) continue;
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
      for (let j = j0; j <= j1; j++) {
        const z = z0 + j * step;
        for (let k = i0; k <= i1; k++) {
          const x = x0 + k * step, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), v = Math.hypot(x - ax - dx * t, z - az - dz * t) - hw, q = j * nx + k;
          if (v < d[q]) d[q] = v;
        }
      }
    }
  }
  return (x, z) => {
    const fx = (x - x0) / step, fz = (z - z0) / step, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return exact(x, z);
    const u = fx - i, v = fz - j, q = j * nx + i;
    return (d[q] * (1 - u) + d[q + 1] * u) * (1 - v) + (d[q + nx] * (1 - u) + d[q + nx + 1] * u) * v;
  };
}

export function layoutStone(city, capital, ctx) {
  const L = LOOKS[city.look], { W } = ctx, hAt = W.heightAt, G = ctx.G || {};
  const r = rng(strSeed('stone:' + city.box.join(':')));
  const objs = [], fixed = [], cobbles = [], clear = [], smoke = [], keep = { at: null, parts: [] };
  const wet = (x, z) => hAt(x, z) < 0.015 || bankDist(x, z) < 0.035;
  const wetAt = (x, z) => hAt(x, z) < -0.004 || bankDist(x, z) < -0.02;
  const waterAt = (x, z) => (ctx.waterY ? ctx.waterY(x, z) : 0);
  // ground taken, on a fine raster: 1 street, 2 building, 3 kept clear; and which building stands on a cell
  const pad = 1.0, X0 = city.box[0] - pad, Z0 = city.box[1] - pad, CELL = 0.0125;
  const NX = Math.ceil((city.box[2] - city.box[0] + 2 * pad) / CELL), NZ = Math.ceil((city.box[3] - city.box[1] + 2 * pad) / CELL);
  const occ = new Uint8Array(NX * NZ), who = new Int32Array(NX * NZ);
  const bankDist = bankRaster(ctx.rivers, ctx.bankDist, X0, Z0, X0 + NX * CELL, Z0 + NZ * CELL);
  const cellAt = (x, z) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
  const occAt = (x, z) => { const k = cellAt(x, z); return k < 0 ? 9 : occ[k]; };
  function cells(cx, cz, ux, uz, hl, hw, fn) {
    const ex = Math.abs(ux) * hl + Math.abs(uz) * hw, ez = Math.abs(uz) * hl + Math.abs(ux) * hw;
    const i0 = Math.floor((cx - ex - X0) / CELL), i1 = Math.floor((cx + ex - X0) / CELL), j0 = Math.floor((cz - ez - Z0) / CELL), j1 = Math.floor((cz + ez - Z0) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = X0 + (i + 0.5) * CELL - cx, z = Z0 + (j + 0.5) * CELL - cz, a = x * ux + z * uz, bb = -x * uz + z * ux;
      if (Math.abs(a) > hl || Math.abs(bb) > hw) continue;
      if (fn(i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i) === false) return false;
    }
    return true;
  }
  const isFree = (cx, cz, ux, uz, hl, hw) => cells(cx, cz, ux, uz, hl, hw, (k) => k >= 0 && occ[k] === 0);
  const take = (cx, cz, ux, uz, hl, hw, v, id = 0) => cells(cx, cz, ux, uz, hl, hw, (k) => { if (k >= 0 && occ[k] < v) { occ[k] = v; if (id) who[k] = id; } });
  const takeLine = (p, hw, v) => { for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; take((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / l, (b[1] - a[1]) / l, l / 2 + hw * 0.7, hw, v); } };
  const dryBox = (cx, cz, ux, uz, hl, hw) => { for (const a of [-1, -0.5, 0, 0.5, 1]) for (const bb of [-1, -0.5, 0, 0.5, 1]) if (wet(cx + ux * hl * a - uz * hw * bb, cz + uz * hl * a + ux * hw * bb)) return false; return true; };

  const Z = city.zones.map((zn, i) => {
    const F = frame(zn), c = Math.cos(zn.ang), s = Math.sin(zn.ang);
    return { i, zn, F, g: zn.g || 'homes', f: zn.f || [], sub: (L.sub || {})[zn.lk] || null, loc: (x, z) => [(x - zn.x) * c + (z - zn.z) * s, -(x - zn.x) * s + (z - zn.z) * c], hub: null };
  });
  for (const Q of Z) Q.reach = Math.hypot(Q.zn.a, Q.zn.b);           // no point of a borough is farther than this from its middle
  const edgeDist = (Q, x, z) => { const [u, v] = Q.loc(x, z), rr = Math.min(Q.zn.r, Q.zn.b), qu = Math.abs(u) - (Q.zn.a - rr), qv = Math.abs(v) - (Q.zn.b - rr); return Math.hypot(Math.max(qu, 0), Math.max(qv, 0)) + Math.min(Math.max(qu, qv), 0) - rr; };
  const inZone = (Q, x, z, m = 0) => edgeDist(Q, x, z) < -m;
  // who owns the ground: the borough whose edge is closest, out to GROW beyond the edges (dry ground only). Low shore counts
  // as dry except on beaches and in parks: it becomes paved quayside, open ground in front of the houses
  const soft = (Q) => Q.f.includes('beach') || Q.f.includes('park') || Q.f.includes('strand'), shore = (x, z) => hAt(x, z) < 0.004 || bankDist(x, z) < 0.035;
  const OC = 0.025, ONX = Math.ceil(NX * CELL / OC), ONZ = Math.ceil(NZ * CELL / OC), own = new Int16Array(ONX * ONZ).fill(-1);
  {
    const od = new Float32Array(ONX * ONZ).fill(GROW);                // each borough visits only the cells it can reach
    for (const Q of Z) {
      const m = Q.reach + GROW, i0 = Math.max(0, Math.floor((Q.zn.x - m - X0) / OC)), i1 = Math.min(ONX - 1, Math.floor((Q.zn.x + m - X0) / OC));
      const j0 = Math.max(0, Math.floor((Q.zn.z - m - Z0) / OC)), j1 = Math.min(ONZ - 1, Math.floor((Q.zn.z + m - Z0) / OC));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * ONX + i, d = edgeDist(Q, X0 + (i + 0.5) * OC, Z0 + (j + 0.5) * OC); if (d < od[q]) { od[q] = d; own[q] = Q.i; } }
    }
    for (let j = 0; j < ONZ; j++) for (let i = 0; i < ONX; i++) {
      const q = j * ONX + i; if (own[q] < 0) continue;
      const x = X0 + (i + 0.5) * OC, z = Z0 + (j + 0.5) * OC;
      if (soft(Z[own[q]]) ? wet(x, z) : shore(x, z)) own[q] = -1;
    }
  }
  const ownAt = (x, z) => { const i = Math.floor((x - X0) / OC), j = Math.floor((z - Z0) / OC); return i < 0 || j < 0 || i >= ONX || j >= ONZ ? -1 : own[j * ONX + i]; };
  const zoneAt = (x, z) => { const i = ownAt(x, z); return i >= 0 ? Z[i] : null; };
  const owns = (Q, x, z) => ownAt(x, z) === Q.i;
  const cx0 = Z.reduce((s, Q) => s + Q.zn.x, 0) / Z.length, cz0 = Z.reduce((s, Q) => s + Q.zn.z, 0) / Z.length;
  const wetShare = (ax, az, bx, bz) => { const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.04)); let w = 0; for (let i = 0; i <= n; i++) if (wet(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) w++; return w / (n + 1); };
  const zoneFor = (x, z) => { let best = null, bc = 1e9; for (const Q of Z) { const c = Math.max(0, edgeDist(Q, x, z)) + 4 * wetShare(x, z, Q.zn.x, Q.zn.z); if (c < bc) { bc = c; best = Q; } } return best; };

  const add = (m, x, z, yaw, s, wall, roof, extra = {}) => { const o = { m, x, z, yaw, s, wall, roof, rad: (s[0] + s[2]) / 4 + 0.01, pri: 1, yoff: 0, x4: [4, r(), L.lit, 0], ...extra }; objs.push(o); return o; };
  const fix = (m, x, z, yaw, s, wall, roof, extra = {}) => { const o = { m, x, z, yaw, s, wall, roof, yoff: 0, far: 2.2, x4: [0, r(), 0, 0], ...extra }; fixed.push(o); return o; };
  const part = (m, x, z, yaw, s, wall, roof, x4, yoff = 0) => keep.parts.push({ m, lx: x - keep.at[0], lz: z - keep.at[1], yaw, s, wall, roof, rad: (s[0] + s[2]) / 4, x4, yoff });
  const stoneC = () => pick(L.stone, r), roofC = () => pick(L.tile, r);
  const sx4 = (st, m, h) => [st, r(), L.lit, (WT[m] || 0.84) * h];       // painted style, a seed, lit windows, the wall top
  const ground = (x, z, fx, fz, hl, hw) => { let lo = 1e9, hi = -1e9; for (const a of [-1, 1]) for (const bb of [-1, 1]) { const h = hAt(x + fx * hl * a - fz * hw * bb, z + fz * hl * a + fx * hw * bb); lo = Math.min(lo, h); hi = Math.max(hi, h); } return [lo, hi]; };

  // banners in the land's colours, on a pole or a facade (graphics level: banners)
  const banner = (x, z, yaw, y, w, h, cols, far = 2.0) => fix('banner', x, z, yaw, [w, h, 0.002], cols[0], cols[1], { yoff: y - hAt(x, z), far, x4: [6, r(), cols[2] || 0, 0], lv: 'banners' });
  const pole = (x, z, h, cols, far = 2.2) => {
    fix('block', x, z, 0, [0.0025, h, 0.0025], [0.30, 0.28, 0.26], [0.30, 0.28, 0.26], { far, x4: [0, 0, 0, 0], lv: 'banners' });
    banner(x + 0.0005, z, r() * TAU, hAt(x, z) + h - 0.034, 0.013, 0.032, cols, far);
  };

  // ---- the bridges: grand stone bridges of five arches, a statue at each corner, banners on poles at both ends
  const nodes = [];
  for (const bg of city.bridges) {
    let ux = bg.dx, uz = bg.dz, bs = 1e9;
    for (let k = 0; k < 36; k++) {
      const a = k / 36 * Math.PI, cx = Math.cos(a), cz = Math.sin(a);
      let span = 0; for (const sg of [-1, 1]) { let d = 0; while (d < 0.8 && wet(bg.x + cx * sg * d, bg.z + cz * sg * d)) d += 0.01; span += d; }
      const sc = span + (1 - Math.abs(cx * bg.dx + cz * bg.dz)) * 0.04;
      if (span > 0 && sc < bs) { bs = sc; ux = cx; uz = cz; }
    }
    const half = bg.span / 2;
    const ends = [-1, 1].map((sg) => { let d = half + 0.05; while (d < half + 0.4 && wet(bg.x + ux * sg * d, bg.z + uz * sg * d)) d += 0.02; return [bg.x + ux * sg * d, bg.z + uz * sg * d, d]; });
    const hA = hAt(ends[0][0], ends[0][1]), hB = hAt(ends[1][0], ends[1][1]), wy = Math.max(bg.y, waterAt(bg.x, bg.z));
    const deck = Math.max(wy + 0.075, Math.min(hA, hB) + 0.01), len = ends[0][2] + ends[1][2] + 0.05;
    const mx = bg.x + ux * (ends[1][2] - ends[0][2]) / 2, mz = bg.z + uz * (ends[1][2] - ends[0][2]) / 2;
    add('bridge5', mx, mz, alongTo(ux, uz), [len, deck - wy, 0.1], L.bridge, L.bridge, { yoff: wy - hAt(mx, mz), lock: true, rad: 0.06, x4: [9, r(), 0, 0] });
    take(mx, mz, ux, uz, len / 2, 0.07, 3);
    for (const sg of [-1, 1]) for (const sd of [-1, 1]) {
      const d = len / 2 - 0.012, x = mx + ux * sg * d - uz * sd * 0.043, z = mz + uz * sg * d + ux * sd * 0.043;
      fix('statue', x, z, faceTo(-ux * sg, -uz * sg), [0.012, 0.03, 0.012], L.bridge, L.bronze, { yoff: deck + 0.008 - hAt(x, z), far: 1.6, x4: [9, r(), 0, 0] });
    }
    for (const e of ends) {
      nodes.push({ x: e[0], z: e[1], Q: zoneFor(e[0], e[1]), kind: 'bridge' });
      for (const sd of [-1, 1]) pole(e[0] - uz * sd * 0.07, e[1] + ux * sd * 0.07, 0.09, L.flag);
      take(e[0], e[1], ux, uz, 0.05, 0.09, 3);
    }
  }
  for (const e of city.entries || []) nodes.push({ x: e.x, z: e.z, Q: zoneFor(e.x, e.z), kind: 'entry' });

  // ---- places for landmarks
  // the best spot near (tx, tz) for an oriented box that is dry and free (searching out in rings)
  const siteNear = (tx, tz, ux, uz, hl, hw, reach = 0.5, Q = null) => {
    for (let d = 0; d <= reach; d += 0.025) {
      const n = d === 0 ? 1 : Math.max(6, Math.round(d * TAU / 0.025)), k0 = r() * TAU;
      for (let k = 0; k < n; k++) {
        const a = k0 + k / n * TAU, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d;
        if (Q && !owns(Q, x, z)) continue;
        if (dryBox(x, z, ux, uz, hl, hw) && isFree(x, z, ux, uz, hl, hw)) return [x, z];
      }
    }
    return null;
  };
  const findSpot = (Q, hl, hw, score, m = 0.06) => {
    let best = null; const [ux, uz] = Q.F.dir(1, 0);
    for (let u = -Q.zn.a; u <= Q.zn.a; u += 0.04) for (let v = -Q.zn.b; v <= Q.zn.b; v += 0.04) {
      if (!Q.F.inside(u, v, Math.min(hl, hw) * 0.5 + m)) continue;
      const [x, z] = Q.F.out(u, v);
      if (!dryBox(x, z, ux, uz, hl, hw) || !isFree(x, z, ux, uz, hl + 0.015, hw + 0.015)) continue;
      const [lo, hi] = ground(x, z, ux, uz, hl, hw), sc = score(x, z, u, v) - (hi - lo) * 3 + r() * 0.03;
      if (!best || sc > best.sc) best = { x, z, ux, uz, sc };
    }
    return best;
  };
  // which way along a borough's length there is more of the city: landmarks face it
  const towardsCity = (Q) => {
    const [ux, uz] = Q.F.dir(1, 0); let best = null;
    for (const sg of [1, -1]) { let dry = 0; for (let d = 0.1; d < 2; d += 0.05) if (!wet(Q.zn.x + ux * sg * d, Q.zn.z + uz * sg * d) && ownAt(Q.zn.x + ux * sg * d, Q.zn.z + uz * sg * d) >= 0) dry++; if (!best || dry > best.dry) best = { sg, dry }; }
    return [ux * best.sg, uz * best.sg];
  };
  const fountain = (x, z, sc) => {
    add('pool', x, z, 0, [sc, sc * 0.3, sc], L.water, L.bridge, { pri: 0.9, x4: [0, 0, 0, 0] });
    add('column', x, z, r() * TAU, [sc * 0.22, sc * 1.6, sc * 0.22], L.bridge, L.gold, { pri: 1.1, x4: [9, r(), 0, 0] });
  };
  const paved = (x, z, ux, uz, hl, hw) => { const p = []; for (let a = -hl; a <= hl + 1e-6; a += Math.min(0.05, hl / 2)) p.push(x + ux * a, z + uz * a); cobbles.push({ p, w0: hw * 2, w1: hw * 2 }); };
  // how far back from a street a building may reach from (x, z) along (bx, bz), over half width hw: up to the first ground taken
  // (looked up a cell in from the front and the sides, so the street's own cells and the neighbours' are not mistaken for a wall)
  const reach = (x, z, bx, bz, hw, dmax) => {
    const sx = -bz, sz = bx;
    for (let t = CELL * 0.75; t <= dmax + CELL * 0.75; t += CELL * 0.5) for (const k of [-0.55, 0, 0.55]) { const px = x + bx * t + sx * hw * k, pz = z + bz * t + sz * hw * k; if (occAt(px, pz) !== 0 || wet(px, pz)) return t - CELL * 0.75; }
    return dmax;
  };
  // the looks' own features: the garrison's (kitfort.js: the star fort, the camp, the casino strip, the bug folk's towers and
  // kilns), an old royal capital's (kitroyal.js: the keep and the king's walls, the burial ground, the circles, the fishers'
  // beaches) and the golden republic's (kitgold.js: the forum, turbines, mirrors, water wheels)
  const api = {
    L, r, hAt, wet, Z, add, fix, part, keep, take, isFree, occAt, owns, ownAt, zoneAt, findSpot, siteNear, banner, pole, paved, cobbles, smoke, clear,
    cx0, cz0, GROW, G0, ST, ground, dryBox, clipOwn, polyLen, along, outline, waterAt, bridges: city.bridges,
    street: (...a) => street(...a), reach, streetsList: () => streets,
    housesList: () => objs.filter((o) => o.zone), lastPoles: (n) => fixed.slice(-n),
    wetAt, WT, fixedList: () => fixed, sun: W.u && W.u.uSun ? W.u.uSun.value.toArray() : null,
  };
  const F = fortFeatures(api), FX = [F, royalFeatures(api), goldFeatures(api)];
  for (const f of FX) f.landmarks();

  // ---- the seat of government: a domed rotunda between two wings on a podium, porticoes, steps, a plaza with a fountain
  for (const Q of Z) if (Q.f.includes('capitol') && !keep.at) {
    const [fx, fz] = towardsCity(Q), sx = -fz, sz = fx, k = 1.6;            // k: the whole seat of government, larger than life
    const hl = 0.17 * k, hw = 0.27 * k;
    const at = siteNear(Q.zn.x - fx * 0.04, Q.zn.z - fz * 0.04, fx, fz, hl + 0.26 * k, hw, 0.6) || [Q.zn.x, Q.zn.z];
    // the podium is centred back from the plaza that lies in front of it
    const x = at[0] - fx * 0.13 * k, z = at[1] - fz * 0.13 * k;
    keep.at = [x, z]; keep.rad = 0.32 * k;
    const P = (a, bb) => [x + fx * a * k + sx * bb * k, z + fz * a * k + sz * bb * k], yaw = faceTo(fx, fz);
    const [lo, hi] = ground(x, z, fx, fz, hl, hw), top = hi + 0.03, cream = L.white, slateB = L.slateBlue;
    const pY = (p) => top - hAt(p[0], p[1]);
    take(x, z, fx, fz, hl + 0.02, hw + 0.02, 3);
    const base = L.bridge;                                             // a warmer stone podium sets the white halls off
    part('block', x, z, alongTo(sx, sz), [hw * 2, top - lo + 0.004, hl * 2], base, base, [9, r(), 0, 0], lo - 0.004 - hAt(x, z));
    const stp = P(0.17 + 0.03, 0); part('steps', ...stp, yaw, [0.2 * k, top - hAt(...stp), 0.06 * k], base, base, [9, r(), 0, 0]);
    const rh = 0.3 * k * 1.3;                                          // the dome stands taller than it is wide
    const rot = P(-0.03, 0); part('rotunda', ...rot, 0, [0.2 * k, rh, 0.2 * k], cream, L.dome, [3.5, r(), 0.15, WT.rotunda * rh], pY(rot));
    const por = P(0.085, 0); part('portico', ...por, yaw, [0.14 * k, 0.12 * k, 0.06 * k], cream, slateB, [4, r(), 0, 0], pY(por));
    for (const sd of [-1, 1]) {
      const wg = P(-0.02, sd * 0.175); part('terrace', ...wg, yaw, [0.17 * k, 0.1 * k, 0.15 * k], cream, slateB, [4, r(), 0.15, WT.terrace * 0.1 * k], pY(wg));
      const wp = P(0.07, sd * 0.175); part('portico', ...wp, yaw, [0.09 * k, 0.09 * k, 0.04 * k], cream, slateB, [4, r(), 0, 0], pY(wp));
      const pv = P(-0.02, sd * 0.255); part('campanile', ...pv, 0, [0.04 * k, 0.2 * k, 0.04 * k], cream, L.dome, [4, r(), 0.1, WT.campanile * 0.2 * k], pY(pv));
      const stt = P(0.17 - 0.012, sd * 0.11); fix('statue', ...stt, yaw, [0.018, 0.044, 0.018], cream, L.bronze, { yoff: top - hAt(...stt), far: 1.6, x4: [9, r(), 0, 0] });   // small: not kept from afar
    }
    // the plaza in front, paved, a fountain and a column in it, banners round it
    const pc = P(0.17 + 0.13, 0);
    take(pc[0], pc[1], fx, fz, 0.1 * k, 0.17 * k, 3); paved(pc[0], pc[1], fx, fz, 0.1 * k, 0.17 * k);
    fountain(...pc, 0.06 * k);
    for (const a of [0.17 + 0.06, 0.17 + 0.2]) for (const sd of [-1, 1]) pole(...P(a, sd * 0.15), 0.12, L.flag);
    Q.hub = P(0.17 + 0.27, 0); Q.front = [fx, fz];
    clear.push([x, z, 0.4 * k]);
  }

  // ---- squares with a fountain, in the middle of the grandest boroughs
  for (const Q of Z) if (Q.f.includes('square')) {
    const sp = findSpot(Q, 0.12, 0.09, (x, z) => -Math.hypot(x - Q.zn.x, z - Q.zn.z), 0.12);
    if (!sp) continue;
    take(sp.x, sp.z, sp.ux, sp.uz, 0.12, 0.09, 3); paved(sp.x, sp.z, sp.ux, sp.uz, 0.12, 0.09);
    fountain(sp.x, sp.z, 0.045);
    for (const a of [-1, 1]) for (const bb of [-1, 1]) fix('tree', sp.x + sp.ux * a * 0.09 - sp.uz * bb * 0.065, sp.z + sp.uz * a * 0.09 + sp.ux * bb * 0.065, r() * TAU, [0.024, 0.03, 0.024], [0.3, 0.22, 0.15], L.leaf, { far: 1.8 });
    Q.hub = [sp.x, sp.z]; Q.square = sp;
  }
  // ---- a market square with stalls
  for (const Q of Z) if (Q.f.includes('market')) {
    const sp = findSpot(Q, 0.13, 0.1, (x, z) => -Math.hypot(x - Q.zn.x, z - Q.zn.z) * 0.5, 0.12);
    if (!sp) continue;
    take(sp.x, sp.z, sp.ux, sp.uz, 0.13, 0.1, 3); paved(sp.x, sp.z, sp.ux, sp.uz, 0.13, 0.1);
    Q.hub = [sp.x, sp.z]; Q.square = sp;
    for (let i = 0; i < 12; i++) {
      const a = (r() * 2 - 1) * 0.1, bb = (r() * 2 - 1) * 0.07, x = sp.x + sp.ux * a - sp.uz * bb, z = sp.z + sp.uz * a + sp.ux * bb;
      if (objs.some((o) => o.m === 'stall' && Math.hypot(o.x - x, o.z - z) < 0.04)) continue;
      add('stall', x, z, faceTo(sp.ux, sp.uz) + (r() < 0.5 ? 0 : Math.PI), [0.036, 0.03, 0.028], L.wood, pick(L.awning, r), { pri: 0.5, x4: [10, r(), 0, 0] });
    }
  }
  // ---- the stadium
  for (const Q of Z) if (Q.f.includes('stadium')) {
    const hub = Q.hub || [Q.zn.x, Q.zn.z];
    let k = 1.3, sp = findSpot(Q, 0.24 * k, 0.19 * k, (x, z) => -Math.hypot(x - hub[0], z - hub[1]) * 0.3, 0.0);
    if (!sp) { k = 1; sp = findSpot(Q, 0.24, 0.19, (x, z) => -Math.hypot(x - hub[0], z - hub[1]) * 0.3, 0.0); }
    if (!sp) continue;
    take(sp.x, sp.z, sp.ux, sp.uz, 0.27 * k, 0.22 * k, 3);
    const yaw = alongTo(sp.ux, sp.uz), [lo] = ground(sp.x, sp.z, sp.ux, sp.uz, 0.23 * k, 0.18 * k), y0 = lo - hAt(sp.x, sp.z) - 0.003, H = 0.13 * k;
    const club = Q.sub && Q.sub.flag, flagC = club || L.flag;            // a people's own arena: their walls, their club's colours in the stands
    add('colosseum', sp.x, sp.z, yaw, [0.46 * k, H, 0.36 * k], club ? Q.sub.stone[0] : L.white, L.seats, { lock: true, rad: 0.2 * k, yoff: y0, x4: [8, r(), club ? 2.2 : 0.2, 0.78 * H] });
    add('oval', sp.x, sp.z, yaw, [0.46 * 0.56 * k, 1, 0.36 * 0.56 * k], L.field, L.field, { lock: true, rad: 0.1 * k, yoff: y0 + 0.12 * H + 0.001, x4: [11, 0, 0, 0] });
    const top = lo + 0.86 * H;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU, px = sp.x + sp.ux * Math.cos(a) * 0.235 * k - sp.uz * Math.sin(a) * 0.184 * k, pz = sp.z + sp.uz * Math.cos(a) * 0.235 * k + sp.ux * Math.sin(a) * 0.184 * k;
      fix('block', px, pz, 0, [0.0025, 0.05, 0.0025], L.wood, L.wood, { yoff: top - hAt(px, pz), far: 2.6, lv: 'banners' }); banner(px, pz, a, top + 0.02, 0.014, 0.026, i % 2 ? flagC : [flagC[1], flagC[0], flagC[2]], 2.6);
    }
    // a paved ring round it
    const ringP = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU; ringP.push(sp.x + sp.ux * Math.cos(a) * 0.27 * k - sp.uz * Math.sin(a) * 0.215 * k, sp.z + sp.uz * Math.cos(a) * 0.27 * k + sp.ux * Math.sin(a) * 0.215 * k); }
    cobbles.push({ p: ringP, w0: 0.035, w1: 0.035 });
    Q.arena = sp;
  }
  // ---- a temple of columns all round on a podium (the classical quarter)
  for (const Q of Z) if (Q.f.includes('temple')) {
    const sp = findSpot(Q, 0.1, 0.07, (x, z) => -Math.hypot(x - Q.zn.x, z - Q.zn.z), 0.1);
    if (!sp) continue;
    take(sp.x, sp.z, sp.ux, sp.uz, 0.13, 0.09, 3);
    const sub = Q.sub || {};
    add('temple', sp.x, sp.z, faceTo(sp.ux, sp.uz), [0.13, 0.11, 0.19], (sub.stone || L.stone)[0], (sub.tile || L.tile)[0], { pri: 2, rad: 0.08, x4: [4, r(), 0.1, WT.temple * 0.11] });
    paved(sp.x + sp.ux * 0.12, sp.z + sp.uz * 0.12, sp.ux, sp.uz, 0.03, 0.08);
    Q.hub = [sp.x + sp.ux * 0.14, sp.z + sp.uz * 0.14];
  }
  // ---- the great cemetery: a walled ground of graves in rows, tombs, cypress avenues and a chapel at the gate
  for (const Q of Z) if (Q.f.includes('cemetery')) {
    const hl = Math.min(0.3, Q.zn.a - 0.06), hw = Math.min(0.19, Q.zn.b - 0.03);
    const sp = findSpot(Q, hl, hw, (x, z) => -Math.hypot(x - Q.zn.x, z - Q.zn.z), -0.02);
    if (!sp) continue;
    take(sp.x, sp.z, sp.ux, sp.uz, hl + 0.01, hw + 0.01, 3);
    const P = (a, bb) => [sp.x + sp.ux * a - sp.uz * bb, sp.z + sp.uz * a + sp.ux * bb], st = L.stone[2], grey = [0.62, 0.61, 0.58];
    const wall = (a0, b0, a1, b1) => { const p = P((a0 + a1) / 2, (b0 + b1) / 2), d = [sp.ux * (a1 - a0) - sp.uz * (b1 - b0), sp.uz * (a1 - a0) + sp.ux * (b1 - b0)]; fix('block', p[0], p[1], alongTo(d[0], d[1]), [Math.hypot(d[0], d[1]) + 0.008, 0.018, 0.008], st, st, { far: 2.4, x4: [9, r(), 0, 0] }); };
    wall(-hl, -hw, hl, -hw); wall(-hl, hw, hl, hw); wall(-hl, -hw, -hl, hw); wall(hl, -hw, hl, -0.04); wall(hl, 0.04, hl, hw);
    // a cypress avenue from the gate, and a cross path
    paved(...P(0, 0), sp.ux, sp.uz, hl, 0.012);
    for (let a = -hl + 0.04; a < hl - 0.02; a += 0.045) for (const bb of [-0.022, 0.022]) { const p = P(a, bb); fix('tree', p[0], p[1], 0, [0.013, 0.07, 0.013], [0.24, 0.18, 0.13], L.cypress, { far: 2.0 }); }
    const ch = P(-hl + 0.07, 0); add('church', ch[0], ch[1], faceTo(sp.ux, sp.uz), [0.07, 0.11, 0.1], st, L.dome, { pri: 1.6, x4: [4.5, r(), 0.1, WT.church * 0.11] });
    for (let a = -hl + 0.15; a < hl - 0.03; a += 0.022) for (let bb = -hw + 0.02; bb < hw - 0.015; bb += 0.018) {
      if (Math.abs(bb) < 0.04) continue;
      const p = P(a + (r() - 0.5) * 0.004, bb);
      if (r() < 0.06) fix('portico', p[0], p[1], faceTo(-sp.uz * Math.sign(bb), sp.ux * Math.sign(bb)), [0.018, 0.022, 0.016], grey, grey, { far: 1.5, x4: [9, r(), 0, 0] });
      else fix('block', p[0], p[1], faceTo(sp.ux, sp.uz) + (r() - 0.5) * 0.15, [0.007, 0.008 + r() * 0.006, 0.0035], grey, grey, { far: 1.3 });
    }
    Q.hub = P(hl + 0.04, 0);
  }
  // ---- the park: lawns, clumps of trees, a lake, a bandstand, winding paths
  const parkPaths = [];
  for (const Q of Z) if (Q.f.includes('park')) {
    const zn = Q.zn;
    const lake = findSpot(Q, Math.min(0.14, zn.a * 0.3), Math.min(0.07, zn.b * 0.4), (x, z, u) => -Math.abs(u - zn.a * 0.25), 0.04);
    if (lake) { add('pool', lake.x, lake.z, alongTo(lake.ux, lake.uz), [Math.min(0.28, zn.a * 0.6), 0.012, Math.min(0.14, zn.b * 0.8)], L.water, L.lawn, { pri: 1.2, rad: 0.08, x4: [0, 0, 0, 0] }); take(lake.x, lake.z, lake.ux, lake.uz, Math.min(0.15, zn.a * 0.3), Math.min(0.075, zn.b * 0.42), 3); }
    const bs = findSpot(Q, 0.03, 0.03, (x, z, u) => -Math.abs(u + zn.a * 0.3), 0.06);
    if (bs) { add('pavilion', bs.x, bs.z, 0, [0.045, 0.05, 0.045], L.white, L.dome, { pri: 1.4, x4: [4, r(), 0, 0] }); take(bs.x, bs.z, 1, 0, 0.03, 0.03, 3); }
    for (let k = 0; k < 2; k++) { const ring = meander(outline(zn, zn.b * (0.3 + k * 0.35), 9), 0.03, 0.6, r); parkPaths.push(ring); }
    const p = []; for (let u = -zn.a - 0.05; u <= zn.a + 0.05; u += 0.06) p.push(Q.F.out(u, Math.sin(u * 7) * zn.b * 0.3)); parkPaths.push(spline(p, 0.03));
    for (const pth of parkPaths.slice(-3)) { const flat = []; for (const q of pth) if (inZone(Q, q[0], q[1], 0.015) && !wet(q[0], q[1]) && occAt(q[0], q[1]) !== 3) flat.push(q); else if (flat.length) { if (flat.length > 3) { const f2 = []; for (const t of flat) f2.push(t[0], t[1]); cobbles.push({ p: f2, w0: 0.012, w1: 0.012 }); takeLine(flat, 0.008, 1); } flat.length = 0; } if (flat.length > 3) { const f2 = []; for (const t of flat) f2.push(t[0], t[1]); cobbles.push({ p: f2, w0: 0.012, w1: 0.012 }); takeLine(flat, 0.008, 1); } }
    // clumps of trees on the lawns
    for (let c = 0; c < Math.round(zn.a * zn.b * 90); c++) {
      const u0 = (r() * 2 - 1) * zn.a, v0 = (r() * 2 - 1) * zn.b, n = 3 + Math.floor(r() * 6);
      for (let k = 0; k < n; k++) {
        const u = u0 + (r() - 0.5) * 0.1, v = v0 + (r() - 0.5) * 0.08; if (!Q.F.inside(u, v, 0.02)) continue;
        const [x, z] = Q.F.out(u, v); if (wet(x, z) || occAt(x, z) !== 0) continue;
        const sc = 0.028 + r() * 0.016, dark = r() < 0.3;
        add('tree', x, z, r() * TAU, dark ? [sc * 0.55, sc * 2.6, sc * 0.55] : [sc, sc * 1.2, sc], [0.3, 0.22, 0.15], dark ? L.cypress : L.leaf.map((v2) => v2 * (0.85 + r() * 0.3)), { pri: 0.45, rad: 0.025, x4: [0, 0, 0, 0] });
        take(x, z, 1, 0, 0.018, 0.018, 2);
      }
    }
    take(zn.x, zn.z, ...Q.F.dir(1, 0), zn.a + 0.02, zn.b + 0.02, 3);
    Q.hub = [zn.x, zn.z];
  }
  // ---- the beach: parasols in rows on the sand, a bathing pavilion, palms
  for (const Q of Z) if (Q.f.includes('beach')) {
    const out = outline(Q.zn, -GROW, 40);
    for (let i = 0; i < out.length; i += 1) {
      const p = out[i], nx = p[0] - Q.zn.x, nz = p[1] - Q.zn.z, nl = Math.hypot(nx, nz) || 1;
      for (let d = -0.15; d < 0.35; d += 0.02) {
        const x = p[0] + nx / nl * d, z = p[1] + nz / nl * d, h = hAt(x, z);
        if (h < 0.003 && h > -0.03 && bankDist(x, z) > 0.1) {
          for (const k of [1, 2, 3]) { const bx = x - nx / nl * (0.025 * k + 0.01), bz = z - nz / nl * (0.025 * k + 0.01), bh = hAt(bx, bz); if (bh > 0.0 && bh < 0.02 && occAt(bx, bz) === 0 && r() < 0.55) { fix('parasol', bx, bz, 0, [0.014, 0.016, 0.014], L.wood, pick(L.awning, r), { far: 1.4 }); take(bx, bz, 1, 0, 0.008, 0.008, 3); } }
          break;
        }
      }
    }
    for (let k = 0; k < 14; k++) { const u = (r() * 2 - 1) * Q.zn.a, v = (r() * 2 - 1) * Q.zn.b, [x, z] = Q.F.out(u, v); if (!wet(x, z) && occAt(x, z) === 0) { const sc = 0.05 + r() * 0.02; add('palm', x, z, r() * TAU, [sc, sc * 1.1, sc], [0.42, 0.33, 0.22], [0.26, 0.45, 0.2], { pri: 0.5, x4: [0, 0, 0, 0] }); take(x, z, 1, 0, 0.012, 0.012, 2); } }
  }
  // ---- bell towers and bank towers standing above the roofs
  for (const Q of Z) if (Q.f.includes('towers')) {
    for (let k = 0; k < 3; k++) {
      const sp = findSpot(Q, 0.025, 0.025, () => r(), 0.04); if (!sp) break;
      take(sp.x, sp.z, 1, 0, 0.03, 0.03, 3);
      const h = 0.22 + r() * 0.1;
      add('campanile', sp.x, sp.z, r() * 0.3, [0.045, h, 0.045], stoneC(), r() < 0.5 ? L.dome : L.slateBlue, { pri: 2.2, x4: [4, r(), 0.2, WT.campanile * h] });
    }
  }
  // the hearts of the other boroughs: towards their bridgeheads, never in the water
  for (const Q of Z) if (!Q.hub) {
    const own2 = nodes.filter((n) => n.Q === Q && n.kind === 'bridge');
    let [x, z] = [Q.zn.x, Q.zn.z];
    if (own2.length) { const tx = own2.reduce((s, n) => s + n.x, 0) / own2.length, tz = own2.reduce((s, n) => s + n.z, 0) / own2.length; x += (tx - x) * 0.3; z += (tz - z) * 0.3; }
    for (let k = 0; k < 12 && (wet(x, z) || occAt(x, z) === 3); k++) { x += (Q.zn.x - x) * 0.3 + (r() - 0.5) * 0.1; z += (Q.zn.z - z) * 0.3 + (r() - 0.5) * 0.1; }
    Q.hub = [x, z];
  }
  // ---- domed churches facing the heart of their borough, each with a bell tower
  for (const Q of Z) if (Q.f.includes('church')) {
    const hub = Q.hub;
    const sp = findSpot(Q, 0.09, 0.06, (x, z) => -Math.abs(Math.hypot(x - hub[0], z - hub[1]) - 0.16), 0.08);
    if (!sp) continue;
    let fx = hub[0] - sp.x, fz = hub[1] - sp.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    take(sp.x, sp.z, fx, fz, 0.1, 0.07, 3);
    const h = 0.17 + r() * 0.03;
    add('church', sp.x, sp.z, faceTo(fx, fz), [0.11, h, 0.17], stoneC(), r() < 0.5 ? L.dome : L.copper, { pri: 2, rad: 0.07, x4: [4.5, r(), 0.15, WT.church * h] });
    const tx = sp.x - fx * 0.05 + fz * 0.07, tz = sp.z - fz * 0.05 - fx * 0.07;
    add('campanile', tx, tz, faceTo(fx, fz), [0.032, 0.2, 0.032], stoneC(), roofC(), { pri: 1.9, x4: [4, r(), 0.1, WT.campanile * 0.2] });
    take(tx, tz, 1, 0, 0.022, 0.022, 3);
    paved(sp.x + fx * 0.11, sp.z + fz * 0.11, fx, fz, 0.02, 0.05);
  }
  // ---- a lighthouse on the point of the shore that looks out farthest over the sea
  for (const Q of Z) if (Q.f.includes('lighthouse')) {
    let best = null;
    for (const p of outline(Q.zn, -GROW * 0.5, 40)) {
      let sea = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; if (hAt(p[0] + Math.cos(a) * 0.5, p[1] + Math.sin(a) * 0.5) < -0.05) sea++; }
      let x = p[0], z = p[1]; for (let k = 0; k < 10 && wet(x, z); k++) { x += (Q.zn.x - x) * 0.15; z += (Q.zn.z - z) * 0.15; }
      if (wet(x, z)) continue;
      if (!best || sea > best.sea) best = { x, z, sea };
    }
    if (best && best.sea > 3) { add('lighthouse', best.x, best.z, 0, [0.05, 0.27, 0.05], L.white, L.copper, { lock: true, rad: 0.04, x4: [9, r(), 1, 0] }); take(best.x, best.z, 1, 0, 0.04, 0.04, 3); }
  }

  // ---- streets
  const streets = [];                                            // { p, hw, kind: main | grid | ring | lane | quay | prom, Q, side, back }
  const street = (p, hw, kind, Q, extra = {}) => { if (p.length < 2 || polyLen(p) < 0.1) return null; const s = { p, hw, kind, Q, ...extra }; streets.push(s); takeLine(p, hw, 1); return s; };
  // an avenue: nearly straight, round the water
  function route(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1e-6, nx = -dz / len, nz = dx / len;
    let best = null;
    for (let t = 0; t < 14; t++) {
      const k = t === 0 ? 0 : 1, o1 = (r() - 0.5) * 0.3 * len * k, o2 = (r() - 0.5) * 0.3 * len * k;
      const pts = spline([[ax, az], [ax + dx * 0.33 + nx * o1, az + dz * 0.33 + nz * o1], [ax + dx * 0.66 + nx * o2, az + dz * 0.66 + nz * o2], [bx, bz]], 0.03);
      let cost = 0;
      for (let i = 1; i < pts.length; i++) { const p = pts[i], q = pts[i - 1], seg = Math.hypot(p[0] - q[0], p[1] - q[1]); cost += seg * (1 + (wet(p[0], p[1]) ? 12 : 0) + (occAt(p[0], p[1]) === 3 ? 5 : 0)); }
      if (!best || cost < best.cost) best = { cost, pts };
    }
    return best.pts;
  }
  const AVE = 0.019;
  for (const n of nodes) if (n.Q) street(route(n.x, n.z, n.Q.hub[0], n.Q.hub[1]), AVE, 'main', n.Q);
  // each borough's heart joins its two nearest neighbours on the same bank
  const linked = new Set();
  for (const A of Z) {
    const near = Z.filter((B) => B !== A).map((B) => [B, Math.hypot(B.hub[0] - A.hub[0], B.hub[1] - A.hub[1])]).filter(([B, d]) => d < 1.5 && wetShare(A.hub[0], A.hub[1], B.hub[0], B.hub[1]) < 0.04).sort((p, q) => p[1] - q[1]).slice(0, 2);
    for (const [B] of near) { const k = Math.min(A.i, B.i) + ':' + Math.max(A.i, B.i); if (linked.has(k)) continue; linked.add(k); street(route(A.hub[0], A.hub[1], B.hub[0], B.hub[1]), 0.016, 'main', null); }
  }
  // a shopping boulevard straight down the middle of a borough
  for (const Q of Z) if (Q.f.includes('shops')) {
    const p = []; for (let u = -Q.zn.a - GROW; u <= Q.zn.a + GROW + 1e-6; u += 0.04) p.push(Q.F.out(u, 0));
    for (const run of clipOwn(p, Q)) street(run, AVE, 'main', Q, { shops: true });
  }
  // a lane broken where it gives out between two houses (a maze's blind ends)
  function blind(p) {
    const runs = []; let cur = [];
    for (let i = 0; i < p.length; i++) { if (r() < 0.05) { if (cur.length > 1) runs.push(cur); cur = []; i += 1 + Math.floor(r() * 3); continue; } cur.push(p[i]); }
    if (cur.length > 1) runs.push(cur);
    return runs;
  }
  function clipOwn(p, Q) {
    const runs = []; let cur = [];
    for (const q of p) { if (owns(Q, q[0], q[1]) && occAt(q[0], q[1]) !== 3) cur.push(q); else { if (cur.length > 1) runs.push(cur); cur = []; } }
    if (cur.length > 1) runs.push(cur);
    return runs.filter((q) => polyLen(q) > 0.12);
  }

  // ---- quays and embankments: where the city meets the water. Docks get a stone quay with cranes, ships and warehouses behind;
  // everywhere else a stone embankment with a promenade along the top
  const bridgeNear = (x, z, d) => city.bridges.some((bg) => Math.hypot(bg.x - x, bg.z - z) < d);
  // one stretch of waterfront: line runs along the land a little in from the water's edge
  const moored = [];                                                 // where ships lie already: two runs of quay can meet at a corner
  function waterfront(line, Q, dock) {
    const sm = spline(line, 0.03), cum = [0]; for (let i = 1; i < sm.length; i++) cum.push(cum[i - 1] + Math.hypot(sm[i][0] - sm[i - 1][0], sm[i][1] - sm[i - 1][1]));
    const len = cum[cum.length - 1]; if (len < 0.2) return;
    const mid = along(sm, cum, len / 2), sgn = wetAt(mid[0] - mid[3] * 0.06, mid[1] + mid[2] * 0.06) ? 1 : -1;
    // the stone face of the quay, from the water up to the street
    for (let s = 0; s < len - 0.01; s += 0.06) {
      const a = along(sm, cum, s), b = along(sm, cum, Math.min(len, s + 0.06)), wx = -a[3] * sgn, wz = a[2] * sgn;
      const x = (a[0] + b[0]) / 2 + wx * 0.016, z = (a[1] + b[1]) / 2 + wz * 0.016, hq = Math.max(hAt(a[0], a[1]), 0.02), wy = waterAt(x, z);
      fix('block', x, z, alongTo(b[0] - a[0], b[1] - a[1]), [Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.008, Math.max(0.02, hq + 0.006 - wy + 0.02), 0.028], L.quay, L.quay, { yoff: wy - 0.02 - hAt(x, z), wet: true, far: 2.6, x4: [9, r(), 0, 0] });
    }
    if (dock) {
      for (let s = 0.08 + r() * 0.08; s < len - 0.06; s += 0.2 + r() * 0.16) {
        const a = along(sm, cum, s), wx = -a[3] * sgn, wz = a[2] * sgn;
        if (r() < 0.7) fix('crane', a[0] + wx * 0.01, a[1] + wz * 0.01, alongTo(wx, wz), [0.19, 0.22, 0.19], L.wood, L.cargo, { far: 2.8, yoff: 0.008 });
        const bx = a[0] + wx * 0.09, bz = a[1] + wz * 0.09;
        const afloat = (k) => wetAt(bx + a[2] * k + wx * 0.02, bz + a[3] * k + wz * 0.02);        // bow and stern on water too, round a bend
        if (wetAt(bx, bz) && wetAt(bx + wx * 0.05, bz + wz * 0.05) && afloat(0.13) && afloat(-0.13) && !bridgeNear(bx, bz, 0.3) && moored.every((m) => Math.hypot(m[0] - bx, m[1] - bz) > 0.24)) {
          moored.push([bx, bz]);
          const wy = waterAt(bx, bz) - hAt(bx, bz);
          if (r() < 0.65) fix('bigship', bx + wx * 0.02, bz + wz * 0.02, alongTo(a[2], a[3]) + (r() < 0.5 ? Math.PI : 0), [0.3, 0.3, 0.3], [0.32, 0.22, 0.15], L.sail, { wet: true, yoff: wy - 0.005, far: 3.0 });
          else fix('barge', bx, bz, alongTo(a[2], a[3]), [0.15, 0.05, 0.055], L.wood, L.cargo, { wet: true, yoff: wy - 0.006, far: 1.8 });
        }
      }
    }
    const back = sm.map((p, i) => { const a = along(sm, cum, cum[i]); return [p[0] + a[3] * sgn * 0.045, p[1] - a[2] * sgn * 0.045]; });
    const st = street(back, dock ? 0.016 : 0.014, dock ? 'quay' : 'prom', Q, { side: -sgn });
    // a row of trees along the promenade, on the water side (graphics level: avenue trees)
    if (st && !dock) for (let s = 0.02; s < len; s += 0.045) { const a = along(sm, cum, s), x = a[0] + a[3] * sgn * 0.02, z = a[1] - a[2] * sgn * 0.02; if (!wet(x, z) && occAt(x, z) <= 1) fix('tree', x, z, r() * TAU, [0.02, 0.026, 0.02], [0.3, 0.22, 0.15], L.leaf, { far: 1.8, lv: 'avenueTrees' }); }
  }
  // the sea: found from each borough's outline outwards (rivers are done below, from the rivers themselves)
  for (const Q of Z) {
    if (Q.f.includes('park') || Q.f.includes('beach') || Q.f.includes('strand')) continue;
    const dock = Q.f.includes('port'), outer = outline(Q.zn, -GROW * 0.6, 22), innr = outline(Q.zn, -GROW * 0.6 + 0.06, 22), edge = [];
    for (let i = 0; i < outer.length; i++) {
      let nx = outer[i][0] - innr[i][0], nz = outer[i][1] - innr[i][1]; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      let hit = null;
      // the first wet step after a dry one: the outline can lie well out over the water
      for (let d = -0.4, dry = false; d < 0.3; d += 0.012) { const x = outer[i][0] + nx * d, z = outer[i][1] + nz * d; if (!wetAt(x, z)) dry = true; else if (dry) { hit = { x, z, nx, nz }; break; } }
      edge.push(hit && bankDist(hit.x, hit.z) > 0.15 && !bridgeNear(hit.x, hit.z, 0.14) && owns(Q, hit.x - nx * 0.05, hit.z - nz * 0.05) ? hit : null);
    }
    const runs = []; let cur = [];
    const n = edge.length, start = edge.findIndex((e) => !e);
    for (let k = 0; k <= n; k++) { const e = start < 0 ? edge[k % n] : edge[(start + k) % n]; if (e && k < n) cur.push(e); else { if (cur.length >= 3) runs.push(cur); cur = []; } }
    for (const run of runs) waterfront(run.map((e) => [e.x - e.nx * 0.025, e.z - e.nz * 0.025]), Q, dock);
  }
  // the rivers: both banks, wherever a borough reaches them
  for (const rv of ctx.rivers || []) {
    if (rv.k === 'channel') continue;
    const p = rv.p, n = p.length / 3;
    let inBox = false; for (let i = 0; i < n; i++) if (p[i * 3] > city.box[0] - 0.5 && p[i * 3] < city.box[2] + 0.5 && p[i * 3 + 1] > city.box[1] - 0.5 && p[i * 3 + 1] < city.box[3] + 0.5) { inBox = true; break; }
    if (!inBox) continue;
    // the middle line, resampled finely
    const mid = []; for (let i = 0; i < n - 1; i++) { const a = [p[i * 3], p[i * 3 + 1]], b = [p[i * 3 + 3], p[i * 3 + 4]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(l / 0.03)); for (let j = 0; j < k; j++) { const t = j / k; mid.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (rv.w0 + (rv.w1 - rv.w0) * ((i + t) / (n - 1))) / 2]); } }
    for (const sg of [-1, 1]) {
      let cur = [], curQ = null;
      const flush = () => { if (cur.length > 6 && curQ) waterfront(cur, curQ, curQ.f.includes('port')); cur = []; curQ = null; };
      for (let i = 0; i < mid.length; i++) {
        const a = mid[Math.max(0, i - 1)], b = mid[Math.min(mid.length - 1, i + 1)], tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / tl * sg, nz = (b[0] - a[0]) / tl * sg;
        const x = mid[i][0] + nx * (mid[i][2] + 0.02), z = mid[i][1] + nz * (mid[i][2] + 0.02), lx = x + nx * 0.06, lz = z + nz * 0.06, Q = zoneAt(lx, lz);
        const ok = Q && !Q.f.includes('park') && !Q.f.includes('beach') && !Q.f.includes('strand') && !wet(lx, lz) && !bridgeNear(x, z, 0.14);
        if (ok && (!curQ || curQ === Q)) { cur.push([x, z]); curQ = Q; } else { flush(); if (ok) { cur.push([x, z]); curQ = Q; } }
      }
      flush();
    }
  }

  for (const f of FX) f.boulevards();
  // ---- each borough's street grid, turned to the borough's own axis and running out into the ground it owns
  for (const Q of Z) {
    const zn = Q.zn, K = KINDS[Q.g] || KINDS.homes;
    if (K.none) continue;
    if (K.rings) {
      for (let d = K.pitch * 0.5; d < zn.b + GROW - 0.05; d += K.pitch) {
        const rg = meander(outline(zn, d - GROW, 9), 0.03, 0.8 + r() * 0.4, r);
        for (const run of clipOwn(rg, Q)) street(run, K.hw, 'ring', Q);
      }
      continue;
    }
    const A = zn.a + GROW, B = zn.b + GROW, bend = K.maze ? 0.016 : 0.006, ph = r() * TAU;
    const vs = []; for (let v = -B + K.pv * (0.45 + r() * 0.2); v < B - 0.04; v += K.pv * (0.88 + r() * 0.24)) vs.push(v);
    const us = []; for (let u = -A + K.pu * (0.3 + r() * 0.4); u < A - 0.04; u += K.pu * (0.8 + r() * 0.4)) us.push(u);
    // a maze: every lane wanders on its own, and some stop short in a yard
    const wob = (a, b) => K.maze ? bend * 0.8 * Math.sin(a * 23 + b * 31) : 0, cut = (p) => K.maze ? blind(p) : [p];
    for (const v of vs) { const p = []; for (let u = -A; u <= A + 1e-6; u += 0.03) p.push(Q.F.out(u, v + bend * Math.sin(u * 9 + ph) + wob(u, v))); for (const seg of cut(p)) for (const run of clipOwn(seg, Q)) street(run, K.hw, 'grid', Q); }
    for (const u of us) { const p = []; for (let v = -B; v <= B + 1e-6; v += 0.03) p.push(Q.F.out(u + bend * Math.sin(v * 9 + ph) + wob(v, u), v)); for (const seg of cut(p)) for (const run of clipOwn(seg, Q)) street(run, K.hw * 0.9, 'grid', Q); }
  }

  for (const f of FX) f.streets();
  // ---- buildings along both sides of every street (avenues first), gable or eaves to the street, stepping with the ground
  const SUBM = { bug: 'flat', dwarf: 'terrace', hive: 'cell', strip: 'terrace' };
  const heights = [];
  function house(x, z, fx, fz, w, d, m, fl, Q, style, extra = {}) {
    const sx = -fz, sz = fx, cs = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, bb]) => [x + fx * d / 2 * a + sx * w / 2 * bb, z + fz * d / 2 * a + sz * w / 2 * bb]);
    if (cs.some((p) => wet(p[0], p[1]))) return null;
    const hs = cs.map((p) => hAt(p[0], p[1])), lo = Math.min(...hs), hi = Math.max(...hs);
    if (hi - lo > 0.07) return null;
    if (!isFree(x, z, fx, fz, d / 2, w / 2)) return null;
    const sub = Q && Q.sub, id = objs.length + 1;
    take(x, z, fx, fz, d / 2 + 0.002, w / 2 + (extra.tight ? -0.001 : 0.002), 2, id);
    let o;
    if (sub && sub.timber) {
      // the bird folk's quarter: dark timber taverns and houses, as kit.js builds them
      const tm = pick(['jetty', 'tall', 'hall', 'jetty'], r), WTT = { jetty: 0.71, tall: 0.75, hall: 0.6 }[tm], H = Math.min(fl, 3) * STOREY / WTT * (tm === 'hall' ? 1.15 : 1);
      o = add(tm, x, z, faceTo(fx, fz) + (r() - 0.5) * 0.05, [w, H, d], pick(sub.stone, r), pick(sub.tile, r), { yoff: lo - hAt(x, z) - 0.003, x4: [1, r(), 0.45, (hi - lo) + 0.008], pri: tm === 'hall' ? 1.5 : 1, ...extra });
    } else {
      let mm = sub && SUBM[sub.key] ? SUBM[sub.key] : m, H = G0 + (fl - 1) * ST;
      if (sub && sub.mounds && Q.g === 'homes' && fl <= 2 && r() < sub.mounds) { mm = 'mound'; H = G0; }   // a domed clay house
      if (L.ruin && !sub && r() < (L.ruin[Q.g] || 0)) mm = 'shell';                              // fallen in: four walls and no roof
      const sy = mm === 'flat' ? H / 0.82 : H / (WT[mm] || 0.84);
      const st = sub && sub.style ? sub.style : L.style || style;
      o = add(mm, x, z, faceTo(fx, fz) + (r() - 0.5) * (extra.tight ? 0.002 : 0.02), [w, sy, d], pick(sub ? sub.stone : L.stone, r), pick(sub ? sub.tile : (mm === 'terrace' ? L.flat : L.tile), r),
        { yoff: lo - hAt(x, z) - 0.003, x4: [st, r(), mm === 'shell' ? 0 : sub && sub.lit != null ? sub.lit : L.lit, mm === 'flat' ? H : (WT[mm] || 0.84) * sy], pri: mm === 'palazzo' ? 1.6 : fl >= 4 ? 1.25 : 1, H, base: lo, ...extra });
      o.zone = Q; o.front = [fx, fz];
      if (sub && sub.hives && r() < sub.hives) { const tx = x - fx * d * 0.2, tz = z - fz * d * 0.2, th = H * (1.6 + r() * 0.8), tw = Math.min(w, d) * 0.5; add('hive2', tx, tz, r() * TAU, [tw, th, tw], pick(sub.stone, r).map((c) => c * 0.84), pick(sub.stone, r), { yoff: lo - hAt(tx, tz), x4: [12.5, r(), 0.3, th], pri: 1.2, rad: tw * 0.6 }); }
      if (sub && sub.key === 'bug' && r() < 0.1) { const tx = x - fx * d * 0.2, tz = z - fz * d * 0.2, th = H * (1.4 + r() * 0.6); add('hive', tx, tz, r() * TAU, [w * 0.55, th, w * 0.55], pick(sub.stone, r), pick(sub.stone, r), { yoff: lo - hAt(tx, tz), x4: [7, r(), 0.3, th], pri: 1.2 }); }
    }
    heights[id] = o;
    return o;
  }
  const choose = (list) => { let q = r(), s = 0; for (const [m, p] of list) { s += p; if (q < s) return m; } return list[list.length - 1][0]; };
  // houses shoulder to shoulder along a street, each as deep as the block lets it be (back to back with the next street's), so a
  // block is a ring of buildings round a yard
  function frontage(st) {
    const p = st.p, cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const len = cum[cum.length - 1], big = st.kind === 'main' || st.kind === 'prom';
    for (const sg of st.side ? [st.side] : [-1, 1]) {
      let s = 0.004 + r() * 0.01;
      while (s < len - 0.02) {
        const a = along(p, cum, s), Q = st.Q && owns(st.Q, a[0], a[1]) ? st.Q : zoneAt(a[0], a[1]);
        if (!Q) { s += 0.02; continue; }
        const K = KINDS[Q.g] || KINDS.homes;
        if (K.none) { s += 0.02; continue; }
        let m = choose(K.m), w = K.w[0] + r() * (K.w[1] - K.w[0]), dmax = K.d[1];
        const palazzo = !Q.sub && r() < K.pal * (big ? 1.6 : 1);
        if (palazzo) { m = 'palazzo'; w = 0.15 + r() * 0.06; dmax = 0.2; }
        if (st.kind === 'quay' && r() < 0.6) { m = 'shed'; w = 0.12 + r() * 0.08; dmax = 0.11; }
        w = Math.min(w, len - s);
        const c = along(p, cum, Math.min(len, s + w / 2)), nx = -c[3] * sg, nz = c[2] * sg, off = st.hw + (big ? 0.012 : 0.003) + (K.back || 0);
        const fx0 = c[0] + nx * off, fz0 = c[1] + nz * off;
        const room = reach(fx0, fz0, nx, nz, w / 2, dmax), d = Math.min(dmax, room - (K.yard || 0.004));
        if (d < (palazzo ? 0.12 : Math.min(K.d[0], 0.045))) { s += 0.012; continue; }
        const x = fx0 + nx * d / 2, z = fz0 + nz * d / 2;
        let fl = K.fl[0] + Math.floor(r() * (K.fl[1] - K.fl[0] + 1)) + (big && r() < 0.4 ? 1 : 0);
        if (m === 'shed') fl = Math.min(fl, 2);
        if (Q.sub && Q.sub.flMax) fl = Math.max(1, Math.min(fl - (Q.sub.flLess || 0), Q.sub.flMax));
        const style = Q.sub ? 0 : m === 'shed' ? 4 : (big || Q.g === 'grand' || st.shops) && m !== 'terrace' ? 3 : r() < 0.25 ? 3 : 4;
        const o = owns(Q, x, z) ? house(x, z, -nx, -nz, w, d, m, Math.min(fl, 6), Q, style, { tight: K.gap < 0.003 }) : null;
        const fx = x - nx * (d / 2 + 0.003), fz = z - nz * (d / 2 + 0.003);
        if (o && big && !Q.sub && o.H > 0.1 && o.m !== 'shell' && r() < 0.3) banner(fx, fz, faceTo(-nx, -nz), o.base + o.H - 0.042, 0.013, 0.034, L.flag);
        if (o && Q.sub && Q.sub.flag && big && r() < (Q.sub.flagRate || 0.25)) banner(fx, fz, faceTo(-nx, -nz), o.base + o.H - 0.042, 0.013, 0.034, Q.sub.flag);
        if (o && st.shops && !Q.sub) fix('awning', x - nx * (d / 2), z - nz * (d / 2), faceTo(-nx, -nz), [w * 0.8, 0.018, 0.014], L.wood, pick(L.awning, r), { yoff: o.base + 0.03 - hAt(x - nx * d / 2, z - nz * d / 2), far: 1.6, x4: [10, r(), 0, 0], lv: 'banners' });
        s += o ? w + K.gap * (0.4 + r()) : 0.012;
      }
    }
  }
  const order = { main: 0, quay: 1, prom: 2, grid: 3, ring: 4, lane: 5 };
  for (const st of streets.slice().sort((a, b) => order[a.kind] - order[b.kind])) frontage(st);

  // ---- mills and their chimneys where the works are
  for (const Q of Z) if (Q.f.includes('mills')) {
    const n = Math.max(3, Math.round(Q.zn.a * Q.zn.b * 18));
    for (let k = 0; k < n; k++) {
      const u = (r() * 2 - 1) * Q.zn.a, v = (r() * 2 - 1) * Q.zn.b, [x, z] = Q.F.out(u, v);
      if (wet(x, z) || !owns(Q, x, z)) continue;
      // beside a building, in its yard
      const sp = siteNear(x, z, 1, 0, 0.014, 0.014, 0.12, Q); if (!sp) continue;
      const h = 0.2 + r() * 0.12;
      add('stack', sp[0], sp[1], 0, [0.02, h, 0.02], Q.sub ? Q.sub.stone[0] : L.stone[0], Q.sub ? Q.sub.stone[0] : L.stone[0], { pri: 1.8, x4: [5, r(), 0, 0] });
      take(sp[0], sp[1], 1, 0, 0.014, 0.014, 2);
      smoke.push([sp[0], hAt(sp[0], sp[1]) + h, sp[1], r()]);
    }
  }
  // ---- redwoods towering over the bird folk's quarter
  for (const Q of Z) if (Q.f.includes('groves')) {
    for (let k = 0; k < Math.round(Q.zn.a * Q.zn.b * 60); k++) {
      const u = (r() * 2 - 1) * Q.zn.a, v = (r() * 2 - 1) * Q.zn.b, [x, z] = Q.F.out(u, v);
      if (wet(x, z) || occAt(x, z) !== 0) continue;
      const h = 0.18 + r() * 0.12;
      add('redwood', x, z, r() * TAU, [h * 0.32, h, h * 0.32], [0.30, 0.18, 0.12], [0.16, 0.26, 0.16], { pri: 1.3, rad: 0.03, x4: [0, 0, 0, 0] });
      take(x, z, 1, 0, 0.02, 0.02, 2);
    }
  }
  // ---- back courts: more houses deep in the blocks of the busy boroughs, gardens in the quiet ones
  for (const Q of Z) {
    const K = KINDS[Q.g] || KINDS.homes; if (K.none) continue;
    const zn = Q.zn, A = zn.a + GROW, B = zn.b + GROW;
    for (let u = -A; u <= A; u += 0.05) for (let v = -B; v <= B; v += 0.05) {
      const [x, z] = Q.F.out(u + (r() - 0.5) * 0.02, v + (r() - 0.5) * 0.02);
      if (!owns(Q, x, z) || occAt(x, z) !== 0 || wet(x, z)) continue;
      const q = r(), ax = r() < 0.5, sg = r() < 0.5 ? 1 : -1, [ux, uz] = Q.F.dir(ax ? sg : 0, ax ? 0 : sg);
      if (Q.g === 'homes' || Q.g === 'villas') {
        if (q < 0.45) { if (isFree(x, z, 1, 0, 0.02, 0.02)) { const sc = 0.026 + r() * 0.012, palm = Q.sub ? Q.sub.palms : L.palms; add(palm ? 'palm' : 'tree', x, z, r() * TAU, palm ? [sc * 1.5, sc * 1.8, sc * 1.5] : [sc, sc * 1.2, sc], palm ? [0.42, 0.33, 0.22] : [0.3, 0.22, 0.15], L.leaf.map((c) => c * (0.85 + r() * 0.3)), { pri: 0.45, rad: 0.025, x4: [0, 0, 0, 0] }); take(x, z, 1, 0, 0.017, 0.017, 2); } }
        else if (q < 0.7) house(x, z, ux, uz, K.w[0] * 0.85, K.d[0] * 0.8, 'town', 2, Q, 4, { pri: 0.7 });
      } else if (q < 0.85) house(x, z, ux, uz, K.w[0] + r() * 0.02, K.d[0] * 0.85, Q.g === 'works' ? 'shed' : 'town', Math.max(2, K.fl[0] - 1), Q, 4, { pri: 0.75 });
    }
  }
  // ---- covered bridges between upper floors across the narrow streets (graphics level: skybridges)
  {
    const spots = [];
    for (const st of streets) {
      if (L.noSky || st.kind !== 'grid' || !st.Q || st.Q.sub || (st.Q.g !== 'dense' && st.Q.g !== 'grand')) continue;
      const p = st.p, cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      for (let s = 0.05; s < cum[cum.length - 1] - 0.05; s += 0.03) {
        if (r() > 0.07) continue;
        const a = along(p, cum, s), nx = -a[3], nz = a[2], o = st.hw + 0.022;
        const k1 = cellAt(a[0] + nx * o, a[1] + nz * o), k2 = cellAt(a[0] - nx * o, a[1] - nz * o);
        if (k1 < 0 || k2 < 0) continue;
        const h1 = heights[who[k1]], h2 = heights[who[k2]];
        if (!h1 || !h2 || h1 === h2 || !h1.H || !h2.H || Math.min(h1.H, h2.H) < G0 + 2 * ST) continue;
        if (spots.some((q) => Math.hypot(q[0] - a[0], q[1] - a[1]) < 0.35)) continue;
        spots.push([a[0], a[1]]);
        const y = Math.max(h1.base, h2.base) + G0 + ST * 0.6;
        fix('skybridge', a[0], a[1], alongTo(nx, nz), [st.hw * 2 + 0.03, 0.028, 0.024], L.stone[0], pick(L.tile, r), { yoff: y - hAt(a[0], a[1]), far: 1.5, x4: [3, r(), 0.3, 0.021], lv: 'skybridges' });
      }
    }
  }
  // ---- trees along the avenues (graphics level: avenue trees)
  for (const st of streets) if (st.kind === 'main' && !st.strip) {
    const p = st.p, cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    for (let s = 0.03; s < cum[cum.length - 1] - 0.02; s += 0.042) for (const sg of [-1, 1]) {
      const a = along(p, cum, s), x = a[0] - a[3] * sg * (st.hw + 0.008), z = a[1] + a[2] * sg * (st.hw + 0.008);
      if (wet(x, z) || occAt(x, z) > 1 || !zoneAt(x, z)) continue;
      const pq = zoneAt(x, z), palm = pq.sub ? pq.sub.palms : L.palms;
      fix(palm ? 'palm' : 'tree', x, z, r() * TAU, palm ? [0.026, 0.04, 0.026] : [0.017, 0.024, 0.017], palm ? [0.42, 0.33, 0.22] : [0.3, 0.22, 0.15], L.leaf, { far: 1.7, lv: 'avenueTrees' });
    }
  }
  for (const f of FX) f.after();

  // ---- cobbles to draw, and ground the forest keeps off
  for (const st of streets) {
    const flat = []; for (const q of st.p) flat.push(q[0], q[1]);
    cobbles.push({ p: flat, w0: st.hw * 2, w1: st.hw * 2 });
  }
  for (let j = 0; j < ONZ; j += 2) for (let i = 0; i < ONX; i += 2) if (own[j * ONX + i] >= 0) clear.push([X0 + (i + 1) * OC, Z0 + (j + 1) * OC, OC * 1.6]);
  if (keep.at) clear.push([keep.at[0], keep.at[1], 0.4]);

  // ---- thinning, as kit.js does it (farther off, fewer and bigger buildings; landmarks stay), but with a heap and a grid, since
  // a capital has thousands of buildings
  for (const c of cobbles) c.c = L.street;
  // ---- paved ground in the busy boroughs (half paved where the houses have gardens): a mask the towns draw on the land
  const pave = new Uint8Array(ONX * ONZ);
  for (let k = 0; k < pave.length; k++) {
    const q = own[k]; if (q < 0) continue; const Q = Z[q];
    if (Q.sub && Q.sub.timber || Q.f.some((f) => f === 'park' || f === 'beach' || f === 'cemetery' || f === 'oasis' || f === 'strand')) continue;
    pave[k] = Math.round((PAVE[Q.g] || 0) * 255);
  }
  thin(objs, keep);
  // a look may let some models go sooner than the thinning would (`farCap`: small pieces that cost a draw each from afar)
  if (L.farCap) for (const o of objs) if (L.farCap[o.m]) o.far = Math.min(o.far, L.farCap[o.m]);
  return { objs, fixed: fixed.filter((o) => !o.lv || G[o.lv]), keep, streets: [], cobbles, clear, smoke, planBridges: true, pave: { x0: X0, z0: Z0, cell: OC, nx: ONX, nz: ONZ, data: pave, col: L.paving || L.street[0] } };
}

/* The order buildings leave in as the view pulls back: always the one standing most alone (its distance to those already kept,
   over the two sizes, times its priority) is kept next, and that measure is its `far`. Same result as the plain search in kit.js. */
function thin(objs, keep) {
  const n = objs.length; if (!n) return;
  const mm = new Float64Array(n).fill(1e9), done = new Uint8Array(n);
  let maxRad = 0, minPri = 1e9, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const o of objs) { maxRad = Math.max(maxRad, o.rad); minPri = Math.min(minPri, o.pri); x0 = Math.min(x0, o.x); z0 = Math.min(z0, o.z); x1 = Math.max(x1, o.x); z1 = Math.max(z1, o.z); }
  const C = 0.1, GX = Math.max(1, Math.ceil((x1 - x0) / C) + 1), GZ = Math.max(1, Math.ceil((z1 - z0) / C) + 1), grid = Array.from({ length: GX * GZ }, () => []);
  objs.forEach((o, i) => grid[Math.min(GZ - 1, Math.floor((o.z - z0) / C)) * GX + Math.min(GX - 1, Math.floor((o.x - x0) / C))].push(i));
  // a max-heap of (value, index), ties to the lower index as the plain search does
  const hv = [], hi = [];
  const less = (a, b) => hv[a] < hv[b] || (hv[a] === hv[b] && hi[a] > hi[b]);
  const push = (v, i) => { hv.push(v); hi.push(i); let k = hv.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (!less(p, k)) break; [hv[p], hv[k]] = [hv[k], hv[p]]; [hi[p], hi[k]] = [hi[k], hi[p]]; k = p; } };
  const pop = () => { const v = hv[0], i = hi[0], lv = hv.pop(), li = hi.pop(); if (hv.length) { hv[0] = lv; hi[0] = li; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < hv.length && less(m, a)) m = a; if (b < hv.length && less(m, b)) m = b; if (m === k) break; [hv[m], hv[k]] = [hv[k], hv[m]]; [hi[m], hi[k]] = [hi[k], hi[m]]; k = m; } } return [v, i]; };
  const upd = (x, z, rad, bound) => {
    // only buildings close enough for this one to lower their measure: within bound x (their size + this one's)
    const R = bound * (maxRad + rad) / minPri + 1e-9;
    if (!isFinite(R) || R > (x1 - x0) + (z1 - z0) + 1) { for (let i = 0; i < n; i++) if (!done[i]) { const o = objs[i], v = Math.hypot(o.x - x, o.z - z) / (o.rad + rad); if (v < mm[i]) mm[i] = v; } return; }
    const i0 = Math.max(0, Math.floor((x - R - x0) / C)), i1 = Math.min(GX - 1, Math.floor((x + R - x0) / C)), j0 = Math.max(0, Math.floor((z - R - z0) / C)), j1 = Math.min(GZ - 1, Math.floor((z + R - z0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const k of grid[j * GX + i]) if (!done[k]) { const o = objs[k], v = Math.hypot(o.x - x, o.z - z) / (o.rad + rad); if (v < mm[k]) mm[k] = v; }
  };
  if (keep.at) upd(keep.at[0], keep.at[1], keep.rad, Infinity);
  for (let i = 0; i < n; i++) if (objs[i].lock) { done[i] = 1; objs[i].far = 390; upd(objs[i].x, objs[i].z, objs[i].rad, Infinity); }
  for (let i = 0; i < n; i++) if (!done[i]) push(mm[i] * objs[i].pri, i);
  while (hv.length) {
    const [v, i] = pop();
    if (done[i]) continue;
    const cur = mm[i] * objs[i].pri;
    if (cur < v) { push(cur, i); continue; }                    // its measure fell since it went in: back in at its true value
    const o = objs[i]; done[i] = 1; o.far = Math.min(390, Math.max(1.3, cur / 0.74));
    upd(o.x, o.z, o.rad, hv.length ? hv[0] : 0);
  }
}

/* ---- the painting (GLSL, part of the building shader in towns.js). x4[0]: 3 arcaded stone, 4 stone with doors and shop fronts, 5 brick,
   6 a banner, 7 plain plaster, 8 the stadium, 9 plain stonework, 10 striped canvas, 11 a mown lawn, 12 clay (the bug folk's), 13 a
   windmill, 14 a fort's earthworks, 15 a casino, 16 a glowing sign; + 0.5 a ribbed dome (clay: a round tower). x4[1] a seed, x4[2]
   the share of windows lit (a banner: its emblem, 0 a sun, 1 a gear, 2 a beetle in a laurel; a sign: 0 dice, 1 a spade, 2 the
   beetle, 3 cards, 4 a star; the stadium: over 1.5 a club's teal and black crowd; plain stonework: 1 a lighthouse's lamp), x4[3]
   the wall top in world units (0: no windows). Every pattern fades to the colour it averages to once it is too small to see. */
// ---- paved ground (drawn on the land under the buildings, as the borough ground is: a touch nearer the eye along the line of sight)
export const PAVE_VS = /* glsl */`
out vec3 vW;
void main(){
  vW = position; vec3 e = cameraPosition - position; float d = length(e);
  gl_Position = projectionMatrix * viewMatrix * vec4(position + e / d * min(d * 0.5, max(0.1, d * 0.01)), 1.0);
}`;
export const PAVE_FS = /* glsl */`
precision highp float;
uniform sampler2D uMask; uniform vec4 uBox; uniform float uShow, uDetail; uniform vec3 uCol;
in vec3 vW;
${NOISE}${LIGHT}
void main(){
  float m = texture(uMask, (vW.xz - uBox.xy) / uBox.zw).r, a = smoothstep(0.08, 0.45, m) * (0.35 + 0.6 * m) * uShow;
  if (a < 0.01) discard;
  vec2 q = vW.xz / 0.014; float fw = max(fwidth(q.x), fwidth(q.y)), k = (1.0 - smoothstep(0.15, 0.4, fw)) * uDetail;
  vec2 f = abs(fract(q + vec2(0.0, 0.5 * mod(floor(q.x), 2.0))) - 0.5);
  float joint = 1.0 - smoothstep(0.44 - fw, 0.47 + fw, max(f.x, f.y));
  vec3 col = uCol * (0.9 + 0.14 * vnoise(vW.xz * 34.0)) * (1.0 - 0.14 * (1.0 - joint) * k) * (0.92 + 0.1 * hash(floor(q)) * k);
  col *= (1.0 - 0.18 * cloudShade(vW.xz)) * shadeAt(vW);
  gl_FragColor = vec4(haze(col, vW), a);
}`;

export const STONE_FS = /* glsl */`
// (G0, ST: a stone house's ground floor and upper floors, as the layout builds them)
float cover(float d, float fw){ return 1.0 - smoothstep(-fw, fw, d); }
// an arched opening, p measured from the middle of its sill: half width hw, crown at h
float archD(vec2 p, float hw, float h){ float sp = h - hw; return p.y < sp ? max(abs(p.x) - hw, -p.y) : length(p - vec2(0.0, sp)) - hw; }
float boxD(vec2 p, vec2 hs){ vec2 d = abs(p) - hs; return max(d.x, d.y); }
float hexD(vec2 p, float r){ p = abs(p); return max(p.x * 0.866 + p.y * 0.5, p.y) - r; }
// emblems, in units of their own size (about -1 .. 1): a beetle seen from above, and a laurel wreath open at the top
float beetleD(vec2 p){
  float body = (length((p - vec2(0.0, -0.1)) / vec2(0.27, 0.4)) - 1.0) * 0.27, head = length(p - vec2(0.0, 0.38)) - 0.13;
  float legs = 9.0; for (int i = 0; i < 3; i++) { float y = -0.32 + float(i) * 0.22; legs = min(legs, max(abs(abs(p.x) - 0.33) - 0.11, abs(p.y - y - (abs(p.x) - 0.22) * 0.5 * float(i - 1)) - 0.03)); }
  float horns = max(abs(abs(p.x) - 0.1 - (p.y - 0.5) * 0.4) - 0.025, abs(p.y - 0.58) - 0.09);
  return min(min(max(min(body, head), 0.022 - abs(p.x) * step(p.y, 0.26)), legs), horns);
}
float laurelD(vec2 p){
  float r = length(p), a = atan(p.x, p.y), lf = fract(abs(a) * 14.0 / 6.2832) - 0.5;
  return abs(a) < 0.5 ? 9.0 : (length(vec2((r - 0.8) / 0.12, lf / 0.36)) - 1.0) * 0.1;
}
float emblemD(vec2 p, float k){
  if (k < 0.5) {                                                     // a die, tilted, five pips
    float c = 0.966, s = 0.259; p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    vec2 d = abs(p) - 0.42; float sq = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.16;
    return min(abs(sq) - 0.07, min(length(p), length(abs(p) - vec2(0.28))) - 0.11);
  }
  if (k < 1.5) {                                                     // a spade
    vec2 q = vec2(abs(p.x), p.y);
    float lobes = length(q - vec2(0.27, -0.12)) - 0.3, top = max(0.845 * q.x + 0.535 * (p.y - 0.85), -(p.y + 0.05));
    float stem = max(abs(p.x) - (0.05 + max(0.0, -0.3 - p.y) * 0.55), abs(p.y + 0.55) - 0.25);
    return min(min(lobes, top), stem);
  }
  if (k < 2.5) return min(beetleD(p * 1.35) / 1.35, laurelD(p));    // the beetle in a laurel
  if (k < 3.5) {                                                     // a fan of three cards
    float d = 9.0; for (int i = -1; i <= 1; i++) { float a = float(i) * 0.42, c = cos(a), s = sin(a); vec2 q = p - vec2(0.0, -0.85); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); d = min(d, abs(boxD(q - vec2(0.0, 0.95), vec2(0.27, 0.42))) - 0.05); }
    return min(d, abs(p.x) + abs(p.y - 0.12) - 0.15);
  }
  float a = atan(p.x, p.y), k5 = abs(fract(a * 5.0 / 6.2832 + 0.5) - 0.5) * 2.0;   // a star
  return (length(p) - mix(0.88, 0.38, k5)) * 0.6;
}
// a four-pointed star of radius r (two thin lozenges crossed)
float star4D(vec2 p, float r){ p = abs(p); float k = 0.3; return min(p.x / k + p.y, p.y / k + p.x) * k / (1.0 + k) - r * k / (1.0 + k); }
vec3 sGlow = vec3(0.0);                                              // lamp light the painting adds
uniform float uOrn;                                                  // graphics level: window frames, shutters, balconies, flowers
// a wall: q across and up the face (world units), w the face's width, fw how much of q one pixel covers. No derivatives in here,
// and one way out: both matter on some graphics chips
vec3 stoneWall(vec3 col, vec2 q, float w, float fw, float sty, float seed){
  vec3 cream = vec3(0.96, 0.93, 0.85), blue = vec3(0.13, 0.29, 0.58), gold = vec3(0.88, 0.68, 0.28);
  vec3 glass = vec3(0.09, 0.10, 0.12), lamp = vec3(0.98, 0.76, 0.44), iron = vec3(0.11, 0.11, 0.12);
  const float G0 = ${G0.toFixed(3)}, ST = ${ST.toFixed(3)};
  float nearB = 1.0 - smoothstep(0.0022, 0.0045, fw), nearS = 1.0 - smoothstep(0.0009, 0.002, fw), H = vX.w;
  vec3 base;
  // (the work below is skipped where its result would be faded out anyway: far off, a face is its colour and a hint of windows)
  if (sty == 5.0 && nearS > 0.0) {                                   // brick in stretcher bond, pale mortar
    float row = q.y / 0.0042, ri = floor(row), bx = q.x / 0.009 + mod(ri, 2.0) * 0.5, bi = floor(bx);
    float m = max(band(min(fract(row), 1.0 - fract(row)) * 0.0042, 0.00035, fw), band(min(fract(bx), 1.0 - fract(bx)) * 0.009, 0.00035, fw));
    base = mix(col, mix(col * (0.85 + 0.25 * hash(vec2(bi, ri))), vec3(0.74, 0.68, 0.58), m * 0.8), nearS);
  } else if (sty == 7.0 || sty == 12.0 || sty == 13.0) base = col * (0.9 + 0.16 * vnoise(q * 400.0 + seed)) * (sty == 12.0 ? 0.96 + 0.06 * vnoise(q * 90.0 + seed) : 1.0);
  else if (sty == 17.0 && nearS > 0.0) base = mix(col, ashlar(col, q * 1.3, fw * 1.3), nearS * 0.6);   // old royal stone: bigger blocks
  else if (sty != 5.0 && nearS > 0.0) base = mix(col, ashlar(col, q * 2.0, fw * 2.0), nearS * 0.55);
  else base = col;
  if (sty == 17.0) {                                                 // weathered: blotches of newer and older stone, soot run down from the top
    base *= mix(1.0, (0.9 + 0.18 * vnoise(q * 60.0 + seed)) * (1.0 - 0.12 * vnoise(vec2(q.x * 600.0, q.y * 25.0) + seed)), nearB);
    if (H > 0.001) base *= 1.0 - 0.2 * smoothstep(H - 0.03, H, q.y);
  }
  vec3 res = base;
  // from afar a face is its colour and a hint of windows (a casino's: a glow in its own colour)
  vec3 farC = sty == 15.0 ? mix(base, vR, 0.14) : mix(base, glass, sty == 9.0 ? 0.04 : sty == 17.0 ? 0.1 : 0.12);
  if (sty == 15.0 && H > 0.001) sGlow += vR * 0.07 * (1.0 - nearB);
  if (sty == 9.0 && vX.z > 0.5) {                                    // a lighthouse's lamp room
    sGlow += lamp * 0.6;
    res = mix(lamp, iron, step(0.88, fract(atan(vP.z, vP.x) * 10.0 / 6.2832)) * nearS);
  } else if (H > 0.001 && nearB <= 0.0) res = farC;
  else if (H > 0.001) {
    float bw0 = sty == 5.0 ? 0.017 : sty == 8.0 || sty == 15.0 ? 0.024 : 0.021, nb = max(1.0, floor(w / bw0 + 0.3)), bw = w / nb;
    float px = (q.x + w * 0.5) / bw, pi = floor(px), u = (fract(px) - 0.5) * bw, y = q.y, hb = hash(vec2(pi, seed));
    vec3 det = base, fill = glass, ovc = vec3(0.0); float open = 0.0, ova = 0.0, lampOn = 0.0;
    if (sty == 17.0) {                                               // old royal stone: heavy doors, tall arched windows, many shuttered or boarded, few lit
      vec3 wood = vec3(0.27, 0.19, 0.13), shut = vec3(0.22, 0.28, 0.24);
      float tall = step(0.1, H);                                     // a keep: few and narrow windows
      if (y > H) open = 0.0;
      else if (y < G0) {
        if (hb < 0.45 || tall > 0.5) {                               // a heavy arched door in a stone surround
          float dd = archD(vec2(u, y), bw * 0.24, G0 * 0.74);
          float on = tall > 0.5 ? step(0.75, hb) : 1.0;
          open = cover(dd, fw) * on; fill = wood * (0.8 + 0.3 * hash(vec2(pi, 2.0))) * (1.0 - 0.3 * band(abs(u), 0.0003, fw) * nearS);
          det = mix(det, col * 1.1, cover(dd - 0.0014, fw) * on * nearS);
        } else {                                                     // a shop front, boarded up, a plank nailed across
          float dd = boxD(vec2(u, y - G0 * 0.42), vec2(bw * 0.34, G0 * 0.3)), pl = fract(y / 0.0026);
          open = cover(dd, fw);
          fill = wood * (0.72 + 0.3 * hash(vec2(pi, floor(y / 0.0026)))) * (1.0 - 0.3 * band(min(pl, 1.0 - pl) * 0.0026, 0.0002, fw) * nearS);
          fill = mix(fill, wood * 1.3, band(abs(u * 0.8 + y - G0 * 0.42), 0.0011, fw) * nearS);
        }
        det = mix(det, det * 0.74, cover(y - 0.004, fw));          // the plinth, dark with damp
      } else if (y > H - 0.006) {                                    // a heavy cornice, sooted under its lip, dentils
        float t = (y - H + 0.006) / 0.006;
        det = mix(col * 1.05, col * 0.5, smoothstep(0.55, 0.15, t));
        det = mix(det, col * 0.68, band(abs(fract(q.x / 0.004) - 0.5) * 0.004, 0.0007, fw) * step(t, 0.45) * step(0.2, t) * nearS);
      } else {
        float top = H - 0.006, nf = max(1.0, floor((top - G0) / ST + 0.4)), sh = (top - G0) / nf, fi = floor((y - G0) / sh), v = fract((y - G0) / sh) * sh;
        float hr = hash(vec2(pi * 1.7 + 3.1, fi * 2.3 + seed)), hw = bw * (tall > 0.5 ? 0.09 : 0.21), wy = sh * 0.2;
        float dd = archD(vec2(u, v - wy), hw, sh * 0.6), on = tall > 0.5 ? step(0.5, mod(fi + pi, 2.0)) : 1.0;
        open = cover(dd, fw) * on;
        lampOn = step(hash(vec2(pi + 9.0, fi * 1.31 + seed)), vX.z);
        if (hr < 0.3) {                                              // shut: two leaves of slats
          float sl = abs(fract((v - wy) / 0.0016) - 0.5) * 0.0016;
          fill = shut * (0.8 + 0.3 * hash(vec2(pi, fi))) * (1.0 - 0.25 * band(sl, 0.0002, fw) * nearS) * (1.0 - 0.4 * band(abs(u), 0.0003, fw) * nearS);
          lampOn = 0.0;
        } else if (hr < 0.48) {                                      // boarded: planks nailed slantwise over the dark
          float pk = band(abs(fract((v - wy + u * 0.4) / 0.004) - 0.5) * 0.004, 0.0014, fw);
          fill = mix(glass, wood * (0.85 + 0.3 * hash(vec2(pi, fi + 7.0))), mix(0.7, pk, nearS));
          lampOn = 0.0;
        } else fill = mix(glass, lamp, lampOn);
        sGlow += lamp * 0.4 * open * lampOn * nearB;
        det = mix(det, col * 1.08, cover(dd - 0.0011, fw) * on * nearS);   // a plain stone surround
        det = mix(det, col * 0.82, cover(abs(v - 0.0006) - 0.0006, fw) * nearS);   // a string course at each floor
      }
    } else if (sty == 12.0) {                                               // the bug folk's clay: teal doors, round and six-sided windows in dark frames, a honeycomb frieze
      vec3 teal = vec3(0.10, 0.42, 0.40), frame = col * 0.42;
      float top = H - 0.007;
      if (y > H) open = 0.0;
      else if (y < G0) {
        if (hb < 0.45) {
          float dd = archD(vec2(u, y), bw * 0.22, G0 * 0.7);
          open = cover(dd, fw); fill = teal * (0.8 + 0.4 * hash(vec2(pi, 3.0)));
          det = mix(det, frame, cover(dd - 0.0012, fw) * nearS);
        } else {
          float dd = length(vec2(u, y - G0 * 0.55)) - bw * 0.17;
          lampOn = step(hash(vec2(pi + 1.3, seed)), vX.z); fill = mix(glass, lamp, lampOn);
          open = cover(dd, fw); sGlow += lamp * 0.35 * open * lampOn * nearB;
          det = mix(det, frame, cover(dd - 0.0012, fw) * nearS);
        }
      } else if (y > top) {
        float hs = 0.0022; vec2 hp = vec2(q.x / (hs * 1.732), (y - top) / (hs * 1.5)); float ri = floor(hp.y); hp.x += mod(ri, 2.0) * 0.5;
        float hd = hexD((fract(hp) - 0.5) * vec2(hs * 1.732, hs * 1.5), hs * 0.6);
        det = mix(det, mix(col * 1.08, gold, 0.4), cover(hd, fw) * nearS);
        det = mix(det, frame, band(abs(hd), 0.00025, fw) * nearS);
      } else {
        float nf = max(1.0, floor((top - G0) / ST + 0.4)), sh = (top - G0) / nf, fi = floor((y - G0) / sh), v = fract((y - G0) / sh) * sh;
        float hr = hash(vec2(pi * 1.7 + 3.1, fi * 2.3 + seed)), rr = bw * 0.16;
        vec2 c = vec2(u, v - sh * 0.5); float dd = hr < 0.5 ? length(c) - rr : hexD(c, rr);
        lampOn = step(hash(vec2(pi + 9.0, fi * 1.31 + seed)), vX.z); fill = mix(glass, lamp, lampOn);
        open = cover(dd, fw) * step(0.18, hr); sGlow += lamp * 0.4 * open * lampOn * nearB;
        det = mix(det, frame, cover(dd - 0.0013, fw) * step(0.18, hr) * nearS);
      }
    } else if (sty == 15.0) {                                        // a casino: arcades of light, tall arched windows glowing in its dome's colour, gilt frames, strings of bulbs
      vec3 neon = min(vR * 1.25 + 0.08, vec3(1.0)), bulbC = vec3(1.0, 0.87, 0.58);
      if (y > H) {
        open = cover(archD(vec2(u, mod(y - H, 0.03) - 0.004), bw * 0.28, 0.02), fw); fill = neon * 0.85; sGlow += neon * 0.35 * open * nearB;
      } else if (y < G0) {
        float dd = archD(vec2(u, y), bw * 0.38, G0 - 0.008);
        open = cover(dd, fw); fill = mix(lamp, neon, 0.4); sGlow += fill * 0.55 * open * nearB;
        det = mix(det, gold, cover(dd - 0.0013, fw) * nearS);
        det = mix(det, gold * 0.9, cover(abs(y - G0 + 0.0008) - 0.0012, fw) * nearS);
      } else if (y > H - 0.006) {                                    // a gilt cornice hung with bulbs
        det = mix(det, gold * 0.92, 0.7 * nearS);
        float bl = cover(length(vec2((fract(q.x / 0.003) - 0.5) * 0.003, y - H + 0.003)) - 0.0008, fw) * nearS;
        det = mix(det, bulbC, bl); sGlow += bulbC * 0.9 * bl;
      } else {
        float top = H - 0.006, nf = max(1.0, floor((top - G0) / ST + 0.4)), sh = (top - G0) / nf, fi = floor((y - G0) / sh), v = fract((y - G0) / sh) * sh;
        float hr = hash(vec2(pi * 1.7 + 3.1, fi * 2.3 + seed)), dd = archD(vec2(u, v - sh * 0.14), bw * 0.26, sh * 0.7);
        open = cover(dd, fw); fill = hr < 0.7 ? neon : lamp; sGlow += fill * 0.6 * open * nearB;
        det = mix(det, gold, cover(dd - 0.0012, fw) * nearS);
        float bl = cover(length(vec2((fract(q.x / 0.003) - 0.5) * 0.003, v - 0.0009)) - 0.0007, fw) * nearS;
        det = mix(det, bulbC, bl); sGlow += bulbC * 0.8 * bl;
      }
    } else if (sty == 8.0) {                                                // the stadium: three tiers of arches between pilasters
      float th = H / 3.0, v = mod(y, th);
      if (y < H) {
        open = cover(archD(vec2(u, v - 0.002), bw * 0.33, th * 0.8), fw); fill = col * 0.28;
        det = mix(det, mix(base, cream, 0.35), (1.0 - cover(bw * 0.43 - abs(u), fw)) * nearB);
        det = mix(det, cream * 0.95, cover(abs(v - th + 0.002) - 0.0016, fw) * nearB);
      }
    } else if (y > H) {                                              // above the wall top (a drum, a belfry): tall arched openings
      open = cover(archD(vec2(u, mod(y - H, 0.03) - 0.004), bw * 0.28, 0.02), fw); fill = col * 0.22;
    } else if (H < G0 + ST * 0.7) {                                          // one tall storey (a church, a hall): tall windows of coloured glass
      open = cover(archD(vec2(u, y - H * 0.3), bw * 0.2, H * 0.55), fw);
      lampOn = step(hb, vX.z);
      fill = mix(mix(vec3(0.12, 0.18, 0.38), vec3(0.50, 0.20, 0.16), step(0.6, hash(vec2(pi, floor(y / 0.004))))), lamp, lampOn * 0.6);
      sGlow += lamp * 0.3 * open * lampOn * nearB;
    } else if (y < G0) {                                             // the ground floor
      if (sty == 3.0 || (sty == 4.0 && hb < 0.12)) {                // an arcade: round arches on piers, shop windows in the shade behind
        open = cover(archD(vec2(u, y), bw * 0.36, G0 - 0.011), fw);
        float shop = cover(boxD(vec2(u, y - G0 * 0.28), vec2(bw * 0.2, G0 * 0.22)), fw);
        lampOn = step(hash(vec2(pi + 1.3, seed)), vX.z + 0.25);
        fill = mix(col * 0.3 + 0.02, mix(glass * 1.6, lamp, lampOn), shop * 0.9);
        sGlow += lamp * 0.3 * open * shop * lampOn * nearB;
        det = mix(det, cream, cover(abs(y - G0 * 0.5) - 0.0009, fw) * cover(abs(u) - bw * 0.36 - 0.002, fw) * nearS);   // the imposts
      } else if (sty == 7.0) {
        open = hb < 0.35 ? cover(archD(vec2(u, y), bw * 0.18, G0 * 0.6), fw) : 0.0; fill = vec3(0.20, 0.14, 0.09);
      } else if (hb < 0.4 || sty == 9.0) {                          // a door
        open = cover(archD(vec2(u, y), bw * (sty == 5.0 ? 0.34 : 0.2), G0 * (sty == 5.0 ? 0.8 : 0.68)), fw);
        fill = vec3(0.30, 0.20, 0.13) * (0.85 + 0.3 * hash(vec2(pi, 2.0))) * (1.0 - 0.25 * band(abs(u), 0.0003, fw) * nearS);
      } else {                                                       // a shop front
        open = cover(archD(vec2(u, y - G0 * 0.12), bw * 0.34, G0 * 0.6), fw);
        lampOn = step(hash(vec2(pi + 1.3, seed)), vX.z + 0.2);
        fill = mix(mix(glass * 1.4, lamp, lampOn * 0.85), col * 0.5, cover(abs(u) - 0.0004, fw) * nearS);
        sGlow += lamp * 0.25 * open * lampOn * nearB;
      }
      det = mix(det, det * 0.78, cover(y - 0.003, fw));                                  // the plinth
      det = mix(det, sty == 5.0 ? cream * 0.9 : cream, cover(abs(y - G0 + 0.0008) - 0.0012, fw) * nearS);   // a string course over it
    } else if (y > H - 0.006 && sty != 7.0) {                        // under the cornice: a frieze of blue tiles (brick: a stone band)
      float t = (y - H + 0.006) / 0.006;
      if (sty == 5.0 || sty == 9.0) det = cream * (sty == 9.0 ? 0.8 : 0.92);
      else {
        float d = abs(fract(q.x / 0.006) - 0.5) + abs(t - 0.5);
        vec3 tile = mix(mix(blue, cream, cover(d - 0.3, 0.05)), gold, cover(d - 0.12, 0.05));
        det = mix(mix(blue, cream, cover(min(t, 1.0 - t) - 0.14, fw / 0.006)), mix(blue, cream, 0.3), 1.0 - nearS);
        det = mix(det, tile, cover(0.14 - min(t, 1.0 - t), fw / 0.006) * nearS);
      }
    } else {                                                         // the floors above
      float top = H - (sty == 7.0 ? 0.0 : 0.006), nf = max(1.0, floor((top - G0) / ST + 0.4)), sh = (top - G0) / nf;
      float fy = (y - G0) / sh, fi = floor(fy), v = fract(fy) * sh;
      float hw = bw * (sty == 5.0 ? 0.28 : sty == 9.0 ? 0.14 : 0.2), wy = sh * 0.24, wh = sh * (sty == 5.0 ? 0.6 : 0.52);
      float hr = hash(vec2(pi * 1.7 + 3.1, fi * 2.3 + seed));
      lampOn = step(hash(vec2(pi + 9.0, fi * 1.31 + seed)), vX.z);
      fill = mix(glass, lamp, lampOn);
      if (sty == 7.0) open = cover(length(vec2(u, v - sh * 0.55)) - bw * 0.13, fw) * step(0.3, hr);
      else if (sty == 9.0) open = cover(boxD(vec2(u, v - sh * 0.5), vec2(hw, sh * 0.2)), fw);
      else open = cover(archD(vec2(u, v - wy), hw, wh), fw);
      sGlow += lamp * 0.4 * open * lampOn * nearB;
      if (sty == 5.0) {                                              // a mill window: glazing bars, a stone sill, a stone band at each floor
        float gx = abs(fract(u / (hw * 0.5) + 0.5) - 0.5) * hw * 0.5, gy = abs(fract((v - wy) / 0.005) - 0.5) * 0.005;
        fill = mix(fill, vec3(0.42, 0.40, 0.37), max(band(gx, 0.00025, fw), band(gy, 0.00025, fw)) * nearS);
        det = mix(det, cream, cover(boxD(vec2(u, v - wy + 0.0009), vec2(hw * 1.15, 0.0009)), fw) * nearS);
        det = mix(det, cream * 0.92, cover(abs(v - 0.0008) - 0.0008, fw) * nearS);
      }
      if ((sty == 3.0 || sty == 4.0) && nearS > 0.0 && uOrn > 0.5) {
        det = mix(det, mix(det, cream, 0.6), cover(archD(vec2(u, v - wy), hw + 0.0009, wh + 0.0009), fw) * nearS);   // a moulded frame
        det = mix(det, cream, cover(boxD(vec2(u, v - wy + 0.0007), vec2(hw * 1.3, 0.0007)), fw) * nearS);        // the sill
        if (hr < 0.6) {                                              // shutters folded back, painted blue
          float sd = cover(boxD(vec2(abs(u) - hw * 1.55, v - wy - (wh - hw) * 0.5), vec2(hw * 0.5, (wh - hw) * 0.5)), fw);
          det = mix(det, vec3(0.20, 0.36, 0.56) * (0.85 + 0.15 * step(0.5, fract(v / 0.0014))), sd * nearS);
        }
        if ((fi < 0.5 && (sty == 3.0 || hr > 0.5)) || hr > 0.88) {   // a balcony: a stone slab, iron railings in front of the window
          float slab = cover(boxD(vec2(u, v - wy + 0.0005), vec2(hw * 1.9, 0.0006)), fw);
          float rail = cover(boxD(vec2(u, v - wy - 0.004), vec2(hw * 1.9, 0.004)), fw)
                     * max(band(abs(fract(u / 0.0012) - 0.5) * 0.0012, 0.00022, fw), band(abs(v - wy - 0.0076), 0.0003, fw));
          ovc = mix(iron, cream * 0.9, slab); ova = max(slab, rail) * nearS;
          if (hash(vec2(pi * 3.1 + 0.7, fi + seed * 5.0)) < 0.3) {   // bougainvillea spilling over it
            float sd = hash(vec2(pi, fi + 4.0)) < 0.5 ? -1.0 : 1.0;
            vec2 cq = vec2(u - sd * hw * 1.3, (v - wy - 0.003) * 0.75);
            float blob = 1.0 - smoothstep(bw * 0.22, bw * 0.36, length(cq) + bw * 0.18 * (vnoise(q * 2200.0 + seed) - 0.5));
            vec3 fl = mix(vec3(0.20, 0.36, 0.15), vec3(0.82, 0.17, 0.50), smoothstep(0.42, 0.62, vnoise(q * 3000.0 + seed * 2.0)));
            ovc = mix(ovc, fl, blob); ova = max(ova, blob * nearS);
          }
        }
      }
    }
    det = mix(mix(det, fill, open), ovc, ova);
    res = mix(farC, det, nearB);
  }
  return res;
}
${goldFS(G0, ST)}
vec3 stoneLook(vec3 col){
  float sty = floor(vX.x + 0.01), seed = vX.y * 53.0, g = vP.w;
  if (sty > 19.5) return goldLook(col);                              // the golden look (kitgold.js)
  bool wall = abs(vMN.y) < 0.6, dome = fract(vX.x + 0.01) > 0.26, fz = abs(vMN.z) > abs(vMN.x);
  // every derivative first, while all the pixels of a quad still run together
  vec2 q = vec2(fz ? vLoc.x : vLoc.z, vLoc.y) / g, pw = vLoc.xy / g, rel = pw - vec2(0.0, 0.6 * vS.y);
  float fwq = max(fwidth(q.x), fwidth(q.y)) + 1e-6, fwy = fwidth(q.y), fxz = length(fwidth(vLoc.xz)) / g, fwr = fwidth(length(rel)) + 1e-6;
  float ry = vLoc.y / g / 0.0085 + vX.y * 3.0, fry = fwidth(ry), sy = vP.y * 40.0, fsy = fwidth(sy);
  float fa = length(fwidth(vP.xz)) / max(length(vP.xz), 1e-3) * 2.546 + 1e-4;
  vec2 f = vW.xz / 0.016; float fl = max(fwidth(f.x), fwidth(f.y)), fpw = max(fwidth(pw.x), fwidth(pw.y)) + 1e-6;
  vec3 cream = vec3(0.96, 0.93, 0.85), blue = vec3(0.13, 0.29, 0.58), gold = vec3(0.88, 0.68, 0.28), lamp = vec3(0.98, 0.76, 0.44);
  vec3 res = col;
  if (uDetail < 0.5) {
    if (sty == 16.0) { res = mix(col, vR, 0.5); sGlow += vR * 0.3; }  // a glowing sign stays a glow
    else if (sty == 18.0) { float rr = length(vP.xz) * 2.0; res = mix(col, vR, (1.0 - step(0.05, abs(rr - 0.85))) * 0.6); }   // a circle: one faint ring
    else if (wall && vPart < 0.5 && sty != 6.0 && sty < 9.5) res = col * 0.93;
  }
  else if (sty == 16.0) {                                            // a glowing sign: an emblem in light on a dark board, a border of bulbs
    if (abs(vMN.z) > 0.5) {
      float W = vS.x, Hh = vS.y, sc = 0.5 * min(W, Hh) * 0.8, fe = fpw / sc;
      float em = cover(emblemD((pw - vec2(0.0, 0.5 * Hh)) / sc, vX.z), fe), far = smoothstep(0.06, 0.25, fe);
      float ex = 0.5 * W - abs(pw.x), ey = 0.5 * Hh - abs(pw.y - 0.5 * Hh), per = ex < ey ? pw.y : pw.x;
      float bl = cover(length(vec2(min(ex, ey) - 0.0022, (fract(per / 0.004) - 0.5) * 0.004)) - 0.0009, fpw) * (1.0 - smoothstep(0.0008, 0.0016, fpw));
      vec3 neon = min(vR * 1.2 + 0.08, vec3(1.0)), bulbC = vec3(1.0, 0.88, 0.6);
      float e = mix(em, 0.35, far);
      res = mix(mix(col, neon, e), bulbC, bl);
      sGlow += neon * e * 0.9 + bulbC * bl * 0.8;
    }
  }
  else if (sty == 18.0) {                                            // a circle scorched into the ground: two rings, runes between, a seven-pointed star, a faint glow
    vec2 p = vP.xz * 2.0; float rr = length(p), fr = fl * 0.032 / max(vS.x, 1e-4), far = smoothstep(0.03, 0.09, fr);
    float m = max(band(abs(rr - 0.92), 0.025, fr), band(abs(rr - 0.7), 0.018, fr));
    float an = atan(p.y, p.x) / 6.2832 + 0.5, sc = floor(an * 28.0), sa = fract(an * 28.0) - 0.5, h = hash(vec2(sc, seed));
    vec2 gq = vec2(sa * 2.27, (rr - 0.81) / 0.08);                 // a rune: a stem and a slanting stroke across it
    float rn = max(band(abs(gq.x), 0.13, fr / 0.08), band(abs(gq.x - gq.y * (h - 0.5) * 1.2 - (h > 0.5 ? 0.35 : -0.35)), 0.12, fr / 0.08) * step(0.3, h));
    m = max(m, rn * step(abs(gq.y), 0.75));
    float st = 9.0; for (int i = 0; i < 7; i++) { float a = (float(i) + 0.5) * 6.2832 / 7.0; st = min(st, abs(dot(p, vec2(cos(a), sin(a))) - 0.147)); }
    m = max(m, band(st, 0.018, fr) * step(rr, 0.66));
    m = mix(m, 0.22, far);
    res = mix(col * (0.85 + 0.25 * vnoise(p * 6.0 + seed)), vR, m);
    sGlow += vR * (m * 0.55 + 0.12 * (1.0 - smoothstep(0.3, 1.0, rr)));
  }
  else if (sty == 6.0 && vX.z > 2.5) {                               // the Daro flag: blue, a green band from the top of the hoist down to the fly, white stars
    if (vPart < 0.5) {
      float W = vS.x, Hh = vS.y;
      vec2 dl = normalize(vec2(W, -0.85 * Hh)); float bd = abs(dot(pw - vec2(-0.5 * W, 0.9 * Hh), vec2(-dl.y, dl.x)));
      float band0 = cover(bd - 0.1 * Hh, fwr);
      float s = star4D(pw - vec2(-0.25 * W, 0.24 * Hh), 0.3 * W);
      s = min(s, star4D(pw - vec2(0.12 * W, 0.86 * Hh), 0.1 * W)); s = min(s, star4D(pw - vec2(0.3 * W, 0.8 * Hh), 0.1 * W));
      s = min(s, star4D(pw - vec2(0.2 * W, 0.68 * Hh), 0.1 * W)); s = min(s, star4D(pw - vec2(0.38 * W, 0.6 * Hh), 0.1 * W));
      res = mix(mix(col, vec3(0.22, 0.45, 0.10), band0), vR, cover(s, fwr)) * (0.92 + 0.08 * vnoise(pw * 900.0));
    }
  }
  else if (sty == 6.0) {                                             // a banner: its field, a gilt border, a sun, a gear, or a beetle in a gold laurel
    if (vPart < 0.5) {
      float W = vS.x, R = 0.3 * W, r = length(rel), an = atan(rel.y, rel.x) / 6.2832;
      float em = vX.z > 0.5 ? cover(r - R * (0.72 + 0.22 * step(0.5, fract(an * 8.0))), fwr) * (1.0 - cover(r - R * 0.3, fwr))
                            : max(cover(r - R * 0.52, fwr), cover(r - R, fwr) * step(0.5, fract(an * 12.0)));
      float lau = 0.0;
      if (vX.z > 1.5) { float sc = R * 1.45; em = cover(beetleD(rel / sc * 1.35) / 1.35, fwr / sc); lau = cover(laurelD(rel / sc), fwr / sc); }
      float edge = min(0.5 * W - abs(pw.x), 0.97 * vS.y - pw.y);
      res = mix(mix(col, vR, max(em, cover(edge - 0.1 * W, fwr))), gold, lau) * (0.92 + 0.08 * vnoise(pw * 900.0));
    }
  }
  else if (sty == 10.0) { if (vPart > 0.5 && vPart < 1.5) res = mix(col, cream, step(0.5, fract(vP.x * 5.0 + 0.25))); }   // striped canvas
  else if (sty == 11.0) res = col * (0.94 + 0.1 * step(0.5, fract(vP.x * 7.0)));                                          // a mown lawn
  else if (vPart > 0.5 && vPart < 1.5) {
    if (sty == 12.0 || sty == 14.0) res = col * (0.88 + 0.2 * vnoise(vW.xz * 90.0 + vX.y * 10.0)) * (sty == 14.0 ? 0.94 + 0.1 * vnoise(vW.xz * 400.0) : 1.0);   // a flat clay roof; a rampart's turf
    else if (dome && sty != 17.0 && (vP.y > 0.57 || sty == 15.0)) {                // a dome: gilt ribs and a gilt lantern (a casino's: rings of bulbs)
      float rib = smoothstep(0.44 - fa, 0.44 + fa, abs(fract(atan(vP.z, vP.x) * 16.0 / 6.2832) - 0.5)) * (1.0 - smoothstep(0.08, 0.2, fa));
      res = vP.y > 0.93 ? gold : mix(col, gold, rib * 0.9);
      if (sty == 15.0) {
        float t = sy / 3.0, ft = fsy / 3.0, ab = atan(vP.z, vP.x) * 42.0 / 6.2832, fb = fa * 42.0 / 16.0, k = 1.0 - smoothstep(0.25, 0.5, max(ft, fb));
        float bl = (1.0 - smoothstep(0.2, 0.2 + max(ft, fb) + 0.05, length(vec2(fract(t) - 0.5, fract(ab) - 0.5))));
        res = mix(res, vec3(1.0, 0.88, 0.6), bl * k); sGlow += vec3(1.0, 0.85, 0.55) * (bl * k * 0.9 + 0.1 * (1.0 - k));
      }
    } else if (sty == 8.0) {                                         // the stands, full of people
      float fy = fract(sy), k = 1.0 - smoothstep(0.25, 0.6, fsy);
      vec2 cell = vec2(floor((atan(vP.z, vP.x) / 6.2832 + 0.5) * 240.0), floor(sy));
      float h = hash(cell + seed), h2 = hash(cell * 1.7 + 3.0);
      bool club = vX.z > 1.5;                                          // a club's ground: its fans in teal and black
      vec3 pc = h2 < 0.2 ? (club ? vec3(0.07, 0.45, 0.43) : blue) : h2 < 0.35 ? (club ? vec3(0.05, 0.05, 0.06) : gold) : h2 < 0.6 ? vec3(0.90, 0.88, 0.82) : h2 < 0.8 ? vec3(0.45, 0.30, 0.20) : vec3(0.65, 0.20, 0.15);
      vec3 c = mix(mix(col * 0.7, col, step(0.15, fy)), pc, step(h, 0.7) * step(0.2, fy) * step(fy, 0.8));
      res = mix(mix(col, vec3(0.55, 0.45, 0.38), 0.3), c, k);
    } else {                                                         // roof tiles in courses
      float k = 1.0 - smoothstep(0.3, 0.6, fry);
      res = col * (1.0 - 0.14 * smoothstep(0.7, 1.0, fract(ry)) * k) * (0.9 + 0.2 * vnoise(vW.xz * 70.0 + vX.y * 10.0));
    }
  }
  else if (sty == 13.0 && vPart > 2.5) {                             // a windmill's sail: canvas on a lattice of laths
    vec2 a = vec2(pw.x + pw.y - ${WINDMILL_HUB.toFixed(3)} * vS.y, pw.y - pw.x - ${WINDMILL_HUB.toFixed(3)} * vS.y) * 0.7071 / 0.0032;
    float lath = max(band(abs(fract(a.x) - 0.5), 0.12, fpw / 0.0032), band(abs(fract(a.y) - 0.5), 0.12, fpw / 0.0032));
    res = mix(mix(col, vec3(0.30, 0.22, 0.15), 0.3), mix(col, vec3(0.30, 0.22, 0.15), lath), 1.0 - smoothstep(0.0008, 0.002, fpw));
  }
  else if (wall && vPart > 2.5) res = mix(col * 0.96, ashlar(col, q * 2.0, fwq * 2.0), 1.0 - smoothstep(0.0009, 0.002, fwq));   // dressed stone
  else if (!wall && sty == 9.0) {                                    // the top of a podium, a quay or a bridge: flagstones
    vec2 ff = abs(fract(f + vec2(0.0, 0.5 * mod(floor(f.x), 2.0))) - 0.5);
    float k = 1.0 - smoothstep(0.15, 0.4, fl);
    res = col * (1.0 - 0.12 * k * smoothstep(0.44 - fl, 0.47 + fl, max(ff.x, ff.y))) * (0.95 + 0.08 * k * hash(floor(f)));
  }
  else if (wall && vPart < 0.5) {
    float w = fz ? vS.x : vS.z, fw = fwq;
    if (sty == 8.0 || ((sty == 12.0 || sty == 17.0) && dome)) { w = 3.1416 * (vS.x + vS.z) * 0.5; q.x = (atan(vP.z, vP.x) / 6.2832 + 0.5) * w; fw = max(fwy, fxz) + 1e-6; }
    res = stoneWall(col, q, w, fw, sty, seed);
  }
  return res;
}`;
