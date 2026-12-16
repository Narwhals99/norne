// Cities built to a look of their own. A planned city in the world data may carry `look` (a building tradition: 'timber' is the
// dark half-timbered river town), and its boroughs `g` (the look's own kind: dense, hill, slum, homes) and `f` (features: castle,
// arena, market, quay, graves, watch). Such a city is not laid out in rows like the other planned cities. Main streets wind from
// the roads that come in and from the bridgeheads to each borough's heart, lanes ring the hills along the contours, and houses
// stand shoulder to shoulder along every street, gable to the street, stepping down the slopes on stone footings. Landmarks get
// models of their own. Nothing here knows any place by name: the world data says what each borough holds.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, rng, strSeed } from './util.js';
import { Build } from './trees.js';
import { frame, outline } from './cities.js';

const TAU = Math.PI * 2;
export const faceTo = (dx, dz) => Math.atan2(dx, dz);                 // turn a model so its front (+z) looks along (dx, dz)
export const alongTo = (dx, dz) => Math.atan2(-dz, dx);               // turn a model's x axis along (dx, dz)
export const pick = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];
export const STOREY = 0.042;                                          // one floor of a house, world units (the walls' timbers use it too)

// ---- the looks ---------------------------------------------------------------------------------------------------------------
// roof weights per borough kind: [thatch, slate, shingle]
export const LOOKS = {
  timber: {
    plaster: [[0.66, 0.58, 0.45], [0.60, 0.53, 0.42], [0.70, 0.63, 0.50], [0.56, 0.51, 0.43], [0.64, 0.54, 0.40], [0.58, 0.55, 0.49]],
    boards: [[0.38, 0.29, 0.21], [0.33, 0.25, 0.19]],
    stoneWall: [[0.52, 0.50, 0.46], [0.47, 0.45, 0.42]],
    thatch: [[0.45, 0.38, 0.26], [0.41, 0.35, 0.24], [0.49, 0.42, 0.29]],
    slate: [[0.25, 0.26, 0.30], [0.30, 0.30, 0.33], [0.22, 0.23, 0.26]],
    shingle: [[0.36, 0.31, 0.24], [0.43, 0.30, 0.22], [0.31, 0.29, 0.25]],
    roofMix: { dense: [0.3, 0.3, 0.4], hill: [0.15, 0.55, 0.3], slum: [0.75, 0.05, 0.2], homes: [0.5, 0.15, 0.35] },
    awning: [[0.60, 0.20, 0.15], [0.74, 0.64, 0.46], [0.30, 0.38, 0.44], [0.56, 0.42, 0.20], [0.38, 0.45, 0.30]],
    wood: [0.36, 0.27, 0.19], deck: [0.40, 0.31, 0.22], sail: [0.58, 0.24, 0.16], flag: [[0.18, 0.26, 0.52], [0.80, 0.63, 0.22]], cargo: [0.50, 0.42, 0.30],
    field: [0.40, 0.44, 0.25], leaf: [0.19, 0.29, 0.15], cypress: [0.12, 0.20, 0.12],
    lit: 0.38,                                                 // the share of windows with a lamp behind them
    street: [[0.46, 0.42, 0.37], [0.31, 0.28, 0.24]],          // cobbles: middle, edge
  },
  // the sunlit capital of pale limestone (laid out by kitstone.js): arcades, blue tile friezes, terracotta roofs, domes, and the
  // land's blue-and-gold banners. `sub`: quarters built by other peoples in their own way (style: the painted look, kitstone.js)
  ondari: {
    layout: 'stone',
    stone: [[0.88, 0.82, 0.69], [0.91, 0.86, 0.74], [0.84, 0.77, 0.63], [0.89, 0.83, 0.72], [0.82, 0.76, 0.64], [0.93, 0.89, 0.80], [0.87, 0.73, 0.56], [0.86, 0.68, 0.55]],
    tile: [[0.68, 0.34, 0.21], [0.73, 0.41, 0.25], [0.62, 0.31, 0.21], [0.71, 0.46, 0.31], [0.66, 0.38, 0.26]],
    flat: [[0.80, 0.70, 0.56], [0.74, 0.62, 0.48], [0.70, 0.42, 0.30]],
    slateBlue: [0.32, 0.37, 0.47], dome: [0.80, 0.82, 0.84], copper: [0.40, 0.60, 0.54], white: [0.95, 0.93, 0.87],
    bronze: [0.50, 0.38, 0.22], gold: [0.86, 0.68, 0.30], bridge: [0.84, 0.79, 0.68], quay: [0.70, 0.66, 0.58],
    water: [0.22, 0.46, 0.55], lawn: [0.42, 0.52, 0.28], field: [0.36, 0.56, 0.26], seats: [0.62, 0.58, 0.52],
    leaf: [0.24, 0.40, 0.18], cypress: [0.12, 0.22, 0.13], wood: [0.36, 0.27, 0.19], cargo: [0.50, 0.42, 0.30], sail: [0.90, 0.86, 0.74],
    awning: [[0.14, 0.24, 0.52], [0.86, 0.70, 0.36], [0.70, 0.22, 0.18], [0.92, 0.88, 0.78], [0.24, 0.44, 0.36]],
    flag: [[0.12, 0.21, 0.50], [0.88, 0.68, 0.26]],              // Ondari blue, the gold sun
    lit: 0.3,
    street: [[0.60, 0.57, 0.51], [0.45, 0.42, 0.37]],
    paving: [0.66, 0.62, 0.55],                                // open ground of the busy boroughs
    sub: {
      brick: { key: 'brick', style: 5, stone: [[0.56, 0.29, 0.21], [0.50, 0.26, 0.19], [0.60, 0.34, 0.24], [0.47, 0.30, 0.24]], tile: [[0.27, 0.28, 0.31], [0.33, 0.32, 0.34]], flag: [[0.60, 0.13, 0.10], [0.86, 0.63, 0.22], 1], lit: 0.5 },
      bug: { key: 'bug', style: 7, stone: [[0.80, 0.66, 0.46], [0.74, 0.58, 0.40], [0.84, 0.72, 0.52], [0.70, 0.55, 0.38]], tile: [[0.66, 0.52, 0.36], [0.72, 0.60, 0.42]], lit: 0.25 },
      satyr: { key: 'satyr', style: 3, stone: [[0.95, 0.93, 0.88], [0.92, 0.90, 0.84], [0.96, 0.94, 0.90]], tile: [[0.78, 0.55, 0.30], [0.72, 0.45, 0.27], [0.80, 0.60, 0.33]], flag: [[0.88, 0.70, 0.26], [0.20, 0.42, 0.22]] },
      daro: { key: 'daro', style: 4, stone: [[0.84, 0.70, 0.50], [0.78, 0.64, 0.46], [0.86, 0.74, 0.56]], tile: [[0.60, 0.34, 0.22], [0.56, 0.30, 0.20]], flag: [[0.18, 0.40, 0.24], [0.82, 0.70, 0.40]] },
      dwarf: { key: 'dwarf', style: 9, stone: [[0.56, 0.55, 0.54], [0.48, 0.47, 0.47], [0.62, 0.60, 0.57]], tile: [[0.26, 0.28, 0.33], [0.32, 0.31, 0.33]], lit: 0.4 },
      kenku: { key: 'kenku', timber: true, stone: [[0.52, 0.30, 0.20], [0.46, 0.26, 0.18], [0.58, 0.36, 0.24]], tile: [[0.28, 0.20, 0.15], [0.34, 0.24, 0.17], [0.24, 0.26, 0.18]] },
    },
  },
  // a fallen kingdom's old capital on its lake (laid out by kitstone.js, its keep, walls and beaches by kitroyal.js): weathered
  // sandstone patched with newer stone, faded tiles and slate, a keep under green copper, few lamps lit, some houses fallen in
  daro: {
    layout: 'stone', style: 17, noSky: true,
    stone: [[0.80, 0.68, 0.52], [0.74, 0.63, 0.49], [0.84, 0.73, 0.57], [0.70, 0.60, 0.47], [0.77, 0.66, 0.52], [0.68, 0.60, 0.50]],
    tile: [[0.52, 0.38, 0.30], [0.47, 0.34, 0.27], [0.55, 0.43, 0.34], [0.38, 0.38, 0.39], [0.34, 0.35, 0.37]],
    flat: [[0.64, 0.57, 0.47], [0.58, 0.51, 0.42]],
    slateBlue: [0.32, 0.35, 0.41], slate: [0.31, 0.33, 0.37], dome: [0.30, 0.52, 0.40], copper: [0.33, 0.55, 0.45], white: [0.86, 0.80, 0.68],
    keepStone: [0.86, 0.79, 0.64], wallStone: [0.75, 0.66, 0.52], newStone: [0.89, 0.84, 0.73], darkStone: [0.30, 0.29, 0.28],
    bronze: [0.36, 0.40, 0.30], gold: [0.78, 0.62, 0.30], bridge: [0.78, 0.71, 0.58], quay: [0.66, 0.62, 0.55],
    water: [0.22, 0.42, 0.48], lawn: [0.40, 0.46, 0.27], field: [0.36, 0.50, 0.26], seats: [0.58, 0.54, 0.48], grass: [0.42, 0.46, 0.28],
    leaf: [0.26, 0.36, 0.18], cypress: [0.12, 0.21, 0.13], wood: [0.33, 0.25, 0.18], cargo: [0.46, 0.40, 0.30], sail: [0.80, 0.76, 0.66],
    net: [0.44, 0.42, 0.36], scorch: [0.17, 0.14, 0.13], glow: [0.66, 0.42, 1.0],
    awning: [[0.24, 0.30, 0.26], [0.56, 0.46, 0.30], [0.42, 0.20, 0.17], [0.70, 0.66, 0.56]],
    flag: [[0.16, 0.38, 0.78], [0.95, 0.95, 0.93], 3],         // the Daro flag: blue, a green band, white stars
    lit: 0.06,
    ruin: { warren: 0.08, grand: 0.03, villas: 0.06, homes: 0.05, port: 0.05, dense: 0.04 },
    street: [[0.57, 0.52, 0.44], [0.41, 0.37, 0.31]],
    paving: [0.60, 0.55, 0.47],
    farCap: { shed: 2, pavilion: 2, pool: 2, church: 2, oval: 2, palazzo: 2, shell: 2, drum: 2 },
    sub: {},
  },
  // a frontier garrison on the desert's edge (laid out by kitstone.js, its fort and camp by kitfort.js): honey sandstone under
  // slate, the land's blue-and-gold banners, soldiers in blue. `sub`: the bug folk's clay town beside it (hive), its casino strip
  // (strip), and the army's brick workshops (brick)
  garrison: {
    layout: 'stone',
    stone: [[0.82, 0.70, 0.51], [0.76, 0.64, 0.46], [0.85, 0.75, 0.57], [0.72, 0.61, 0.46], [0.79, 0.67, 0.49], [0.87, 0.78, 0.62]],
    tile: [[0.34, 0.37, 0.44], [0.30, 0.33, 0.40], [0.38, 0.40, 0.46], [0.62, 0.36, 0.24], [0.58, 0.33, 0.22]],
    flat: [[0.70, 0.64, 0.54], [0.64, 0.58, 0.48]],
    slateBlue: [0.30, 0.35, 0.45], dome: [0.55, 0.60, 0.64], copper: [0.40, 0.58, 0.52], white: [0.88, 0.84, 0.74], mill: [0.90, 0.88, 0.82],
    bronze: [0.50, 0.38, 0.22], gold: [0.86, 0.68, 0.30], bridge: [0.78, 0.72, 0.60], quay: [0.70, 0.66, 0.58], fort: [0.72, 0.66, 0.54],
    water: [0.24, 0.48, 0.55], lawn: [0.46, 0.50, 0.30], field: [0.40, 0.54, 0.28], seats: [0.66, 0.58, 0.46], grass: [0.47, 0.50, 0.30],
    leaf: [0.30, 0.42, 0.20], cypress: [0.14, 0.24, 0.14], wood: [0.38, 0.28, 0.19], cargo: [0.50, 0.42, 0.30], sail: [0.90, 0.86, 0.74],
    canvas: [0.84, 0.80, 0.68], sand: [0.82, 0.72, 0.53], coat: [0.16, 0.22, 0.46],
    awning: [[0.14, 0.24, 0.52], [0.86, 0.70, 0.36], [0.56, 0.12, 0.18], [0.90, 0.86, 0.74], [0.10, 0.44, 0.44]],
    flag: [[0.12, 0.21, 0.50], [0.88, 0.68, 0.26]],              // the land's blue, the gold sun
    lit: 0.3,
    street: [[0.64, 0.58, 0.47], [0.47, 0.42, 0.35]],
    paving: [0.71, 0.63, 0.49],                                // the sandy ground of the drill fields and the busy streets
    // from a nation away these go before the thinning would take them: each model is a draw of its own (see docs/graphics-levels.md)
    farCap: { mound: 2, onion: 2, portico: 2, shed: 2, pond: 2, pavilion: 2, stack: 2, pool: 2, church: 2, oval: 2, windmill: 2, palazzo: 2 },
    // the casinos: warm stone, domes of gold, rose, violet and teal, signs of glowing bulbs on dark boards, gamblers in robes
    casino: {
      stone: [[0.88, 0.75, 0.55], [0.84, 0.69, 0.49], [0.92, 0.82, 0.63], [0.93, 0.86, 0.72], [0.86, 0.64, 0.54]],
      dome: [[0.93, 0.73, 0.30], [0.90, 0.44, 0.60], [0.58, 0.38, 0.82], [0.18, 0.62, 0.60], [0.96, 0.86, 0.60]],
      board: [[0.30, 0.05, 0.12], [0.20, 0.07, 0.28], [0.07, 0.09, 0.20], [0.06, 0.05, 0.07], [0.05, 0.22, 0.22]],
      neon: [[1.0, 0.78, 0.30], [1.0, 0.36, 0.70], [0.78, 0.46, 1.0], [0.30, 0.98, 0.88], [1.0, 0.55, 0.25]],
      robes: [[0.46, 0.10, 0.17], [0.30, 0.14, 0.34], [0.62, 0.48, 0.30], [0.12, 0.42, 0.40], [0.52, 0.30, 0.16], [0.20, 0.18, 0.16]],
    },
    sub: {
      brick: { key: 'brick', style: 5, stone: [[0.56, 0.29, 0.21], [0.50, 0.26, 0.19], [0.60, 0.34, 0.24], [0.47, 0.30, 0.24]], tile: [[0.27, 0.28, 0.31], [0.33, 0.32, 0.34]], flag: [[0.12, 0.21, 0.50], [0.88, 0.68, 0.26]], lit: 0.5 },
      // the bug folk build in clay: ochre and sand daub, flat roofs, hive towers; their club's teal and black, a beetle in a laurel
      hive: { key: 'hive', style: 12, stone: [[0.89, 0.72, 0.49], [0.83, 0.65, 0.44], [0.91, 0.79, 0.59], [0.79, 0.61, 0.41], [0.86, 0.68, 0.46]], tile: [[0.78, 0.64, 0.45], [0.82, 0.69, 0.50]],
        flag: [[0.06, 0.34, 0.33], [0.93, 0.91, 0.84], 2], lit: 0.35, palms: true, hives: 0.12, mounds: 0.22, flMax: 3, flLess: 1, flagRate: 0.4, poles: true },
      // the strip: every house a little casino, glowing (style 15)
      strip: { key: 'strip', style: 15, stone: [[0.88, 0.75, 0.55], [0.84, 0.69, 0.49], [0.92, 0.82, 0.63], [0.86, 0.64, 0.54]], tile: [[0.62, 0.53, 0.42], [0.56, 0.48, 0.39], [0.66, 0.57, 0.45]],
        flag: [[0.48, 0.09, 0.16], [0.95, 0.76, 0.32], 2], lit: 0.9, palms: true, flMax: 5, flagRate: 0.35 },
    },
  },
  // a republic of engineers at a river's mouth in the jungle (laid out by kitstone.js, its own pieces from kitgold.js): every
  // building gold, from pale to rose, painted with white marble colonnades, frames and cornices (style 20); gold tile roofs, the flat
  // ones planted as gardens or laid with sun panels; white marble bridges, quays and halls of state; palms and the jungle's green;
  // the republic's gold banners with a green sun
  golden: {
    layout: 'stone', style: 20, palms: true,
    stone: [[0.92, 0.70, 0.28], [0.95, 0.76, 0.36], [0.86, 0.62, 0.22], [0.96, 0.80, 0.44], [0.93, 0.66, 0.34], [0.90, 0.72, 0.30]],
    tile: [[0.88, 0.62, 0.18], [0.92, 0.68, 0.24], [0.82, 0.56, 0.16], [0.94, 0.72, 0.30]],
    flat: [[0.30, 0.46, 0.20], [0.26, 0.42, 0.18], [0.34, 0.50, 0.22]],
    slateBlue: [0.86, 0.66, 0.28], dome: [0.94, 0.75, 0.32], copper: [0.92, 0.72, 0.30], white: [0.95, 0.93, 0.88],
    bronze: [0.92, 0.72, 0.30], gold: [0.94, 0.75, 0.32], bridge: [0.93, 0.91, 0.86], quay: [0.86, 0.84, 0.78],
    water: [0.20, 0.50, 0.56], lawn: [0.36, 0.54, 0.24], field: [0.32, 0.58, 0.24], seats: [0.88, 0.72, 0.42], grass: [0.36, 0.50, 0.24],
    leaf: [0.18, 0.42, 0.16], canopy: [[0.16, 0.40, 0.14], [0.20, 0.46, 0.16], [0.13, 0.34, 0.12]], cypress: [0.10, 0.26, 0.12],
    wood: [0.40, 0.30, 0.20], cargo: [0.56, 0.46, 0.30], sail: [0.95, 0.92, 0.84],
    awning: [[0.94, 0.75, 0.32], [0.95, 0.93, 0.88], [0.18, 0.44, 0.24], [0.56, 0.16, 0.14]],
    flag: [[0.92, 0.72, 0.28], [0.16, 0.42, 0.22]],              // the republic's gold, a green sun
    lit: 0.3,
    street: [[0.86, 0.82, 0.72], [0.66, 0.62, 0.54]],
    paving: [0.84, 0.80, 0.70],
    // from a nation away these go before the thinning would take them: each model is a draw of its own (see docs/graphics-levels.md)
    farCap: { portico: 2, stoa: 2, pool: 2, pavilion: 2, stack: 2, column: 2, palazzo: 2, shed: 2, drum: 2, steps: 2, palm: 2, kapok: 2.5, parasol: 2, stall: 2,
      turbine: 8, soltower: 8, observatory: 8, colosseum: 8, oval: 8, statue: 8, block: 8, lighthouse: 8 },
  },
};

// ---- models: parts 0 wall, 1 roof, 2 dark (timber, doors), 3 stone. Front is +z, width x, up y (the ridge at 1) ----------------
export function sides(b, x0, y0, z0, x1, y1, z1, part) {
  const v = (x, y, z) => [x, y, z];
  b.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), part);
  b.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), part);
  b.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), part);
  b.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), part);
}
// a pitched roof whose ridge runs front to back, gable ends at z = +-gz; the roof planes meet the walls (x = +-hw) at wallTop
export function gable(b, hw, wallTop, ridge, eave, endZ, gz) {
  const yE = ridge - (ridge - wallTop) / hw * eave;
  b.quad([-eave, yE, endZ], [0, ridge, endZ], [0, ridge, -endZ], [-eave, yE, -endZ], 1);
  b.quad([eave, yE, -endZ], [0, ridge, -endZ], [0, ridge, endZ], [eave, yE, endZ], 1);
  b.tri([-hw, wallTop, gz], [hw, wallTop, gz], [0, ridge, gz], 0);
  b.tri([hw, wallTop, -gz], [-hw, wallTop, -gz], [0, ridge, -gz], 0);
}
function chimney(b, x0, z0, x1, z1, y0, y1) {
  sides(b, x0, y0, z0, x1, y1, z1, 3);
  b.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 2);
}
const door = (b, z, hw, h) => b.quad([-hw, 0, z], [hw, 0, z], [hw, h, z], [-hw, h, z], 2);
// where each model's chimney top is (model units), for the smoke
const CHIMNEY = { jetty: [0.25, 1.12, -0.21], tall: [0.25, 1.1, -0.21], cottagec: [-0.24, 1.08, -0.2], hall: [0.31, 1.1, -0.14] };

export function kitModels() {
  const M = {};
  let b = new Build();                                           // a house whose upper floor juts out over the street
  sides(b, -0.44, 0, -0.44, 0.44, 0.40, 0.44, 0);
  sides(b, -0.5, 0.40, -0.5, 0.5, 0.71, 0.5, 0);
  gable(b, 0.5, 0.71, 1.0, 0.58, 0.55, 0.5);
  chimney(b, 0.18, -0.28, 0.32, -0.14, 0.55, 1.12);
  door(b, 0.441, 0.08, 0.26);
  M.jetty = b;
  b = new Build();                                               // a tall town house, two floors jutting out
  sides(b, -0.42, 0, -0.42, 0.42, 0.30, 0.42, 0);
  sides(b, -0.46, 0.30, -0.46, 0.46, 0.53, 0.46, 0);
  sides(b, -0.5, 0.53, -0.5, 0.5, 0.75, 0.5, 0);
  gable(b, 0.5, 0.75, 1.0, 0.57, 0.54, 0.5);
  chimney(b, 0.18, -0.28, 0.32, -0.14, 0.6, 1.1);
  door(b, 0.421, 0.08, 0.2);
  M.tall = b;
  b = new Build();                                               // a cottage under a steep roof
  sides(b, -0.5, 0, -0.5, 0.5, 0.6, 0.5, 0);
  gable(b, 0.5, 0.6, 1.0, 0.6, 0.56, 0.5);
  door(b, 0.501, 0.1, 0.3);
  M.cottage = b;
  b = new Build();                                               // the same with a chimney
  sides(b, -0.5, 0, -0.5, 0.5, 0.6, 0.5, 0);
  gable(b, 0.5, 0.6, 1.0, 0.6, 0.56, 0.5);
  chimney(b, -0.31, -0.27, -0.17, -0.13, 0.5, 1.08);
  door(b, 0.501, 0.1, 0.3);
  M.cottagec = b;
  b = new Build();                                               // a hall with a cross wing to the front: inns, guild and market halls
  {
    const wt = 0.6, rg = 1.0, k = (rg - wt) / 0.28, yE = rg - k * 0.36, r2 = wt + 0.2 * k, yE2 = r2 - k * 0.26;
    sides(b, -0.5, 0, -0.28, 0.5, wt, 0.28, 0);
    b.quad([-0.54, yE, 0.36], [0.54, yE, 0.36], [0.54, rg, 0], [-0.54, rg, 0], 1);
    b.quad([0.54, yE, -0.36], [-0.54, yE, -0.36], [-0.54, rg, 0], [0.54, rg, 0], 1);
    b.tri([0.5, wt, 0.28], [0.5, wt, -0.28], [0.5, rg, 0], 0); b.tri([-0.5, wt, -0.28], [-0.5, wt, 0.28], [-0.5, rg, 0], 0);
    sides(b, -0.2, 0, 0.28, 0.2, wt, 0.52, 0);
    b.quad([-0.26, yE2, 0.56], [0, r2, 0.56], [0, r2, 0.05], [-0.26, yE2, 0.05], 1);
    b.quad([0.26, yE2, 0.05], [0, r2, 0.05], [0, r2, 0.56], [0.26, yE2, 0.56], 1);
    b.tri([-0.2, wt, 0.52], [0.2, wt, 0.52], [0, r2, 0.52], 0);
    chimney(b, 0.25, -0.2, 0.37, -0.08, 0.6, 1.1);
    door(b, 0.521, 0.07, 0.3);
  }
  M.hall = b;
  b = new Build();                                               // a slender tower under a tall pointed roof
  b.tube(0.40, 0, 0.37, 0.58, 8, 3); b.tube(0.45, 0.58, 0.45, 0.63, 8, 3); b.tube(0.47, 0.62, 0.0, 1.0, 8, 1);
  M.spire = b;
  b = new Build();                                               // an oval stadium: wooden outer wall, stands sloping to the field, a roof over the top rows
  b.tube(0.5, 0, 0.5, 0.66, 20, 2); b.tube(0.5, 0.6, 0.30, 0.16, 20, 1); b.tube(0.30, 0.16, 0.30, 0.0, 20, 3);
  b.disc(0.30, 0.02, 20, 0); b.tube(0.53, 0.66, 0.41, 0.73, 20, 1);
  M.arena = b;
  b = new Build();                                               // a dock crane, its jib out along +x with a cage hanging from it
  b.box(-0.14, 0, -0.14, 0.14, 0.12, 0.14, 2); sides(b, -0.05, 0.12, -0.05, 0.05, 0.85, 0.05, 2);
  b.box(-0.08, 0.78, -0.035, 0.95, 0.86, 0.035, 2); sides(b, 0.862, 0.38, -0.008, 0.878, 0.78, 0.008, 2);
  b.box(0.78, 0.24, -0.07, 0.96, 0.38, 0.07, 1);
  M.crane = b;
  b = new Build();                                               // a market stall: counter, two posts and a sloping awning
  b.box(-0.5, 0, -0.3, 0.5, 0.35, 0.3, 0); sides(b, -0.52, 0, 0.48, -0.46, 0.56, 0.54, 2); sides(b, 0.46, 0, 0.48, 0.52, 0.56, 0.54, 2);
  b.quad([-0.56, 0.55, 0.58], [0.56, 0.55, 0.58], [0.56, 0.8, -0.42], [-0.56, 0.8, -0.42], 1);
  M.stall = b;
  b = new Build();                                               // a river barge with its cargo under a cover
  b.box(-0.5, 0, -0.22, 0.5, 0.16, 0.22, 0); b.box(-0.3, 0.16, -0.14, 0.24, 0.3, 0.14, 1);
  M.barge = b;
  M.arch = archBridge();
  return M;
}
// a stone bridge of three arches. x runs across the river (-0.5 to 0.5), the deck is 1 above the water, the arches spring from it
function archBridge() {
  const b = new Build(), N = 36, piers = [-0.19, 0.19], pw = 0.035, ends = 0.43, crown = 0.72;
  const spans = [[-ends, piers[0] - pw], [piers[0] + pw, piers[1] - pw], [piers[1] + pw, ends]];
  const under = (x) => {
    for (const [a, c] of spans) if (x > a && x < c) { const m = (a + c) / 2, s = (c - a) / 2, t = (x - m) / s; return crown * Math.sqrt(Math.max(0, 1 - t * t)); }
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
  b.quad([-0.5, 1, 0.42], [0.5, 1, 0.42], [0.5, 1, -0.42], [-0.5, 1, -0.42], 0);
  b.box(-0.5, 1, 0.42, 0.5, 1.3, 0.5, 3); b.box(-0.5, 1, -0.5, 0.5, 1.3, -0.42, 3);
  return b;
}

// ---- roads: inside a city with a look the world's roads give way to the city's own streets --------------------------------------
export function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
export const inHull = (h, x, z) => h.every((a, i) => { const b = h[(i + 1) % h.length]; return (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
/* Called before the roads are drawn. Cuts the world's roads where they enter a city that has a look (the city draws its own streets
   from those points in) and notes the points on the city as `entries`. */
export function prepCities(W) {
  const D = W.data;
  for (const c of D.cities || []) {
    if (!c.look || !LOOKS[c.look]) continue;
    const h = hull(c.zones.flatMap((z) => outline(z, -0.12, 3))), entries = [];
    const cut = (list) => {
      const out = [];
      for (const rd of list) {
        let cur = []; const n = rd.length / 2;
        for (let i = 0; i < n; i++) {
          const x = rd[i * 2], z = rd[i * 2 + 1], ins = inHull(h, x, z);
          if (i > 0) {
            const px = rd[i * 2 - 2], pz = rd[i * 2 - 1], pin = inHull(h, px, pz);
            if (pin !== ins) {
              let lo = 0, hi = 1;
              for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (inHull(h, px + (x - px) * m, pz + (z - pz) * m) === pin) lo = m; else hi = m; }
              const bx = px + (x - px) * lo, bz = pz + (z - pz) * lo, l = Math.hypot(x - px, z - pz) || 1;
              if (!pin) { cur.push(bx, bz); if (cur.length >= 4) out.push(cur); cur = []; entries.push({ x: bx, z: bz, dx: (x - px) / l, dz: (z - pz) / l }); }
              else { cur = [bx, bz]; entries.push({ x: bx, z: bz, dx: (px - x) / l, dz: (pz - z) / l }); }
            }
          }
          if (!ins) cur.push(x, z);
        }
        if (cur.length >= 4) out.push(cur);
      }
      return out;
    };
    D.roads = cut(D.roads); D.iroads = cut(D.iroads);
    c.entries = [];
    for (const e of entries) if (!c.entries.some((o) => Math.hypot(o.x - e.x, o.z - e.z) < 0.3)) c.entries.push(e);
  }
}

// ---- laying a city out --------------------------------------------------------------------------------------------------------
// a smooth curve through points, sampled every `step`
export function spline(P, step) {
  const out = [P[0].slice()];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}
// a closed loop, resampled and bent gently from side to side so that long streets wander as old streets do
export function meander(loop, amp, wl, r) {
  const p = spline(loop.concat([loop[0]]), 0.04), cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const len = cum[cum.length - 1], k1 = Math.max(1, Math.round(len / wl)), k2 = Math.max(2, Math.round(len / (wl * 0.43))), f1 = r() * TAU, f2 = r() * TAU;
  return p.map((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const off = amp * (0.7 * Math.sin(TAU * k1 * cum[i] / len + f1) + 0.3 * Math.sin(TAU * k2 * cum[i] / len + f2));
    return [q[0] - dz / l * off, q[1] + dx / l * off];
  });
}
export const polyLen = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
// where along a polyline: point and unit direction at distance s
export function along(p, cum, s) {
  let i = 1; while (i < p.length - 1 && cum[i] < s) i++;
  const a = p[i - 1], b = p[i], l = cum[i] - cum[i - 1] || 1e-9, t = Math.min(1, Math.max(0, (s - cum[i - 1]) / l));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / l, (b[1] - a[1]) / l];
}

/* One city. ctx: { W, bankDist(x, z) }. Gives back what layoutCity does (objs that thin out with distance, fixed things only seen
   close up, keep: the castle that stands for the city from far off, clear) plus cobbles (streets: { p, w0, w1 }), smoke (chimney
   tops: [x, y, z, seed]) and planBridges (true: the city built its own bridges). */
export function layoutKit(city, capital, ctx) {
  const L = LOOKS[city.look] || LOOKS.timber, { W } = ctx, hAt = W.heightAt;
  const r = rng(strSeed('look:' + city.box.join(':')));
  const objs = [], fixed = [], cobbles = [], clear = [], smoke = [], keep = { at: null, parts: [] };
  const wet = (x, z) => hAt(x, z) < 0.015 || ctx.bankDist(x, z) < 0.035;
  const wetAt = (x, z) => hAt(x, z) < -0.004 || ctx.bankDist(x, z) < -0.02;
  // ground taken, on a fine raster: 1 street, 2 building, 3 kept clear (squares, the castle, the arena, the graveyard)
  const pad = 1.0, X0 = city.box[0] - pad, Z0 = city.box[1] - pad, CELL = 0.0125;
  const NX = Math.ceil((city.box[2] - city.box[0] + 2 * pad) / CELL), NZ = Math.ceil((city.box[3] - city.box[1] + 2 * pad) / CELL);
  const occ = new Uint8Array(NX * NZ);
  const occAt = (x, z) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); return i < 0 || j < 0 || i >= NX || j >= NZ ? 9 : occ[j * NX + i]; };
  // cells of an oriented rectangle: centre, unit length axis (ux, uz), half length, half width. fn(k) false stops the walk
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
  const take = (cx, cz, ux, uz, hl, hw, v) => cells(cx, cz, ux, uz, hl, hw, (k) => { if (k >= 0 && occ[k] < v) occ[k] = v; });
  const takeLine = (p, hw, v) => { for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; take((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / l, (b[1] - a[1]) / l, l / 2 + hw * 0.7, hw, v); } };

  const Z = city.zones.map((zn) => {
    const F = frame(zn), c = Math.cos(zn.ang), s = Math.sin(zn.ang);
    return { zn, F, g: zn.g || 'homes', f: zn.f || [], loc: (x, z) => [(x - zn.x) * c + (z - zn.z) * s, -(x - zn.x) * s + (z - zn.z) * c], hub: null };
  });
  const inZone = (Q, x, z, m = 0) => { const [u, v] = Q.loc(x, z); return Q.F.inside(u, v, m); };
  const zoneOf = (x, z, m = 0) => Z.find((Q) => inZone(Q, x, z, m)) || null;
  // how far outside a borough's edge (negative: inside)
  const edgeDist = (Q, x, z) => { const [u, v] = Q.loc(x, z), rr = Math.min(Q.zn.r, Q.zn.b), qu = Math.abs(u) - (Q.zn.a - rr), qv = Math.abs(v) - (Q.zn.b - rr); return Math.hypot(Math.max(qu, 0), Math.max(qv, 0)) + Math.min(Math.max(qu, qv), 0) - rr; };
  const cx0 = Z.reduce((s, Q) => s + Q.zn.x, 0) / Z.length, cz0 = Z.reduce((s, Q) => s + Q.zn.z, 0) / Z.length;
  // the borough a point on the edge of town belongs to: the closest one that is not over the water
  const zoneFor = (x, z) => { let best = null, bc = 1e9; for (const Q of Z) { const c = Math.max(0, edgeDist(Q, x, z)) + 4 * wetShare(x, z, Q.zn.x, Q.zn.z); if (c < bc) { bc = c; best = Q; } } return best; };
  const wetShare = (ax, az, bx, bz) => { const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.04)); let w = 0; for (let i = 0; i <= n; i++) if (wet(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) w++; return w / (n + 1); };

  const add = (m, x, z, yaw, s, wall, roof, extra = {}) => { const o = { m, x, z, yaw, s, wall, roof, rad: (s[0] + s[2]) / 4 + 0.01, pri: 1, yoff: 0, x4: [1, r(), L.lit, 0], ...extra }; objs.push(o); return o; };
  const fix = (m, x, z, yaw, s, wall, roof, extra = {}) => fixed.push({ m, x, z, yaw, s, wall, roof, yoff: 0, far: 2.2, x4: [1, r(), 0, 0], ...extra });
  const part = (m, x, z, yaw, s, wall, roof, x4 = [1, r(), 0, 0]) => keep.parts.push({ m, lx: x - keep.at[0], lz: z - keep.at[1], yaw, s, wall, roof, rad: (s[0] + s[2]) / 4, x4 });
  const roofOf = (g) => { const w = L.roofMix[g] || L.roofMix.homes, q = r(); return pick(q < w[0] ? L.thatch : q < w[0] + w[1] ? L.slate : L.shingle, r); };

  // ---- the bridges: stone arches, and a bridgehead on dry ground at each end
  const nodes = [];
  for (const bg of city.bridges) {
    // the plan only says roughly where: a stone bridge takes the shortest way over, leaning to the plan's own line when it is close
    let ux = bg.dx, uz = bg.dz, bs = 1e9;
    for (let k = 0; k < 36; k++) {
      const a = k / 36 * Math.PI, cx = Math.cos(a), cz = Math.sin(a);
      let span = 0; for (const sg of [-1, 1]) { let d = 0; while (d < 0.8 && wet(bg.x + cx * sg * d, bg.z + cz * sg * d)) d += 0.01; span += d; }
      const sc = span + (1 - Math.abs(cx * bg.dx + cz * bg.dz)) * 0.04;
      if (span > 0 && sc < bs) { bs = sc; ux = cx; uz = cz; }
    }
    const half = bg.span / 2;
    const ends = [-1, 1].map((sg) => { let d = half + 0.05; while (d < half + 0.4 && wet(bg.x + ux * sg * d, bg.z + uz * sg * d)) d += 0.02; return [bg.x + ux * sg * d, bg.z + uz * sg * d, d]; });
    const hA = hAt(ends[0][0], ends[0][1]), hB = hAt(ends[1][0], ends[1][1]), wy = Math.max(bg.y, ctx.waterY ? ctx.waterY(bg.x, bg.z) : 0);
    const deck = Math.max(wy + 0.07, Math.min(hA, hB) + 0.01), len = ends[0][2] + ends[1][2] + 0.04;
    const mx = bg.x + ux * (ends[1][2] - ends[0][2]) / 2, mz = bg.z + uz * (ends[1][2] - ends[0][2]) / 2;
    add('arch', mx, mz, alongTo(ux, uz), [len, deck - wy, 0.075], [0.46, 0.44, 0.41], [0.5, 0.48, 0.45], { yoff: wy - hAt(mx, mz), lock: true, rad: 0.05 });
    take(mx, mz, ux, uz, len / 2, 0.06, 3);
    for (const e of ends) nodes.push({ x: e[0], z: e[1], Q: zoneFor(e[0], e[1]), kind: 'bridge' });
  }
  // ---- where the world's roads come in
  for (const e of city.entries || []) nodes.push({ x: e.x, z: e.z, Q: zoneFor(e.x, e.z), kind: 'entry' });

  // ---- landmarks first: they take their ground before any street or house
  const highest = (Q, m) => {
    let best = null;
    for (let u = -Q.zn.a; u <= Q.zn.a; u += 0.04) for (let v = -Q.zn.b; v <= Q.zn.b; v += 0.04) {
      if (!Q.F.inside(u, v, m)) continue; const [x, z] = Q.F.out(u, v); if (wet(x, z)) continue;
      const h = hAt(x, z); if (!best || h > best[2]) best = [x, z, h];
    }
    return best;
  };
  // a spot in the borough where an oriented box (half sizes along the borough's length and across) is dry and free; score picks among them
  const findSpot = (Q, hl, hw, score, m = 0.12) => {
    let best = null; const [ux, uz] = Q.F.dir(1, 0);
    for (let u = -Q.zn.a; u <= Q.zn.a; u += 0.05) for (let v = -Q.zn.b; v <= Q.zn.b; v += 0.05) {
      if (!Q.F.inside(u, v, Math.max(hl, hw) * 0.6 + m)) continue;
      const [x, z] = Q.F.out(u, v);
      if (!isFree(x, z, ux, uz, hl + 0.02, hw + 0.02)) continue;
      const cs = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, bb]) => [x + ux * hl * a - uz * hw * bb, z + uz * hl * a + ux * hw * bb]);
      if (cs.some((p) => wet(p[0], p[1]))) continue;
      const hs = cs.map((p) => hAt(p[0], p[1])), slope = Math.max(...hs) - Math.min(...hs);
      const sc = score(x, z, u, v) - slope * 3 + r() * 0.05;
      if (!best || sc > best.sc) best = { x, z, ux, uz, sc };
    }
    return best;
  };
  for (const Q of Z) if (Q.f.includes('castle')) {
    const top = highest(Q, 0.24); if (!top) continue;
    const [x, z] = top; keep.at = [x, z]; keep.rad = 0.2;
    // it faces down the hill towards the middle of the city
    let fx = cx0 - x, fz = cz0 - z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    const sx = -fz, sz = fx, P = (a, b) => [x + fx * a + sx * b, z + fz * a + sz * b], yaw = faceTo(fx, fz);
    const slate = L.slate[0], st = [0.5, 0.48, 0.45];
    take(x, z, fx, fz, 0.24, 0.25, 3);
    part('keep', ...P(-0.05, -0.02), yaw, [0.15, 0.22, 0.15], st, slate);
    part('hall', ...P(0.07, 0.06), yaw, [0.17, 0.15, 0.12], pick(L.stoneWall, r), slate, [2, r(), 0.5, 0]);
    part('spire', ...P(-0.12, 0.07), 0, [0.062, 0.52, 0.062], st, slate);
    for (const [a, bb] of [[0.16, 0.18], [0.16, -0.18], [-0.17, 0.18], [-0.17, -0.18]]) part('spire', ...P(a, bb), 0, [0.05, 0.33 + r() * 0.06, 0.05], st, slate);
    const wall = (a0, b0, a1, b1) => { const p = P((a0 + a1) / 2, (b0 + b1) / 2), d = [fx * (a1 - a0) + sx * (b1 - b0), fz * (a1 - a0) + sz * (b1 - b0)]; part('wall', p[0], p[1], alongTo(d[0], d[1]), [Math.hypot(d[0], d[1]), 0.065, 0.024], st, st); };
    wall(-0.17, -0.18, -0.17, 0.18); wall(-0.17, 0.18, 0.16, 0.18); wall(-0.17, -0.18, 0.16, -0.18); wall(0.16, -0.18, 0.16, -0.045); wall(0.16, 0.045, 0.16, 0.18);
    for (const bb of [-0.045, 0.045]) part('tower', ...P(0.17, bb), 0, [0.038, 0.12, 0.038], st, slate);
    Q.hub = P(0.27, 0);
  }
  for (const Q of Z) if (Q.f.includes('market')) {
    // the square: near the bridgeheads when the borough has some, else near its middle
    const own = nodes.filter((n) => n.Q === Q && n.kind === 'bridge');
    const tx = own.length ? own.reduce((s, n) => s + n.x, 0) / own.length : Q.zn.x, tz = own.length ? own.reduce((s, n) => s + n.z, 0) / own.length : Q.zn.z;
    const sp = findSpot(Q, 0.17, 0.12, (x, z) => -Math.hypot(x - tx, z - tz) * (own.length ? 1 : 0.3), 0.2);
    if (!sp) continue;
    Q.hub = [sp.x, sp.z]; Q.square = sp;
    take(sp.x, sp.z, sp.ux, sp.uz, 0.17, 0.12, 3);
    const paved = []; for (let a = -0.19; a <= 0.19 + 1e-6; a += 0.0475) paved.push(sp.x + sp.ux * a, sp.z + sp.uz * a);
    cobbles.push({ p: paved, w0: 0.27, w1: 0.27 });
    const n = 9 + Math.floor(r() * 5);
    for (let i = 0; i < n; i++) {
      const a = (r() * 2 - 1) * 0.13, bb = (r() * 2 - 1) * 0.08, x = sp.x + sp.ux * a - sp.uz * bb, z = sp.z + sp.uz * a + sp.ux * bb;
      if (objs.some((o) => o.m === 'stall' && Math.hypot(o.x - x, o.z - z) < 0.045)) continue;
      add('stall', x, z, faceTo(sp.ux, sp.uz) + (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.3, [0.04, 0.032, 0.03], L.wood, pick(L.awning, r), { pri: 0.5, x4: [1, r(), 0, 0] });
    }
  }
  for (const Q of Z) if (Q.f.includes('arena')) {
    const hub = Q.hub || [Q.zn.x, Q.zn.z];
    const sp = findSpot(Q, 0.23, 0.18, (x, z) => Math.min(Math.hypot(x - hub[0], z - hub[1]), 0.75), 0.1);
    if (!sp) continue;
    take(sp.x, sp.z, sp.ux, sp.uz, 0.25, 0.2, 3);
    add('arena', sp.x, sp.z, alongTo(sp.ux, sp.uz), [0.44, 0.11, 0.34], L.field, L.shingle[1], { lock: true, rad: 0.2, x4: [1, r(), 0, 0] });
    // flags round the top of the stands, in the land's colours
    const top = hAt(sp.x, sp.z) + 0.075;
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU, px = sp.x + (sp.ux * Math.cos(a) * 0.205 - sp.uz * Math.sin(a) * 0.155), pz = sp.z + (sp.uz * Math.cos(a) * 0.205 + sp.ux * Math.sin(a) * 0.155), y0 = top - hAt(px, pz);
      fix('block', px, pz, 0, [0.004, 0.07, 0.004], L.wood, L.wood, { yoff: y0, far: 2.4 });
      fix('block', px + 0.012, pz, 0, [0.024, 0.016, 0.002], L.flag[i % 2], L.flag[i % 2], { yoff: y0 + 0.05, far: 2.4 });
    }
    Q.arena = sp;
  }
  for (const Q of Z) if (Q.f.includes('graves')) {
    const k = keep.at || [Q.zn.x, Q.zn.z];
    const sp = findSpot(Q, 0.12, 0.09, (x, z) => -Math.abs(Math.hypot(x - k[0], z - k[1]) - 0.55), 0.1);
    if (!sp) continue;
    take(sp.x, sp.z, sp.ux, sp.uz, 0.13, 0.1, 3);
    const P = (a, bb) => [sp.x + sp.ux * a - sp.uz * bb, sp.z + sp.uz * a + sp.ux * bb], st = [0.48, 0.46, 0.43];
    for (const [a0, b0, a1, b1] of [[-0.12, -0.09, 0.12, -0.09], [-0.12, 0.09, 0.12, 0.09], [-0.12, -0.09, -0.12, 0.09], [0.12, -0.09, 0.12, -0.02], [0.12, 0.02, 0.12, 0.09]]) {
      const p = P((a0 + a1) / 2, (b0 + b1) / 2), d = [sp.ux * (a1 - a0) - sp.uz * (b1 - b0), sp.uz * (a1 - a0) + sp.ux * (b1 - b0)];
      fix('block', p[0], p[1], alongTo(d[0], d[1]), [Math.hypot(d[0], d[1]) + 0.008, 0.016, 0.008], st, st);
    }
    const ch = P(-0.06, -0.035);
    add('hall', ch[0], ch[1], faceTo(sp.ux, sp.uz), [0.08, 0.085, 0.05], pick(L.stoneWall, r), L.slate[0], { pri: 1.4, x4: [2, r(), 0.2, 0] });
    const sp2 = P(-0.1, -0.035); add('spire', sp2[0], sp2[1], 0, [0.026, 0.15, 0.026], st, L.slate[0], { pri: 1.3 });
    for (let i = 0; i < 26; i++) {
      const a = -0.02 + r() * 0.13, bb = (r() * 2 - 1) * 0.075, p = P(a, bb);
      fix('block', p[0], p[1], faceTo(sp.ux, sp.uz) + (r() - 0.5) * 0.3, [0.009, 0.012 + r() * 0.006, 0.004], [0.56, 0.55, 0.52], st, { far: 1.6 });
    }
    for (let i = 0; i < 5; i++) { const p = P((r() * 2 - 1) * 0.1, (r() < 0.5 ? -1 : 1) * (0.06 + r() * 0.02)); const sc = 0.03 + r() * 0.01; add('tree', p[0], p[1], r() * TAU, [sc, sc * 3.6, sc], [0.24, 0.18, 0.13], L.cypress, { pri: 0.6, x4: [0, 0, 0, 0] }); }
  }
  // the hearts of the other boroughs: pulled towards their bridgeheads, never into the water
  for (const Q of Z) if (!Q.hub) {
    const own = nodes.filter((n) => n.Q === Q && n.kind === 'bridge');
    let [x, z] = [Q.zn.x, Q.zn.z];
    if (own.length) { const tx = own.reduce((s, n) => s + n.x, 0) / own.length, tz = own.reduce((s, n) => s + n.z, 0) / own.length; x += (tx - x) * 0.3; z += (tz - z) * 0.3; }
    for (let k = 0; k < 12 && (wet(x, z) || occAt(x, z) === 3); k++) { x += (Q.zn.x - x) * 0.3 + (r() - 0.5) * 0.1; z += (Q.zn.z - z) * 0.3 + (r() - 0.5) * 0.1; }
    Q.hub = [x, z];
  }
  for (const Q of Z) if (Q.f.includes('watch')) {
    const hub = Q.hub;
    const sp = findSpot(Q, 0.06, 0.055, (x, z) => -Math.abs(Math.hypot(x - hub[0], z - hub[1]) - 0.3), 0.08);
    if (!sp) continue;
    take(sp.x, sp.z, sp.ux, sp.uz, 0.07, 0.065, 3);
    let fx = hub[0] - sp.x, fz = hub[1] - sp.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    add('hall', sp.x, sp.z, faceTo(fx, fz), [0.1, 0.13, 0.09], pick(L.stoneWall, r), L.slate[1], { pri: 1.6, x4: [2, r(), 0.6, 0] });
    add('tower', sp.x - fx * 0.045 + fz * 0.04, sp.z - fz * 0.045 - fx * 0.04, 0, [0.03, 0.2, 0.03], [0.5, 0.48, 0.45], L.slate[1], { pri: 1.7 });
  }

  // ---- streets
  const streets = [];                                            // { p: [[x, z]...], hw, kind: main | ring | lane | quay, Q, side }
  const street = (p, hw, kind, Q, extra = {}) => { if (p.length < 2 || polyLen(p) < 0.12) return null; const s = { p, hw, kind, Q, ...extra }; streets.push(s); takeLine(p, hw, 1); return s; };
  function route(ax, az, bx, bz, tries = 22) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1e-6, nx = -dz / len, nz = dx / len;
    let best = null;
    for (let t = 0; t < tries; t++) {
      const k = t === 0 ? 0 : 1, o1 = (r() - 0.5) * 0.55 * len * k, o2 = (r() - 0.5) * 0.55 * len * k, s1 = 0.28 + r() * 0.12, s2 = 0.6 + r() * 0.12;
      const pts = spline([[ax, az], [ax + dx * s1 + nx * o1, az + dz * s1 + nz * o1], [ax + dx * s2 + nx * o2, az + dz * s2 + nz * o2], [bx, bz]], 0.03);
      let cost = 0;
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i], q = pts[i - 1], seg = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1e-9, g = Math.abs(hAt(p[0], p[1]) - hAt(q[0], q[1])) / seg;
        cost += seg * (1 + (wet(p[0], p[1]) ? 9 : 0) + Math.max(0, g - 0.35) * 2.5 + (occAt(p[0], p[1]) === 3 ? 4 : 0));
      }
      if (!best || cost < best.cost) best = { cost, pts };
    }
    return best.pts;
  }
  for (const n of nodes) if (n.Q) street(route(n.x, n.z, n.Q.hub[0], n.Q.hub[1]), 0.017, 'main', n.Q);
  // neighbouring boroughs on the same bank are joined
  for (let i = 0; i < Z.length; i++) for (let j = i + 1; j < Z.length; j++) {
    const a = Z[i].hub, b = Z[j].hub, d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (d < 2.8 && wetShare(a[0], a[1], b[0], b[1]) < 0.04) street(route(a[0], a[1], b[0], b[1]), 0.017, 'main', null);
  }

  // ---- quays: where a borough with a port meets the river, a wooden quay, cranes, boats, and a street of warehouses behind
  const bridgeNear = (x, z, d) => city.bridges.some((bg) => Math.hypot(bg.x - x, bg.z - z) < d);
  for (const Q of Z) if (Q.f.includes('quay')) {
    const outer = outline(Q.zn, 0, 14), inner = outline(Q.zn, 0.06, 14), edge = [];
    for (let i = 0; i < outer.length; i++) {
      let nx = outer[i][0] - inner[i][0], nz = outer[i][1] - inner[i][1]; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      let hit = null;
      for (let d = -0.1; d < 0.32; d += 0.015) { const x = outer[i][0] + nx * d, z = outer[i][1] + nz * d; if (wetAt(x, z)) { hit = { x, z, nx, nz }; break; } }
      edge.push(hit && !bridgeNear(hit.x, hit.z, 0.16) ? hit : null);
    }
    // runs of the outline that have water close by
    const runs = []; let cur = [];
    const n = edge.length, start = edge.findIndex((e) => !e);
    for (let k = 0; k <= n; k++) {
      const e = start < 0 ? edge[k % n] : edge[(start + k) % n];
      if (e && k < n) cur.push(e); else { if (cur.length >= 3) runs.push(cur); cur = []; }
    }
    for (const run of runs) {
      const line = run.map((e) => [e.x - e.nx * 0.03, e.z - e.nz * 0.03]);
      const sm = spline(line, 0.03), cum = [0]; for (let i = 1; i < sm.length; i++) cum.push(cum[i - 1] + Math.hypot(sm[i][0] - sm[i - 1][0], sm[i][1] - sm[i - 1][1]));
      const len = cum[cum.length - 1]; if (len < 0.25) continue;
      // which side of the line is the water
      const mid = along(sm, cum, len / 2), sgn = wetAt(mid[0] - mid[3] * 0.06, mid[1] + mid[2] * 0.06) ? 1 : -1;
      for (let s = 0; s < len - 0.02; s += 0.07) {
        const a = along(sm, cum, s), b = along(sm, cum, Math.min(len, s + 0.07)), wx = -a[3] * sgn, wz = a[2] * sgn;
        const x = (a[0] + b[0]) / 2 + wx * 0.022, z = (a[1] + b[1]) / 2 + wz * 0.022, hq = Math.max(hAt(a[0], a[1]), 0.02);
        fix('block', x, z, alongTo(b[0] - a[0], b[1] - a[1]), [Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.01, 0.012, 0.05], L.deck, L.wood, { yoff: hq + 0.004 - hAt(x, z), wet: true });
      }
      for (let s = 0.1 + r() * 0.1; s < len - 0.08; s += 0.3 + r() * 0.22) {
        const a = along(sm, cum, s), wx = -a[3] * sgn, wz = a[2] * sgn;
        if (r() < 0.6) fix('crane', a[0] - wx * 0.01, a[1] - wz * 0.01, alongTo(wx, wz), [0.17, 0.2, 0.17], L.wood, L.cargo, { far: 2.6, yoff: 0.012 });
        const bx = a[0] + wx * 0.085, bz = a[1] + wz * 0.085;
        if (wetAt(bx, bz) && wetAt(bx + wx * 0.04, bz + wz * 0.04) && !bridgeNear(bx, bz, 0.25)) {
          const wy = (ctx.waterY ? ctx.waterY(bx, bz) : 0) - hAt(bx, bz);
          if (r() < 0.6) fix('ship', bx, bz, alongTo(a[2], a[3]) + (r() < 0.5 ? Math.PI : 0), [0.2, 0.2, 0.2], [0.30, 0.22, 0.15], L.sail, { wet: true, yoff: wy - 0.004, far: 2.6 });
          else fix('barge', bx, bz, alongTo(a[2], a[3]), [0.15, 0.05, 0.055], L.deck, L.cargo, { wet: true, yoff: wy - 0.006, far: 2.4 });
        }
      }
      const back = sm.map((p, i) => { const a = along(sm, cum, cum[i]); return [p[0] + a[3] * sgn * 0.06, p[1] - a[2] * sgn * 0.06]; });
      street(back, 0.016, 'quay', Q, { side: -sgn });
    }
  }

  // ---- each borough's own streets
  function clip(p, Q, m = 0.02) {
    const runs = []; let cur = [];
    for (const q of p) { if (inZone(Q, q[0], q[1], m) && !wet(q[0], q[1]) && occAt(q[0], q[1]) !== 3) cur.push(q); else { if (cur.length > 1) runs.push(cur); cur = []; } }
    if (cur.length > 1) runs.push(cur);
    return runs.filter((q) => polyLen(q) > 0.16);
  }
  function contours(Q, levels) {
    const st = 0.03, nu = Math.ceil(2 * Q.zn.a / st) + 1, nv = Math.ceil(2 * Q.zn.b / st) + 1, val = new Float32Array(nu * nv);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const [x, z] = Q.F.out(-Q.zn.a + i * st, -Q.zn.b + j * st); val[j * nu + i] = hAt(x, z); }
    const pt = (i, j) => Q.F.out(-Q.zn.a + i * st, -Q.zn.b + j * st), out = [];
    for (const lv of levels) {
      // edges crossed: key -> point; each cell joins two of them
      const P = new Map(), adj = new Map();
      const ek = (i, j, d) => (j * nu + i) * 2 + d;
      const cross = (i0, j0, i1, j1, key) => {
        if (!P.has(key)) { const a = val[j0 * nu + i0], b = val[j1 * nu + i1], t = (lv - a) / (b - a), p0 = pt(i0, j0), p1 = pt(i1, j1); P.set(key, [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]); }
        return key;
      };
      const link = (a, b) => { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); };
      for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
        const c = [val[j * nu + i] > lv, val[j * nu + i + 1] > lv, val[(j + 1) * nu + i + 1] > lv, val[(j + 1) * nu + i] > lv];
        const E = [];
        if (c[0] !== c[1]) E.push(cross(i, j, i + 1, j, ek(i, j, 0)));
        if (c[1] !== c[2]) E.push(cross(i + 1, j, i + 1, j + 1, ek(i + 1, j, 1)));
        if (c[3] !== c[2]) E.push(cross(i, j + 1, i + 1, j + 1, ek(i, j + 1, 0)));
        if (c[0] !== c[3]) E.push(cross(i, j, i, j + 1, ek(i, j, 1)));
        if (E.length === 2) link(E[0], E[1]); else if (E.length === 4) { link(E[0], E[1]); link(E[2], E[3]); }
      }
      const seen = new Set();
      for (const k0 of adj.keys()) {
        if (seen.has(k0)) continue;
        // walk to one end, then back along the whole line
        let a = k0, prev = null;
        for (let g = 0; g < 4000; g++) { const nb = adj.get(a).filter((q) => q !== prev); if (!nb.length || nb[0] === k0) break; prev = a; a = nb[0]; }
        const line = []; prev = null; let k = a;
        for (let g = 0; g < 4000 && k !== undefined && !seen.has(k); g++) { seen.add(k); line.push(P.get(k)); const nb = adj.get(k).filter((q) => q !== prev && !seen.has(q)); prev = k; k = nb[0]; }
        if (line.length > 4) out.push(line);
      }
    }
    return out;
  }
  for (const Q of Z) {
    const zn = Q.zn, g = Q.g;
    if (g === 'hill') {
      let lo = 1e9, hi = -1e9;
      for (let u = -zn.a; u <= zn.a; u += 0.05) for (let v = -zn.b; v <= zn.b; v += 0.05) if (Q.F.inside(u, v, 0.06)) { const [x, z] = Q.F.out(u, v); if (!wet(x, z)) { const h = hAt(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); } }
      // streets follow the lie of the land: contours from the top down, each kept only where it stays a block's depth from the streets
      // already there, so steep sides get terraces and gentle ones wide blocks
      const levels = []; for (let h = hi - 0.012; h > lo + 0.01; h -= 0.018) levels.push(h);
      const SP = 0.2, HC = 0.1, hash = new Map(), hk = (i, j) => i * 100003 + j;
      const mark = (pts) => { for (const [x, z] of pts) { const k = hk(Math.floor(x / HC), Math.floor(z / HC)); (hash.get(k) || hash.set(k, []).get(k)).push(x, z); } };
      const crowded = (x, z) => {
        const i0 = Math.floor(x / HC), j0 = Math.floor(z / HC), R = Math.ceil(SP / HC);
        for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) { const a = hash.get(hk(i, j)); if (a) for (let k = 0; k < a.length; k += 2) if (Math.hypot(a[k] - x, a[k + 1] - z) < SP) return true; }
        return false;
      };
      for (const st of streets) if (st.Q === Q || inZone(Q, st.p[0][0], st.p[0][1], -0.2)) mark(st.p);
      if (keep.at && Q.f.includes('castle')) mark([[keep.at[0], keep.at[1]]]);
      for (const line of contours(Q, levels)) {
        const sm = spline(line.filter((_, i) => i % 3 === 0 || i === line.length - 1), 0.03);
        let cur = []; const runs = [];
        for (const q of sm) { if (!crowded(q[0], q[1])) cur.push(q); else { if (cur.length > 1) runs.push(cur); cur = []; } }
        if (cur.length > 1) runs.push(cur);
        for (const run of runs) for (const c of clip(run, Q, 0.04)) if (polyLen(c) > 0.26) { street(c, 0.013, 'ring', Q); mark(c); }
      }
      // steep lanes straight down from the heart
      const hub = Q.hub, nl = 5;
      for (let k = 0; k < nl; k++) {
        const a0 = k / nl * TAU + r() * 0.5; let x = hub[0] + Math.cos(a0) * 0.12, z = hub[1] + Math.sin(a0) * 0.12; const p = [[x, z]];
        for (let s = 0; s < 60; s++) {
          const e = 0.02, gx = hAt(x + e, z) - hAt(x - e, z), gz = hAt(x, z + e) - hAt(x, z - e), gl = Math.hypot(gx, gz);
          let dx = Math.cos(a0), dz = Math.sin(a0); if (gl > 1e-4) { dx = dx * 0.4 - gx / gl * 0.6; dz = dz * 0.4 - gz / gl * 0.6; }
          const dl = Math.hypot(dx, dz) || 1; x += dx / dl * 0.035; z += dz / dl * 0.035;
          if (!inZone(Q, x, z, 0.03) || wet(x, z)) break; p.push([x, z]);
        }
        for (const run of clip(p, Q, 0.03)) street(run, 0.011, 'lane', Q);
      }
    } else {
      // rings a block apart, joined by short cross lanes that never line up from one ring to the next (no spider's web), and a
      // spine down the middle when the inner block is wide
      const pitch = g === 'slum' ? 0.235 : g === 'dense' ? 0.255 : 0.29, hw = g === 'slum' ? 0.011 : 0.013, ins = [], loops = [];
      for (let d = pitch * 0.62; d < zn.b - 0.08; d += pitch) {
        const ring = meander(outline(zn, d, 9), Math.min(0.04, pitch * 0.15), 0.8 + r() * 0.4, r);
        ins.push(d); loops.push(ring);
        for (const run of clip(ring, Q, 0.03)) street(run, hw, 'ring', Q);
      }
      const last = ins.length ? ins[ins.length - 1] : 0, spineU = zn.a - zn.b;
      if (zn.b - last > pitch * 0.55 && spineU > 0.15) {
        const p = []; for (let u = -spineU - (zn.b - last) * 0.4; u <= spineU + (zn.b - last) * 0.4; u += 0.08) p.push(Q.F.out(u, (r() - 0.5) * 0.04));
        for (const run of clip(spline(p, 0.03), Q, 0.03)) street(run, hw, 'ring', Q);
      }
      // a lane runs in from a ring towards the borough's long middle line until it meets the next street in
      const inward = (x, z) => { const [u, v] = Q.loc(x, z), cu = Math.max(-spineU, Math.min(spineU, u)), du = cu - u, dv = -v, l = Math.hypot(du, dv) || 1; return Q.F.dir(du / l, dv / l); };
      for (const ring of loops) {
        const cum = [0];
        for (let i = 1; i < ring.length; i++) cum.push(cum[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]));
        const len = cum[cum.length - 1], gap = g === 'slum' ? 0.36 : 0.44;
        for (let t = r() * gap; t < len; t += gap * (0.75 + r() * 0.5)) {
          const a = along(ring, cum, t); let [x, z] = a; const p = [[x, z]];
          let [dx, dz] = inward(x, z); const tw = (r() - 0.5) * 0.5, c = Math.cos(tw), sn = Math.sin(tw); [dx, dz] = [dx * c - dz * sn, dx * sn + dz * c];
          let hit = false;
          for (let k = 0; k < 40; k++) {
            x += dx * 0.02; z += dz * 0.02;
            if (!inZone(Q, x, z, 0.03) || wet(x, z) || occAt(x, z) === 3) break;
            p.push([x, z]);
            if (k > 2 && occAt(x, z) === 1) { hit = true; break; }
            const [ix, iz] = inward(x, z); dx = dx * 0.85 + ix * 0.15; dz = dz * 0.85 + iz * 0.15; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
          }
          if (hit && polyLen(p) > 0.08) street(p, 0.01, 'lane', Q);
        }
      }
    }
  }

  // ---- houses, gable to the street, along both sides of every street (main streets first)
  const KINDS = {
    dense: { w: [0.068, 0.1], d: [0.1, 0.15], m: [['tall', 0.3], ['jetty', 0.5], ['cottagec', 0.15], ['hall', 0.05]], fl: [2, 4], gap: 0.006 },
    hill: { w: [0.07, 0.105], d: [0.1, 0.14], m: [['jetty', 0.45], ['tall', 0.2], ['cottagec', 0.3], ['hall', 0.05]], fl: [2, 3], gap: 0.008 },
    slum: { w: [0.058, 0.085], d: [0.08, 0.115], m: [['cottage', 0.55], ['cottagec', 0.3], ['jetty', 0.15]], fl: [1, 2], gap: 0.006 },
    homes: { w: [0.068, 0.1], d: [0.095, 0.135], m: [['jetty', 0.38], ['cottagec', 0.42], ['cottage', 0.15], ['tall', 0.05]], fl: [2, 3], gap: 0.01 },
  };
  const WALLTOP = { jetty: 0.71, tall: 0.75, cottage: 0.6, cottagec: 0.6, hall: 0.6 };
  function house(x, z, fx, fz, w, d, m, fl, g, extra = {}) {
    // fx, fz: the way the front looks (to the street). Footprint corners must be dry and not too steep
    const sx = -fz, sz = fx, cs = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, bb]) => [x + fx * d / 2 * a + sx * w / 2 * bb, z + fz * d / 2 * a + sz * w / 2 * bb]);
    if (cs.some((p) => wet(p[0], p[1]))) return null;
    const hs = cs.map((p) => hAt(p[0], p[1])), lo = Math.min(...hs), hi = Math.max(...hs);
    if (hi - lo > (g === 'hill' ? 0.13 : 0.075)) return null;
    if (!isFree(x, z, fx, fz, d / 2, w / 2)) return null;
    take(x, z, fx, fz, d / 2 + 0.002, w / 2 + 0.002, 2);
    const H = fl * STOREY / WALLTOP[m] * (m === 'hall' ? 1.15 : 1), stone = m === 'hall' && r() < 0.4, q = r();
    const wall = stone ? pick(L.stoneWall, r) : q < 0.14 ? pick(L.boards, r) : pick(L.plaster, r);
    return add(m, x, z, faceTo(fx, fz) + (r() - 0.5) * 0.05, [w, H, d], wall, roofOf(g), { yoff: lo - hAt(x, z) - 0.003, x4: [stone ? 2 : 1, r(), L.lit, (hi - lo) + 0.008], pri: m === 'hall' ? 1.5 : m === 'tall' ? 1.2 : m === 'cottage' ? 0.8 : 1, ...extra });
  }
  const choose = (list) => { let q = r(), s = 0; for (const [m, p] of list) { s += p; if (q < s) return m; } return list[list.length - 1][0]; };
  function frontage(st) {
    const p = st.p, cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const len = cum[cum.length - 1];
    for (const sg of st.side ? [st.side] : [-1, 1]) {
      let s = 0.01 + r() * 0.03;
      while (s < len - 0.03) {
        const a = along(p, cum, s), Q = st.Q || zoneOf(a[0], a[1], -0.05), g = Q ? Q.g : 'homes', K = KINDS[g] || KINDS.homes;
        const big = st.kind === 'main' || st.kind === 'quay';
        const w = K.w[0] + r() * (K.w[1] - K.w[0]) * (big ? 1.1 : 1), d = K.d[0] + r() * (K.d[1] - K.d[0]);
        const c = along(p, cum, Math.min(len, s + w / 2)), nx = -c[3] * sg, nz = c[2] * sg, off = st.hw + 0.006 + d / 2;
        const x = c[0] + nx * off, z = c[1] + nz * off;
        const inside = Q ? inZone(Q, x, z, big ? -0.4 : 0.01) : !!zoneOf(x, z, -0.3);
        let m = choose(K.m); if (st.kind === 'quay' && r() < 0.45) m = 'hall';
        const fl = K.fl[0] + Math.floor(r() * (K.fl[1] - K.fl[0] + 1)) + (big && r() < 0.4 ? 1 : 0);
        const o = inside && (!big || Q && inZone(Q, x, z, 0.01) || r() < 0.55) ? house(x, z, -nx, -nz, st.kind === 'quay' && m === 'hall' ? w * 1.35 : w, d, m, Math.min(fl, m === 'cottage' || m === 'cottagec' ? 2 : 4), g) : null;
        s += o ? o.s[0] + (r() < 0.1 ? 0.025 + r() * 0.03 : K.gap * (0.4 + r())) : 0.022;
      }
    }
  }
  const order = { main: 0, quay: 1, ring: 2, lane: 3 };
  for (const st of streets.slice().sort((a, b) => order[a.kind] - order[b.kind])) frontage(st);

  // ---- back yards: sheds, trees and a few more houses where the blocks are deep
  for (const Q of Z) {
    const zn = Q.zn, K = KINDS[Q.g] || KINDS.homes;
    for (let u = -zn.a; u <= zn.a; u += 0.055) for (let v = -zn.b; v <= zn.b; v += 0.055) {
      const uu = u + (r() - 0.5) * 0.03, vv = v + (r() - 0.5) * 0.03;
      if (!Q.F.inside(uu, vv, 0.05)) continue;
      const [x, z] = Q.F.out(uu, vv); if (wet(x, z) || occAt(x, z) !== 0) continue;
      const q = r(), a = r() * TAU;
      if (q < 0.32 && Q.g !== 'dense') { if (isFree(x, z, 1, 0, 0.025, 0.025)) { const sc = 0.034 + r() * 0.014; add('tree', x, z, a, [sc, sc * 1.25, sc], [0.30, 0.22, 0.15], L.leaf.map((c) => c * (0.85 + r() * 0.3)), { pri: 0.5, rad: 0.03, x4: [0, 0, 0, 0] }); take(x, z, 1, 0, 0.02, 0.02, 2); } }
      else if (q < 0.7) house(x, z, Math.cos(a), Math.sin(a), K.w[0] * 0.8, K.d[0] * 0.75, r() < 0.5 ? 'cottage' : 'cottagec', 1, Q.g, { pri: 0.7 });
    }
  }

  // ---- stone walls hold up the edge of the high ground where it drops to the water
  for (const Q of Z) if (Q.g === 'hill') {
    const outer = outline(Q.zn, -0.02, 24), inner = outline(Q.zn, 0.04, 24);
    for (let i = 0; i < outer.length; i++) {
      const a = outer[i], b = outer[(i + 1) % outer.length], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      let nx = a[0] - inner[i][0], nz = a[1] - inner[i][1]; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const hIn = hAt(mx - nx * 0.04, mz - nz * 0.04), hOut = hAt(mx + nx * 0.1, mz + nz * 0.1), hm = hAt(mx, mz);
      if (hIn - hOut < 0.09) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.012, base = hOut * 0.55 + hm * 0.45;
      fix('block', mx, mz, alongTo(b[0] - a[0], b[1] - a[1]), [len, hIn + 0.014 - base, 0.022], [0.44, 0.42, 0.39], [0.44, 0.42, 0.39], { yoff: base - hm, far: 2.4 });
    }
  }

  // ---- cobbles to draw, and ground the forest keeps off
  for (const st of streets) {
    const flat = []; for (const q of st.p) flat.push(q[0], q[1]);
    cobbles.push({ p: flat, w0: st.hw * 2, w1: st.hw * 2 });
    if (st.kind === 'main') for (let i = 0; i < st.p.length; i += 4) clear.push([st.p[i][0], st.p[i][1], 0.09]);
  }
  for (const Q of Z) { const nb = Math.max(1, Math.ceil(Q.zn.a / Math.max(Q.zn.b, 0.1))); for (let i = 0; i < nb; i++) { const u = nb === 1 ? 0 : (i / (nb - 1) * 2 - 1) * (Q.zn.a - Q.zn.b); clear.push([...Q.F.out(u, 0), Q.zn.b * 1.08]); } }
  if (keep.at) clear.push([keep.at[0], keep.at[1], 0.32]);

  // ---- thinning, as for the other planned cities: farther off, fewer and bigger buildings; landmarks always stay
  const n = objs.length, mm = new Float32Array(n).fill(1e9), done = new Uint8Array(n);
  const upd = (x, z, rad) => { for (let i = 0; i < n; i++) if (!done[i]) { const o = objs[i], v = Math.hypot(o.x - x, o.z - z) / (o.rad + rad); if (v < mm[i]) mm[i] = v; } };
  if (keep.at) upd(keep.at[0], keep.at[1], keep.rad);
  for (let i = 0; i < n; i++) if (objs[i].lock) { done[i] = 1; objs[i].far = 390; upd(objs[i].x, objs[i].z, objs[i].rad); }
  for (let k = 0; k < n; k++) {
    let best = -1, bv = -1;
    for (let i = 0; i < n; i++) if (!done[i]) { const v = mm[i] * objs[i].pri; if (v > bv) { bv = v; best = i; } }
    if (best < 0) break;
    const o = objs[best]; done[best] = 1; o.far = Math.min(390, Math.max(1.3, bv / 0.74)); upd(o.x, o.z, o.rad);
  }
  for (const o of objs) clear.push([o.x, o.z, o.rad]);

  // ---- smoke from some of the chimneys
  const chim = objs.filter((o) => CHIMNEY[o.m]).sort((a, b) => b.s[1] - a.s[1] + (r() - 0.5) * 0.08);
  for (const o of chim.slice(0, Math.min(40, Math.round(chim.length * 0.07)))) {
    const [lx, ly, lz] = CHIMNEY[o.m], cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), x = lx * o.s[0], z = lz * o.s[2];
    smoke.push([o.x + cy * x + sy * z, hAt(o.x, o.z) + o.yoff + ly * o.s[1], o.z - sy * x + cy * z, r()]);
  }
  return { objs, fixed, keep, streets: [], cobbles, clear, smoke, planBridges: true };
}

// ---- smoke: soft puffs rising from chimney tops, drifting with the wind. Only when close; still with calm ---------------------------
const SVS = /* glsl */`
in vec4 aP; in float aK;
uniform float uTime, uShow;
out vec2 vUv; out float vA; out float vSeed;
void main(){
  float t = fract(uTime * 0.07 + aK + aP.w * 7.0);
  float size = 0.010 + 0.034 * t;
  vec3 c = aP.xyz + vec3(0.07 * t * t + 0.012 * sin(t * 5.0 + aP.w * 30.0), 0.15 * t, 0.025 * t * t);
  vA = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.45, 1.0, t)) * uShow;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vUv = position.xy; vSeed = aP.w + aK;
  gl_Position = projectionMatrix * viewMatrix * vec4(c + (right * position.x + up * position.y) * size * (uShow > 0.0 ? 1.0 : 0.0), 1.0);
}`;
const SFS = /* glsl */`
precision highp float;
in vec2 vUv; in float vA; in float vSeed;
${NOISE}
void main(){
  float d = length(vUv) + (vnoise(vUv * 2.2 + vSeed * 13.0) - 0.5) * 0.5;
  float a = vA * 0.42 * (1.0 - smoothstep(0.35, 1.0, d));
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.44, 0.42, 0.41), a);
}`;
export function makeSmoke(W, spots) {
  const group = new THREE.Group();
  if (!spots.length) return { group, update() {} };
  const PUFFS = 5, g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const aP = new Float32Array(spots.length * PUFFS * 4), aK = new Float32Array(spots.length * PUFFS);
  spots.forEach((s, i) => { for (let k = 0; k < PUFFS; k++) { aP.set(s, (i * PUFFS + k) * 4); aK[i * PUFFS + k] = k / PUFFS; } });
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(aK, 1));
  g.instanceCount = spots.length * PUFFS;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, y1 = 0;
  for (const s of spots) { x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); z0 = Math.min(z0, s[2]); z1 = Math.max(z1, s[2]); y1 = Math.max(y1, s[1]); }
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, y1 / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0, y1) / 2 + 0.4);
  const mat = new THREE.ShaderMaterial({ vertexShader: SVS, fragmentShader: SFS, transparent: true, depthWrite: false, uniforms: { uTime: W.u.uTime, uShow: { value: 0 } } });
  const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 5; group.add(mesh);
  function update(z) { const t = Math.min(1, Math.max(0, (0.017 - z) / 0.005)); mat.uniforms.uShow.value = t; mesh.visible = t > 0; }
  return { group, update };
}
