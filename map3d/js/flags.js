// Flags on poles at the main way into a place: the nations' flags (and any others the bake gives a place), weathered cloth on a
// rough timber pole. The bake says which flags a place flies (`fl`, cells on flags.jpg) and its main road in (`way`, outside to
// in); towns.js finds where that road meets the town wall or the city's edge and asks for poles there.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, LIGHT } from './util.js';
import { Build } from './trees.js';

/* Where a road reaches a place's edge. way: x, z pairs from outside in; inside(x, z): true within the edge. Gives the point on the
   road just at the edge and the road's way in there ({ x, z, dx, dz }), or null when the road never gets in */
export function gateOf(way, inside) {
  for (let i = 2; i < way.length; i += 2) {
    const ax = way[i - 2], az = way[i - 1], bx = way[i], bz = way[i + 1];
    if (inside(ax, az) || !inside(bx, bz)) continue;
    let lo = 0, hi = 1;
    for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (inside(ax + (bx - ax) * m, az + (bz - az) * m)) hi = m; else lo = m; }
    const l = Math.hypot(bx - ax, bz - az) || 1;
    return { x: ax + (bx - ax) * lo, z: az + (bz - az) * lo, dx: (bx - ax) / l, dz: (bz - az) / l };
  }
  return null;
}

/* Poles beside the road at a gate, in pairs (a place with one flag flies it on both): one each side, the next pair a step further out. ok(x, z, r) says a spot is free dry
   ground; a pole that does not fit moves further out. s: size (1 = an ordinary city's; a city built at true size is smaller).
   Gives spots { x, z, s, cell } */
export function polesAt(g, fl, s, ok, roadHalf = 0.03) {
  const out = [], px = -g.dz, pz = g.dx, cells = fl.length === 1 ? [fl[0], fl[0]] : fl;   // one flag flies on both sides of the way
  let back = 0.04 * s;
  for (let i = 0; i < cells.length; i++) {
    const side = i % 2 ? -1 : 1, off = roadHalf + 0.035 * s;
    let spot = null;
    for (let k = 0; k < 14 && !spot; k++) {
      const b = back + k * 0.03 * s, x = g.x - g.dx * b + px * side * off, z = g.z - g.dz * b + pz * side * off;
      if (ok(x, z, 0.02 * s) && out.every((o) => Math.hypot(o.x - x, o.z - z) > 0.05 * s)) spot = { x, z, s, cell: cells[i] };
    }
    if (!spot) { const b = back, x = g.x - g.dx * b + px * side * off, z = g.z - g.dz * b + pz * side * off; spot = { x, z, s, cell: cells[i] }; }
    out.push(spot);
    if (side < 0) back += 0.26 * s;
  }
  return out;
}

const POLE = 0.40, CLOTH_W = 0.21, CLOTH_H = 0.126;     // an ordinary city's flag: taller than the houses, as a gate flag stands
// where a pole and its flag stand: an ordinary settlement spreads out and grows as the view pulls back, as its houses do
const WHERE = /* glsl */`
in vec4 aA; in vec4 aO; in float aSeed;
uniform highp sampler2D uH; uniform vec2 uWorld; uniform float uZ, uMinPx;
float S, grow, show; vec3 root;
void place(){
  S = max(1.0, uMinPx * uZ / 0.12);
  vec2 base = aA.xy + aO.xy;
  if (aA.z < 0.5) { base = aA.xy + aO.xy * pow(S, 0.78); grow = S; show = 1.0 - smoothstep(2.2, 3.0, S); }
  else { grow = 1.0; show = 1.0 - smoothstep(aA.w * 0.8, aA.w, S); }
  float h = max(textureLod(uH, clamp(base / uWorld, 0.0, 1.0), 0.0).r, 0.0);
  root = vec3(base.x, h - 0.004 * aO.z * grow, base.y);
}`;

const PVS = /* glsl */`
in float aPart; uniform sampler2D uLight;
out vec3 vW, vN, vCol; out vec2 vLm;
${WHERE}
void main(){
  place();
  float k = aO.z * grow * show, lean = (fract(aSeed * 7.13) - 0.5) * 0.05, c = cos(aSeed * 40.0), s = sin(aSeed * 40.0);
  vec3 p = position; p.xz = mat2(c, -s, s, c) * p.xz;
  if (aPart < 1.5) p.x += lean * p.y;                                    // a pole set by hand is never quite straight
  vec3 n = normal; n.xz = mat2(c, -s, s, c) * n.xz;
  vW = root + p * k; vN = n;
  float g = fract(aSeed * 91.7);
  vCol = aPart < 0.5 ? vec3(0.27, 0.20, 0.14) * (0.85 + 0.3 * g) : aPart < 1.5 ? vec3(0.20, 0.19, 0.18) : vec3(0.50, 0.48, 0.44) * (0.9 + 0.2 * g);
  vLm = texture(uLight, clamp(root.xz / uWorld, 0.0, 1.0)).rg;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const PFS = /* glsl */`
precision highp float;
in vec3 vW, vN, vCol; in vec2 vLm;
${NOISE}${LIGHT}
void main(){
  vec3 col = vCol * (0.85 + 0.3 * vnoise(vW.xz * 900.0 + vW.y * 1400.0));
  col = lit(col, normalize(vN), mix(1.0, vLm.r, 0.85), 1.0, vW.xz);
  gl_FragColor = vec4(haze(col, vW), 1.0);
}`;

// The cloth: a grid, u along the fly from the pole, v down from the top. The wind blows the same way everywhere, turning slowly
const CVS = /* glsl */`
uniform float uWave, uTime; uniform sampler2D uLight;
out vec3 vW, vN; out vec2 vUv, vLm; out float vSeed;
${WHERE}
vec3 cloth(float u, float v, vec2 wd, float t){
  float gust = 0.75 + 0.25 * sin(t * 0.7 + aSeed * 11.0) * sin(t * 0.31 + aSeed * 5.0);
  float ph = u * 7.0 - t * 4.6 * gust + aSeed * 30.0 + v * 0.9;
  float flap = (0.10 * sin(ph) + 0.035 * sin(ph * 2.3 + 1.7)) * u * (0.4 + 0.6 * gust);
  float sag = (1.0 - gust) * 0.35 * u * u + 0.05 * u;                 // a heavy old cloth droops at the end
  vec2 perp = vec2(-wd.y, wd.x);
  vec2 xz = wd * u * ${CLOTH_W.toFixed(3)} * (1.0 - 0.06 * u) + perp * flap * ${CLOTH_W.toFixed(3)};
  return vec3(xz.x, ${(POLE - 0.012).toFixed(3)} - v * ${CLOTH_H.toFixed(3)} - sag * ${CLOTH_H.toFixed(3)}, xz.y);
}
void main(){
  place();
  float t = uTime * uWave, wa = 0.25 + 0.35 * sin(uTime * 0.02 * uWave + 1.0) + (fract(aSeed * 3.7) - 0.5) * 0.3;
  vec2 wd = vec2(cos(wa), sin(wa));
  float u = position.x, v = position.y, e = 0.02;
  vec3 p = cloth(u, v, wd, t), pu = cloth(u + e, v, wd, t) - p, pv = cloth(u, v + e, wd, t) - p;
  float k = aO.z * grow * show;
  vW = root + p * k; vN = normalize(cross(pv, pu)); vUv = position.xy; vSeed = aSeed;
  vLm = texture(uLight, clamp(root.xz / uWorld, 0.0, 1.0)).rg;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
// faded by sun and rain toward the colour of old linen, stained, grimy at the hem, worn ragged at the fly; up close a weave
const CFS = /* glsl */`
precision highp float;
uniform sampler2D uSheet; uniform vec3 uGrid; uniform float uWear;
in vec3 vW, vN; in vec2 vUv, vLm; in float vSeed; flat in float vCell;
${NOISE}${LIGHT}
void main(){
  float u = vUv.x, v = vUv.y;
  if (uWear > 0.5) {
    float rag = 0.05 + 0.09 * fbm(vec2(v * 7.0, vSeed * 50.0)) + 0.05 * step(0.8, hash(vec2(floor(v * 11.0), vSeed * 9.0)));
    if (u > 1.0 - rag) discard;
    if (v > 1.0 - 0.035 * fbm(vec2(u * 9.0, vSeed * 31.0)) * smoothstep(0.2, 1.0, u)) discard;
    if (uWear > 1.5 && fbm(vUv * vec2(9.0, 6.0) + vSeed * 17.0) > 0.80 && u > 0.35) discard;   // a moth hole or a tear
  }
  vec2 cell = vec2(mod(vCell, uGrid.x), floor(vCell / uGrid.x));
  vec3 c = texture(uSheet, (cell + vec2(0.015 + 0.97 * u, 0.02 + 0.96 * v)) / uGrid.xy).rgb;
  float l = dot(c, vec3(0.30, 0.59, 0.11));
  c = mix(c, vec3(l), 0.38);                                           // the dyes gone dull
  c = mix(c, vec3(0.78, 0.72, 0.60), 0.20 + 0.16 * u + 0.08 * (1.0 - v));    // bleached by the sun, most where it flies free
  c *= 0.80 + 0.24 * fbm(vUv * vec2(4.0, 3.0) + vSeed * 13.0);         // water stains
  c *= 1.0 - 0.22 * smoothstep(0.55, 1.0, v) * (0.6 + 0.4 * vnoise(vec2(u * 12.0, vSeed)));   // road dirt at the hem
  if (uWear > 1.5) {
    vec2 q = vUv * vec2(160.0, 96.0); float fw = max(fwidth(q.x), fwidth(q.y));
    float weave = 0.5 + 0.5 * sin(q.x * 6.283) * sin(q.y * 6.283 + (sin(q.x * 3.1416) > 0.0 ? 1.57 : 0.0));
    c *= mix(1.0, 0.92 + 0.10 * weave, 1.0 - smoothstep(0.25, 0.6, fw));
  }
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 col = lit(c, n, mix(1.0, vLm.r, 0.85), 1.0, vW.xz);
  col += c * 0.10 * max(dot(-n, uSun), 0.0);                            // sun through the cloth
  gl_FragColor = vec4(haze(col, vW), 1.0);
}`;

/* spots: { x, z (the settlement's anchor), lx, lz (the pole from it), s (size), cell, fixed (true: a city that stays put; far = the
   step back it shows to) }. sheet: the flags texture; grid: [cols, rows]. opts: minPx (as the buildings), wave (cloth moves),
   wear: 0 a clean edge, 1 ragged, 2 ragged with holes and a weave up close */
export function makeFlags(W, spots, sheet, grid, opts = {}) {
  const group = new THREE.Group();
  if (!spots.length || !sheet) return { group, update() {}, setMinPx() {}, count: 0, tris: 0 };
  const n = spots.length, aA = new Float32Array(n * 4), aO = new Float32Array(n * 4), aSeed = new Float32Array(n), aCell = new Float32Array(n);
  spots.forEach((p, i) => {
    aA.set([p.x, p.z, p.fixed ? 1 : 0, p.far || 2.4], i * 4); aO.set([p.lx, p.lz, p.s, p.cell], i * 4);
    aSeed[i] = (Math.sin((p.x + p.lx) * 12.9898 + (p.z + p.lz) * 78.233) * 43758.5453) % 1; aCell[i] = p.cell;
  });
  const inst = (g) => {
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(aA, 4)); g.setAttribute('aO', new THREE.InstancedBufferAttribute(aO, 4));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1)); g.setAttribute('aCell', new THREE.InstancedBufferAttribute(aCell, 1));
    g.instanceCount = n; return g;
  };
  const uniforms = { ...W.u, uMinPx: { value: opts.minPx || 7 }, uSheet: { value: sheet }, uGrid: { value: new THREE.Vector3(grid[0], grid[1], 0) },
    uWave: { value: opts.wave === false ? 0 : 1 }, uWear: { value: opts.wear ?? 2 } };
  // the pole: a stone footing, a rough timber pole, an iron cap
  const b = new Build();
  b.tube(0.026, 0, 0.019, 0.022, 5, 2); b.disc(0.019, 0.022, 5, 2);
  b.tube(0.0085, 0.016, 0.0064, POLE, 6, 0); b.tube(0.0072, POLE - 0.003, 0.0, POLE + 0.024, 5, 1);
  b.tube(0.0088, POLE - 0.018, 0.0088, POLE - 0.009, 6, 1);                       // the iron ring the cloth hangs from
  const pg = inst(b.geo());
  const pole = new THREE.Mesh(pg, new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms }));
  // the cloth
  const NU = 12, NV = 6, pos = [], idx = [];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) pos.push(i / NU, j / NV, 0);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i; idx.push(a, a + NU + 1, a + 1, a + 1, a + NU + 1, a + NU + 2); }
  const cg = new THREE.InstancedBufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); inst(cg);
  const clothMat = new THREE.ShaderMaterial({
    vertexShader: CVS.replace('out float vSeed;', 'out float vSeed; in float aCell; flat out float vCell;').replace('vSeed = aSeed;', 'vSeed = aSeed; vCell = aCell;'),
    fragmentShader: CFS, uniforms, side: THREE.DoubleSide,
  });
  const cloth = new THREE.Mesh(cg, clothMat);
  for (const m of [pole, cloth]) { m.frustumCulled = false; group.add(m); }
  const tris = n * (b.p.length / 9 + NU * NV * 2);
  // seen only close in: past the farthest step back a flag is shown at, nothing is drawn
  const far = Math.max(...spots.map((p) => (p.fixed ? p.far || 2.4 : 3.0)));
  function update(z) { const on = z < far * 0.12 / uniforms.uMinPx.value; group.visible = on; }
  return { group, update, setMinPx(v) { uniforms.uMinPx.value = v; }, count: n, tris };
}
