// Small shared helpers: seeded random numbers, shader noise, picture loading.
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function strSeed(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const NOISE = /* glsl */`
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.9375; }
`;

// Sun, shade and haze shared by everything that stands on the land. Colours are worked in screen (gamma) space on purpose:
// the look was tuned as paint, not as physics.
export const LIGHT = /* glsl */`
uniform vec3 uSun; uniform vec3 uCam; uniform vec2 uFog; uniform vec3 uHaze; uniform float uTime;
// Max only, all zero below it (and then nothing here changes the picture): x stronger light, y sun rays (here only the haze
// glowing towards the sun; the beams are their own mesh, sun.js), z glints on water
uniform vec4 uMax;
// the look up close (style.js; levels.js plants and dress), zero where a level leaves it out: x richer land, y tiled roofs and
// houses out of true, z rivers with a shore
uniform vec4 uSty;
// the sun's own shadows (Max only): its depth picture and matrix; x strength (0: none), y one texel across the picture,
// z one texel in world units, w depth bias
uniform highp sampler2D uShadow; uniform mat4 uShadowM; uniform vec4 uShadowP;
float cloudShade(vec2 xz){ return smoothstep(0.50, 0.78, fbm(xz * 0.03 + vec2(uTime * 0.010, uTime * 0.004))); }
// 1 in the sun, 0 in the shadow of a building, tree or flag; soft at the edges (16 looks at the depth picture)
float sunShadow(vec3 w, vec3 n){
  if (uShadowP.x <= 0.0) return 1.0;
  vec3 c = (uShadowM * vec4(w + n * (uShadowP.z * 1.5), 1.0)).xyz * 0.5 + 0.5;
  vec2 e = min(c.xy, 1.0 - c.xy); float fade = smoothstep(0.0, 0.05, min(e.x, e.y)) * uShadowP.x;
  if (fade <= 0.0 || c.z >= 1.0) return 1.0;
  vec2 g = c.xy / uShadowP.y - 0.5, f = fract(g); ivec2 b = ivec2(floor(g)), top = textureSize(uShadow, 0) - 1;
  float z = c.z - uShadowP.w, s = 0.0;
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
    float wx = i == 0 ? 1.0 - f.x : i == 3 ? f.x : 1.0, wy = j == 0 ? 1.0 - f.y : j == 3 ? f.y : 1.0;
    s += wx * wy * step(z, texelFetch(uShadow, clamp(b + ivec2(i - 1, j - 1), ivec2(0), top), 0).r);
  }
  return mix(1.0, s / 9.0, fade);
}
vec3 ambient(vec3 n){ float up = 0.5 + 0.5 * n.y; return mix(mix(vec3(0.40, 0.42, 0.50), vec3(0.50, 0.57, 0.70), up), mix(vec3(0.34, 0.38, 0.50), vec3(0.43, 0.53, 0.74), up), uMax.x); }
vec3 sunColour(){ return mix(vec3(1.02, 0.94, 0.78), vec3(1.22, 1.05, 0.79), uMax.x); }
vec3 lit(vec3 col, vec3 n, float shadow, float ao, vec3 w){
  float sunv = max(dot(n, uSun), 0.0);
  if (sunv > 0.0) shadow *= sunShadow(w, n);
  vec3 amb = ambient(n) * ao;
  vec3 sun = sunColour() * sunv * shadow * (1.0 - mix(0.38, 0.50, uMax.x) * cloudShade(w.xz));
  return col * (amb + sun);
}
// what a flat patch of ground painted over the land (streets, paving, borough ground, water) keeps in the sun's shadow
vec3 shadeAt(vec3 w){
  if (uShadowP.x <= 0.0) return vec3(1.0);
  vec3 up = vec3(0.0, 1.0, 0.0), amb = ambient(up), sun = sunColour() * uSun.y;
  return (amb + sun * sunShadow(w, up)) / (amb + sun);
}
// sun glints where small waves throw the sun back (Max only)
vec3 glint(vec3 w, float shade){
  if (uMax.z <= 0.0) return vec3(0.0);
  vec3 v = normalize(w - uCam);
  float k = 1.0 / max(uFog.x * 0.004, 0.002), t = uTime * 0.9;          // wave size follows the zoom: a few pixels at every distance
  vec2 q = w.xz * k;
  vec2 tilt = vec2(vnoise(q + vec2(t, 0.0)) - vnoise(q * 1.7 + vec2(3.1, t * 1.3)), vnoise(q.yx + vec2(5.3, -t)) - vnoise(q * 1.3 + vec2(-t, 8.7)));
  vec3 n = normalize(vec3(tilt.x * 0.55, 1.0, tilt.y * 0.55));
  float r = max(dot(reflect(v, n), uSun), 0.0);
  float sparkle = 1.0 - 0.8 * smoothstep(15.0, 80.0, uFog.x);           // from far off the glints run together into a sheen
  return vec3(1.0, 0.90, 0.70) * (pow(r, 80.0) * 1.1 * sparkle + pow(r, 8.0) * 0.06) * shade * (1.0 - 0.8 * cloudShade(w.xz)) * uMax.z;
}
// bright paint rolls off softly instead of burning out to flat white
vec3 knee(vec3 c){ return min(c, vec3(0.7)) + 0.3 * tanh(max(c - 0.7, 0.0) / 0.3); }
// fog of war (fow.js): R where the player has been, G what a map they hold shows. The fog itself depends only on where on the
// ground a pixel lies, never on its height or light, so a house or a tree under it is the same paper as the land round it
uniform sampler2D uFow; uniform highp sampler2D uFowH; uniform vec4 uFowP;
vec3 fogOfWar(vec3 col, vec3 w){
  vec2 uv = w.xz / uFowP.yz, m = texture(uFow, uv).rg;
  if (m.r > 0.82) return col;                                          // where they have been: as it is (most of what they look at)
  // ragged, cloudy edges: only near one, where the noise can tip the balance
  if (any(greaterThan(m, vec2(0.18))) && any(lessThan(m, vec2(0.82)))) m += (vnoise(w.xz * 0.7) * 0.65 + vnoise(w.xz * 1.9) * 0.35 - 0.5) * 0.42;
  float seen = smoothstep(0.40, 0.60, m.r), known = max(seen, smoothstep(0.40, 0.60, m.g));
  float l = dot(col, vec3(0.30, 0.59, 0.11));
  vec3 chart = mix(vec3(0.40, 0.31, 0.21), vec3(0.94, 0.87, 0.71), smoothstep(0.08, 0.85, l));  // as if inked on an old chart
  vec3 c = mix(chart, col, seen);
  if (known > 0.999) return c;
  vec2 p = w.xz * 0.12 + vec2(uTime * 0.006, uTime * 0.0025);
  float n = vnoise(p) * 0.6 + vnoise(p * 2.3 + 5.1) * 0.4;
  vec2 e = 1.5 / uFowP.yz;                                              // the lie of the land, faintly, through the paper
  float h0 = texture(uFowH, uv).r, hx = texture(uFowH, uv + vec2(e.x, 0.0)).r - h0, hz = texture(uFowH, uv + vec2(0.0, e.y)).r - h0;
  vec3 fog = mix(vec3(0.71, 0.66, 0.55), vec3(0.89, 0.85, 0.75), n) * (1.0 + clamp(-hx * 0.7 - hz * 0.35, -0.08, 0.08));
  float rim = smoothstep(0.0, 0.5, known) * (1.0 - smoothstep(0.5, 1.0, known));   // a darker line where the fog ends
  return mix(fog, c, known) * (1.0 - 0.28 * rim);
}
vec3 hazeOnly(vec3 col, vec3 w){                                       // the air, without the fog of war (borders over the fog)
  float d = length(w - uCam), f = smoothstep(uFog.x, uFog.y, d);
  vec3 h = uHaze;
  if (uMax.y > 0.0) {
    vec2 v = (w.xz - uCam.xz) / max(length(w.xz - uCam.xz), 1e-4);
    h += vec3(0.10, 0.05, -0.03) * uMax.y * pow(max(dot(v, normalize(uSun.xz)), 0.0), 2.0);     // the haze glows towards the sun
  }
  return mix(knee(col), h, f);
}
vec3 haze(vec3 col, vec3 w){
  if (uFowP.x > 0.0) col = fogOfWar(col, w);
  return hazeOnly(col, w);
}
`;

export async function loadBitmap(src) {
  const blob = src instanceof Blob ? src : await (await fetch(src)).blob();
  try { return await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
  catch (e) { return await createImageBitmap(blob); }
}
export function pixels(bmp) {
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0);
  return x.getImageData(0, 0, bmp.width, bmp.height);
}
