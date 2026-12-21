// Forests. Far away a few big trees stand for a whole wood, as on a drawn map; closer in they multiply and shrink to true size.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, LIGHT, hash2, clamp } from './util.js';

const CELL = 7.5, SP = 0.2;

// ---- tiny model builder (flat shaded triangles; part 0 trunk, 1 leaves, 2 pale trunk) ------------------------------------------
export class Build {
  constructor() { this.p = []; this.n = []; this.k = []; }
  tri(a, b, c, part) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(...a, ...b, ...c); this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz); this.k.push(part, part, part);
  }
  quad(a, b, c, d, part) { this.tri(a, b, c, part); this.tri(a, c, d, part); }
  // a tube or cone round the y axis from (r0 at y0) to (r1 at y1); centre can lean
  tube(r0, y0, r1, y1, seg, part, ox0 = 0, oz0 = 0, ox1 = 0, oz1 = 0, rot = 0) {
    for (let i = 0; i < seg; i++) {
      const a0 = rot + i / seg * Math.PI * 2, a1 = rot + (i + 1) / seg * Math.PI * 2;
      const A = [ox0 + Math.cos(a0) * r0, y0, oz0 + Math.sin(a0) * r0], B = [ox0 + Math.cos(a1) * r0, y0, oz0 + Math.sin(a1) * r0];
      const C = [ox1 + Math.cos(a1) * r1, y1, oz1 + Math.sin(a1) * r1], Dd = [ox1 + Math.cos(a0) * r1, y1, oz1 + Math.sin(a0) * r1];
      if (r1 < 1e-4) this.tri(A, C, B, part); else if (r0 < 1e-4) this.tri(A, Dd, C, part); else this.quad(A, Dd, C, B, part);
    }
  }
  disc(r, y, seg, part, up = true, rot = 0) {
    for (let i = 0; i < seg; i++) {
      const a0 = rot + i / seg * Math.PI * 2, a1 = rot + (i + 1) / seg * Math.PI * 2;
      const A = [Math.cos(a0) * r, y, Math.sin(a0) * r], B = [Math.cos(a1) * r, y, Math.sin(a1) * r];
      if (up) this.tri([0, y, 0], B, A, part); else this.tri([0, y, 0], A, B, part);
    }
  }
  box(x0, y0, z0, x1, y1, z1, part, bottom = false) {
    const v = (x, y, z) => [x, y, z];
    this.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), part);
    this.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), part);
    this.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), part);
    this.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), part);
    this.quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), part);
    if (bottom) this.quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), part);
  }
  // a lumpy ball (icosahedron) for a crown of leaves
  blob(cx, cy, cz, rx, ry, rz, part, seed = 1) {
    const t = (1 + Math.sqrt(5)) / 2;
    const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const P = V.map((v, i) => { const l = Math.hypot(...v), j = 0.82 + 0.36 * hash2(i, seed, 7); return [cx + v[0] / l * rx * j, cy + v[1] / l * ry * j, cz + v[2] / l * rz * j]; });
    for (const f of F) this.tri(P[f[0]], P[f[1]], P[f[2]], part);
  }
  geo() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.k, 1));
    return g;
  }
}

function models() {
  const m = [];
  let b = new Build();                                            // 0 pine or spruce
  b.tube(0.035, 0, 0.028, 0.14, 5, 0);
  b.tube(0.17, 0.09, 0.0, 0.34, 7, 1); b.tube(0.135, 0.22, 0.0, 0.46, 7, 1, 0, 0, 0, 0, 0.4); b.tube(0.095, 0.36, 0.0, 0.58, 6, 1, 0, 0, 0, 0, 0.8);
  m.push(b);
  b = new Build();                                                // 1 broadleaf
  b.tube(0.034, 0, 0.026, 0.2, 5, 0);
  b.blob(0, 0.33, 0, 0.16, 0.14, 0.16, 1, 3); b.blob(0.08, 0.26, 0.04, 0.10, 0.09, 0.10, 1, 5);
  m.push(b);
  b = new Build();                                                // 2 redwood
  b.tube(0.06, 0, 0.034, 0.62, 6, 0);
  b.tube(0.17, 0.42, 0.0, 0.80, 7, 1); b.tube(0.14, 0.60, 0.0, 0.98, 7, 1, 0, 0, 0, 0, 0.5); b.tube(0.09, 0.82, 0.0, 1.14, 6, 1, 0, 0, 0, 0, 0.9);
  m.push(b);
  b = new Build();                                                // 3 palm
  b.tube(0.026, 0, 0.022, 0.16, 4, 0, 0, 0, 0.03, 0); b.tube(0.022, 0.16, 0.018, 0.32, 4, 0, 0.03, 0, 0.075, 0.01);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a), ox = 0.075, oz = 0.01, top = 0.33, px = -s * 0.045, pz = c * 0.045;
    const A = [ox, top, oz], M1 = [ox + c * 0.12 + px, top + 0.035, oz + s * 0.12 + pz], M2 = [ox + c * 0.12 - px, top + 0.035, oz + s * 0.12 - pz], E = [ox + c * 0.25, top - 0.07, oz + s * 0.25];
    b.tri(A, M1, M2, 1); b.tri(M1, E, M2, 1); b.tri(A, M2, M1, 1); b.tri(M1, M2, E, 1);
  }
  m.push(b);
  b = new Build();                                                // 4 willow
  b.tube(0.04, 0, 0.03, 0.15, 5, 0);
  b.blob(0, 0.26, 0, 0.165, 0.09, 0.165, 1, 9); b.tube(0.175, 0.08, 0.14, 0.25, 8, 1);
  m.push(b);
  b = new Build();                                                // 5 birch
  b.tube(0.022, 0, 0.016, 0.26, 5, 2);
  b.blob(0, 0.35, 0, 0.12, 0.15, 0.12, 1, 11);
  m.push(b);
  return m.map((x) => x);
}

const VS = /* glsl */`
in vec3 aPos; in vec4 aSc; in vec3 aTint; in float aPart;
uniform highp sampler2D uH; uniform sampler2D uLight; uniform vec2 uWorld; uniform float uSym, uDens;
out vec3 vW, vN, vCol; out vec2 vLm; out float vY;
void main(){
  float grow = clamp((uDens - aSc.z) / (0.14 * uDens), 0.0, 1.0);
  float s = aSc.x * uSym * grow, cy = cos(aSc.y), sy = sin(aSc.y);
  mat2 r = mat2(cy, -sy, sy, cy);
  vec3 p = position; p.xz = r * p.xz; p *= s; p.y *= aSc.w;
  vec3 n = normal; n.xz = r * n.xz;
  vW = aPos + p; vN = n; vY = position.y;
  vLm = texture(uLight, aPos.xz / uWorld).rg;
  vCol = aPart < 0.5 ? vec3(0.30, 0.21, 0.14) : aPart < 1.5 ? aTint : vec3(0.86, 0.84, 0.78);
  if (aPart > 0.5 && aPart < 1.5) vCol *= 0.72 + 0.62 * clamp(position.y * 1.6, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const FS = /* glsl */`
precision highp float;
in vec3 vW, vN, vCol; in vec2 vLm; in float vY;
${NOISE}${LIGHT}
void main(){
  vec3 n = normalize(vN + vec3(0.0, 0.35, 0.0));
  vec3 col = lit(vCol, n, mix(1.0, vLm.r, 0.85), mix(1.0, vLm.g, 0.5), vW);
  gl_FragColor = vec4(haze(col, vW), 1.0);
}`;

// which tree grows where: [type, r, g, b] choices per region, picked by a random number
function pick(W, x, z, r) {
  const reg = W.regionAt(x, z);
  switch (reg) {
    case 1: return [3, 0.36, 0.50, 0.20];
    case 2: return r < 0.8 ? [1, 0.40, 0.48, 0.22] : [1, 0.33, 0.44, 0.20];
    case 3: return r < 0.84 ? [0, 0.15, 0.33, 0.22] : [1, 0.24, 0.42, 0.19];
    case 4: return [0, 0.14, 0.29, 0.21];
    case 5: return r < 0.72 ? [1, 0.13, 0.41, 0.15] : r < 0.9 ? [3, 0.22, 0.50, 0.18] : [1, 0.20, 0.47, 0.12];
    case 6: return r < 0.55 ? [4, 0.34, 0.42, 0.22] : r < 0.85 ? [0, 0.22, 0.31, 0.19] : [1, 0.28, 0.38, 0.18];
    case 7: return r < 0.68 ? [2, 0.19, 0.35, 0.17] : r < 0.86 ? [0, 0.16, 0.31, 0.18] : [1, 0.24, 0.38, 0.15];
    case 8: { const g = W.groveAt(x, z); return g === 1 ? [4, 0.50, 0.60, 0.30] : g === 2 ? [5, 0.62, 0.68, 0.32] : g === 3 ? [1, 0.24, 0.41, 0.17] : [1, 0.34, 0.50, 0.21]; }
    case 9: return [0, 0.21, 0.35, 0.28];
    case 10: return r < 0.6 ? [3, 0.25, 0.52, 0.20] : [1, 0.28, 0.54, 0.24];
    default: return [1, 0.34, 0.50, 0.21];
  }
}

// clear: [x, z, radius] spots where nothing may grow (buildings)
export function makeTrees(W, maxTrees, clear = [], leafy = null) {
  const u = W.u, group = new THREE.Group();
  const GC = 0.8, held = new Map();
  for (const c of clear) {
    const r = c[2] + 0.35;
    for (let a = Math.floor((c[0] - r) / GC); a <= Math.floor((c[0] + r) / GC); a++) for (let b = Math.floor((c[1] - r) / GC); b <= Math.floor((c[1] + r) / GC); b++) { const k = a * 4096 + b; if (!held.has(k)) held.set(k, []); held.get(k).push(c); }
  }
  // is a tree whose crown is this wide standing on a building?
  const built = (x, z, crown) => { const l = held.get(Math.floor(x / GC) * 4096 + Math.floor(z / GC)); if (l) for (const c of l) if (Math.hypot(x - c[0], z - c[1]) < c[2] + crown) return true; return false; };
  const uniforms = { ...u, uSym: { value: 1 }, uDens: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms });
  const kinds = models().map((b) => {
    const g = b.geo();
    const pos = new THREE.InstancedBufferAttribute(new Float32Array(maxTrees * 3), 3), sc = new THREE.InstancedBufferAttribute(new Float32Array(maxTrees * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(maxTrees * 3), 3);
    for (const a of [pos, sc, tint]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPos', pos); g.setAttribute('aSc', sc); g.setAttribute('aTint', tint); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; group.add(mesh);
    return { g, pos, sc, tint, n: 0, tris: b.p.length / 9, mesh };
  });
  // EXPERIMENT (style.js): the same trees with crowns of leaves, drawn instead when the view is close enough to see them
  if (leafy) {
    const lm = new THREE.ShaderMaterial({ vertexShader: leafy.vs, fragmentShader: leafy.fs, uniforms: { ...uniforms, uLeaf: { value: leafy.sheet } }, side: THREE.DoubleSide });
    lm.userData.depthFS = leafy.depthFS;
    leafy.models.forEach((b, i) => {
      if (!b) return; const k = kinds[i], g = b.geo(); g.setAttribute('aPos', k.pos); g.setAttribute('aSc', k.sc); g.setAttribute('aTint', k.tint); g.instanceCount = 0;
      k.near = new THREE.Mesh(g, lm); k.near.frustumCulled = false; k.near.visible = false; group.add(k.near);
    });
  }
  const NXc = Math.ceil(W.w / CELL), NZc = Math.ceil(W.h / CELL), N = Math.round(CELL / SP);
  const cells = new Array(NXc * NZc).fill(null);
  // a quick look at how wooded each cell is, so empty ones cost nothing
  const wooded = new Float32Array(NXc * NZc);
  for (let j = 0; j < NZc; j++) for (let i = 0; i < NXc; i++) { let s = 0; for (let b = 0; b < 6; b++) for (let a = 0; a < 6; a++) s += W.forestAt((i + (a + 0.5) / 6) * CELL, (j + (b + 0.5) / 6) * CELL); wooded[j * NXc + i] = s / 36; }

  function grow(ci, cj, maxT) {
    const list = [], x0 = ci * CELL, z0 = cj * CELL;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const gi = ci * N + i, gj = cj * N + j;
      const t = hash2(gi, gj, 1); if (t >= maxT) continue;
      const x = x0 + (i + 0.15 + 0.7 * hash2(gi, gj, 2)) * SP, z = z0 + (j + 0.15 + 0.7 * hash2(gi, gj, 3)) * SP;
      if (x >= W.w || z >= W.h) continue;
      if (W.fogAt && !W.fogAt(x, z)) continue;                      // none grow under the fog of war
      const f = W.forestAt(x, z); if (f < 0.012 || hash2(gi, gj, 4) > Math.pow(f, 0.8) * 0.82) continue;
      const y = W.heightAt(x, z); if (y < 0.035) continue;
      const k = pick(W, x, z, hash2(gi, gj, 5)), v = hash2(gi, gj, 6), big = hash2(gi, gj, 8);
      const sc = (0.72 + 0.5 * v) * (big > 0.96 ? 1.35 : 1), sh = 0.82 + 0.36 * hash2(gi, gj, 9);
      if (built(x, z, 0.02 + 0.11 * sc)) continue;
      const br = 0.82 + 0.36 * v, hue = (hash2(gi, gj, 10) - 0.5) * 0.14;
      list.push([t, k[0], x, y - 0.006, z, sc, hash2(gi, gj, 7) * 6.283, sh, k[1] * br * (1 + hue), k[2] * br, k[3] * br * (1 - hue)]);
    }
    list.sort((a, b) => a[0] - b[0]);
    const n = list.length, d = new Float32Array(n * 11);
    for (let q = 0; q < n; q++) d.set(list[q], q * 11);
    return { d, n, maxT };
  }

  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3();
  let lastKey = '', shown = 0, queue = [], budget = maxTrees;
  function update(camera, z, target, phone) {
    // symbol size: a tree never shrinks below about 10 px on screen, and the count falls to match
    const sym = Math.max(1, (phone ? 10 : 8.5) * z / 0.3);
    let dens = Math.min(1, 1.6 / (sym * sym));
    uniforms.uSym.value = sym;
    u.uTrees.value = clamp((dens - 0.25) / 0.6, 0, 1);
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const vis = []; let est = 0;
    for (let j = 0; j < NZc; j++) for (let i = 0; i < NXc; i++) {
      const w = wooded[j * NXc + i]; if (w < 0.004) continue;
      box.min.set(i * CELL - 1, 0, j * CELL - 1); box.max.set((i + 1) * CELL + 1, 9, (j + 1) * CELL + 1);
      if (!fr.intersectsBox(box)) continue;
      vis.push(j * NXc + i); est += w * N * N * 0.9;
    }
    if (est * dens > budget) dens *= budget / (est * dens);
    uniforms.uDens.value = dens;
    const want = Math.min(1, dens * 1.25 + 0.002);
    // grow cells that are missing or too thin, nearest first, a few each frame
    const need = [];
    for (const c of vis) { const cell = cells[c]; if (!cell || cell.maxT < Math.min(1, dens * 1.02)) need.push(c); }
    if (need.length) {
      need.sort((a, b) => Math.hypot((a % NXc + 0.5) * CELL - target.x, (Math.floor(a / NXc) + 0.5) * CELL - target.z) - Math.hypot((b % NXc + 0.5) * CELL - target.x, (Math.floor(b / NXc) + 0.5) * CELL - target.z));
      const t0 = performance.now(), budgetMs = phone ? 3 : 7;           // a phone grows its forests over more frames, so each one stays quick
      for (const c of need) { cells[c] = grow(c % NXc, Math.floor(c / NXc), want); if (performance.now() - t0 > budgetMs) break; }
    }
    const key = vis.length + ':' + vis[0] + ':' + vis[vis.length - 1] + ':' + dens.toFixed(3) + ':' + need.length + ':' + vis.reduce((s, c) => (s * 31 + c) | 0, 7);
    const close = leafy && leafy.on !== false && z < 0.0165; for (const k of kinds) if (k.near) { k.near.visible = close; k.mesh.visible = !close; }
    if (key === lastKey && !need.length) return;
    lastKey = key;
    for (const k of kinds) k.n = 0;
    const lim = dens * 1.0;
    for (const c of vis) {
      const cell = cells[c]; if (!cell) continue;
      const d = cell.d;
      for (let q = 0; q < cell.n; q++) {
        const o = q * 11; if (d[o] >= lim) break;
        const k = kinds[d[o + 1]]; if (k.n >= maxTrees) continue;
        const i = k.n++;
        k.pos.array[i * 3] = d[o + 2]; k.pos.array[i * 3 + 1] = d[o + 3]; k.pos.array[i * 3 + 2] = d[o + 4];
        k.sc.array[i * 4] = d[o + 5]; k.sc.array[i * 4 + 1] = d[o + 6]; k.sc.array[i * 4 + 2] = d[o]; k.sc.array[i * 4 + 3] = d[o + 7];
        k.tint.array[i * 3] = d[o + 8]; k.tint.array[i * 3 + 1] = d[o + 9]; k.tint.array[i * 3 + 2] = d[o + 10];
      }
    }
    shown = 0;
    for (const k of kinds) {
      k.g.instanceCount = k.n; shown += k.n; if (k.near) k.near.geometry.instanceCount = k.n;
      for (const a of [k.pos, k.sc, k.tint]) { a.addUpdateRange(0, k.n * a.itemSize); a.needsUpdate = true; }
    }
    return need.length > 0;
  }
  return { group, update, setBudget(n) { budget = Math.min(n, maxTrees); lastKey = ''; }, regrow() { cells.fill(null); lastKey = ''; }, get shown() { return shown; }, get busy() { return queue.length > 0; } };
}
