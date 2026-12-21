// The land, the sea around it, the parchment the sea fades into, and the lake up on the mesa.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, LIGHT, loadBitmap, pixels, clamp } from './util.js';

const TILE = 15, NX = 16, NZ = 14, SEGS = [128, 64, 32, 16, 8];

// src: the folder the baked files are in ('data/'), or a function that gives each file's address or Blob by name
export async function loadWorld(src, onStep) {
  const step = (n) => onStep && onStep(n);
  const at = typeof src === 'function' ? src : (name) => src + name;
  const blobOf = async (name) => { const f = await at(name); return f instanceof Blob ? f : (await fetch(f)).blob(); };
  const data = JSON.parse(await (await blobOf('world.json')).text()); step(1);
  const W = { data, w: data.w, h: data.h };
  // heights: 16 bit in the red and green bytes of a PNG
  const hb = await loadBitmap(await blobOf('height.png')); step(2);
  const hp = pixels(hb); const hw = hp.width, hh = hp.height, n = hw * hh;
  const H = new Float32Array(n), half = new Uint16Array(n);
  const k = (data.hmax - data.hmin) / 65535, d = hp.data;
  for (let i = 0, j = 0; i < n; i++, j += 4) { const v = data.hmin + ((d[j] << 8) | d[j + 1]) * k; H[i] = v; half[i] = THREE.DataUtils.toHalfFloat(v); }
  W.H = H; W.hw = hw; W.hh = hh;
  const ht = new THREE.DataTexture(half, hw, hh, THREE.RedFormat, THREE.HalfFloatType);
  ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.wrapS = ht.wrapT = THREE.ClampToEdgeWrapping; ht.needsUpdate = true;
  step(3);
  const tex = async (name, keep) => {
    const b = await loadBitmap(await blobOf(name));
    const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
    return keep ? [t, pixels(b)] : [t, null];
  };
  const [ground] = await tex('ground.jpg'); step(4);
  const [m1, m1px] = await tex('mask1.png', true);
  const [m2] = await tex('mask2.png'); step(5);
  const [canopy] = await tex('canopy.jpg');
  const [light] = await tex('light.jpg'); step(6);
  const rb = await loadBitmap(await blobOf('regions.png')); const rp = pixels(rb);
  W.tex = { h: ht, ground, m1, m2, canopy, light };
  if (data.flagSheet) {                                                // flags at the city gates (flags.js); an older bake has none
    try { [W.tex.flags] = await tex('flags.jpg'); } catch (e) { delete data.flagSheet; }
  }
  W.m1 = m1px; W.reg = rp; step(7);

  // bilinear height, the same way the graphics card reads the texture
  W.heightAt = (x, z) => {
    let fx = x / W.w * hw - 0.5, fz = z / W.h * hh - 0.5;
    fx = clamp(fx, 0, hw - 1.001); fz = clamp(fz, 0, hh - 1.001);
    const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, o = j * hw + i;
    return (H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + hw] * (1 - a) + H[o + hw + 1] * a) * b;
  };
  const maskAt = (img, ch) => (x, z) => {
    const px = clamp((x / W.w * img.width) | 0, 0, img.width - 1), pz = clamp((z / W.h * img.height) | 0, 0, img.height - 1);
    return img.data[(pz * img.width + px) * 4 + ch];
  };
  W.forestAt = (x, z) => maskAt(m1px, 0)(x, z) / 255;
  W.farmAt = (x, z) => maskAt(m1px, 1)(x, z) / 255;
  W.regionAt = (x, z) => Math.round(maskAt(rp, 0)(x, z) / 20);       // index into data.regions
  W.groveAt = (x, z) => Math.round(maskAt(rp, 1)(x, z) / 60);        // 1 willow, 2 birch, 3 oak
  W.mesaAt = (x, z) => maskAt(rp, 2)(x, z) / 255;

  W.u = {                                                              // uniforms every material shares
    uWorld: { value: new THREE.Vector2(W.w, W.h) }, uH: { value: ht }, uLight: { value: light },
    uSun: { value: new THREE.Vector3(-0.72, 0.62, 0.30).normalize() }, uCam: { value: new THREE.Vector3() },
    uFog: { value: new THREE.Vector2(100, 900) }, uHaze: { value: new THREE.Color(0.80, 0.77, 0.68) },
    uTime: { value: 0 }, uZ: { value: 0.3 }, uPx: { value: 1 }, uTrees: { value: 0 },
    // Max only (sun.js): stronger light, sun rays, glints; the sun's shadows. All off below Max
    uMax: { value: new THREE.Vector4() }, uSty: { value: new THREE.Vector4() }, uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() },
    uShadowP: { value: new THREE.Vector4() },
    // fog of war (fow.js, a draft): the mask, x on, yz the world's size; the heights again under a name of its own
    uFow: { value: null }, uFowP: { value: new THREE.Vector4() }, uFowH: { value: ht },
  };
  return W;
}

// ---- land ----------------------------------------------------------------------------------------------------------------
function gridGeo(n) {
  const side = n + 1, pos = [], idx = [];
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) pos.push(i / n * TILE, 0, j / n * TILE);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * side + i; idx.push(a, a + side, a + 1, a + 1, a + side, a + side + 1); }
  // a skirt hangs from the rim so neighbours of a different detail level never show a gap
  const rim = [];
  for (let i = 0; i < side; i++) rim.push(i);
  for (let j = 1; j < side; j++) rim.push(j * side + n);
  for (let i = n - 1; i >= 0; i--) rim.push(n * side + i);
  for (let j = n - 1; j >= 0; j--) rim.push(j * side);
  const first = pos.length / 3;
  for (const r of rim) pos.push(pos[r * 3], 1, pos[r * 3 + 2]);
  for (let q = 0; q < rim.length - 1; q++) { const a = rim[q], b = rim[q + 1], c = first + q, e = first + q + 1; idx.push(a, c, b, b, c, e); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(new THREE.Uint16BufferAttribute(idx, 1));
  const tiles = new THREE.InstancedBufferAttribute(new Float32Array(NX * NZ * 2), 2); tiles.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aTile', tiles); g.instanceCount = 0;
  return g;
}

const LAND_VS = /* glsl */`
in vec2 aTile; uniform highp sampler2D uH; uniform vec2 uWorld; uniform float uSkirt; out vec3 vW;
void main(){
  vec2 xz = position.xz + aTile;
  float h = textureLod(uH, clamp(xz / uWorld, 0.0, 1.0), 0.0).r - position.y * uSkirt;
  vW = vec3(xz.x, h, xz.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const LAND_FS = /* glsl */`
precision highp float;
uniform highp sampler2D uH; uniform sampler2D uGround, uM1, uM2, uCanopy, uLight; uniform vec2 uWorld; uniform float uZ, uTrees;
in vec3 vW;
${NOISE}${LIGHT}
void main(){
  if (vW.y < -0.45) discard;                                   // the deep sea floor is never seen
  vec2 p = vW.xz, uv = clamp(p / uWorld, 0.0, 1.0), e = vec2(1.0 / 2048.0, 1.0 / 1707.0);
  float hl = texture(uH, uv - vec2(e.x, 0.0)).r, hr = texture(uH, uv + vec2(e.x, 0.0)).r;
  float hu = texture(uH, uv - vec2(0.0, e.y)).r, hd = texture(uH, uv + vec2(0.0, e.y)).r;
  vec3 n = normalize(vec3(hl - hr, 2.0 * uWorld.x * e.x, hu - hd));
  float slope = 1.0 - n.y;
  vec3 m1 = texture(uM1, uv).rgb, m2 = texture(uM2, uv).rgb, lm = texture(uLight, uv).rgb;
  vec3 col = texture(uGround, uv).rgb;
  float near1 = smoothstep(0.30, 0.05, uZ), near2 = smoothstep(0.05, 0.010, uZ), far = smoothstep(0.07, 0.30, uZ);
  float d1 = fbm(p * 1.3), d2 = fbm(p * 7.0);
  col *= 0.90 + 0.20 * d1;
  col *= mix(1.0, 0.86 + 0.28 * d2, near1);
  if (near2 > 0.001) {
    col *= mix(1.0, 0.91 + 0.18 * vnoise(p * 38.0), near2);
    col *= mix(1.0, 0.90 + 0.20 * vnoise(p * 130.0), near2 * 0.7);
  }

  if (uSty.x > 0.5) {                                              // broad dabs of warmer, cooler, drier and lusher green instead of an even fuzz
    float w1 = vnoise(p * 0.9 + 4.0), w2 = vnoise(p * 2.9 + 11.0), w3 = vnoise(vec2(p.x * 17.0 + p.y * 6.0, p.y * 27.0 - p.x * 4.0) + 3.0 * w2);
    vec3 g0 = texture(uGround, uv).rgb * (0.95 + 0.10 * d1);
    float lush = smoothstep(0.0, 0.07, g0.g - max(g0.r, g0.b));          // sand, snow and bare rock keep to their own colour
    g0 = mix(g0, g0 * mix(vec3(1.04, 1.0, 0.94), vec3(1.20, 1.08, 0.72), lush), smoothstep(0.50, 0.85, w1) * 0.75);
    g0 = mix(g0, g0 * mix(vec3(0.93, 0.93, 0.94), vec3(0.76, 0.94, 0.86), lush), smoothstep(0.55, 0.85, w2) * 0.65);
    g0 *= mix(0.975, 0.93, lush) + mix(0.05, 0.14, lush) * smoothstep(0.35, 0.65, w3);
    g0 = mix(g0, mix(g0, vec3(0.52, 0.43, 0.30), 0.55), smoothstep(0.74, 0.86, w2 * 0.6 + vnoise(p * 9.0) * 0.4) * lush);     // bare patches
    col = mix(col, g0, smoothstep(0.016, 0.006, uZ));                 // close in only: from further off the strokes would read as camouflage
  }
  // ploughed land round the towns: a patchwork of crops with hedges between
  float farm = m1.g;
  if (farm > 0.02) {
    vec2 q = p * 2.7; q += 0.42 * vec2(vnoise(q * 0.6), vnoise(q * 0.6 + 7.3));
    vec2 id = floor(q), f = fract(q); float r = hash(id);
    vec3 crop = r < 0.30 ? vec3(0.80, 0.69, 0.34) : r < 0.55 ? vec3(0.50, 0.60, 0.27) : r < 0.80 ? vec3(0.60, 0.47, 0.29) : vec3(0.40, 0.54, 0.25);
    float hedge = smoothstep(0.0, 0.07, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    float fur = 0.93 + 0.07 * sin((r > 0.5 ? q.x : q.y) * 44.0);
    vec3 fc = mix(vec3(0.60, 0.58, 0.31), crop * mix(1.0, fur, near2) * mix(0.62, 1.0, hedge), near1);
    col = mix(col, fc, farm * 0.92);
  }
  // high ground: snow lies where it can, bare rock shows on the steep faces
  float steep = smoothstep(0.13, 0.33, slope + (d2 - 0.5) * 0.10);
  vec3 rockc = mix(vec3(0.47, 0.44, 0.41), vec3(0.35, 0.33, 0.31), d2);
  col = mix(col, rockc, m2.b * steep * 0.92);
  col = mix(col, vec3(0.90, 0.92, 0.96), m2.b * (1.0 - steep) * 0.7);
  col *= 1.0 + m2.g * 0.10 * sin(vW.y * 13.0 + d1 * 6.0) * smoothstep(0.08, 0.3, slope) * near1;
  // marsh pools
  float wet = m1.b;
  if (wet > 0.01 && near1 > 0.001) {
    float pool = smoothstep(0.60, 0.67, vnoise(p * 2.6) * 0.7 + d2 * 0.3 + (wet - 0.6) * 0.25) * wet * near1;
    col = mix(col, vec3(0.20, 0.31, 0.31), pool * 0.85);
    n = normalize(mix(n, vec3(0.0, 1.0, 0.0), pool));
  }
  // forests: from far off a clumpy roof of leaves, close up the darker floor the trees stand on
  float fm = smoothstep(0.30, 0.55, m1.r + (d2 - 0.5) * 0.45 * near1);
  if (fm > 0.01) {
    vec3 can = texture(uCanopy, uv).rgb;
    vec2 a = p * 2.4, b = p * 8.5;
    float c0 = mix(vnoise(a), vnoise(b), near1);
    float cx = mix(vnoise(a + vec2(0.3, 0.0)), vnoise(b + vec2(0.3, 0.0)), near1), cz = mix(vnoise(a + vec2(0.0, 0.3)), vnoise(b + vec2(0.0, 0.3)), near1);
    vec3 fc = mix(can * (0.76 + 0.48 * c0), can * 0.66 * (0.85 + 0.3 * d2), uTrees);
    col = mix(col, fc, fm);
    n = normalize(n + vec3(c0 - cx, 0.0, c0 - cz) * 1.7 * fm * (1.0 - 0.85 * uTrees));
  }
  // dune ripples, wet sand at the water's edge
  if (m2.r > 0.01 && near2 > 0.001) n = normalize(n + vec3(sin(p.x * 31.0 + d1 * 19.0), 0.0, cos(p.y * 9.0 + d1 * 13.0)) * 0.07 * m2.r * near2);
  col = mix(col, col * vec3(0.80, 0.78, 0.72), smoothstep(0.07, 0.0, vW.y) * 0.7);
  col = lit(col, n, mix(1.0, lm.r, 0.9), lm.g, vW);
  // seen from far off it is still a painted map: an inked coast and calmer colours
  float ink = (1.0 - smoothstep(0.0, 0.04 + uZ * 0.22, abs(vW.y - 0.012))) * far;
  col = mix(col, vec3(0.21, 0.15, 0.10), ink * 0.5);
  float g = dot(col, vec3(0.30, 0.55, 0.15));
  col = mix(col, mix(vec3(g), col, 0.80) * vec3(1.05, 1.0, 0.90), far * 0.55);
  gl_FragColor = vec4(haze(col, vW), 1.0);
}`;

export function makeLand(W) {
  const u = W.u, t = W.tex;
  const mat = new THREE.ShaderMaterial({
    vertexShader: LAND_VS, fragmentShader: LAND_FS, side: THREE.DoubleSide,
    uniforms: { ...u, uGround: { value: t.ground }, uM1: { value: t.m1 }, uM2: { value: t.m2 }, uCanopy: { value: t.canopy }, uSkirt: { value: 0.5 } },
  });
  const group = new THREE.Group();
  const lods = SEGS.map((n) => { const m = new THREE.Mesh(gridGeo(n), mat); m.frustumCulled = false; group.add(m); return m; });
  // what each tile needs for culling and picking a detail level
  const tiles = [];
  const step = Math.max(1, Math.floor(W.hw / (NX * 32)));
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    let lo = 1e9, hi = -1e9;
    const x0 = Math.floor(i * TILE / W.w * W.hw), x1 = Math.min(W.hw - 1, Math.ceil((i + 1) * TILE / W.w * W.hw));
    const z0 = Math.floor(j * TILE / W.h * W.hh), z1 = Math.min(W.hh - 1, Math.ceil((j + 1) * TILE / W.h * W.hh));
    for (let z = Math.min(z0, W.hh - 1); z <= z1; z += step) for (let x = Math.min(x0, W.hw - 1); x <= x1; x += step) { const v = W.H[z * W.hw + x]; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi < -0.05) continue;                                 // all sea: the water covers it
    tiles.push({ x: i * TILE, z: j * TILE, box: new THREE.Box3(new THREE.Vector3(i * TILE, Math.min(lo, 0) - 0.6, j * TILE), new THREE.Vector3((i + 1) * TILE, hi + 0.1, (j + 1) * TILE)) });
  }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), cp = new THREE.Vector3();
  let tris = 0;
  function update(camera, viewH, targetPx) {
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const counts = SEGS.map(() => 0), k = viewH / (2 * Math.tan(camera.fov * Math.PI / 360));
    const seg0 = TILE / SEGS[0];
    for (const t of tiles) {
      if (!fr.intersectsBox(t.box)) continue;
      const dist = Math.max(0.5, t.box.distanceToPoint(cp.copy(camera.position)));
      const l = clamp(Math.floor(Math.log2(targetPx / (seg0 * k / dist))), 0, SEGS.length - 1);
      const a = lods[l].geometry.attributes.aTile.array, c = counts[l]++;
      a[c * 2] = t.x; a[c * 2 + 1] = t.z;
    }
    tris = 0;
    lods.forEach((m, l) => {
      const g = m.geometry; g.instanceCount = counts[l]; m.visible = counts[l] > 0;
      g.attributes.aTile.needsUpdate = true; tris += counts[l] * SEGS[l] * SEGS[l] * 2;
    });
    mat.uniforms.uSkirt.value = 0.25 + camera.position.y * 0.004;
  }
  return { group, update, get tris() { return tris; } };
}

// ---- sea, parchment and the table the map lies on ----------------------------------------------------------------------------
const FLAT_VS = /* glsl */`
out vec3 vW;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WATER = /* glsl */`
vec3 seaColour(vec2 p, float sead, float depth, float near1){
  vec3 col = mix(vec3(0.34, 0.63, 0.60), vec3(0.16, 0.41, 0.50), smoothstep(0.0, 0.22, sead));
  col = mix(col, vec3(0.09, 0.23, 0.36), smoothstep(0.12, 0.95, sead));
  col *= 0.90 + 0.20 * fbm(p * 0.07);
  // small waves close up
  if (near1 > 0.001) {
    float w = 1.0 - abs(2.0 * vnoise(p * vec2(4.0, 9.0) + vec2(uTime * 0.16, uTime * 0.05) + 2.0 * vnoise(p * 1.3)) - 1.0);
    col += vec3(0.12, 0.16, 0.15) * smoothstep(0.80, 0.98, w) * vnoise(p * 2.1 - vec2(uTime * 0.07, 0.0)) * near1;
  }
  return col;
}
// the fine lines old charts draw along a coast, drifting slowly out to sea
float coastLines(float sead, float gap){
  float dist = sead * 8.0;
  float k = dist / gap - uTime * 0.035;
  float l = 1.0 - smoothstep(0.0, 0.16, abs(fract(k) - 0.5));
  return l * exp(-dist / (gap * 2.6)) * smoothstep(0.0, gap * 0.35, dist);
}`;
const SEA_FS = /* glsl */`
precision highp float;
uniform highp sampler2D uH; uniform sampler2D uLight; uniform vec2 uWorld; uniform float uZ, uMargin;
in vec3 vW;
${NOISE}${LIGHT}${WATER}
void main(){
  vec2 p = vW.xz, uv = clamp(p / uWorld, 0.0, 1.0);
  vec2 dd = max(-p, p - uWorld); float outside = max(dd.x, dd.y);          // below zero inside the picture
  float near1 = smoothstep(0.09, 0.012, uZ), far = smoothstep(0.05, 0.28, uZ);
  float h = texture(uH, uv).r; float sead = texture(uLight, uv).b;
  float depth = max(-h, 0.0);
  vec3 col = seaColour(p, sead, depth, near1);
  col = mix(col, vec3(0.90, 0.95, 0.93), mix(coastLines(sead, 0.42), coastLines(sead, 2.2), far) * 0.42);
  float surf = smoothstep(0.045 + 0.02 * sin(uTime * 0.7 + vnoise(p * 1.7) * 6.28), 0.0, depth);
  col = mix(col, vec3(0.93, 0.96, 0.94), surf * 0.8);
  col *= 0.86 + 0.20 * (1.0 - 0.6 * cloudShade(p));
  vec3 sh = shadeAt(vW); col = col * mix(vec3(1.0), sh, 0.8) + glint(vW, sh.r) * (1.0 - smoothstep(-2.0, 0.0, outside));
  // rhumb lines from the compass, as on a sea chart; they fade once you are close
  float rh = 0.0;
  if (far > 0.001 || outside > -6.5) {
    vec2 rc = p - vec2(118.0, 84.0); float ang = atan(rc.y, rc.x) / 0.3926991; float rl = length(rc);
    rh = (1.0 - smoothstep(0.0, 0.25 + uZ * 1.1, abs(fract(ang) - 0.5) * 2.0 * 0.19635 * rl)) * smoothstep(3.0, 9.0, rl);
  }
  if (outside <= -6.5) {
    col = mix(col, vec3(0.10, 0.16, 0.22), rh * 0.16 * far);
  } else {
    // the painted sea washes out into bare parchment near the edge of the sheet
    float wob = (fbm(p * 0.22) - 0.5) * 2.4;
    float pm = smoothstep(-5.0, -0.8, outside + wob);
    vec3 parch = vec3(0.87, 0.79, 0.61) * (0.90 + 0.20 * fbm(p * 0.11)) * (0.965 + 0.07 * vnoise(p * 7.0));
    parch = mix(parch, parch * vec3(0.80, 0.70, 0.55), smoothstep(0.62, 0.9, fbm(p * 0.045 + 3.7)) * 0.55);   // old stains
    col = mix(col, vec3(0.10, 0.16, 0.22), rh * 0.16 * far * (1.0 - pm));
    parch = mix(parch, vec3(0.35, 0.24, 0.14), rh * 0.20);
    // a ruled border
    float w1 = 0.10 + uZ * 0.9;
    float rule = (1.0 - smoothstep(w1, w1 * 1.6, abs(outside - 3.2))) + (1.0 - smoothstep(w1 * 0.5, w1, abs(outside - 4.3)));
    float ticks = step(abs(outside - 3.75), 0.55) * step(0.5, fract((abs(dd.x) < abs(dd.y) ? p.y : p.x) / 10.0)) * step(outside, 4.3) * step(3.2, outside);
    parch = mix(parch, vec3(0.24, 0.16, 0.10), clamp(rule + ticks * 0.75, 0.0, 1.0) * 0.82);
    col = mix(col, parch, pm);
    // the torn edge of the sheet, and the table under it
    float edge = outside + (fbm(p * 0.55) - 0.5) * 1.4 + (vnoise(p * 3.0) - 0.5) * 0.35;
    col *= 1.0 - 0.28 * smoothstep(uMargin - 2.2, uMargin, edge);                      // scorched rim
    vec3 wood = vec3(0.17, 0.105, 0.07) * (0.75 + 0.5 * vnoise(vec2(p.x * 0.035 + fbm(p * 0.03) * 3.0, p.y * 1.1)));
    wood *= 1.0 - 0.6 * smoothstep(uMargin + 5.0, uMargin, edge);                       // the sheet's shadow
    col = mix(col, wood, smoothstep(uMargin - 0.06 - uZ, uMargin + 0.06 + uZ, edge));
  }
  gl_FragColor = vec4(haze(col, vW), 1.0);
}`;
const LAKE_FS = /* glsl */`
precision highp float;
uniform highp sampler2D uH; uniform vec2 uWorld; uniform float uZ, uLevel;
in vec3 vW;
${NOISE}${LIGHT}${WATER}
void main(){
  vec2 p = vW.xz; float depth = max(uLevel - texture(uH, clamp(p / uWorld, 0.0, 1.0)).r, 0.0);
  float near1 = smoothstep(0.09, 0.012, uZ);
  vec3 col = seaColour(p, clamp(depth * 1.6, 0.0, 0.45), depth, near1);
  col = mix(col, vec3(0.93, 0.96, 0.94), smoothstep(0.03, 0.0, depth) * 0.7);
  col *= 0.86 + 0.20 * (1.0 - 0.6 * cloudShade(p));
  vec3 sh = shadeAt(vW); col = col * mix(vec3(1.0), sh, 0.8) + glint(vW, sh.r);
  gl_FragColor = vec4(haze(col, vW), 1.0);
}`;

export function makeWater(W) {
  const group = new THREE.Group(), u = W.u;
  // The sea is one level sheet, cut into small squares over the map and bigger ones beyond it. Two huge triangles would do the
  // same job, but their depth is worked out too roughly to sit a hair below a low shore, and the water flashes over the beaches.
  const cuts = (len) => { const a = [-3000, -700, -220, -70]; for (let v = -20; v < len + 20; v += 10) a.push(v); a.push(len + 20, len + 70, len + 220, len + 700, 3000); return a; };
  const xs = cuts(W.w), zs = cuts(W.h), sp = [], si = [];
  for (const z of zs) for (const x of xs) sp.push(x, 0, z);
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + xs.length; si.push(a, b, a + 1, a + 1, b, b + 1); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si);
  const sea = new THREE.Mesh(sg, new THREE.ShaderMaterial({ vertexShader: FLAT_VS, fragmentShader: SEA_FS, uniforms: { ...u, uMargin: { value: 13 } } }));
  sea.frustumCulled = false; group.add(sea);
  const lakeMat = (level) => new THREE.ShaderMaterial({ vertexShader: FLAT_VS, fragmentShader: LAKE_FS, side: THREE.DoubleSide, uniforms: { ...u, uLevel: { value: level } } });
  const L = W.data.lake;
  if (L) {
    const sh = new THREE.Shape();
    for (let i = 0; i < L.poly.length; i += 2) (i ? sh.lineTo(L.poly[i], L.poly[i + 1]) : sh.moveTo(L.poly[i], L.poly[i + 1]));
    const g = new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, lakeMat(L.level)); m.position.y = L.level; group.add(m);
  }
  for (const [x, z, r] of W.data.ponds) {                        // oasis pools
    let y = W.heightAt(x, z); for (let a = 0; a < 6; a++) y = Math.min(y, W.heightAt(x + Math.cos(a) * r * 0.8, z + Math.sin(a) * r * 0.8));
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 14).rotateX(-Math.PI / 2), lakeMat(y + 0.05)); m.position.set(x, y + 0.012, z); group.add(m);
  }
  return { group };
}
