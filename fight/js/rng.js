// Seeded randomness for the fight scene generator. Never use Math.random in the generator or the piece builders:
// the same seed must give the same scene on every phone and computer.

// 32-bit string hash (FNV-1a), used to make a sub-seed per step / slot / piece model.
export function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

// mulberry32: tiny, fast, good enough for placement. Returns a function giving floats in [0, 1).
export function mulberry32(a) {
  a = a >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A random stream for one named step of one seed: sub('slot:near') etc.
export function stream(seed, name) { return mulberry32(hash32(String(seed) + '|' + name)); }

export const range = (r, a, b) => a + (b - a) * r();
export const irange = (r, a, b) => a + Math.floor(r() * (b - a + 1));   // inclusive
export const pick = (r, list) => list[Math.floor(r() * list.length)];
export function weighted(r, items, weightOf) {
  let total = 0; for (const it of items) total += weightOf(it);
  if (total <= 0) return null;
  let x = r() * total;
  for (const it of items) { x -= weightOf(it); if (x < 0) return it; }
  return items[items.length - 1];
}

// Smooth value noise (2D / 3D) on an integer lattice, seeded. Used for the ground and for piece shapes.
export function makeNoise(seed) {
  const s = hash32('noise|' + seed);
  const h3 = (x, y, z) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + s;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const sm = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  function n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
    const c = (dx, dy, dz) => h3(xi + dx, yi + dy, zi + dz);
    return lerp(
      lerp(lerp(c(0, 0, 0), c(1, 0, 0), xf), lerp(c(0, 1, 0), c(1, 1, 0), xf), yf),
      lerp(lerp(c(0, 0, 1), c(1, 0, 1), xf), lerp(c(0, 1, 1), c(1, 1, 1), xf), yf), zf) * 2 - 1;
  }
  const n2 = (x, y) => n3(x, y, 0.5);
  const fbm2 = (x, y, oct = 3) => { let a = 0, f = 1, w = 0.5, t = 0; for (let i = 0; i < oct; i++) { a += n2(x * f, y * f) * w; t += w; f *= 2.03; w *= 0.5; } return a / t; };
  const fbm3 = (x, y, z, oct = 3) => { let a = 0, f = 1, w = 0.5, t = 0; for (let i = 0; i < oct; i++) { a += n3(x * f, y * f, z * f) * w; t += w; f *= 2.03; w *= 0.5; } return a / t; };
  return { n2, n3, fbm2, fbm3 };
}
