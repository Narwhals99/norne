// Everything drawn as a ribbon on the land: rivers, roads, borders, tunnels, ferry routes.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, LIGHT } from './util.js';

const VS = /* glsl */`
in vec2 aDir; in vec4 aRib;                       // across direction; side (-1/+1), half width, distance along, distance to a fading end
in vec2 aCap;                                     // distance to the nearer end, and how far that end runs past its last point (0 = square end)
uniform float uPx, uMinPx, uRise, uLift;
out vec3 vW; out float vU, vV, vHalf, vEnd; out vec2 vCap;
void main(){
  float wpp = length(position - cameraPosition) * uPx;               // world units one screen pixel covers here
  float hw = max(aRib.y, wpp * uMinPx * 0.5);
  vec3 w = position + vec3(aDir.x, 0.0, aDir.y) * aRib.x * hw;
  w.y += (hw - aRib.y) * uRise + uLift * wpp;                      // widened lines ride a little higher so the land never hides them
  vW = w; vU = aRib.z; vV = aRib.x; vHalf = hw; vEnd = aRib.w; vCap = aCap;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FS = /* glsl */`
precision highp float;
uniform sampler2D uLight; uniform vec2 uWorld; uniform float uZ, uAlpha, uDash, uGap, uDetail; uniform int uMode, uPass; uniform vec3 uCol, uCol2;
in vec3 vW; in float vU, vV, vHalf, vEnd; in vec2 vCap;
${NOISE}${LIGHT}
float band2(float d, float hw){ return 1.0 - smoothstep(hw * 0.5, hw, abs(d)); }
void main(){
  vec2 p = vW.xz; float edge = 1.0 - abs(vV), a = uAlpha;
  float near1 = smoothstep(0.30, 0.05, uZ);
  vec3 col;
  if (uMode == 0) {                                                  // water running downhill
    // ends are round, and the water near an end is plain and calm, so rivers that meet or part run into each other with no seam
    float run = 1.0;
    if (vCap.y > 0.0) {
      vec2 q = vec2((vCap.y - vCap.x) / vCap.y, vV); if (vCap.x < vCap.y && dot(q, q) > 1.0) discard;
      run = smoothstep(vCap.y * 1.3, vCap.y * 3.2, vCap.x);
    }
    if (uPass == 1 && run > 0.995) discard;                          // second go: only the ends, laid over the banks of the river they join
    edge = mix(1.0, edge, run);
    col = mix(uCol2, uCol, smoothstep(0.0, 0.75, edge));
    float fl = vnoise(vec2(vU * 2.4 - uTime * 0.55, vV * 2.2)) * 0.6 + vnoise(vec2(vU * 6.0 - uTime * 0.9, vV * 3.0)) * 0.4;
    col += vec3(0.17, 0.21, 0.20) * smoothstep(0.52, 0.78, fl) * near1 * run;
    col *= 0.90 + 0.10 * smoothstep(0.0, 0.3, edge);
    col = mix(vec3(0.30, 0.59, 0.59), col, smoothstep(0.1, 1.8, vEnd));           // a river meets the sea in the sea's own colour
    a *= smoothstep(0.0, 0.9, vEnd);
    if (uSty.z > 0.5) {                                              // a shore: wet sand, shallows, a broken line of foam; deeper and darker in the middle
      float rag = (vnoise(p * 26.0) - 0.5) * 0.030 + (vnoise(p * 7.0) - 0.5) * 0.045, w = (1.0 - abs(vV)) * vHalf + rag * 0.6, nr = near1 * run;
      float deep = smoothstep(0.02, min(0.16, vHalf * 0.8), w);
      vec3 rc = mix(vec3(0.33, 0.50, 0.44), vec3(0.10, 0.30, 0.38), deep);
      float rip = vnoise(vec2(vU * 26.0 - uTime * 1.1, vV * vHalf * 60.0)) * 0.6 + vnoise(vec2(vU * 60.0 - uTime * 1.9, vV * vHalf * 130.0 + 7.0)) * 0.4;
      rc *= 0.90 + 0.22 * rip; rc += vec3(0.30, 0.36, 0.38) * smoothstep(0.66, 0.80, rip) * 0.45;
      float foam = band2(w - 0.012 - 0.006 * sin(uTime * 0.8 + vU * 9.0), 0.0045) * smoothstep(0.35, 0.6, vnoise(p * 34.0 + uTime * 0.15));
      rc = mix(rc, vec3(0.88, 0.93, 0.90), foam * 0.75);
      rc = mix(vec3(0.44, 0.38, 0.27), rc, smoothstep(-0.004, 0.006, w));
      col = mix(col, rc, nr); a *= mix(1.0, smoothstep(-0.016, -0.004, w), nr);
    }
    col *= 0.86 + 0.20 * (1.0 - 0.6 * cloudShade(p));
    vec3 sh = shadeAt(vW); col = col * mix(vec3(1.0), sh, 0.8) + glint(vW, sh.r) * run;
  } else {
    if (uDash > 0.0 && fract(vU / uDash) > uGap) discard;
    vec3 lm = texture(uLight, clamp(p / uWorld, 0.0, 1.0)).rgb;
    col = mix(uCol2, uCol, smoothstep(0.0, 0.5, edge));
    if (uMode == 3 && uDetail > 0.5) {
      // cobbles: rows of stones across the street, every other row half a stone along, each stone its own shade, dark joints;
      // with uDetail 2 their rounded tops catch the light. All of it fades to the street's own colour once a stone is a few pixels
      float S = 0.0085;
      vec2 q = vec2(vU, vV * vHalf) / S;
      float row = floor(q.x), off = mod(row, 2.0) * 0.5, cy = floor(q.y + off);
      vec2 f = vec2(fract(q.x), fract(q.y + off)) - 0.5;
      float h = hash(vec2(row, cy)), h2 = hash(vec2(cy + 7.1, row * 1.3 + 2.7));
      f += (vec2(h, h2) - 0.5) * 0.12;
      vec2 e = abs(f) - vec2(0.30, 0.32) + 0.05 * h2;
      float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.1;
      float fw = max(fwidth(q.x), fwidth(q.y)) + 1e-4, k = 1.0 - smoothstep(0.3, 0.7, fw), stone = 1.0 - smoothstep(-fw, fw, d);
      vec3 cob = mix(uCol2 * 0.55, mix(uCol2, uCol, 0.35 + 0.65 * h) * (0.86 + 0.26 * h2), stone);
      if (uDetail > 1.5) cob *= 1.0 + stone * (0.30 * smoothstep(-0.24, 0.0, d) * dot(normalize(f + 1e-4), vec2(-0.6, -0.8)) + 0.07 * (1.0 - smoothstep(-0.3, -0.1, d)));
      col = mix(col, cob * mix(0.8, 1.0, smoothstep(0.0, 0.35, edge)), k);
    }
    if (uMode == 1 || uMode == 3) { col *= 0.92 + 0.16 * vnoise(p * 30.0); col *= (0.50 + 0.50 * mix(1.0, lm.r, 0.9)) * (1.0 - 0.3 * cloudShade(p)) * shadeAt(vW); a *= smoothstep(0.0, 0.25, edge); }
  }
  if (a < 0.01) discard;
  if (uPass == 2) { if (a < 0.6) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, step(0.9, vEnd)); return; }        // see deep below
  gl_FragColor = vec4(uMode == 2 ? hazeOnly(col, vW) : haze(col, vW), a);           // borders show over the fog of war
}`;

// lines: [{ p: [x, z, ...] or [x, z, y, ...], w0, w1 }]; y null means lie on the land
function ribbon(W, lines, { stride = 2, step = 0.22, width = 0.05, lift = 0.012, hug = true }) {
  const pos = [], dir = [], rib = [], cap = [], idx = [];
  for (const L of lines) {
    const src = L.p, n = src.length / stride; if (n < 2) continue;
    // resample evenly so the ribbon bends smoothly and follows the ground
    const pts = []; let acc = 0;
    for (let i = 0; i < n - 1; i++) {
      const ax = src[i * stride], az = src[i * stride + 1], bx = src[(i + 1) * stride], bz = src[(i + 1) * stride + 1];
      const ay = stride === 3 ? src[i * stride + 2] : 0, by = stride === 3 ? src[(i + 1) * stride + 2] : 0;
      const len = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(len / step));
      for (let q = 0; q < k; q++) { const t = q / k; pts.push([ax + (bx - ax) * t, az + (bz - az) * t, ay + (by - ay) * t, acc + len * t]); }
      acc += len;
      if (i === n - 2) pts.push([bx, bz, by, acc]);
    }
    const m = pts.length, base = pos.length / 3;
    for (let i = 0; i < m; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m - 1, i + 1)], c = pts[i];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz, nz = tx, t = m > 1 ? i / (m - 1) : 0;
      const half = (L.w0 !== undefined ? L.w0 + (L.w1 - L.w0) * t : width) / 2;
      let y;
      if (stride === 3) y = c[2] + lift;
      else { y = W.heightAt(c[0], c[1]); if (hug) y = Math.max(y, W.heightAt(c[0] + nx * half, c[1] + nz * half), W.heightAt(c[0] - nx * half, c[1] - nz * half)); y = Math.max(y, 0) + lift; }
      const fade = L.fade ? (acc - c[3]) * 0.9 / Math.min(0.9, acc * 0.7) : 99, atStart = c[3] < acc - c[3];
      for (const s of [-1, 1]) { pos.push(c[0], y, c[1]); dir.push(nx, nz); rib.push(s, half, c[3], fade); cap.push(atStart ? c[3] : acc - c[3], (atStart ? L.cap0 : L.cap1) || 0); }
      if (i < m - 1) { const o = base + i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 2));
  g.setAttribute('aRib', new THREE.Float32BufferAttribute(rib, 4));
  g.setAttribute('aCap', new THREE.Float32BufferAttribute(cap, 2));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  return g;
}

function crossings(roads, rivers) {
  // where a road crosses a river there is a bridge
  const cell = 4, grid = new Map(), out = [];
  const key = (x, z) => ((x / cell) | 0) + ':' + ((z / cell) | 0);
  for (const r of rivers) {
    if (r.k === 'channel') continue;
    const p = r.p, n = p.length / 3;
    for (let i = 0; i < n - 1; i++) {
      const s = { ax: p[i * 3], az: p[i * 3 + 1], bx: p[i * 3 + 3], bz: p[i * 3 + 4], y: (p[i * 3 + 2] + p[i * 3 + 5]) / 2, w: r.w0 + (r.w1 - r.w0) * (i / (n - 1)) };
      for (const k of new Set([key(s.ax, s.az), key(s.bx, s.bz), key((s.ax + s.bx) / 2, (s.az + s.bz) / 2)])) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); }
    }
  }
  for (const road of roads) {
    for (let i = 0; i < road.length - 2; i += 2) {
      const ax = road[i], az = road[i + 1], bx = road[i + 2], bz = road[i + 3];
      const seen = new Set();
      for (const k of new Set([key(ax, az), key(bx, bz), key((ax + bx) / 2, (az + bz) / 2)])) for (const s of grid.get(k) || []) {
        if (seen.has(s)) continue; seen.add(s);
        const d = (bx - ax) * (s.bz - s.az) - (bz - az) * (s.bx - s.ax); if (Math.abs(d) < 1e-9) continue;
        const t = ((s.ax - ax) * (s.bz - s.az) - (s.az - az) * (s.bx - s.ax)) / d, u = ((s.ax - ax) * (bz - az) - (s.az - az) * (bx - ax)) / d;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 0.5)) continue;
        const rl = Math.hypot(bx - ax, bz - az), sl = Math.hypot(s.bx - s.ax, s.bz - s.az);
        const sin = Math.abs(d) / (rl * sl || 1);
        out.push({ x, z, y: s.y, dx: (bx - ax) / rl, dz: (bz - az) / rl, span: Math.min(1.4, s.w / Math.max(0.45, sin)) });
      }
    }
  }
  return out;
}

export function makeLines(W) {
  const D = W.data, u = W.u, group = new THREE.Group();
  const mat = (o) => new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { ...u, uMode: { value: o.mode }, uCol: { value: new THREE.Color(...o.col) }, uCol2: { value: new THREE.Color(...(o.col2 || o.col)) },
      uAlpha: { value: 1 }, uPass: { value: o.pass || 0 }, uDetail: { value: o.detail || 0 }, uDash: { value: o.dash || 0 }, uGap: { value: o.gap || 0.5 }, uMinPx: { value: o.minPx }, uRise: { value: o.rise ?? 0.8 }, uLift: { value: o.liftPx ?? 0.5 } },
  });
  const add = (geo, m, order) => { const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = order; group.add(mesh); return mesh; };
  // rivers run on half their width past both ends and finish round, so joins and forks show no square ends; a mouth runs out under the sea and fades
  const flowing = D.rivers.filter((r) => r.k !== 'channel').map((r) => {
    const p = r.p.slice(), n = p.length / 3, a = (n - 2) * 3, b = (n - 1) * 3;
    let dx = p[b] - p[a], dz = p[b + 1] - p[a + 1]; let l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const mouth = p[b + 2] < 0.035, cap0 = r.w0 / 2, cap1 = mouth ? 0 : r.w1 / 2, e1 = mouth ? 0.3 : cap1;
    p.push(p[b] + dx * e1, p[b + 1] + dz * e1, p[b + 2]);
    dx = p[0] - p[3]; dz = p[1] - p[4]; l = Math.hypot(dx, dz) || 1;
    p.unshift(p[0] + dx / l * cap0, p[1] + dz / l * cap0, p[2]);
    return { ...r, p, fade: mouth, cap0, cap1 };
  });
  const rgeo = ribbon(W, flowing, { stride: 3, step: 0.2, lift: 0.006 }), rlook = { mode: 0, col: [0.15, 0.40, 0.52], col2: [0.30, 0.56, 0.58], minPx: 1.5, rise: 0.9, liftPx: 0.4 };
  const rivers = add(rgeo, mat(rlook), 1);
  add(rgeo, mat({ ...rlook, pass: 1 }), 1.5);
  // the finishing pass (style.js) reads depth and must not see through the water, so the rivers' depth goes in after their colour
  const deep = add(rgeo, mat({ ...rlook, pass: 2 }), 1.6); deep.visible = false;
  // of colour only the alpha is written: 0 where a river runs into the sea, which tells the outlines to leave the seam alone
  Object.assign(deep.material, { depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor });
  const asLines = (arr) => arr.map((p) => ({ p }));
  const roads = add(ribbon(W, asLines(D.roads.concat(D.iroads)), { width: 0.055, step: 0.16 }), mat({ mode: 1, col: [0.80, 0.68, 0.48], col2: [0.55, 0.44, 0.30], minPx: 1.4 }), 3);
  const wadis = add(ribbon(W, asLines(D.wadis), { width: 0.10, step: 0.2, lift: 0.008 }), mat({ mode: 1, col: [0.70, 0.56, 0.40], col2: [0.62, 0.50, 0.36], minPx: 1.0 }), 2);
  const borders = add(ribbon(W, asLines(D.borders), { width: 0.04, step: 0.3, lift: 0.03, hug: false }), mat({ mode: 2, col: [0.36, 0.10, 0.07], minPx: 1.6, dash: 1, gap: 0.55, liftPx: 1.5 }), 4);
  const tunnels = add(ribbon(W, asLines(D.tunnels), { width: 0.05, step: 0.3, lift: 0.03, hug: false }), mat({ mode: 2, col: [0.16, 0.13, 0.12], minPx: 1.6, dash: 1, gap: 0.5, liftPx: 1.5 }), 4);
  const routes = add(ribbon(W, asLines(D.routes).map((l) => ({ p: l.p })), { width: 0.05, step: 0.3, lift: 0.02, hug: false }), mat({ mode: 2, col: [0.93, 0.95, 0.90], minPx: 1.3, dash: 1, gap: 0.45, liftPx: 0.3 }), 4);
  const bridges = crossings(D.roads, D.rivers);
  // streets inside the cities that have a borough plan (made once the cities are laid out); a city with a look of its own lays
  // cobbled streets of several widths ({ p, w0, w1 }). detail (graphics level): 0 a plain band, 1 laid stones, 2 lit stones
  let streets = null; const cobbles = [];
  function addStreets(list, cob = [], look = null, detail = 2) {
    if (list.length) streets = add(ribbon(W, asLines(list), { width: 0.042, step: 0.14 }), mat({ mode: 1, col: [0.78, 0.69, 0.52], col2: [0.60, 0.50, 0.36], minPx: 0.6 }), 3);
    // one ribbon per colour of stone (a strip may carry its own city's, c: [middle, edge])
    const by = new Map(); for (const c of cob) { const k = c.c ? c.c.join() : ''; if (!by.has(k)) by.set(k, []); by.get(k).push(c); }
    for (const list of by.values()) {
      const lk = list[0].c || look;
      const m = add(ribbon(W, list, { step: 0.05 }), mat({ mode: 3, detail, col: (lk || [[0.46, 0.42, 0.37]])[0], col2: (lk || [0, [0.31, 0.28, 0.24]])[1], minPx: 0.5 }), 3);
      m.geometry.computeBoundingSphere(); m.geometry.boundingSphere.radius += 0.3; m.frustumCulled = true;    // one city's streets: skipped off screen
      cobbles.push(m);
    }
  }
  function update(z) {
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    roads.material.uniforms.uAlpha.value = 1 - ss(0.10, 0.20, z); roads.visible = z < 0.20;
    for (const st of [streets, ...cobbles]) if (st) { st.material.uniforms.uAlpha.value = 0.9 * (1 - ss(0.022, 0.04, z)); st.visible = z < 0.04; }
    wadis.material.uniforms.uAlpha.value = 0.8 * (1 - ss(0.14, 0.30, z)); wadis.visible = z < 0.30;
    const dash = (px) => Math.max(0.25, px * 2 ** Math.round(Math.log2(Math.max(z, 1e-4) / 0.05)) * 0.05);
    borders.material.uniforms.uAlpha.value = 0.75 * ss(0.012, 0.035, z); borders.visible = z > 0.012; borders.material.uniforms.uDash.value = dash(9);
    tunnels.material.uniforms.uAlpha.value = 0.75 * (1 - ss(0.10, 0.2, z)); tunnels.visible = z < 0.2; tunnels.material.uniforms.uDash.value = dash(7);
    routes.material.uniforms.uAlpha.value = 0.7 * (1 - ss(0.16, 0.34, z)); routes.visible = z < 0.34; routes.material.uniforms.uDash.value = dash(8);
  }
  return { group, update, bridges, addStreets, deep };
}
