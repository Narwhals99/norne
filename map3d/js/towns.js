// Settlements: every city, town and village is a small cluster of buildings. Far away a few big buildings stand for the place.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, LIGHT, rng, strSeed } from './util.js';
import { Build } from './trees.js';
import { layoutCity } from './cities.js';

// ---- building models: parts 0 wall, 1 roof, 2 dark (doors), 3 stone -----------------------------------------------------------
function models() {
  const M = {};
  let b = new Build();                                           // house with a pitched roof
  b.box(-0.5, 0, -0.5, 0.5, 0.55, 0.5, 0);
  b.quad([-0.62, 0.45, 0.62], [0, 1, 0.62], [0, 1, -0.62], [-0.62, 0.45, -0.62], 1);
  b.quad([0.62, 0.45, -0.62], [0, 1, -0.62], [0, 1, 0.62], [0.62, 0.45, 0.62], 1);
  b.tri([-0.5, 0.55, 0.5], [0.5, 0.55, 0.5], [0, 0.955, 0.5], 0); b.tri([0.5, 0.55, -0.5], [-0.5, 0.55, -0.5], [0, 0.955, -0.5], 0);
  b.quad([-0.11, 0, 0.51], [0.11, 0, 0.51], [0.11, 0.33, 0.51], [-0.11, 0.33, 0.51], 2);
  b.box(0.2, 0.62, -0.3, 0.36, 1.1, -0.14, 3);
  M.house = b;
  b = new Build();                                               // flat-roofed desert house
  b.box(-0.5, 0, -0.5, 0.5, 0.82, 0.5, 0); b.box(-0.42, 0.8, -0.42, 0.42, 0.86, 0.42, 1);
  b.box(-0.5, 0.8, -0.5, 0.0, 1.0, 0.0, 0); b.box(-0.44, 0.98, -0.44, -0.06, 1.03, -0.06, 1);
  b.quad([-0.1, 0, 0.51], [0.1, 0, 0.51], [0.1, 0.4, 0.51], [-0.1, 0.4, 0.51], 2);
  M.flat = b;
  b = new Build();                                               // round hut
  b.tube(0.42, 0, 0.42, 0.45, 8, 0); b.tube(0.6, 0.38, 0.0, 1.0, 8, 1);
  M.hut = b;
  b = new Build();                                               // tent
  b.tube(0.5, 0, 0.0, 1.0, 6, 1); b.tri([0.0, 0, 0.5], [0.18, 0, 0.42], [0.06, 0.5, 0.36], 2);
  M.tent = b;
  b = new Build();                                               // round tower
  b.tube(0.4, 0, 0.36, 0.72, 8, 3); b.tube(0.47, 0.72, 0.47, 0.84, 8, 3); b.disc(0.47, 0.84, 8, 3); b.tube(0.47, 0.72, 0.36, 0.72, 8, 3);
  b.tube(0.4, 0.84, 0.0, 1.3, 8, 1);
  M.tower = b;
  b = new Build();                                               // keep
  b.box(-0.5, 0, -0.5, 0.5, 0.7, 0.5, 3);
  for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) b.box(x - 0.14, 0, z - 0.14, x + 0.14, 0.92, z + 0.14, 3);
  b.box(-0.3, 0.7, -0.3, 0.3, 1.0, 0.3, 3);
  b.quad([-0.36, 0.98, 0.36], [0.36, 0.98, 0.36], [0, 1.32, 0], [0, 1.32, 0], 1); b.quad([0.36, 0.98, 0.36], [0.36, 0.98, -0.36], [0, 1.32, 0], [0, 1.32, 0], 1);
  b.quad([0.36, 0.98, -0.36], [-0.36, 0.98, -0.36], [0, 1.32, 0], [0, 1.32, 0], 1); b.quad([-0.36, 0.98, -0.36], [-0.36, 0.98, 0.36], [0, 1.32, 0], [0, 1.32, 0], 1);
  b.quad([-0.1, 0, 0.51], [0.1, 0, 0.51], [0.1, 0.34, 0.51], [-0.1, 0.34, 0.51], 2);
  M.keep = b;
  b = new Build();                                               // a length of town wall (x is along the wall)
  b.box(-0.5, 0, -0.5, 0.5, 0.8, 0.5, 3);
  for (let i = 0; i < 4; i++) b.box(-0.5 + i * 0.27, 0.8, -0.5, -0.5 + i * 0.27 + 0.14, 1.0, 0.5, 3);
  M.wall = b;
  b = new Build(); b.box(-0.5, 0, -0.5, 0.5, 1, 0.5, 0, true); M.block = b;    // piers, bridges, standing stones
  b = new Build();                                               // a little ship: bow towards +x
  { const B = [0.5, 0.16, 0], Bb = [0.38, 0, 0], SLt = [-0.45, 0.16, -0.15], SRt = [-0.45, 0.16, 0.15], SLb = [-0.38, 0, -0.1], SRb = [-0.38, 0, 0.1];
    const MLt = [0.05, 0.14, -0.19], MRt = [0.05, 0.14, 0.19], MLb = [0.05, 0, -0.12], MRb = [0.05, 0, 0.12];
    b.quad(SRb, MRb, MRt, SRt, 0); b.quad(MRb, Bb, B, MRt, 0); b.quad(MLb, SLb, SLt, MLt, 0); b.quad(Bb, MLb, MLt, B, 0);
    b.quad(SLb, SRb, SRt, SLt, 0); b.quad(SLt, SRt, MRt, MLt, 2); b.tri(MLt, MRt, B, 2);
    b.box(-0.02, 0.14, -0.015, 0.02, 0.95, 0.015, 2);
    b.quad([0.03, 0.3, -0.28], [0.03, 0.3, 0.28], [0.06, 0.85, 0.22], [0.06, 0.85, -0.22], 1); b.quad([0.03, 0.3, 0.28], [0.03, 0.3, -0.28], [0.06, 0.85, -0.22], [0.06, 0.85, 0.22], 1); }
  M.ship = b;
  b = new Build();                                               // a round-headed tree for parks and gardens
  b.tube(0.07, 0, 0.05, 0.36, 5, 2); b.tube(0.28, 0.30, 0.46, 0.55, 6, 1, 0, 0, 0, 0, 0.4); b.tube(0.46, 0.55, 0.34, 0.86, 6, 1, 0, 0, 0, 0, 0.4); b.tube(0.34, 0.86, 0.0, 1.06, 6, 1, 0, 0, 0, 0, 0.4);
  M.tree = b;
  b = new Build();                                               // a palm
  b.tube(0.04, 0, 0.028, 0.8, 5, 2, 0, 0, 0.08, 0);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3, top = [0.08, 0.82, 0], tip = [0.08 + Math.cos(a) * 0.52, 0.58, Math.sin(a) * 0.52];
    const l = [0.08 + Math.cos(a - 0.4) * 0.27, 0.88, Math.sin(a - 0.4) * 0.27], rr = [0.08 + Math.cos(a + 0.4) * 0.27, 0.88, Math.sin(a + 0.4) * 0.27];
    b.tri(top, tip, l, 1); b.tri(top, rr, tip, 1); b.tri(top, l, tip, 1); b.tri(top, tip, rr, 1);
  }
  M.palm = b;
  b = new Build();                                               // a pond in a stone rim (also an arena floor)
  b.tube(0.5, 0, 0.5, 0.05, 14, 3); b.disc(0.5, 0.05, 14, 3); b.disc(0.42, 0.056, 14, 0);
  M.pool = b;
  return M;
}

// how each land builds: wall colours, roof colours, model, proportions
const STYLE = {
  1: { m: 'flat', walls: [[0.80, 0.66, 0.46], [0.74, 0.58, 0.40], [0.84, 0.72, 0.52]], roofs: [[0.66, 0.52, 0.36], [0.72, 0.60, 0.42]], h: 0.85 },
  2: { m: 'house', walls: [[0.84, 0.78, 0.64], [0.78, 0.70, 0.56], [0.72, 0.64, 0.52]], roofs: [[0.72, 0.42, 0.24], [0.64, 0.36, 0.22], [0.78, 0.60, 0.32]], h: 1 },
  3: { m: 'house', walls: [[0.50, 0.38, 0.26], [0.58, 0.46, 0.32], [0.44, 0.34, 0.24]], roofs: [[0.30, 0.40, 0.30], [0.36, 0.34, 0.26], [0.26, 0.36, 0.32]], h: 1.2 },
  4: { m: 'house', walls: [[0.56, 0.55, 0.54], [0.48, 0.47, 0.47], [0.62, 0.60, 0.57]], roofs: [[0.26, 0.28, 0.33], [0.32, 0.31, 0.33]], h: 0.9 },
  5: { m: 'house', walls: [[0.93, 0.90, 0.82], [0.88, 0.84, 0.74], [0.95, 0.93, 0.88]], roofs: [[0.80, 0.44, 0.26], [0.74, 0.38, 0.22], [0.84, 0.52, 0.30]], h: 0.95 },
  6: { m: 'house', walls: [[0.42, 0.36, 0.28], [0.50, 0.44, 0.34], [0.36, 0.31, 0.25]], roofs: [[0.50, 0.46, 0.34], [0.44, 0.42, 0.34], [0.56, 0.50, 0.36]], h: 1.1 },
  7: { m: 'house', walls: [[0.52, 0.30, 0.20], [0.46, 0.26, 0.18], [0.60, 0.36, 0.24]], roofs: [[0.28, 0.20, 0.15], [0.34, 0.24, 0.17], [0.24, 0.26, 0.18]], h: 1.3 },
  8: { m: 'house', walls: [[0.90, 0.85, 0.72], [0.84, 0.78, 0.64], [0.78, 0.66, 0.50]], roofs: [[0.66, 0.30, 0.20], [0.58, 0.28, 0.20], [0.74, 0.60, 0.34], [0.70, 0.36, 0.22]], h: 1.05 },
  9: { m: 'house', walls: [[0.40, 0.30, 0.22], [0.46, 0.36, 0.28], [0.36, 0.28, 0.22]], roofs: [[0.90, 0.92, 0.95], [0.84, 0.87, 0.92], [0.40, 0.34, 0.30]], h: 1.25 },
  10: { m: 'house', walls: [[0.93, 0.91, 0.84], [0.86, 0.80, 0.66], [0.70, 0.56, 0.40]], roofs: [[0.78, 0.68, 0.40], [0.72, 0.62, 0.36], [0.30, 0.48, 0.56]], h: 0.95 },
};
const STONE = [0.60, 0.58, 0.54];

const VS = /* glsl */`
in vec3 aC; in vec4 aL; in vec3 aS; in vec4 aK; in vec3 aR; in float aPart;
uniform highp sampler2D uH; uniform sampler2D uLight; uniform vec2 uWorld; uniform float uZ, uMinPx;
out vec3 vW, vN, vCol; out vec2 vLm; out float vY;
void main(){
  float rank = floor(aC.z + 0.01); bool afloat = fract(aC.z) > 0.25;
  float thr = rank < 0.5 ? 1e3 : rank < 1.5 ? 0.31 : rank < 2.5 ? 0.09 : rank < 3.5 ? 0.05 : 0.035;
  float vis = 1.0 - smoothstep(thr * 0.82, thr, uZ);
  float S = max(1.0, uMinPx * uZ / 0.12);
  float t = aL.w, grow = S, show, h; vec2 base = aC.xy + aL.xy;
  if (t > -0.5) {                                                    // an ordinary settlement: fewer, bigger buildings spread wider as the view pulls back
    float dens = clamp(1.5 / pow(S, 1.7), 0.0, 1.0);
    show = vis * clamp((dens - t) / (0.15 * dens), 0.0, 1.0);
    base = aC.xy + aL.xy * pow(S, 0.78);
    h = textureLod(uH, clamp(base / uWorld, 0.0, 1.0), 0.0).r;
    if (h < 0.01 && !afloat) { base = aC.xy + aL.xy; h = textureLod(uH, clamp(base / uWorld, 0.0, 1.0), 0.0).r; }   // never spread out onto the water
  } else {
    if (t > -450.0) show = vis * (1.0 - smoothstep(-t * 0.86, -t, S));           // a planned city's building: stays put, and goes once it would crowd its neighbours
    else { grow = 1.0; show = vis * (1.0 - smoothstep((-t - 500.0) * 0.8, -t - 500.0, S)); }   // walls and jetties: true size, close views only
    h = textureLod(uH, clamp(base / uWorld, 0.0, 1.0), 0.0).r;
  }
  h = max(h, 0.0);
  float cy = cos(aL.z), sy = sin(aL.z); mat2 r = mat2(cy, -sy, sy, cy);
  vec3 p = position * aS * grow * show; p.xz = r * p.xz;
  vec3 n = normal / max(aS, vec3(1e-4)); n.xz = r * n.xz;
  vW = vec3(base.x, h + aK.w * grow, base.y) + p; vN = normalize(n); vY = position.y;
  vLm = texture(uLight, clamp(base / uWorld, 0.0, 1.0)).rg;
  vCol = aPart < 0.5 ? aK.rgb : aPart < 1.5 ? aR : aPart < 2.5 ? aK.rgb * 0.32 : vec3(${STONE.join(',')}) * (0.9 + 0.2 * aK.g);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const FS = /* glsl */`
precision highp float;
in vec3 vW, vN, vCol; in vec2 vLm; in float vY;
${NOISE}${LIGHT}
void main(){
  vec3 col = vCol * (0.80 + 0.20 * smoothstep(0.0, 0.5, vY));
  col = lit(col, normalize(vN), mix(1.0, vLm.r, 0.85), 1.0, vW.xz) * 1.04;
  gl_FragColor = vec4(haze(col, vW), 1.0);
}`;

export function makeTowns(W, bridges) {
  const D = W.data, group = new THREE.Group();
  const inst = {};                                                 // model name -> list of instances
  const put = (m, o) => (inst[m] || (inst[m] = [])).push(o);
  const yawTo = (dx, dz) => Math.atan2(-dz, dx);                  // turn a model's x axis to point along (dx, dz)
  const pickc = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];
  const towns = [], clear = [], streets = [], cityBridges = [];
  const planned = new Map((D.cities || []).map((c) => [c.n, c]));
  // how far a spot is from the nearest river bank (below zero: in the water)
  const cell = 2, grid = new Map(), gk = (x, z) => Math.floor(x / cell) + ':' + Math.floor(z / cell);
  for (const rv of D.rivers) {
    if (rv.k === 'channel') continue;
    const p = rv.p, n = p.length / 3;
    for (let i = 0; i < n - 1; i++) {
      const s = [p[i * 3], p[i * 3 + 1], p[i * 3 + 3], p[i * 3 + 4], (rv.w0 + (rv.w1 - rv.w0) * (i / (n - 1))) / 2];
      const x0 = Math.floor((Math.min(s[0], s[2]) - 1) / cell), x1 = Math.floor((Math.max(s[0], s[2]) + 1) / cell), z0 = Math.floor((Math.min(s[1], s[3]) - 1) / cell), z1 = Math.floor((Math.max(s[1], s[3]) + 1) / cell);
      for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const k = a + ':' + b; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); }
    }
  }
  const bankDist = (x, z) => {
    let best = 9;
    for (const s of grid.get(gk(x, z)) || []) {
      const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
      best = Math.min(best, Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) - s[4]);
    }
    return best;
  };

  function settle(pl, rank, kind) {
    const r = rng(strSeed(pl.n || ('dot' + pl.x + ':' + pl.z)) + 11);
    let cx = pl.x, cz = pl.z;
    if (bankDist(cx, cz) < 0.22 || W.heightAt(cx, cz) < 0.03) {           // the pin sits on water: build beside it
      let best = null;
      for (let d = 0.2; d <= 1.2 && !best; d += 0.1) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = pl.x + Math.cos(a) * d, z = pl.z + Math.sin(a) * d; if (bankDist(x, z) > 0.24 && W.heightAt(x, z) > 0.05) { best = [x, z]; break; } }
      if (best) { cx = best[0]; cz = best[1]; }
    }
    const hc = W.heightAt(cx, cz);
    const reg = pl.sty || W.regionAt(cx, cz) || 8, st = STYLE[reg] || STYLE[8];
    const conf = { capital: [84, 1.15], city: [46, 0.85], town: [20, 0.52], village: [9, 0.32], estate: [5, 0.26], camp: [7, 0.26], oasis: [5, 0.26], ruin: [8, 0.24] }[kind];
    const N = conf[0], C = [cx, cz, rank], CW = [cx, cz, rank + 0.5], out = []; let R = conf[1];
    // dry ground only: not the sea, not a river bed (a dip with higher ground close by on both sides)
    const ok = (lx, lz) => {
      const x = cx + lx, z = cz + lz, h = W.heightAt(x, z); if (h < 0.028 || h < hc - 0.25 || bankDist(x, z) < 0.07) return false;
      const e = 0.2, a = Math.max(W.heightAt(x + e, z), W.heightAt(x - e, z)), b2 = Math.max(W.heightAt(x, z + e), W.heightAt(x, z - e));
      return !(Math.max(a, b2) - h > 0.055 && h < hc - 0.03);
    };
    const free = (lx, lz, rad) => out.every((o) => Math.hypot(o.lx - lx, o.lz - lz) > rad + o.rad);
    const add = (m, lx, lz, yaw, s, wall, roof, rad, extra = {}) => out.push({ m, lx, lz, yaw, s, wall, roof, rad, yoff: 0, ...extra });
    let wallR = 0;
    if (kind === 'ruin') {
      for (let i = 0; i < N; i++) { const a = i / N * 6.283 + r() * 0.5, d = 0.08 + r() * 0.1; add('block', Math.cos(a) * d, Math.sin(a) * d, r() * 3, [0.03 + r() * 0.03, 0.04 + r() * 0.12, 0.03 + r() * 0.02], [0.55, 0.54, 0.50], STONE, 0.03); }
    } else if (kind === 'camp') {
      for (let i = 0; i < N; i++) { const a = i / N * 6.283 + r() * 0.6, d = i ? 0.1 + r() * 0.1 : 0; const s = 0.09 + r() * 0.05; add('tent', Math.cos(a) * d, Math.sin(a) * d, r() * 6, [s, s * 0.9, s], [0.5, 0.36, 0.24], pickc([[0.78, 0.62, 0.42], [0.70, 0.44, 0.30], [0.84, 0.74, 0.56]], r), s * 0.5); }
    } else {
      // the middle of the place: a keep for cities, a hall for towns, a manor for estates
      if (kind === 'capital' || kind === 'city') {
        const k = kind === 'capital' ? 0.32 : 0.23; add('keep', 0, 0, r() * 0.6, [k, k * 1.05, k], STONE, pickc(st.roofs, r), k * 0.75);
        const nt = kind === 'capital' ? 3 : 1;
        for (let i = 0; i < nt; i++) { const a = r() * 6.283, d = k * 0.9 + 0.06; add('tower', Math.cos(a) * d, Math.sin(a) * d, 0, [0.09, 0.25 + r() * 0.1, 0.09], STONE, pickc(st.roofs, r), 0.05); }
      } else if (kind === 'town' || kind === 'estate') {
        const fort = /^Fort /.test(pl.n || '');
        if (fort) add('tower', 0, 0, 0, [0.13, 0.30, 0.13], STONE, pickc(st.roofs, r), 0.09);
        else add(st.m, 0, 0, r() * 3, [0.19, 0.24 * st.h, 0.30], pickc(st.walls, r), pickc(st.roofs, r), 0.18);
        if (kind === 'estate') add('tower', 0.13, 0.05, 0, [0.06, 0.17, 0.06], STONE, pickc(st.roofs, r), 0.04);
      }
      // a wall round the heart of a city
      if (kind === 'capital' || kind === 'city' || /^Fort /.test(pl.n || '')) {
        wallR = kind === 'capital' ? 0.70 : kind === 'city' ? 0.52 : 0.31;
        const seg = kind === 'capital' ? 12 : kind === 'city' ? 10 : 7, ring = [];
        for (let i = 0; i < seg; i++) { const a = i / seg * 6.283 + 0.2, d = wallR * (0.88 + 0.24 * r()); ring.push([Math.cos(a) * d, Math.sin(a) * d]); }
        const gate = Math.floor(r() * seg), gate2 = (gate + Math.floor(seg / 2)) % seg;
        for (let i = 0; i < seg; i++) {
          const a = ring[i], b2 = ring[(i + 1) % seg], mx = (a[0] + b2[0]) / 2, mz = (a[1] + b2[1]) / 2, len = Math.hypot(b2[0] - a[0], b2[1] - a[1]);
          if (ok(a[0], a[1])) add('tower', a[0], a[1], 0, [0.07, 0.17, 0.07], STONE, pickc(st.roofs, r), 0.035, { t: 0.2 });
          if (i === gate || i === gate2 || !ok(mx, mz)) continue;
          add('wall', mx, mz, yawTo(b2[0] - a[0], b2[1] - a[1]), [len, 0.11, 0.036], STONE, STONE, 0.02, { t: 0.2, thin: true });
        }
      }
      // houses, thick in the middle and thinning outwards
      let tries = 0; const start = out.length;
      const model = kind === 'oasis' ? (reg === 1 ? 'flat' : 'hut') : st.m;
      while (out.length < N + (wallR ? 24 : 2) && tries++ < N * 60) {
        if (tries === N * 30 && out.length - start < N * 0.5) R *= 1.6;                       // cramped ground: look further out
        const a = r() * 6.283, d = R * Math.pow(r(), 0.72), lx = Math.cos(a) * d, lz = Math.sin(a) * d * 0.9;
        const big = r() < 0.12, w = (0.105 + r() * 0.05) * (big ? 1.3 : 1), l = w * (1.2 + r() * 0.5), hgt = (0.125 + r() * 0.055) * st.h * (big ? 1.25 : 1);
        const rad = Math.max(w, l) * 0.62;
        if (wallR && Math.abs(d - wallR) < 0.085) continue;
        if (!ok(lx, lz) || !free(lx, lz, rad)) continue;
        const yaw = (r() < 0.6 ? a : a + Math.PI / 2) + (r() - 0.5) * 0.5;
        const m = model === 'house' && reg === 5 && r() < 0.12 ? 'hut' : model === 'house' && reg === 10 && r() < 0.3 ? 'hut' : model;
        add(m, lx, lz, yaw, m === 'hut' ? [w * 1.15, hgt * 1.05, w * 1.15] : [w, hgt, l], pickc(st.walls, r), pickc(st.roofs, r), rad);
      }
      // a harbour where the sea is close
      if (kind !== 'estate' && kind !== 'oasis') {
        let best = null;
        for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; for (let d = 0.1; d < R * 1.25; d += 0.04) { const h = W.heightAt(cx + Math.cos(a) * d, cz + Math.sin(a) * d); if (h < -0.01) { if (!best || d < best.d) best = { a, d }; break; } if (h > hc + 0.4) break; } }
        if (best) {
          const np = kind === 'capital' ? 4 : kind === 'city' ? 3 : 2;
          for (let i = 0; i < np; i++) {
            const a = best.a + (i - (np - 1) / 2) * 0.22 / Math.max(best.d, 0.3), dx = Math.cos(a), dz = Math.sin(a), len = 0.2 + r() * 0.08, d = best.d + len * 0.42;
            add('block', dx * d, dz * d, yawTo(dx, dz), [len, 0.014, 0.04], [0.44, 0.33, 0.22], STONE, 0.01, { t: 0.3, yoff: 0.012, wet: true });
            if (i % 2 === 0) add('ship', dx * (d + len * 0.25) - dz * 0.07, dz * (d + len * 0.25) + dx * 0.07, yawTo(dx, dz) + 0.2, [0.24, 0.24, 0.24], [0.42, 0.30, 0.20], [0.93, 0.90, 0.80], 0.05, { t: 0.3, yoff: -0.004, wet: true });
          }
        }
      }
    }
    // the closest to the middle show first when zoomed out
    const core = out.filter((o) => o.t === undefined);
    core.forEach((o, i) => { o.t = i < 3 ? 0 : Math.min(0.99, 0.02 + 0.97 * Math.pow((i - 2) / Math.max(1, core.length - 2), 1.25)); });
    for (const o of out) put(o.m, { C: o.wet ? CW : C, o });
    // ground the forest must leave alone: every building, and all of a walled heart
    for (const o of out) if (!o.wet && !o.thin) clear.push([cx + o.lx, cz + o.lz, o.rad]);
    if (wallR) clear.push([cx, cz, wallR * 1.08]);
    towns.push({ x: cx, z: cz, rank, kind, n: pl.n, R });
  }

  // a city with a borough plan is built borough by borough
  function planCity(pl, city) {
    const lay = layoutCity(city, !!pl.cap, { W, style: (n) => STYLE[n] || STYLE[8], stone: STONE, bankDist, roads: D.roads.concat(D.iroads) });
    const rank = pl.cap ? 0 : 1, C = [pl.x, pl.z, rank], CW = [pl.x, pl.z, rank + 0.5];
    const at = (o, t) => ({ lx: o.x - pl.x, lz: o.z - pl.z, yaw: o.yaw, s: o.s, wall: o.wall, roof: o.roof, yoff: o.yoff, t });
    for (const o of lay.objs) put(o.m, { C, o: at(o, -o.far) });
    for (const o of lay.fixed) put(o.m, { C: o.wet ? CW : C, o: at(o, -(500 + o.far)) });
    if (lay.keep.at) {
      lay.keep.parts.forEach((o, i) => put(o.m, { C: [lay.keep.at[0], lay.keep.at[1], rank], o: { ...o, yoff: 0, t: i < 3 ? 0 : 0.05 } }));
      clear.push([lay.keep.at[0], lay.keep.at[1], lay.keep.rad * 1.6]);
    }
    for (const c of lay.clear) clear.push(c);
    for (const s of lay.streets) streets.push(s);
    for (const b of city.bridges) if (!bridges.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < 0.6)) cityBridges.push(b);
    towns.push({ x: pl.x, z: pl.z, rank, kind: pl.cap ? 'capital' : 'city', n: pl.n, R: Math.max(city.box[2] - city.box[0], city.box[3] - city.box[1]) / 2, planned: true });
  }
  for (const p of D.places) {
    if (p.k === 'city' && planned.has(p.n)) planCity(p, planned.get(p.n));
    else if (p.k === 'city') settle(p, p.cap ? 0 : 1, p.cap ? 'capital' : 'city');
    else if (p.k === 'town') settle(p, 2, 'town');
    else if (p.k === 'landmark') {
      if (/Estate/.test(p.n)) settle(p, 3, 'estate'); else if (/ruins/i.test(p.n)) settle(p, 3, 'ruin'); else if (/Oasis|Isle/.test(p.n)) settle(p, 3, 'oasis');
    }
  }
  for (const [x, z] of D.dots) settle({ x, z }, 3, 'village');
  for (const [x, z] of D.camps) settle({ x, z }, 3, 'camp');
  // bridges
  for (const b of bridges.concat(cityBridges)) {
    const C = [b.x, b.z, 4], yaw = yawTo(b.dx, b.dz), len = b.span + 0.14, base = W.heightAt(b.x, b.z), yoff = Math.max(0.02, b.y - base + 0.035);
    put('block', { C, o: { lx: 0, lz: 0, yaw, s: [len, 0.03, 0.085], wall: [0.62, 0.59, 0.54], roof: STONE, t: 0, yoff } });
    for (const s of [-1, 1]) put('block', { C, o: { lx: -b.dz * 0.04 * s, lz: b.dx * 0.04 * s, yaw, s: [len, 0.05, 0.012], wall: [0.54, 0.52, 0.48], roof: STONE, t: 0, yoff } });
  }
  // ferries out on the routes between the islands
  const rr = rng(77);
  for (const line of D.routes) {
    const n = line.length / 2; if (n < 4) continue;
    const i = 1 + Math.floor(rr() * (n - 2)), x = line[i * 2], z = line[i * 2 + 1], dx = line[i * 2 + 2] - line[i * 2 - 2], dz = line[i * 2 + 3] - line[i * 2 - 1];
    if (W.heightAt(x, z) > -0.2) continue;
    put('ship', { C: [x, z, 1.5], o: { lx: 0, lz: 0, yaw: yawTo(dx, dz) + (rr() < 0.5 ? Math.PI : 0), s: [0.24, 0.24, 0.24], wall: [0.40, 0.28, 0.18], roof: [0.94, 0.91, 0.82], t: 0, yoff: -0.004 } });
  }

  const M = models();
  const uniforms = { ...W.u, uMinPx: { value: 7 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms });
  let count = 0;
  for (const name of Object.keys(inst)) {
    const list = inst[name], n = list.length, g = M[name].geo(); count += n;
    const aC = new Float32Array(n * 3), aL = new Float32Array(n * 4), aS = new Float32Array(n * 3), aK = new Float32Array(n * 4), aR = new Float32Array(n * 3);
    list.forEach(({ C, o }, i) => {
      aC.set(C, i * 3); aL.set([o.lx, o.lz, o.yaw, o.t], i * 4); aS.set([o.s[0], o.s[1], o.s[2]], i * 3); aK.set([o.wall[0], o.wall[1], o.wall[2], o.yoff || 0], i * 4); aR.set(o.roof, i * 3);
    });
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 3)); g.setAttribute('aL', new THREE.InstancedBufferAttribute(aL, 4));
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 3)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(aK, 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(aR, 3));
    g.instanceCount = n;
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; group.add(mesh);
  }
  return { group, towns, clear, streets, count, setMinPx(v) { uniforms.uMinPx.value = v; } };
}
