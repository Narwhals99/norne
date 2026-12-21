// Settlements: every city, town and village is a small cluster of buildings. Far away a few big buildings stand for the place.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, LIGHT, rng, strSeed } from './util.js';
import { Build } from './trees.js';
import { layoutKit, kitModels, hull, inHull, LOOKS } from './kit.js';
import { layoutCity, outline } from './cities.js';
import { gateOf, polesAt } from './flags.js';
import { layoutStone, stoneModels, STONE_FS, PAVE_VS, PAVE_FS } from './kitstone.js';
import { WINDMILL_HUB } from './kitfort.js';
import { dress, LEAF_Z } from './style.js';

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
  return Object.assign(M, kitModels(), stoneModels());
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
in vec3 aC; in vec4 aL; in vec3 aS; in vec4 aK; in vec3 aR; in vec4 aX; in float aPart;
uniform highp sampler2D uH; uniform sampler2D uLight; uniform vec2 uWorld; uniform float uZ, uMinPx, uSway, uTime; uniform vec4 uSty;
out vec3 vW, vN, vCol, vLoc, vMN; flat out vec3 vS, vR; out vec2 vLm; out float vY, vPart; flat out vec4 vX; out vec4 vP;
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
  float sty = floor(aX.x + 0.01); vec3 pos = position;
  if (uSty.y > 0.5 && sty > 0.5 && sty < 2.5 && aX.w > 0.0) {        // no two houses stand quite straight
    vec2 lean = vec2(fract(aX.y * 17.3), fract(aX.y * 29.7)) - 0.5; float up = pos.y * pos.y;
    pos.xz += lean * 0.16 * up; pos.xz *= 1.0 + 0.05 * up; pos.y *= 1.0 + 0.05 * (fract(aX.y * 41.0) - 0.5) * pos.x;
  }
  if (uSway > 0.5 && sty == 6.0 && aPart < 0.5) {                    // a banner stirs in the wind, most at its foot
    float k = 1.0 - position.y, ph = uTime * 1.7 + aX.y * 40.0 + position.x * 2.5;
    pos.z += sin(ph) * 0.10 * k * aS.y / max(aS.z, 1e-4); pos.x += sin(ph * 0.7 + 1.3) * 0.03 * k;
  }
  if (uSway > 0.5 && (sty == 13.0 || sty == 23.0) && aPart > 2.5) {  // a windmill's sails turn (in true proportions: the model is scaled); a turbine's blades and a water wheel too, at their own speed (aX.z)
    float a = uTime * (sty == 23.0 ? aX.z : 0.9) + aX.y * 6.2832, ca = cos(a), sa = sin(a);
    vec2 t = vec2(pos.x * aS.x, (pos.y - ${WINDMILL_HUB.toFixed(3)}) * aS.y);
    t = vec2(ca * t.x - sa * t.y, sa * t.x + ca * t.y);
    pos.x = t.x / max(aS.x, 1e-6); pos.y = ${WINDMILL_HUB.toFixed(3)} + t.y / max(aS.y, 1e-6);
  }
  vec3 p = pos * aS * grow * show; p.xz = r * p.xz;
  vec3 n = normal / max(aS, vec3(1e-4)); n.xz = r * n.xz;
  vW = vec3(base.x, h + aK.w * grow, base.y) + p; vN = normalize(n); vY = position.y;
  vLm = texture(uLight, clamp(base / uWorld, 0.0, 1.0)).rg;
  vLoc = position * aS * grow; vMN = normal; vX = aX; vPart = aPart;            // for the look of a city that has one (aX.x > 0)
  vP = vec4(position, grow); vS = aS; vR = aR;
  bool own = aX.x > 0.5, stn = sty > 2.5;
  // the stone look (styles 3 and up): dark parts are the wall's own colour in shadow (a banner's rod is gilt), trim is a paler
  // stone (cream on brick; the wall's own on bridges, quays and the stadium)
  vec3 dark = stn ? (sty == 6.0 ? aR * 0.7 : sty == 14.0 ? aK.rgb * 0.82 : aK.rgb * 0.3 + vec3(0.03, 0.025, 0.02)) : own ? vec3(0.16, 0.115, 0.085) : aK.rgb * 0.32;
  vec3 trim = sty == 5.0 ? vec3(0.80, 0.74, 0.62) : sty > 7.5 ? aK.rgb : sty == 7.0 ? aK.rgb * 0.95 : mix(aK.rgb, vec3(0.96, 0.93, 0.85), 0.45);
  vCol = aPart < 0.5 ? aK.rgb : aPart < 1.5 ? aR : aPart < 2.5 ? dark
       : stn ? trim : (own ? vec3(0.47, 0.45, 0.42) : vec3(${STONE.join(',')})) * (0.9 + 0.2 * aK.g);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
// A city with a look of its own (aX.x: 1 timber framing, 2 stone walls; aX.y a seed, aX.z the share of windows lit, aX.w how high
// the stone footing runs) gets its detail painted on, not modelled: timbers, windows and footings on the walls, coursed stone,
// rows of thatch or slate. All of it fades to its average colour once it is too small to see, so nothing flickers.
const FS = /* glsl */`
precision highp float;
uniform float uDetail;
in vec3 vW, vN, vCol, vLoc, vMN; flat in vec3 vS, vR; in vec2 vLm; in float vY, vPart; flat in vec4 vX; in vec4 vP;
${NOISE}${LIGHT}
float band(float d, float hw, float aa){ return 1.0 - smoothstep(hw - aa, hw + aa, d); }
vec3 ashlar(vec3 c, vec2 q, float fw){
  float row = q.y / 0.012, ri = floor(row), rf = fract(row);
  float bx = q.x / 0.024 + mod(ri, 2.0) * 0.5, bi = floor(bx), bf = fract(bx);
  float mortar = max(band(min(rf, 1.0 - rf) * 0.012, 0.0006, fw), band(min(bf, 1.0 - bf) * 0.024, 0.0006, fw));
  return c * (0.86 + 0.24 * hash(vec2(bi, ri))) * (1.0 - 0.35 * mortar);
}
${STONE_FS}
// a tiled or slated roof: q along the ridge and up the slope; rows laid half a tile over, each tile its own shade with a shaded
// lower lip, the odd slipped or new one, moss creeping up from the eaves
vec3 tiled(vec3 c, vec2 q, float seed, float fw, float up){
  float rh = 0.0088, tw = 0.0082, row = q.y / rh, ri = floor(row), rf = fract(row), x = q.x / tw + mod(ri, 2.0) * 0.5 + seed, xi = floor(x), xf = fract(x);
  float k = 1.0 - smoothstep(0.0022, 0.0048, fw), h = hash(vec2(xi, ri + seed)), h2 = hash(vec2(ri * 1.7 + seed, xi + 3.0));
  float lip = 1.0 - smoothstep(0.06, 0.34, rf - 0.16 * (1.0 - 4.0 * (xf - 0.5) * (xf - 0.5))), gap = 1.0 - smoothstep(0.03, 0.12, min(xf, 1.0 - xf));
  vec3 t = c * (0.80 + 0.40 * h) * mix(vec3(1.0), vec3(1.12, 0.98, 0.86), step(0.86, h2)) * (1.0 - 0.50 * lip) * (1.0 - 0.28 * gap) * (1.0 + 0.16 * smoothstep(0.55, 0.95, rf));
  float m = smoothstep(0.60, 0.76, vnoise(q * 34.0 + seed * 3.0) + 0.18 * (1.0 - up) + 0.10 * (h - 0.5)) * (1.0 - smoothstep(0.62, 0.78, min(c.r, min(c.g, c.b))));      // none on a roof under snow
  t = mix(t, vec3(0.33, 0.38, 0.17) * (0.75 + 0.5 * h), m * 0.55);
  vec3 f = c * (0.90 + 0.20 * vnoise(q * 20.0 + seed)); f = mix(f, vec3(0.33, 0.38, 0.17), m * 0.4);
  return mix(f * 0.90, t, k);
}
void main(){
  vec2 rq = vec2(abs(vMN.x) > abs(vMN.z) ? vLoc.z : vLoc.x, vLoc.y) / max(vP.w, 1.0); float rfw = max(fwidth(rq.x), fwidth(rq.y)) + 1e-6;
  vec3 col = vCol * (0.80 + 0.20 * smoothstep(0.0, 0.5, vY)), glow = vec3(0.0);
  if (vX.x > 2.5) {                                                  // the stone look
    col = stoneLook(col); glow = sGlow;
    if (uSty.y > 0.5 && vPart > 0.5 && vPart < 1.5 && vX.x < 6.0 && fract(vX.x + 0.01) < 0.26 && abs(vMN.y) < 0.97 && uDetail > 0.5) col = tiled(vCol, rq, vX.y * 53.0, rfw, vP.y);
    if (vX.x > 5.5 && vX.x < 6.5 && vPart < 0.5 && vP.y < 0.14 * (1.0 - abs(vP.x) * 2.0)) discard;   // a banner's swallow tail
  } else if (vX.x > 0.5 && uDetail < 0.5) {                          // detail off (low): each wall in the colour its detail averages to
    if (abs(vMN.y) < 0.6 && vPart < 0.5) col = vX.x < 1.5 ? mix(col, vec3(0.16, 0.115, 0.085), 0.32) : col * 0.93;
  } else if (vX.x > 0.5) {
    bool wall = abs(vMN.y) < 0.6;
    vec2 q = vec2(abs(vMN.z) > abs(vMN.x) ? vLoc.x : vLoc.z, vLoc.y);
    float fw = max(fwidth(q.x), fwidth(q.y)) + 1e-6, near = 1.0 - smoothstep(0.0032, 0.0065, fw);
    if (wall && vPart < 0.5 && vX.x < 1.5) {
      float seed = vX.y * 53.0, bay = 0.021, st = 0.042;
      float fl = q.y / st, fi = floor(fl), ff = fract(fl), px = q.x / bay + seed, pi = floor(px), pf = fract(px);
      float beam = band(min(ff, 1.0 - ff) * st, 0.0022, fw), post = band(min(pf, 1.0 - pf) * bay, 0.0015, fw);
      float hb = hash(vec2(pi, fi + seed)), brace = 0.0, win = 0.0, lamp = 0.0;
      if (hb < 0.26) brace = band(abs(pf - (hb < 0.13 ? ff : 1.0 - ff)) * bay * 0.9, 0.0013, fw);
      else if (hash(vec2(pi * 1.7 + 3.1, fi * 2.3 + seed)) < (fi >= 1.0 ? 0.75 : 0.3)) {
        win = band(abs(pf - 0.5) * bay, 0.005, fw) * band(abs(ff - 0.55) * st, 0.008, fw);
        lamp = step(hash(vec2(pi + 9.0, fi * 1.31 + seed)), vX.z);
      }
      vec3 timber = vec3(0.16, 0.115, 0.085), det = mix(col, timber, max(max(beam, post), brace));
      det = mix(det, mix(vec3(0.08, 0.08, 0.09), vec3(0.95, 0.72, 0.42), lamp), win);
      glow = vec3(1.0, 0.64, 0.28) * 0.5 * win * lamp * near;
      col = mix(mix(col, timber, 0.32), det, near);
      float foot = 1.0 - smoothstep(vX.w - fw, vX.w + fw, q.y);
      col = mix(col, mix(vec3(0.43, 0.41, 0.38), ashlar(vec3(0.47, 0.45, 0.42), q, fw), near), foot);
      glow *= 1.0 - foot;
    } else if (wall && (vPart > 2.5 || vPart < 0.5)) col = mix(col * 0.93, ashlar(col, q, fw), near);
    if (!wall && vPart > 0.5 && vPart < 1.5) {
      col *= 1.0 - 0.14 * smoothstep(0.7, 1.0, fract(vLoc.y / 0.0085 + vX.y * 3.0)) * near;
      col *= 0.9 + 0.2 * vnoise(vW.xz * 70.0 + vX.y * 10.0);
      if (uSty.y > 0.5) col = tiled(vCol, rq, vX.y * 53.0, rfw, vP.y);
    }
  }
  col = lit(col, normalize(vN), mix(1.0, vLm.r, 0.85), 1.0, vW) * 1.04 + glow;
  gl_FragColor = vec4(haze(col, vW), 1.0);
}`;

/* opts.minPx: the smallest a building may be drawn (px), from the graphics level (levels.js); it also sets which buildings are
   close-up detail. opts.detail: 0 leaves the painted detail off the buildings of a city with a look. opts.G: the level's whole
   table (banners, avenue trees, skybridges, banners stirring in the wind) */
export function makeTowns(W, bridges, opts = {}) {
  const D = W.data, group = new THREE.Group();
  const inst = {}, townTrees = [];                                 // model name -> list of instances; the trees among them
  const put = (m, o) => {
    if (m === 'tree' || m === 'palm') townTrees.push({ C: o.C, o: o.o, palm: m === 'palm' });
    if (opts.dress && !o.own && o.o && !o.o.x4) { o.o = { ...o.o, wall: o.o.wall, roof: o.o.roof }; m = dress(m, o.o, o.C[0] + o.o.lx, o.C[1] + o.o.lz); }
    (inst[m] || (inst[m] = [])).push(o);
  };
  const yawTo = (dx, dz) => Math.atan2(-dz, dx);                  // turn a model's x axis to point along (dx, dz)
  const pickc = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];
  const towns = [], clear = [], streets = [], cobbles = [], smoke = [], cityBridges = [], flags = [], paves = [];
  const planned = new Map((D.cities || []).map((c) => [c.n, c]));
  // how far a spot is from the nearest river bank (below zero: in the water)
  const cell = 2, grid = new Map(), gk = (x, z) => Math.floor(x / cell) + ':' + Math.floor(z / cell);
  for (const rv of D.rivers) {
    if (rv.k === 'channel') continue;
    const p = rv.p, n = p.length / 3;
    for (let i = 0; i < n - 1; i++) {
      const s = [p[i * 3], p[i * 3 + 1], p[i * 3 + 3], p[i * 3 + 4], (rv.w0 + (rv.w1 - rv.w0) * (i / (n - 1))) / 2, p[i * 3 + 2], p[i * 3 + 5]];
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
  // the height of the water of the nearest river
  const waterY = (x, z) => {
    let best = 9, y = 0;
    for (const s of grid.get(gk(x, z)) || []) {
      const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
      const d = Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) - s[4]; if (d < best) { best = d; y = s[5] + (s[6] - s[5]) * t; }
    }
    return y;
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
    const kept = [];                                                   // ground kept for the main road in and its flag poles: [x0, z0, x1, z1, half width]
    const segD = (lx, lz, k) => { const dx = k[2] - k[0], dz = k[3] - k[1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((lx - k[0]) * dx + (lz - k[1]) * dz) / l2)); return Math.hypot(lx - k[0] - dx * t, lz - k[1] - dz * t) - k[4]; };
    const free = (lx, lz, rad) => out.every((o) => Math.hypot(o.lx - lx, o.lz - lz) > rad + o.rad) && kept.every((k) => segD(lx, lz, k) > rad);
    const add = (m, lx, lz, yaw, s, wall, roof, rad, extra = {}) => out.push({ m, lx, lz, yaw, s, wall, roof, rad, yoff: 0, ...extra });
    let wallR = 0, gateAt = null;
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
        let gate = Math.floor(r() * seg);
        // the gate the main road comes in by (the bake's `way`), with the flags of the place on poles either side of it
        const g0 = pl.way && (gateOf(pl.way, (x, z) => Math.hypot(x - cx, z - cz) < wallR) || { x: pl.way[0], z: pl.way[1] });   // no crossing: the side the road comes from
        if (g0) {
          const ga = Math.atan2(g0.z - cz, g0.x - cx); let bd = 9;
          for (let i = 0; i < seg; i++) { const a = ring[i], b2 = ring[(i + 1) % seg], d = Math.abs(Math.atan2(Math.sin(Math.atan2((a[1] + b2[1]) / 2, (a[0] + b2[0]) / 2) - ga), Math.cos(Math.atan2((a[1] + b2[1]) / 2, (a[0] + b2[0]) / 2) - ga))); if (d < bd) { bd = d; gate = i; } }
          const a = ring[gate], b2 = ring[(gate + 1) % seg], mx = (a[0] + b2[0]) / 2, mz = (a[1] + b2[1]) / 2, ml = Math.hypot(mx, mz) || 1;
          gateAt = { x: mx, z: mz, dx: -mx / ml, dz: -mz / ml };
        }
        const gate2 = (gate + Math.floor(seg / 2)) % seg;
        for (let i = 0; i < seg; i++) {
          const a = ring[i], b2 = ring[(i + 1) % seg], mx = (a[0] + b2[0]) / 2, mz = (a[1] + b2[1]) / 2, len = Math.hypot(b2[0] - a[0], b2[1] - a[1]);
          if (ok(a[0], a[1])) add('tower', a[0], a[1], 0, [0.07, 0.17, 0.07], STONE, pickc(st.roofs, r), 0.035, { t: 0.2 });
          if (i === gate || i === gate2 || !ok(mx, mz)) continue;
          add('wall', mx, mz, yawTo(b2[0] - a[0], b2[1] - a[1]), [len, 0.11, 0.036], STONE, STONE, 0.02, { t: 0.2, thin: true });
        }
      }
      // the flags: at the gate, or for a place without a wall where its main road reaches the houses
      if (pl.fl && pl.fl.length && kind !== 'estate' && kind !== 'oasis') {
        if (!gateAt && pl.way) {
          const g = gateOf(pl.way, (x, z) => Math.hypot(x - cx, z - cz) < R * 0.75);
          if (g) gateAt = { x: g.x - cx, z: g.z - cz, dx: g.dx, dz: g.dz };
          else { const a = Math.atan2(pl.way[1] - cz, pl.way[0] - cx); gateAt = { x: Math.cos(a) * R * 0.75, z: Math.sin(a) * R * 0.75, dx: -Math.cos(a), dz: -Math.sin(a) }; }
        }
        if (gateAt) {
          const g = gateAt, reach = R * 1.3;
          kept.push([g.x, g.z, g.x - g.dx * reach, g.z - g.dz * reach, 0.045]);          // the road in stays open
          const poles = polesAt(g, pl.fl, 1, (lx, lz, rr) => ok(lx, lz) && out.every((o) => Math.hypot(o.lx - lx, o.lz - lz) > rr + o.rad), 0.035);
          for (const p of poles) { flags.push({ x: cx, z: cz, lx: p.x, lz: p.z, s: 1, cell: p.cell }); kept.push([p.x, p.z, p.x, p.z, 0.03]); clear.push([cx + p.x, cz + p.z, 0.14]); }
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
    const lay = LOOKS[city.look]?.layout === 'stone' ? layoutStone(city, !!pl.cap, { W, bankDist, waterY, rivers: D.rivers, G: opts.G || {} })
      : city.look ? layoutKit(city, !!pl.cap, { W, bankDist, waterY })
      : layoutCity(city, !!pl.cap, { W, style: (n) => STYLE[n] || STYLE[8], stone: STONE, bankDist, roads: D.roads.concat(D.iroads) });
    const rank = pl.cap ? 0 : 1, C = [pl.x, pl.z, rank], CW = [pl.x, pl.z, rank + 0.5];
    const at = (o, t) => ({ lx: o.x - pl.x, lz: o.z - pl.z, yaw: o.yaw, s: o.s, wall: o.wall, roof: o.roof, yoff: o.yoff, t, x4: o.x4 });
    const own = city.look ? pl.n : undefined;                         // a city with a look draws each model in one mesh of its own
    for (const o of lay.objs) put(o.m, { C, o: at(o, -o.far), own });
    for (const o of lay.fixed) put(o.m, { C: o.wet ? CW : C, o: at(o, -(500 + o.far)), own });
    if (lay.keep.at) {
      lay.keep.parts.forEach((o, i) => put(o.m, { C: [lay.keep.at[0], lay.keep.at[1], rank], o: { ...o, yoff: o.yoff || 0, t: i < 3 ? 0 : 0.05 }, own }));
      clear.push([lay.keep.at[0], lay.keep.at[1], lay.keep.rad * 1.6]);
    }
    for (const c of lay.clear) clear.push(c);
    for (const s of lay.streets) streets.push(s);
    if (lay.cobbles) cobbles.push(...lay.cobbles);
    if (lay.smoke) smoke.push(...lay.smoke);
    if (lay.pave) paves.push(lay.pave);
    if (!lay.planBridges) for (const b of city.bridges) if (!bridges.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < 0.6)) cityBridges.push(b);
    towns.push({ x: pl.x, z: pl.z, rank, kind: pl.cap ? 'capital' : 'city', n: pl.n, R: Math.max(city.box[2] - city.box[0], city.box[3] - city.box[1]) / 2, planned: true });
    // the flags where the main road reaches the city's edge (or, with no road, on the side it faces)
    if (pl.fl && pl.fl.length && pl.way) {
      // a city with a look stops the world's roads at the hull round its boroughs; the others at the first borough reached
      const h = hull(city.zones.flatMap((zn) => outline(zn, -0.12, 3))), rims = city.zones.map((zn) => outline(zn, 0, 3));
      const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
      const inside = city.look ? (x, z) => inHull(h, x, z) : (x, z) => rims.some((P) => inPoly(P, x, z));
      let g = gateOf(pl.way, inside);
      if (!g) {                                                          // the road stops short: carry it on in a straight line
        const w = pl.way, n = w.length, dx = w[n - 2] - w[0], dz = w[n - 1] - w[1], l = Math.hypot(dx, dz) || 1;
        g = gateOf([w[0] - dx / l * 9, w[1] - dz / l * 9, w[n - 2], w[n - 1]], inside);
      }
      if (g && city.look) { g.x -= g.dx * 0.07; g.z -= g.dz * 0.07; }          // out on the road, clear of the first houses
      if (g) {
        const s = city.look ? 0.75 : 0.85, dry = (x, z) => W.heightAt(x, z) > 0.03 && bankDist(x, z) > 0.03 && !inside(x, z);
        for (const p of polesAt(g, pl.fl, s, dry, city.look ? 0.012 : 0.03)) flags.push({ x: p.x, z: p.z, lx: 0, lz: 0, s, cell: p.cell, fixed: true, far: city.look ? 2.4 : 3.5 }), clear.push([p.x, p.z, 0.16 * s]);
      }
    }
  }
  /* opts.dress: ordinary towns in the redesigned cities' dress (style.js) */
  /* opts.hide(x, z): true where the fog of war lies (fow.js). Nothing is built there: no houses, walls, bridges or ships to
     draw. What was left out is kept in `skipped`, so the map knows when a reveal needs it built */
  const hide = opts.hide, skipped = [], gone = (x, z) => { if (!hide || !hide(x, z)) return false; skipped.push([x, z]); return true; };
  for (const p of D.places) {
    if ((p.k === 'city' || p.k === 'town' || p.k === 'landmark') && gone(p.x, p.z)) continue;
    if (p.k === 'city' && planned.has(p.n)) planCity(p, planned.get(p.n));
    else if (p.k === 'city') settle(p, p.cap ? 0 : 1, p.cap ? 'capital' : 'city');
    else if (p.k === 'town') settle(p, 2, 'town');
    else if (p.k === 'landmark') {
      if (/Estate/.test(p.n)) settle(p, 3, 'estate'); else if (/ruins/i.test(p.n)) settle(p, 3, 'ruin'); else if (/Oasis|Isle/.test(p.n)) settle(p, 3, 'oasis');
    }
  }
  for (const [x, z] of D.dots) if (!gone(x, z)) settle({ x, z }, 3, 'village');
  for (const [x, z] of D.camps) if (!gone(x, z)) settle({ x, z }, 3, 'camp');
  // bridges
  for (const b of bridges.concat(cityBridges)) {
    if (gone(b.x, b.z)) continue;
    const C = [b.x, b.z, 4], yaw = yawTo(b.dx, b.dz), len = b.span + 0.14, base = W.heightAt(b.x, b.z), yoff = Math.max(0.02, b.y - base + 0.035);
    put('block', { C, o: { lx: 0, lz: 0, yaw, s: [len, 0.03, 0.085], wall: [0.62, 0.59, 0.54], roof: STONE, t: 0, yoff } });
    for (const s of [-1, 1]) put('block', { C, o: { lx: -b.dz * 0.04 * s, lz: b.dx * 0.04 * s, yaw, s: [len, 0.05, 0.012], wall: [0.54, 0.52, 0.48], roof: STONE, t: 0, yoff } });
  }
  // ferries out on the routes between the islands
  const rr = rng(77);
  for (const line of D.routes) {
    const n = line.length / 2; if (n < 4) continue;
    const i = 1 + Math.floor(rr() * (n - 2)), x = line[i * 2], z = line[i * 2 + 1], dx = line[i * 2 + 2] - line[i * 2 - 2], dz = line[i * 2 + 3] - line[i * 2 - 1];
    if (W.heightAt(x, z) > -0.2 || gone(x, z)) continue;
    put('ship', { C: [x, z, 1.5], o: { lx: 0, lz: 0, yaw: yawTo(dx, dz) + (rr() < 0.5 ? Math.PI : 0), s: [0.24, 0.24, 0.24], wall: [0.40, 0.28, 0.18], roof: [0.94, 0.91, 0.82], t: 0, yoff: -0.004 } });
  }

  const M = models(), minPx = opts.minPx || 7;
  const uniforms = { ...W.u, uMinPx: { value: minPx }, uDetail: { value: opts.detail ?? 1 }, uSway: { value: opts.G?.sway ? 1 : 0 }, uOrn: { value: opts.G?.ornaments ? 1 : 0 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms });
  /* Drawing in three tiers, so a building costs nothing where it cannot be seen. Every building has a zoom past which it is gone
     (zmax: the vertex shader's rules, worked out here once). Those seen from across the world (zmax >= ZA: capitals, cities, the
     landmarks of a city) share one mesh per model. The rest live in tiles of the world: big tiles for what is seen from a region
     away (towns, villages), small ones for close-up detail (a city's houses, quays, gravestones). A tier is drawn only once the view is
     closer than it needs, a tile only if it is on screen, and in every mesh the buildings are sorted so that only the ones the
     zoom still shows are sent at all. */
  const ZA = 0.09, ZT = 0.035, TB = 64, TS = 32, FEW = 12, NONE = [0, 0, 0, 0];
  const thrOf = (rank) => rank < 0.5 ? 1e3 : rank < 1.5 ? 0.31 : rank < 2.5 ? 0.09 : rank < 3.5 ? 0.05 : 0.035;
  function zmaxOf(C, o) {
    const t = o.t, smax = t > -0.5 ? (t <= 0 ? 1e9 : Math.pow(1.5 / t, 1 / 1.7)) : t > -450 ? -t : -t - 500;
    return Math.min(thrOf(Math.floor(C[2] + 0.01)), smax * 0.12 / minPx);
  }
  const countAbove = (zs, z) => { let lo = 0, hi = zs.length; while (lo < hi) { const m = (lo + hi) >> 1; if (zs[m] > z) lo = m + 1; else hi = m; } return lo; };
  function meshOf(name, list, sphere) {
    list.sort((a, b) => b.zm - a.zm);
    const n = list.length, g = M[name].geo(), zs = new Float32Array(n);
    const aC = new Float32Array(n * 3), aL = new Float32Array(n * 4), aS = new Float32Array(n * 3), aK = new Float32Array(n * 4), aR = new Float32Array(n * 3), aX = new Float32Array(n * 4);
    list.forEach(({ C, o, zm }, i) => {
      aC.set(C, i * 3); aL.set([o.lx, o.lz, o.yaw, o.t], i * 4); aS.set([o.s[0], o.s[1], o.s[2]], i * 3); aK.set([o.wall[0], o.wall[1], o.wall[2], o.yoff || 0], i * 4); aR.set(o.roof, i * 3);
      aX.set(o.x4 || NONE, i * 4); zs[i] = zm;
    });
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 3)); g.setAttribute('aL', new THREE.InstancedBufferAttribute(aL, 4));
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 3)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(aK, 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(aR, 3));
    g.setAttribute('aX', new THREE.InstancedBufferAttribute(aX, 4));
    g.instanceCount = n;
    const mesh = new THREE.Mesh(g, mat); mesh.name = name; mesh.userData.zs = zs; mesh.userData.tris = g.attributes.position.count / 3;
    if (sphere) g.boundingSphere = sphere; else mesh.frustumCulled = false;
    return mesh;
  }
  // a tile's bounds: settlements spread out and their buildings grow as the view pulls back, most by the farthest zoom they are seen at
  function sphereOf(list) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, big = 0;
    for (const { C, o, zm } of list) {
      const S = Math.max(1, Math.min(zm, ZA) * minPx / 0.12), k = o.t > -0.5 ? Math.pow(S, 0.78) : 1, x = C[0] + o.lx * k, z = C[1] + o.lz * k;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); big = Math.max(big, Math.max(o.s[0], o.s[1], o.s[2]) * (o.t < -450 ? 1 : S));
    }
    let y0 = 1e9, y1 = -1e9;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const h = W.heightAt(x0 + (x1 - x0) * i / 4, z0 + (z1 - z0) * j / 4); y0 = Math.min(y0, h); y1 = Math.max(y1, h); }
    y0 = Math.min(y0, 0) - 0.3; y1 += 0.5 + big;
    return new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + big + 0.3);
  }
  /* A mesh seen from across the world may still sit in one corner of it (a capital's landmarks): its bounds follow the zoom, since
     what it holds grows (and a settlement spreads) as the view pulls back, so it is skipped whenever it is off screen. */
  function globSphere(mesh, list) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, spread = 0, fixedBig = 0, grow = 0, zm = 0;
    for (const { C, o, zm: q } of list) {
      const x = C[0] + o.lx, z = C[1] + o.lz, b = Math.max(o.s[0], o.s[1], o.s[2]);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); zm = Math.max(zm, q);
      if (o.t > -0.5) spread = Math.max(spread, Math.hypot(o.lx, o.lz));
      if (o.t < -450) fixedBig = Math.max(fixedBig, b); else grow = Math.max(grow, b);
    }
    let y0 = 1e9, y1 = -1e9;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const h = W.heightAt(x0 + (x1 - x0) * i / 4, z0 + (z1 - z0) * j / 4); y0 = Math.min(y0, h); y1 = Math.max(y1, h); }
    y0 = Math.min(y0, 0) - 0.3; y1 += 0.5;
    const r0 = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 0.3;
    mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r0 + Math.max(fixedBig, grow));
    mesh.frustumCulled = true;
    mesh.userData.fit = (z) => { const S = Math.max(1, Math.min(z, zm) * minPx / 0.12); mesh.geometry.boundingSphere.radius = r0 + spread * (Math.pow(S, 0.78) - 1) + Math.max(fixedBig, grow * S); };
  }
  /* From a region away (z >= ZA), draw each look city's far buildings as one merged mesh (same shader, vertices sorted by zoom
     and trimmed with drawRange) so a city costs 1 draw call from afar whatever its models (docs/graphics-levels.md). */
  function mergedMeshOf(list) {
    list.sort((a, b) => b.zm - a.zm);
    let totalV = 0;
    for (const it of list) totalV += M[it.name].p.length / 3;
    const pos = new Float32Array(totalV * 3), nrm = new Float32Array(totalV * 3), part = new Float32Array(totalV);
    const aC = new Float32Array(totalV * 3), aL = new Float32Array(totalV * 4), aS = new Float32Array(totalV * 3);
    const aK = new Float32Array(totalV * 4), aR = new Float32Array(totalV * 3), aX = new Float32Array(totalV * 4);
    const zs = new Float32Array(list.length), vEnds = new Uint32Array(list.length);
    let vo = 0;
    for (let idx = 0; idx < list.length; idx++) {
      const { name, C, o, zm } = list[idx], b = M[name], nv = b.p.length / 3, x4 = o.x4 || NONE, yo = o.yoff || 0;
      pos.set(b.p, vo * 3); nrm.set(b.n, vo * 3); part.set(b.k, vo);
      for (let v = 0; v < nv; v++) {
        const i = vo + v, i3 = i * 3, i4 = i * 4;
        aC[i3] = C[0]; aC[i3 + 1] = C[1]; aC[i3 + 2] = C[2];
        aL[i4] = o.lx; aL[i4 + 1] = o.lz; aL[i4 + 2] = o.yaw; aL[i4 + 3] = o.t;
        aS[i3] = o.s[0]; aS[i3 + 1] = o.s[1]; aS[i3 + 2] = o.s[2];
        aK[i4] = o.wall[0]; aK[i4 + 1] = o.wall[1]; aK[i4 + 2] = o.wall[2]; aK[i4 + 3] = yo;
        aR[i3] = o.roof[0]; aR[i3 + 1] = o.roof[1]; aR[i3 + 2] = o.roof[2];
        aX[i4] = x4[0]; aX[i4 + 1] = x4[1]; aX[i4 + 2] = x4[2]; aX[i4 + 3] = x4[3];
      }
      vo += nv; zs[idx] = zm; vEnds[idx] = vo;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('aPart', new THREE.BufferAttribute(part, 1)); g.setAttribute('aC', new THREE.BufferAttribute(aC, 3));
    g.setAttribute('aL', new THREE.BufferAttribute(aL, 4)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 3));
    g.setAttribute('aK', new THREE.BufferAttribute(aK, 4)); g.setAttribute('aR', new THREE.BufferAttribute(aR, 3));
    g.setAttribute('aX', new THREE.BufferAttribute(aX, 4));
    const mesh = new THREE.Mesh(g, mat); mesh.name = 'city-far'; mesh.userData.zs = zs; mesh.userData.vEnds = vEnds; mesh.userData.merged = true;
    globSphere(mesh, list);
    return mesh;
  }
  // (a tier is a plain Object3D, not a Group: a Group would set its own draw order and the borough ground would then paint over it)
  const globals = [], cityOwn = [], cityFars = [], tiers = [{ z: ZA, size: TB, group: new THREE.Object3D(), meshes: [], by: new Map() }, { z: ZT, size: TS, group: new THREE.Object3D(), meshes: [], by: new Map() }];
  let count = 0;
  const far = {}, cityM = {}, cityFarBy = {}, bucket = (T, it, name) => { const k = Math.floor(it.C[0] / T.size) + ':' + Math.floor(it.C[1] / T.size), t = T.by.get(k) || T.by.set(k, {}).get(k); (t[name] || (t[name] = [])).push(it); };
  for (const name of Object.keys(inst)) for (const it of inst[name]) {
    it.zm = zmaxOf(it.C, it.o); count++;
    // tiles go by where a settlement or city is anchored, so a city is never cut in two. A city with a look keeps each of its models
    // in one mesh close up, and merges its far buildings into one mesh per city from afar (z >= ZA)
    if (it.own) {
      const k = it.own + '|' + name; (cityM[k] || (cityM[k] = [])).push(it);
      if (it.zm >= ZA) (cityFarBy[it.own] || (cityFarBy[it.own] = [])).push({ name, C: it.C, o: it.o, zm: it.zm });
    }
    else if (it.zm >= ZA) (far[name] || (far[name] = [])).push(it); else bucket(it.zm >= ZT ? tiers[0] : tiers[1], it, name);
  }
  // a handful of one model in a tile is not worth a draw of its own: they go up a tier, where they are sorted in by zoom like the rest
  for (const [T, up] of [[tiers[1], (it, name) => bucket(tiers[0], it, name)], [tiers[0], (it, name) => (far[name] || (far[name] = [])).push(it)]])
    for (const t of T.by.values()) for (const name of Object.keys(t)) if (t[name].length < FEW) { for (const it of t[name]) up(it, name); delete t[name]; }
  for (const name of Object.keys(far)) { const m = meshOf(name, far[name], null); globSphere(m, far[name]); globals.push(m); group.add(m); }
  const mergedCities = new Set();
  for (const own of Object.keys(cityFarBy)) {
    const list = cityFarBy[own], kinds = new Set(list.map((it) => it.name));
    if (kinds.size > 1) { const m = mergedMeshOf(list); m.name = own + ':far'; cityFars.push(m); group.add(m); mergedCities.add(own); }
  }
  for (const k of Object.keys(cityM)) {
    const sep = k.indexOf('|'), own = k.slice(0, sep), name = k.slice(sep + 1), m = meshOf(name, cityM[k], null);
    globSphere(m, cityM[k]);
    if (mergedCities.has(own)) cityOwn.push(m); else globals.push(m);
    group.add(m);
  }
  for (const T of tiers) { for (const t of T.by.values()) for (const name of Object.keys(t)) { const m = meshOf(name, t[name], sphereOf(t[name])); T.meshes.push(m); T.group.add(m); } group.add(T.group); }
  const tiles = tiers.flatMap((T) => T.meshes);
  let update = function (z) {
    for (const m of globals) { const c = countAbove(m.userData.zs, z); m.geometry.instanceCount = c; m.visible = c > 0; m.userData.fit(z); }
    const farView = z >= ZA;
    for (const m of cityFars) {
      if (!farView) { m.visible = false; continue; }
      const c = countAbove(m.userData.zs, z);
      m.userData.shown = c; m.geometry.setDrawRange(0, c ? m.userData.vEnds[c - 1] : 0); m.visible = c > 0; m.userData.fit(z);
    }
    for (const m of cityOwn) {
      if (farView) { m.visible = false; continue; }
      const c = countAbove(m.userData.zs, z); m.geometry.instanceCount = c; m.visible = c > 0; m.userData.fit(z);
    }
    for (const T of tiers) { T.group.visible = z < T.z; if (z < T.z) for (const m of T.meshes) { const c = countAbove(m.userData.zs, z); m.geometry.instanceCount = c; m.visible = c > 0; } }
  };
  // paved ground under a city that has some (kitstone.js): a mask over the city's box, drawn on the land before the buildings
  const pave = new THREE.Group(), paveMats = [];
  for (const P of paves) {
    const tex = new THREE.DataTexture(P.data, P.nx, P.nz, THREE.RedFormat, THREE.UnsignedByteType);
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const W0 = P.nx * P.cell, H0 = P.nz * P.cell, step = 0.12, nx = Math.ceil(W0 / step), nz = Math.ceil(H0 / step), pos = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = P.x0 + W0 * i / nx, z = P.z0 + H0 * j / nz; pos.push(x, Math.max(W.heightAt(x, z), 0) + 0.004, z); }
    // only the squares of the grid with paving under them (and a texel round them, for the soft edge): none over water or fields
    const paved = (i, j) => {
      const a0 = Math.max(0, Math.floor(i * W0 / nx / P.cell) - 1), a1 = Math.min(P.nx - 1, Math.ceil((i + 1) * W0 / nx / P.cell) + 1);
      const b0 = Math.max(0, Math.floor(j * H0 / nz / P.cell) - 1), b1 = Math.min(P.nz - 1, Math.ceil((j + 1) * H0 / nz / P.cell) + 1);
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (P.data[b * P.nx + a]) return true;
      return false;
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (paved(i, j)) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ vertexShader: PAVE_VS, fragmentShader: PAVE_FS, transparent: false, blending: THREE.CustomBlending, depthWrite: false,
      uniforms: { ...W.u, uMask: { value: tex }, uBox: { value: new THREE.Vector4(P.x0, P.z0, W0, H0) }, uShow: { value: 0 }, uDetail: { value: opts.detail ?? 1 }, uCol: { value: new THREE.Color(...P.col) } } });
    const mesh = new THREE.Mesh(g, m); pave.add(mesh); paveMats.push(m);                // its bounds come from the grid: skipped off screen
  }
  // opts.leafy: close up the trees in towns are drawn with leaves by style.js makeTownTrees, not by these
  const plain = opts.leafy ? globals.concat(cityOwn, tiles).filter((m) => m.name === 'tree' || m.name === 'palm') : [];
  const update0 = update;
  update = (z) => { update0(z); if (z < LEAF_Z) for (const m of plain) m.visible = false; const t = 1 - Math.min(1, Math.max(0, (z - 0.03) / 0.03)); for (const m of paveMats) m.uniforms.uShow.value = t * t * (3 - 2 * t); pave.visible = t > 0; };
  update(1e9);
  return {
    group, pave, paves, bankDist, townTrees, towns, clear, streets, cobbles, smoke, flags, count, update, skipped,
    setMinPx(v) { uniforms.uMinPx.value = v; },
    /* what the buildings cost in the last update's view: meshes drawn (after the camera's culling when it is given), instances and
       triangles sent, of how many meshes in all */
    cost(camera) {
      let fr = null; if (camera) { fr = new THREE.Frustum(); fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
      const all = globals.concat(cityFars, cityOwn).filter((m) => m.visible && (!fr || fr.intersectsSphere(m.geometry.boundingSphere)))
        .concat(tiers.flatMap((T) => T.group.visible ? T.meshes.filter((m) => m.visible && (!fr || fr.intersectsSphere(m.geometry.boundingSphere))) : []));
      return {
        meshes: globals.length + cityFars.length + cityOwn.length + tiles.length, calls: all.length,
        instances: all.reduce((s, m) => s + (m.userData.merged ? (m.userData.shown || 0) : m.geometry.instanceCount), 0),
        tris: all.reduce((s, m) => s + (m.userData.merged ? m.geometry.drawRange.count / 3 : m.geometry.instanceCount * m.userData.tris), 0),
      };
    },
  };
}
