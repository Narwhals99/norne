// The map up close (Extra and Max; the levers are plants, ink and build in levels.js, their costs in docs/graphics-levels.md):
//   ink     a finishing pass over the drawn picture (makeFinish). 1: soft dark where things meet (a house and its ground, eaves,
//           alleys), a glow round lamps, warmer colour. 2: and outlines in sepia, a little uneven, as in an illustrated book
//   plants  trees near by have crowns of leaves (cards cut to leaf shapes, stirring in the wind) in place of faceted balls;
//           grass, flowers, crops in rows, hedges, stones and reeds round the view (makeCover); trodden earth round every
//           building. The land's richer colour and the rivers' shores (uSty, util.js) come on with it. 1: fewer plants, 2: all
//   dress   (Medium up) ordinary towns and villages built with the redesigned cities' houses (dress), tiled roofs with moss on
//           them, walls a little out of true
// Nothing here draws where the fog of war lies: plants shrink away under it, and the outlines and the soft dark stop at its edge.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, LIGHT, hash2, clamp, sstep } from './util.js';
import { Build } from './trees.js';

// ---- the finishing pass --------------------------------------------------------------------------------------------------
const FULL_VS = 'out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */`
uniform highp sampler2D uDepth; uniform vec4 uProj; uniform vec2 uPix;   // uProj: tan(half fov) x and y, near, far
// 1 / distance, straight from the depth picture. It changes evenly across any flat face, which is what makes the outlines clean
float inv(vec2 uv){ return mix(1.0 / uProj.z, 1.0 / uProj.w, texture(uDepth, uv).r); }
vec3 viewAt(vec2 uv){ float z = 1.0 / inv(uv); return vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z); }
`;
const AO_FS = /* glsl */`
precision highp float;
in vec2 vUv; uniform float uRad;
${DEPTH}
void main(){
  vec3 P = viewAt(vUv);
  vec2 e = uPix;
  vec3 l = P - viewAt(vUv - vec2(e.x, 0.0)), r = viewAt(vUv + vec2(e.x, 0.0)) - P, d = P - viewAt(vUv - vec2(0.0, e.y)), t = viewAt(vUv + vec2(0.0, e.y)) - P;
  vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(t.z) ? d : t));
  float px = clamp(uRad / (-P.z * uProj.y * 2.0), 0.004, 0.16);         // the reach, as a share of the picture's height
  float a0 = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), s = 0.0, r2 = uRad * uRad;
  const int N0 = 14;
  for (int i = 0; i < N0; i++) {
    float k = (float(i) + 0.5) / float(N0), a = a0 + float(i) * 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * k * px; o.x *= uProj.y / uProj.x;
    vec3 v = viewAt(vUv + o) - P; float vv = dot(v, v), f = max(0.0, 1.0 - vv / r2);
    s += f * f * max(dot(v, N) - 0.012 * uRad, 0.0) / (sqrt(vv) + 1e-4);
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - 2.1 * s / float(N0), 0.0, 1.0)), 1.0);
}`;
const GLOW_FS = /* glsl */`
precision highp float;
in vec2 vUv; uniform sampler2D uPic; uniform vec2 uStep; uniform float uCut;
void main(){
  vec3 s = vec3(0.0); float w = 0.0;
  for (int i = -4; i <= 4; i++) {
    float k = exp(-float(i * i) / 7.0); vec3 c = texture(uPic, vUv + uStep * float(i)).rgb;
    if (uCut > 0.5) { float l = max(c.r, max(c.g, c.b)), warm = clamp((c.r - c.b) * 2.4, 0.0, 1.0); c *= smoothstep(0.84, 1.0, l) * mix(0.10, 1.0, warm) * smoothstep(0.02, 0.10, c.r - c.g); }
    s += c * k; w += k;
  }
  gl_FragColor = vec4(s / w, 1.0);
}`;
const END_FS = /* glsl */`
precision highp float;
in vec2 vUv; uniform sampler2D uPic, uAo, uGlow; uniform vec2 uOn; uniform vec2 uFog, uHalf; uniform float uDpr; uniform mat4 uInvV; uniform float uZ;
${NOISE}${DEPTH}
uniform sampler2D uFow; uniform vec4 uFowP;
void main(){
  vec4 pic = texture(uPic, vUv); vec3 col = pic.rgb;
  float i0 = inv(vUv), dist = 1.0 / i0, clear = 1.0 - smoothstep(uFog.x * 0.8, uFog.y * 0.7, dist);
  vec3 v = vec3((vUv * 2.0 - 1.0) * uProj.xy * dist, -dist), wp = (uInvV * vec4(v, 1.0)).xyz;
  if (uFowP.x > 0.0 && clear > 0.0) { vec2 m = texture(uFow, wp.xz / uFowP.yz).rg; clear *= smoothstep(0.55, 0.78, max(m.r, m.g)); }   // nothing is drawn on the fog of war
  if (uOn.x > 0.5) {
    float a = 0.0, w = 0.0;                                            // the soft dark, smoothed without running over an edge
    for (int j = -1; j <= 2; j++) for (int i = -1; i <= 2; i++) {
      vec2 u = vUv + (vec2(i, j) - 0.5) * uHalf; float k = 1.0 / (1e-3 + abs(inv(u) / i0 - 1.0) * 60.0 + 0.03); a += texture(uAo, u).r * k; w += k;
    }
    a = mix(1.0, a / w, clear);
    col *= mix(vec3(0.34, 0.30, 0.40), vec3(1.0), a);
    col += texture(uGlow, vUv).rgb * vec3(1.0, 0.80, 0.52) * 0.6;
  }
  if (uOn.y > 0.5) {
    float wob = vnoise(wp.xz / uZ * 0.05 + wp.y / uZ * 0.04), thick = uDpr * mix(0.7, 1.35, wob);
    vec2 e = uPix * thick;
    float L = max(abs(inv(vUv - vec2(e.x, 0.0)) + inv(vUv + vec2(e.x, 0.0)) - 2.0 * i0), abs(inv(vUv - vec2(0.0, e.y)) + inv(vUv + vec2(0.0, e.y)) - 2.0 * i0));
    float D = max(abs(inv(vUv - e) + inv(vUv + e) - 2.0 * i0), abs(inv(vUv + vec2(e.x, -e.y)) + inv(vUv + vec2(-e.x, e.y)) - 2.0 * i0));
    float px = uZ * thick * i0, k = max(L, D * 0.8) / i0 / px;       // the bend across a pixel, measured in pixels: the same at every zoom
    float al = pic.a;                                                    // leaves mark themselves 0.6, grass 0 (their alpha)
    for (int q = 0; q < 8; q++) { float t = float(q) * 0.7854; al = min(al, texture(uPic, vUv + vec2(cos(t), sin(t)) * e * 1.3).a); }
    float soft = step(al, 0.93);                                         // leaves: only their outer edge; grass: none
    float ink = mix(smoothstep(0.7, 2.2, k) * 0.45 + smoothstep(3.0, 9.0, k) * 0.45, smoothstep(14.0, 40.0, k) * 0.45, soft);
    ink *= smoothstep(0.50, 0.58, al) * clear * mix(1.0, 0.45, smoothstep(0.006, 0.03, uZ)) * mix(1.0, 0.55, smoothstep(0.03, 0.07, uZ)) * (0.72 + 0.28 * wob);
    col = mix(col, col * vec3(0.30, 0.22, 0.19) + vec3(0.03, 0.018, 0.012), ink);
    col *= 0.975 + 0.05 * vnoise(gl_FragCoord.xy / uDpr * 0.8);       // the tooth of the paper
  }
  if (uOn.x > 0.5) {                                            // colour: a gentle curve, warm lights, cool shade, darker corners
    float l = dot(col, vec3(0.30, 0.59, 0.11));
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.16) * 1.05;
    col *= mix(vec3(0.95, 0.98, 1.08), vec3(1.05, 1.01, 0.94), smoothstep(0.15, 0.7, l));
    vec2 c = vUv - 0.5; col *= 1.0 - 0.26 * smoothstep(0.35, 0.85, length(c));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

/* how: 1 the soft dark, lamp glow and colour, 2 the outlines too. aa: smoothed edges (the canvas's own smoothing does nothing here,
   since the picture is drawn to a sheet first) */
export function makeFinish(renderer, W, camera, how, aa) {
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const cam = new THREE.Camera(), scene = new THREE.Scene(), quad = new THREE.Mesh(tri); quad.frustumCulled = false; scene.add(quad);
  const shared = { uDepth: { value: null }, uProj: { value: new THREE.Vector4() }, uPix: { value: new THREE.Vector2() } };
  const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: FULL_VS, fragmentShader: fs, uniforms: { ...shared, ...u }, depthTest: false, depthWrite: false });
  const ao = mat(AO_FS, { uRad: { value: 0.1 } }), glow = mat(GLOW_FS, { uPic: { value: null }, uStep: { value: new THREE.Vector2() }, uCut: { value: 0 } });
  const end = mat(END_FS, { uPic: { value: null }, uAo: { value: null }, uGlow: { value: null }, uOn: { value: new THREE.Vector2(1, how > 1 ? 1 : 0) }, uFow: W.u.uFow, uFowP: W.u.uFowP,
    uFog: W.u.uFog, uZ: W.u.uZ, uHalf: { value: new THREE.Vector2() }, uDpr: { value: 1 }, uInvV: { value: camera.matrixWorld } });
  let full = null, half = null, g1 = null, g2 = null, w = 0, h = 0;
  const free = () => { for (const t of [full, half, g1, g2]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } };
  function size() {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (s.x === w && s.y === h) return; free(); w = s.x; h = s.y;
    const o = { depthBuffer: false, generateMipmaps: false }, rt = (k, q) => new THREE.WebGLRenderTarget(Math.max(1, Math.ceil(w / k)), Math.max(1, Math.ceil(h / k)), { ...o, ...q });
    full = rt(1, { depthBuffer: true, samples: aa ? 4 : 0, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    half = rt(2); g1 = rt(6); g2 = rt(6);
  }
  const pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(scene, cam); };
  function render(sc, dist) {
    size();
    renderer.setRenderTarget(full); renderer.render(sc, camera);
    const info = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    const ty = Math.tan(camera.fov * Math.PI / 360);
    shared.uDepth.value = full.depthTexture; shared.uProj.value.set(ty * camera.aspect, ty, camera.near, camera.far); shared.uPix.value.set(1 / w, 1 / h);
    ao.uniforms.uRad.value = clamp(dist * 0.03, 0.06, 1.2); pass(ao, half);
    glow.uniforms.uPic.value = full.texture; glow.uniforms.uCut.value = 1; glow.uniforms.uStep.value.set(6 / w, 0); pass(glow, g1);
    glow.uniforms.uPic.value = g1.texture; glow.uniforms.uCut.value = 0; glow.uniforms.uStep.value.set(0, 6 / h); pass(glow, g2);
    end.uniforms.uAo.value = half.texture; end.uniforms.uGlow.value = g2.texture; end.uniforms.uHalf.value.set(2 / w, 2 / h);
    end.uniforms.uPic.value = full.texture; end.uniforms.uDpr.value = Math.max(1, renderer.getPixelRatio());
    pass(end, null);
    return info;
  }
  return { render, dispose() { free(); for (const m of [ao, glow, end]) m.dispose(); tri.dispose(); } };
}

// ---- leafy trees ---------------------------------------------------------------------------------------------------------
// three pictures side by side: a spray of round leaves, a bough of needles, a palm frond. Red: each leaf's own shade; alpha: its shape
const CELLS = 3;
function leafSheet() {
  const S = 256, c = document.createElement('canvas'); c.width = S * CELLS; c.height = S; const x = c.getContext('2d');
  const leaf = (px, py, l, w, a, v) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -w, l, 0); x.quadraticCurveTo(0, w, -l, 0); x.fill(); x.restore(); };
  for (let i = 0; i < 58; i++) {
    const a = hash2(i, 1, 5) * 6.283, d = Math.sqrt(hash2(i, 2, 5)) * S * 0.37, l = S * (0.075 + 0.035 * hash2(i, 3, 5));
    leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, l, l * 1.05, a + (hash2(i, 4, 5) - 0.5) * 2.2, 130 + 120 * hash2(i, 6, 5) | 0);
  }
  for (let i = 0; i < 90; i++) {                                         // needles fanning off a stem that runs up the cell
    const t = i / 90, y = S * (0.94 - 0.84 * t), side = i % 2 ? 1 : -1, reach = S * (0.40 * (1 - t) + 0.07);
    x.strokeStyle = `rgb(${(130 + 115 * hash2(i, 7, 5)) | 0},0,0)`; x.lineWidth = S * 0.022; x.lineCap = 'round';
    x.beginPath(); x.moveTo(S * 1.5, y); x.lineTo(S * 1.5 + side * reach, y + S * (0.10 + 0.05 * hash2(i, 8, 5))); x.stroke();
  }
  x.strokeStyle = 'rgb(150,0,0)'; x.lineWidth = S * 0.03; x.beginPath(); x.moveTo(S * 2.5, S * 0.99); x.lineTo(S * 2.5, S * 0.08); x.stroke();
  for (let i = 0; i < 26; i++) {                                         // leaflets in pairs along a rib
    const t = (i >> 1) / 13, y = S * (0.97 - 0.86 * t), side = i % 2 ? 1 : -1, l = S * (0.13 + 0.42 * Math.sin(Math.PI * Math.min(1, 0.22 + 0.74 * t))) * 0.46, a = -Math.PI / 2 + side * (1.15 - 0.55 * t);
    leaf(S * 2.5 + Math.cos(a) * l, y + Math.sin(a) * l, l, S * 0.052, a, 150 + 100 * hash2(i, 9, 5) | 0);
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
// a tree of cards: like Build, with a place on the sheet (uv) and a soft crown normal for every corner
class Leafy extends Build {
  constructor() { super(); this.uv = []; }
  pad() { while (this.uv.length / 2 < this.p.length / 3) this.uv.push(-1, -1); }
  card(c, out, up, w, h, cell, soft) {
    this.pad();
    const o = new THREE.Vector3(...out).normalize(), u = new THREE.Vector3(...up); u.addScaledVector(o, -u.dot(o)).normalize(); const s = new THREE.Vector3().crossVectors(u, o);
    const P = (a, b) => [c[0] + s.x * a * w + u.x * b * h, c[1] + s.y * a * w + u.y * b * h, c[2] + s.z * a * w + u.z * b * h];
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], v = q.map(([a, b]) => P(a, b));
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.p.push(...v[i]); const n = soft(v[i]); this.n.push(...n); this.k.push(1);
      this.uv.push((cell + 0.5 + q[i][0] * 0.49) / CELLS, 0.5 - q[i][1] * 0.49);
    }
  }
  geo() { this.pad(); const g = super.geo(); g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.uv, 2)); return g; }
}
export const LEAF_Z = 0.0165;                                            // trees have leaves once a screen pixel is less ground than this
// a palm's crown: fronds that rise from the top of the stem, arch over and hang
function fronds(b, x, y, z, r, n) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, c = Math.cos(a), s = Math.sin(a), k = 0.85 + 0.3 * hash2(i, 6, 9), up = 0.55 - 0.75 * i / n, l = r * k;
    const e1 = [c * l * 0.8, l * up * 0.8, s * l * 0.8], e2 = [e1[0] + c * l * 0.75, e1[1] + l * (up - 0.75) * 0.8, e1[2] + s * l * 0.75], n2 = (v) => { const p = [v[0] - x, 0.09, v[2] - z], m = Math.hypot(...p); return p.map((q) => q / m); };
    for (const [p, q, w] of [[[0, 0, 0], e1, 0.36], [e1, e2, 0.34]]) {      // two lengths of a frond, each laid flat along its way
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], h = Math.hypot(d[0], d[2]) || 1e-6;
      b.card([x + (p[0] + q[0]) / 2, y + (p[1] + q[1]) / 2, z + (p[2] + q[2]) / 2], [-c * d[1], h, -s * d[1]], d, l * w, Math.hypot(...d) * 0.56, 2, n2);
    }
  }
}
let leafyBush = null;
function leafyModels() {
  const m = [], norm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  // lumps: [x, y, z, radius across, radius up, cards]
  const crown = (b, lumps, seed, size) => {
    let q = seed * 100; const mid = lumps[0];
    for (const [cx, cy, cz, r, ry, n] of lumps) {
      b.blob(cx, cy, cz, r * 0.72, ry * 0.72, r * 0.72, 3, seed);          // a dark heart, so no sky shows through
      for (let i = 0; i < n; i++, q++) {
        const y = 1 - 1.75 * (i + 0.5) / n, a = i * 2.39996 + seed, s = Math.sqrt(Math.max(0, 1 - y * y)), d = [Math.cos(a) * s, y, Math.sin(a) * s];
        const t = [(hash2(q, 1, 3) - 0.5) * 1.1, (hash2(q, 2, 3) - 0.5) * 1.1, (hash2(q, 3, 3) - 0.5) * 1.1], w = size * (0.8 + 0.45 * hash2(q, 4, 3));
        b.card([cx + d[0] * r * 0.86, cy + d[1] * ry * 0.86, cz + d[2] * r * 0.86], [d[0] + t[0], d[1] + t[1] + 0.25, d[2] + t[2]], [t[1], 1, t[0]], w, w, 0,
          (v) => norm((v[0] - cx) * 0.7 + (v[0] - mid[0]) * 0.5, (v[1] - cy) * 0.8 + (v[1] - mid[1]) * 0.4 + 0.03, (v[2] - cz) * 0.7 + (v[2] - mid[2]) * 0.5));
      }
    }
  };
  const boughs = (b, tiers) => {
    for (const [y, r, n, drop, rot] of tiers) for (let i = 0; i < n; i++) {
      const a = rot + i / n * 6.283, c = Math.cos(a), s = Math.sin(a), l = r * 0.56;
      b.card([c * r * 0.5, y - drop * 0.5, s * r * 0.5], [c * drop, r, s * drop], [c * r, -drop, s * r], l * 0.82, l, 1, (v) => norm(v[0], 0.10, v[2]));
    }
  };
  leafyBush = () => { const b = new Leafy(); crown(b, [[0, 0.10, 0, 0.15, 0.11, 13], [0.12, 0.07, 0.05, 0.10, 0.08, 7], [-0.11, 0.07, -0.05, 0.11, 0.08, 7]], 21, 0.06); return b; };
  const legs = (b, r) => { b.tube(r * 1.35, 0, r, 0.05, 6, 0); };
  let b = new Leafy(); b.tube(0.03, 0, 0.008, 0.5, 5, 0);                 // 0 pine or spruce
  boughs(b, [[0.13, 0.20, 9, 0.05, 0], [0.20, 0.185, 9, 0.055, 0.3], [0.27, 0.16, 8, 0.055, 0.7], [0.34, 0.13, 7, 0.055, 0.2], [0.41, 0.10, 6, 0.055, 0.5], [0.48, 0.07, 5, 0.055, 0.9], [0.55, 0.045, 4, 0.06, 0.1]]); m.push(b);
  b = new Leafy(); legs(b, 0.026); b.tube(0.026, 0.05, 0.02, 0.24, 6, 0); b.tube(0.013, 0.17, 0.008, 0.27, 4, 0, 0, 0, 0.08, 0.04);   // 1 broadleaf
  crown(b, [[0, 0.34, 0, 0.135, 0.115, 22], [0.095, 0.27, 0.045, 0.085, 0.07, 11], [-0.085, 0.275, -0.05, 0.085, 0.07, 11], [-0.02, 0.27, 0.10, 0.07, 0.06, 8]], 3, 0.062); m.push(b);
  b = new Leafy(); b.tube(0.066, 0, 0.044, 0.08, 7, 0); b.tube(0.044, 0.08, 0.014, 0.98, 7, 0);                                          // 2 redwood
  boughs(b, [[0.46, 0.17, 8, 0.05, 0], [0.55, 0.17, 8, 0.05, 0.4], [0.64, 0.15, 8, 0.05, 0.8], [0.73, 0.135, 7, 0.05, 0.2], [0.82, 0.115, 7, 0.05, 0.6], [0.91, 0.09, 6, 0.05, 0], [1.00, 0.065, 5, 0.05, 0.4], [1.08, 0.04, 4, 0.05, 0.8]]); m.push(b);
  b = new Leafy(); b.tube(0.024, 0, 0.018, 0.17, 5, 0, 0, 0, 0.03, 0); b.tube(0.018, 0.17, 0.015, 0.33, 5, 0, 0.03, 0, 0.075, 0.01);     // 3 palm
  fronds(b, 0.075, 0.33, 0.01, 0.15, 11); m.push(b);
  b = new Leafy(); legs(b, 0.032); b.tube(0.032, 0.05, 0.025, 0.18, 6, 0); // 4 willow: a crown and long hanging sprays
  crown(b, [[0, 0.28, 0, 0.14, 0.075, 18]], 9, 0.058);
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, c = Math.cos(a), s = Math.sin(a), r = 0.15 + 0.02 * hash2(i, 5, 9); b.card([c * r, 0.175, s * r], [c, 0.25, s], [0, 1, 0], 0.042, 0.105, 1, (v) => norm(v[0], 0.08, v[2])); }
  m.push(b);
  b = new Leafy(); b.tube(0.02, 0, 0.012, 0.34, 5, 2);                     // 5 birch
  crown(b, [[0, 0.38, 0, 0.085, 0.10, 14], [0.03, 0.28, 0.02, 0.085, 0.07, 11]], 11, 0.05); m.push(b);
  return m;
}
// how much of a plant of the ground cover stands: thinner with distance, none on the fog of war. rank (0 to 1) is its place in the
// queue. uKeep: x the distance at which the cover thins out, y how much there is (levels.js plants, and less on a slow device)
const KEEP = /* glsl */`
uniform vec2 uKeep; uniform sampler2D uFow; uniform vec4 uFowP;
float standing(vec3 at, float rank){
  float k = smoothstep(0.0, 0.08, clamp(1.35 - distance(cameraPosition, at) / uKeep.x, 0.18, 1.1) * uKeep.y - rank);
  if (uFowP.x > 0.0) { vec2 m = textureLod(uFow, at.xz / uFowP.yz, 0.0).rg; k *= smoothstep(0.42, 0.60, max(m.r, m.g)); }
  return k;
}`;
const LEAFY_VS = /* glsl */`
in vec3 aPos; in vec4 aSc; in vec3 aTint; in float aPart; in vec2 aUv;
uniform highp sampler2D uH; uniform sampler2D uLight; uniform vec2 uWorld; uniform float uSym, uDens, uTime;
out vec3 vW, vN, vCol; out vec2 vLm, vUv; flat out float vK, vSeed;
#ifdef COVER
${KEEP}
#endif
void main(){
  float grow = clamp((uDens - aSc.z) / (0.14 * uDens), 0.0, 1.0), s = aSc.x * uSym * grow, cy = cos(aSc.y), sy = sin(aSc.y);
#ifdef COVER
  s = aSc.x * uSym * standing(aPos, aSc.z);
#endif
  mat2 r = mat2(cy, -sy, sy, cy);
  vec3 p = position; p.xz = r * p.xz;
  vec3 n = normal; n.xz = r * n.xz;
  if (aPart > 0.5 && aPart < 1.5) {                                     // the crown sways, its sprays stir
    float t = uTime * 1.3 + aPos.x * 2.0 + aPos.z * 1.3; vec2 g = vec2(sin(t), cos(t * 0.8)) * 0.010 * p.y + vec2(sin(t * 3.1 + aUv.x * 9.0 + position.x * 40.0), cos(t * 2.7 + position.z * 40.0)) * 0.0022;
    p.xz += g;
  }
  p *= s; p.y *= aSc.w;
  vW = aPos + p; vN = n; vUv = aUv; vK = aPart; vSeed = fract(aSc.y * 7.3);
  vLm = texture(uLight, aPos.xz / uWorld).rg;
  vCol = aPart < 0.5 ? vec3(0.33, 0.25, 0.18) : aPart < 1.5 ? aTint : aPart < 2.5 ? vec3(0.86, 0.84, 0.78) : aTint * 0.60;
  if (aPart > 0.5 && aPart < 1.5) vCol *= 0.66 + 0.55 * clamp(position.y * 2.2 - 0.2, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const LEAFY_FS = /* glsl */`
precision highp float;
uniform sampler2D uLeaf;
in vec3 vW, vN, vCol; in vec2 vLm, vUv; flat in float vK, vSeed;
${NOISE}${LIGHT}
void main(){
  vec3 n = normalize(vN), col = vCol; float a = 1.0;
  if (vK > 0.5 && vK < 1.5) {
    vec4 t = texture(uLeaf, vUv); if (t.a < 0.42) discard;
    float sh = t.r / max(t.a, 0.5);
    col *= 0.62 + 0.66 * sh; col = mix(col, col * vec3(1.16, 1.02, 0.70), smoothstep(0.75, 1.0, sh) * 0.6);      // young leaves are yellower
    col *= mix(vec3(0.94, 1.0, 1.06), vec3(1.10, 1.0, 0.86), vSeed);
    n = normalize(n + vec3(0.0, 0.20, 0.0)); a = 0.6;                     // alpha marks leaves for the outlines (END_FS)
  } else if (vK < 0.5) col *= 0.75 + 0.5 * vnoise(vec2(atan(vN.z, vN.x) * 9.0, vW.y * 60.0));
  vec3 c = lit(col, n, mix(1.0, vLm.r, 0.85), mix(1.0, vLm.g, 0.5), vW);
  if (a < 0.9) c += col * vec3(0.22, 0.24, 0.06) * pow(max(dot(normalize(vW - uCam), uSun), 0.0), 2.0) * 1.4;     // sun through the leaves
  gl_FragColor = vec4(haze(c, vW), a);
}`;
const LEAFY_DEPTH_FS = 'precision mediump float; uniform sampler2D uLeaf; in vec2 vUv; flat in float vK; void main(){ if (vK > 0.5 && vK < 1.5 && texture(uLeaf, vUv).a < 0.42) discard; }';

/* the same trees as trees.js draws, with crowns of leaves: { models, mat, z }. uniforms: the forest's own */
export function leafyTrees(uniforms) {
  const sheet = leafSheet(), mat = new THREE.ShaderMaterial({ vertexShader: LEAFY_VS, fragmentShader: LEAFY_FS, uniforms: { ...uniforms, uLeaf: { value: sheet } }, side: THREE.DoubleSide });
  mat.userData.depthFS = LEAFY_DEPTH_FS; return { models: leafyModels(), mat, sheet, z: LEAF_Z };
}

// ---- what grows on the ground --------------------------------------------------------------------------------------------
// the shaders' own noise (util.js NOISE), so crops stand in the fields the land paints
const fr = (v) => v - Math.floor(v);
function ghash(x, y) { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); }
function gnoise(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (ghash(i, j) * (1 - u) + ghash(i + 1, j) * u) * (1 - v) + (ghash(i, j + 1) * (1 - u) + ghash(i + 1, j + 1) * u) * v; }

const COVER_VS = /* glsl */`
in vec4 aAt; in vec4 aHow; in float aPart;                              // x, y, z, turn; size, height, kind of tint + rank, seed
uniform sampler2D uGround, uLight; uniform vec2 uWorld; uniform float uGrow, uTime;
out vec3 vW, vN, vCol; out float vShade;
${KEEP}
void main(){
  float c = cos(aAt.w), s = sin(aAt.w), t = floor(aHow.z), k = aHow.x * uGrow * standing(aAt.xyz, aHow.z - t); vec3 p = position; p.xz = mat2(c, -s, s, c) * p.xz; vec3 n = normal; n.xz = mat2(c, -s, s, c) * n.xz;
  if (aPart < 1.5) p.x += (sin(uTime * 1.6 + aAt.x * 3.0 + aAt.z * 2.0) * 0.10 + sin(uTime * 4.1 + aAt.x * 17.0) * 0.03) * p.y * p.y;
  p *= k; p.y *= aHow.y; vW = aAt.xyz + p;
  vec3 g = texture(uGround, aAt.xz / uWorld).rgb, lm = texture(uLight, aAt.xz / uWorld).rgb;
  vec3 tip = t < 0.5 ? mix(g * vec3(1.16, 1.20, 0.90), vec3(0.62, 0.68, 0.30), 0.35 * aHow.w) : t < 1.5 ? vec3(0.90, 0.75, 0.36) : t < 2.5 ? vec3(0.38, 0.55, 0.22) : t < 3.5 ? vec3(0.45, 0.50, 0.26) : t < 4.5 ? vec3(0.52, 0.51, 0.48) * (0.8 + 0.4 * aHow.w) : vec3(0.23, 0.37, 0.15) * (0.8 + 0.5 * aHow.w);
  vec3 bloom = aHow.w < 0.35 ? vec3(0.95, 0.93, 0.86) : aHow.w < 0.6 ? vec3(0.95, 0.80, 0.25) : aHow.w < 0.82 ? vec3(0.80, 0.25, 0.22) : vec3(0.52, 0.42, 0.78);
  vCol = aPart > 1.5 ? (t > 3.5 ? tip : bloom) : mix(t < 0.5 ? g * 0.80 : tip * 0.55, tip, clamp(position.y, 0.0, 1.0));
  vN = aPart > 1.5 && t > 3.5 ? n : normalize(vec3(0.0, 1.0, 0.0) + n * 0.25); vShade = mix(1.0, lm.r, 0.9);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const COVER_FS = /* glsl */`
precision highp float; in vec3 vW, vN, vCol; in float vShade;
${NOISE}${LIGHT}
void main(){ gl_FragColor = vec4(haze(lit(vCol, normalize(vN), vShade, 1.0, vW), vW), 0.0); }`;   // alpha: no outlines on grass
// earth trodden bare round a building, with the dark of its foot
const EARTH_VS = /* glsl */`
in vec4 aAt; uniform highp sampler2D uH; uniform vec2 uWorld; out vec3 vW; out vec2 vQ; flat out float vSeed;
void main(){ vec2 xz = aAt.xy + position.xz * aAt.z; float h = max(textureLod(uH, xz / uWorld, 0.0).r, 0.0) + 0.0035; vW = vec3(xz.x, h, xz.y); vQ = position.xz; vSeed = aAt.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
const EARTH_FS = /* glsl */`
precision highp float; uniform sampler2D uLight, uGround; uniform vec2 uWorld; uniform float uShow; in vec3 vW; in vec2 vQ; flat in float vSeed;
${NOISE}${LIGHT}
void main(){
  float r = length(vQ) + (vnoise(vW.xz * 22.0) - 0.5) * 0.42 + (vnoise(vW.xz * 70.0) - 0.5) * 0.16, a = (1.0 - smoothstep(0.42, 0.92, r)) * uShow;
  if (a < 0.01) discard;
  vec2 uv = vW.xz / uWorld; vec3 lm = texture(uLight, uv).rgb, g = texture(uGround, uv).rgb;
  vec3 col = mix(vec3(0.56, 0.46, 0.33), g, 0.22) * (0.80 + 0.36 * vnoise(vW.xz * 48.0)) * (0.90 + 0.2 * vnoise(vW.xz * 190.0));
  col *= mix(0.62, 1.0, smoothstep(0.30, 0.62, length(vQ)));
  gl_FragColor = vec4(haze(lit(col, vec3(0.0, 1.0, 0.0), mix(1.0, lm.r, 0.9), lm.g, vW), vW), a * 0.88);
}`;

/* Grass, flowers, crops, reeds, stones, bushes and hedges round the view, and the trodden earth round buildings. They are sown in
   small squares of ground the first time a square comes on screen (a few a picture), kept, and sent to the graphics card only when
   the squares in view change. how: levels.js plants (1 thinner, 2 all) */
export function makeCover(W, towns, how) {
  if (!leafyBush) leafyModels();
  const group = new THREE.Group(), under = new THREE.Group(), D = W.data, CH = 0.75, FULL = how > 1 ? 1 : 0.6;
  // what is there already: buildings, roads and streets, paving
  const G = 0.4, held = new Map(), key = (a, b) => a * 8192 + b;
  const stamp = (x0, z0, x1, z1, o) => { for (let a = Math.floor(x0 / G); a <= Math.floor(x1 / G); a++) for (let b = Math.floor(z0 / G); b <= Math.floor(z1 / G); b++) { const k = key(a, b); let l = held.get(k); if (!l) held.set(k, l = []); l.push(o); } };
  for (const c of towns.clear) if (c[2] < 0.45) stamp(c[0] - c[2] - 0.05, c[1] - c[2] - 0.05, c[0] + c[2] + 0.05, c[1] + c[2] + 0.05, { x: c[0], z: c[1], r: c[2] });
  const way = (p, w) => { for (let i = 0; i + 3 < p.length; i += 2) stamp(Math.min(p[i], p[i + 2]) - w, Math.min(p[i + 1], p[i + 3]) - w, Math.max(p[i], p[i + 2]) + w, Math.max(p[i + 1], p[i + 3]) + w, { s: [p[i], p[i + 1], p[i + 2], p[i + 3]], r: w }); };
  for (const p of D.roads.concat(D.iroads)) way(p, 0.038); for (const p of towns.streets) way(p, 0.032); for (const c of towns.cobbles) way(c.p, (c.w0 || 0.05) / 2 + 0.008);
  const paved = (x, z) => towns.paves.some((P) => { const i = Math.floor((x - P.x0) / P.cell), j = Math.floor((z - P.z0) / P.cell); return i >= 0 && j >= 0 && i < P.nx && j < P.nz && P.data[j * P.nx + i] > 40; });
  const taken = (x, z, m) => {
    const l = held.get(key(Math.floor(x / G), Math.floor(z / G))); if (!l) return false;
    for (const o of l) {
      if (o.s) { const [ax, az, bx, bz] = o.s, dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9), 0, 1); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < o.r + m) return true; }
      else if (Math.hypot(x - o.x, z - o.z) < o.r * 0.8 + m) return true;
    }
    return false;
  };

  const blades = (n, lean, w, flower) => {
    const b = new Build();
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + hash2(i, n, 1), c = Math.cos(a), s = Math.sin(a), h = 0.65 + 0.35 * hash2(i, n, 2), l = lean * (0.5 + hash2(i, n, 3));
      const A = [c * 0.12 - s * w, 0, s * 0.12 + c * w], B = [c * 0.12 + s * w, 0, s * 0.12 - c * w], T = [c * (0.12 + l), h, s * (0.12 + l)];
      b.tri(A, B, T, 0); if (flower && i % 2) b.box(T[0] - 0.09, h - 0.05, T[2] - 0.09, T[0] + 0.09, h + 0.1, T[2] + 0.09, 2);
    }
    return b;
  };
  const stone = new Build(); stone.blob(0, 0.15, 0, 0.5, 0.36, 0.42, 2, 4);
  const BUSH = 4, CAP = [40000, 8000, 30000, 4000, 6000];               // grass, flowers, upright (corn, reeds), stones, bushes: the most drawn at once
  const uniforms = { ...W.u, uGround: { value: W.tex.ground }, uGrow: { value: 1 }, uKeep: { value: new THREE.Vector2(10, FULL) }, uSym: { value: 1 }, uDens: { value: 1 }, uLeaf: { value: null } };
  const mat = new THREE.ShaderMaterial({ vertexShader: COVER_VS, fragmentShader: COVER_FS, uniforms, side: THREE.DoubleSide });
  const leaf = new THREE.ShaderMaterial({ vertexShader: LEAFY_VS, fragmentShader: LEAFY_FS, uniforms, defines: { COVER: 1 }, side: THREE.DoubleSide });
  const sheet = leafSheet(); uniforms.uLeaf.value = sheet;
  // every kind: two buffers of four numbers a plant (grass and the like: aAt, aHow; a bush: aPos + spare, aSc) and a tint for a bush
  const buf = (n, w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const sets = [blades(6, 0.5, 0.075), blades(6, 0.4, 0.05, true), blades(5, 0.12, 0.06), stone, leafyBush()].map((b, k) => {
    const g = b.geo(), W3 = k === BUSH ? [3, 4, 3] : [4, 4], at = W3.map((w) => buf(CAP[k], w)); (k === BUSH ? ['aPos', 'aSc', 'aTint'] : ['aAt', 'aHow']).forEach((n, i) => g.setAttribute(n, at[i]));
    g.instanceCount = 0; const m = new THREE.Mesh(g, k === BUSH ? leaf : mat); m.frustumCulled = false; group.add(m); return { g, at, w: W3, n: 0, cap: CAP[k] };
  });

  const chunks = new Map();
  function sow(ci, cj) {
    const out = [[], [], [], [], []], N = 26, st = CH / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const gi = ci * N + i, gj = cj * N + j, h = (s) => hash2(gi, gj, 40 + s); let x = (gi + h(1)) * st, z = (gj + h(2)) * st;
      if (x < 0 || z < 0 || x >= W.w || z >= W.h) continue;
      const y0 = W.heightAt(x, z); if (y0 < 0.02) continue;
      const bank = towns.bankDist(x, z); if (bank < 0.004) continue;
      const farm = W.farmAt(x, z), reg = W.regionAt(x, z), dry = reg === 1, cold = reg === 4 || reg === 9;
      let k = -1, size = 0, tall = 1, tint = 0;
      if (bank < 0.05 && !dry) { if (h(3) < 0.5) { k = 2; size = 0.035 + 0.02 * h(4); tint = 3; } else if (h(3) > 0.94) { k = 3; size = 0.03 + 0.03 * h(4); tint = 4; } }
      else if (farm > 0.5) {                                          // the patchwork of terrain.js, worked out the same way
        let qx = x * 2.7, qz = z * 2.7; const wx = 0.42 * gnoise(qx * 0.6, qz * 0.6), wz = 0.42 * gnoise(qx * 0.6 + 7.3, qz * 0.6 + 7.3); qx += wx; qz += wz;
        const r = ghash(Math.floor(qx), Math.floor(qz)), fx = fr(qx), fz = fr(qz), edge = Math.min(fx, 1 - fx, fz, 1 - fz);
        if (edge < 0.05) { if (h(3) < 0.55) { k = BUSH; size = 0.045 + 0.03 * h(4); } }
        else if (edge > 0.09 && (r < 0.55 || r >= 0.8)) {
          const row = 6.2832 / 44, q = r > 0.5 ? qx : qz, snap = (Math.round(q / row) * row - q) / 2.7; if (r > 0.5) x += snap; else z += snap;
          k = 2; size = r < 0.3 ? 0.038 : 0.026; tint = r < 0.3 ? 1 : 2; tall = r < 0.3 ? 1 : 0.7;
        }
      } else {
        const clump = gnoise(x * 1.7, z * 1.7) * 0.6 + gnoise(x * 5.3 + 9, z * 5.3) * 0.4;
        if (h(3) > 0.994) { k = 3; size = 0.03 + 0.06 * h(4) * h(5); tint = 4; }
        else if (!dry && !cold && h(3) > 0.986 - 0.02 * clump) { k = BUSH; size = 0.05 + 0.05 * h(4); }
        else if (h(5) < (dry ? 0.05 : cold ? 0.18 : 0.22 + 0.95 * sstep(0.35, 0.7, clump))) { k = !dry && !cold && gnoise(x * 2.3 + 31, z * 2.3) > 0.62 && h(6) < 0.4 ? 1 : 0; size = 0.021 + 0.017 * h(4); }
      }
      if (k < 0 || taken(x, z, k === BUSH ? 0.03 : 0.008) || paved(x, z)) continue;
      const y = W.heightAt(x, z); if (k === 3 || Math.abs(y - W.heightAt(x + 0.03, z)) < 0.03) out[k].push([h(9) * 0.96, x, y - 0.002, z, h(7) * 6.283, size, tall, tint, h(8)]);
    }
    // by rank, so that the first so many are the ones that stand when the cover is thin
    return out.map((l, k) => {
      l.sort((a, b) => a[0] - b[0]); const n = l.length, rank = new Float32Array(n), at = sets[k].w.map((w) => new Float32Array(n * w));
      l.forEach(([r, x, y, z, turn, size, tall, tint, v], i) => {
        rank[i] = r;
        if (k === BUSH) { at[0].set([x, y, z], i * 3); at[1].set([size * 2.6, turn, r, 1], i * 4); at[2].set([0.24 + 0.10 * v, 0.36 + 0.10 * v, 0.15 + 0.05 * v], i * 3); }
        else { at[0].set([x, y, z, turn], i * 4); at[1].set([size, tall, tint + r, v], i * 4); }
      });
      return { n, rank, at };
    });
  }
  // earth round the buildings
  const eg = new THREE.InstancedBufferGeometry(), sq = new THREE.PlaneGeometry(2, 2, 5, 5).rotateX(-Math.PI / 2); eg.setAttribute('position', sq.attributes.position); eg.setIndex(sq.index);
  const spots = towns.clear.filter((c) => c[2] > 0.012 && c[2] < 0.3 && !paved(c[0], c[1])), ea = buf(Math.max(1, spots.length), 4); eg.setAttribute('aAt', ea); eg.instanceCount = 0;
  const emat = new THREE.ShaderMaterial({ vertexShader: EARTH_VS, fragmentShader: EARTH_FS, uniforms: { ...W.u, uGround: { value: W.tex.ground }, uShow: { value: 1 } }, transparent: false, blending: THREE.CustomBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const earth = new THREE.Mesh(eg, emat); earth.frustumCulled = false; under.add(earth);

  const fru = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3(), sp = new THREE.Sphere(); let last = '', amount = 1;
  const fogged = (x, z) => W.fogAt && !W.fogAt(x, z);
  // a whole square under the fog of war is not even sown (the shader hides single plants at the fog's edge)
  const hidden = (i, j) => { if (!W.fogAt) return false; for (let b = 0; b <= 2; b++) for (let a = 0; a <= 2; a++) if (!fogged((i + a / 2) * CH, (j + b / 2) * CH)) return false; return true; };
  const upTo = (rank, v) => { let lo = 0, hi = rank.length; while (lo < hi) { const m = (lo + hi) >> 1; if (rank[m] <= v) lo = m + 1; else hi = m; } return lo; };
  /* before each picture whose view moved. true: some of the ground in view is still to be sown, so call again */
  function update(camera, cur, phone) {
    const near = 1 - sstep(8, 13, cur.dist), eshow = 1 - sstep(16, 26, cur.dist); group.visible = near > 0; under.visible = eshow > 0;
    uniforms.uGrow.value = uniforms.uSym.value = near; emat.uniforms.uShow.value = eshow;
    if (!under.visible) return false;
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fru.setFromProjectionMatrix(pm);
    let n = 0;
    for (const c of spots) { if (Math.abs(c[0] - cur.x) > cur.dist * 2.6 || Math.abs(c[1] - cur.z) > cur.dist * 2.6) continue; sp.center.set(c[0], W.heightAt(c[0], c[1]), c[1]); sp.radius = c[2] * 2; if (fru.intersectsSphere(sp)) ea.setXYZW(n++, c[0], c[1], c[2] * 1.95, 0); }
    eg.instanceCount = n; ea.clearUpdateRanges(); if (n) { ea.addUpdateRange(0, n * 4); ea.needsUpdate = true; }
    if (!group.visible) return false;
    const reach = cur.dist * 1.5 + 2.5, keep = FULL * amount, R = Math.min(cur.dist * 1.9, 9), list = []; uniforms.uKeep.value.set(reach, keep);
    for (let j = Math.floor((cur.z - R) / CH); j <= Math.floor((cur.z + R) / CH); j++) for (let i = Math.floor((cur.x - R) / CH); i <= Math.floor((cur.x + R) / CH); i++) {
      const cx = (i + 0.5) * CH, cz = (j + 0.5) * CH; if (Math.hypot(cx - cur.x, cz - cur.z) > R + CH) continue;
      const h = W.heightAt(cx, cz); if (h < -0.4) continue; box.min.set(cx - CH / 2, h - 0.5, cz - CH / 2); box.max.set(cx + CH / 2, h + 0.6, cz + CH / 2); if (!fru.intersectsBox(box) || hidden(i, j)) continue;
      // how many of its plants can be standing, in steps of a tenth, by its nearest corner
      const d = Math.max(0, Math.hypot(cx - camera.position.x, h - camera.position.y, cz - camera.position.z) - CH * 0.9);
      list.push([d, i, j, Math.ceil(clamp(1.35 - d / reach, 0.18, 1.1) * keep * 10) / 10]);
    }
    list.sort((a, b) => a[0] - b[0]);
    const t0 = performance.now(), ms = phone ? 3 : 6; let wait = false, sig = '';
    for (const c of list) {
      const k = key(c[1], c[2]); let q = chunks.get(k);
      if (!q) { if (performance.now() - t0 > ms) { wait = true; continue; } q = sow(c[1], c[2]); chunks.set(k, q); }
      c.push(q); sig += k + ':' + c[3] + ',';
    }
    if (sig !== last) {                                                 // other squares than in the last picture: send them
      last = sig; for (const s of sets) s.n = 0;
      for (const [, , , kp, q] of list) if (q) q.forEach((c, k) => {
        const s = sets[k], m = Math.min(upTo(c.rank, kp), s.cap - s.n); if (m <= 0) return;
        c.at.forEach((a, i) => s.at[i].array.set(a.subarray(0, m * s.w[i]), s.n * s.w[i])); s.n += m;
      });
      for (const s of sets) { s.g.instanceCount = s.n; s.at.forEach((a, i) => { a.clearUpdateRanges(); if (s.n) { a.addUpdateRange(0, s.n * s.w[i]); a.needsUpdate = true; } }); }
      if (chunks.size > 900) for (const k of [...chunks.keys()].slice(0, 300)) chunks.delete(k);
    }
    return wait;
  }
  return { group, under, update, setAmount(v) { amount = v; }, get shown() { return sets.map((s) => s.n); }, dispose() { sheet.dispose(); } };
}

// ---- leaves for the trees that stand in towns -----------------------------------------------------------------------------
// list: the trees towns.js put down (its 'tree' and 'palm' models: gardens, avenues, graveyards), drawn with leaves once the view is close
export function makeTownTrees(W, list) {
  const group = new THREE.Group(), leafy = [new Leafy(), new Leafy(), new Leafy()], norm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
  const crown = (b, lumps, size, tall) => {                             // tall: the trees of this shape are stretched so much, and their leaves must not be
    let q = 900;
    for (const [cx, cy, cz, r, ry, n] of lumps) {
      b.blob(cx, cy, cz, r * 0.76, ry * 0.76, r * 0.76, 3, 5);
      for (let i = 0; i < n; i++, q++) {
        const y = 1 - 1.8 * (i + 0.5) / n, a = i * 2.39996, s = Math.sqrt(Math.max(0, 1 - y * y)), d = [Math.cos(a) * s, y, Math.sin(a) * s], w = size * (0.8 + 0.45 * hash2(q, 4, 3)), k = b.p.length;
        b.card([cx + d[0] * r * 0.88, (cy + d[1] * ry * 0.9) * tall, cz + d[2] * r * 0.88], [d[0] + (hash2(q, 1, 3) - 0.5), d[1] + (hash2(q, 2, 3) - 0.5) + 0.25, d[2] + (hash2(q, 3, 3) - 0.5)], [hash2(q, 5, 3) - 0.5, 1, 0], w, w, 0,
          (v) => norm(v[0] - cx * 0.5, (v[1] / tall - cy) * 0.9 + 0.15, v[2] - cz * 0.5));
        for (let c = k + 1; c < b.p.length; c += 3) b.p[c] /= tall;
      }
    }
  };
  leafy[0].tube(0.07, 0, 0.045, 0.42, 5, 0); crown(leafy[0], [[0, 0.66, 0, 0.42, 0.36, 18], [0.2, 0.48, 0.1, 0.26, 0.2, 7], [-0.19, 0.5, -0.1, 0.27, 0.2, 7]], 0.19, 1.2);
  leafy[1].tube(0.1, 0, 0.08, 0.2, 5, 0); crown(leafy[1], [[0, 0.40, 0, 0.36, 0.30, 11], [0, 0.72, 0, 0.24, 0.30, 9]], 0.20, 4.2);
  leafy[2].tube(0.04, 0, 0.028, 0.8, 5, 0, 0, 0, 0.08, 0); fronds(leafy[2], 0.08, 0.8, 0, 0.36, 10);
  const sheet = leafSheet(), mat = new THREE.ShaderMaterial({ vertexShader: LEAFY_VS, fragmentShader: LEAFY_FS, side: THREE.DoubleSide,
    uniforms: { ...W.u, uLeaf: { value: sheet }, uSym: { value: 1 }, uDens: { value: 2 } } });
  mat.userData.depthFS = LEAFY_DEPTH_FS;
  // one mesh for each shape and each 16 units of the world, skipped off screen
  const by = new Map();
  for (const { C, o, palm } of list) { const x = C[0] + o.lx, z = C[1] + o.lz, k = (palm ? 2 : o.s[1] / o.s[0] > 2 ? 1 : 0) + ':' + Math.floor(x / 16) + ':' + Math.floor(z / 16); if (!by.has(k)) by.set(k, []); by.get(k).push([x, z, o]); }
  for (const [k, l] of by) {
    const g = leafy[+k[0]].geo(), n = l.length, pos = new Float32Array(n * 3), sc = new Float32Array(n * 4), tint = new Float32Array(n * 3), b = new THREE.Box3();
    l.forEach(([x, z, o], i) => { const y = Math.max(0, W.heightAt(x, z)) + (o.yoff || 0); pos.set([x, y, z], i * 3); sc.set([o.s[0], o.yaw + i, 0, o.s[1] / o.s[0]], i * 4); tint.set(o.roof, i * 3); b.expandByPoint(new THREE.Vector3(x, y, z)); });
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3)); g.setAttribute('aSc', new THREE.InstancedBufferAttribute(sc, 4)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3)); g.instanceCount = n;
    g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 0.3; group.add(new THREE.Mesh(g, mat));
  }
  return { group, update(z) { group.visible = z < LEAF_Z; }, dispose() { sheet.dispose(); } };
}

// ---- ordinary houses in the redesigned cities' dress ----------------------------------------------------------------------
// m, o: a building towns.js is about to put down. Gives the model and painting to use in its place
export function dress(m, o, x, z) {
  if (o.x4) return m;
  const h = hash2(x * 997, z * 991, 3), h2 = hash2(x * 991, z * 997, 4), w = o.wall, lum = (w[0] + w[1] + w[2]) / 3, grey = Math.max(...w) - Math.min(...w) < 0.08;
  if (m === 'house') {
    o.x4 = [grey && lum < 0.7 ? 2 : 1, h, 0.3, 0.010 + 0.012 * h2]; o.wall = w.map((c) => c * 0.94);
    o.roof = o.roof.map((c) => c * (0.80 + 0.22 * h2));
    const big = Math.max(o.s[0], o.s[2]) > 0.24;
    if (big) { o.s = [o.s[2] * 1.05, o.s[1] * 1.15, o.s[0] * 1.35]; return 'hall'; }
    if (h2 < 0.42) return 'cottagec'; if (h2 < 0.74) { o.s = [o.s[0], o.s[1] * 1.12, o.s[2]]; return 'jetty'; } o.s = [o.s[0] * 0.95, o.s[1] * 1.3, o.s[2] * 0.95]; return 'tall';
  }
  if (m === 'keep' || m === 'tower' || m === 'wall') { o.x4 = [2, h, 0.15, 0]; if (m === 'tower') { o.s = [o.s[0], o.s[1] * 1.1, o.s[2]]; } return m; }
  return m;
}
