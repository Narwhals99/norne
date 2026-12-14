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
float cloudShade(vec2 xz){ return smoothstep(0.50, 0.78, fbm(xz * 0.03 + vec2(uTime * 0.010, uTime * 0.004))); }
vec3 lit(vec3 col, vec3 n, float shadow, float ao, vec2 xz){
  float sunv = max(dot(n, uSun), 0.0);
  vec3 amb = mix(vec3(0.40, 0.42, 0.50), vec3(0.50, 0.57, 0.70), 0.5 + 0.5 * n.y) * ao;
  vec3 sun = vec3(1.02, 0.94, 0.78) * sunv * shadow * (1.0 - 0.38 * cloudShade(xz));
  return col * (amb + sun);
}
// bright paint rolls off softly instead of burning out to flat white
vec3 knee(vec3 c){ return min(c, vec3(0.7)) + 0.3 * tanh(max(c - 0.7, 0.0) / 0.3); }
vec3 haze(vec3 col, vec3 w){ float d = length(w - uCam); return mix(knee(col), uHaze, smoothstep(uFog.x, uFog.y, d)); }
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
