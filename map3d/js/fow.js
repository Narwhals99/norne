// Fog of war: what a player has not come to know lies under a drift of old paper. A DRAFT, not yet used by the app.
//
// fow = { seen: [...], known: [...] }, each a list of shapes in world units:
//   { x, z, r }          a circle (a place and how far one sees round it)
//   { box: [x0, z0, x1, z1] }  a rectangle (a map they hold)
//   { zone: key }        one borough of a city plan, by its pin's key
//   { city: key }        every borough of the city whose pin has that key
//   { line: [x, z, ...], w }  a strip w units wide along a way they travelled (a road between two places)
// seen: where they have been, drawn true. known: what a map they hold shows, drawn as if inked on an old chart.
// Anything else is fog. The fog is one small two-channel picture over the whole world (R seen, G known) that every surface
// looks up in haze() (util.js), so it costs the same at every zoom: one texture read and a little noise per pixel.
import * as THREE from '../vendor/three.module.min.js';
import { outline } from './cities.js';

const PX = 4;                                                         // mask pixels per world unit

export function makeFow(W, fow) {
  const D = W.data, w = Math.ceil(W.w * PX), h = Math.ceil(W.h * PX);
  const zones = new Map(), cities = new Map();
  for (const c of D.cities || []) { if (c.key) cities.set(c.key, c.zones); for (const z of c.zones) if (z.key) zones.set(z.key, z); }
  const layer = (shapes) => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#fff';
    const zone = (z, m) => { const pts = outline({ ...z, a: z.a + m, b: z.b + m, r: z.r + m }, 0, 5); x.beginPath(); pts.forEach(([px, pz], i) => (i ? x.lineTo : x.moveTo).call(x, px * PX, pz * PX)); x.closePath(); x.fill(); };
    for (const s of shapes || []) {
      if (s.zone) { const z = zones.get(s.zone); if (z) zone(z, 0.12); }
      else if (s.city) for (const z of cities.get(s.city) || []) zone(z, 0.25);
      else if (s.line) {
        x.strokeStyle = '#fff'; x.lineWidth = (s.w || 0.8) * PX; x.lineCap = x.lineJoin = 'round'; x.beginPath();
        for (let i = 0; i + 1 < s.line.length; i += 2) (i ? x.lineTo : x.moveTo).call(x, s.line[i] * PX, s.line[i + 1] * PX);
        x.stroke();
      }
      else if (s.box) x.fillRect(s.box[0] * PX, s.box[1] * PX, (s.box[2] - s.box[0]) * PX, (s.box[3] - s.box[1]) * PX);
      else if (s.r) {                                                 // a circle fades out over its last third
        const g = x.createRadialGradient(s.x * PX, s.z * PX, 0, s.x * PX, s.z * PX, s.r * PX);
        g.addColorStop(0, '#fff'); g.addColorStop(0.62, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.beginPath(); x.arc(s.x * PX, s.z * PX, s.r * PX, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff';
      }
    }
    // soften the hard edges (boxes, boroughs) a little: three box blurs read and write the same picture
    const img = x.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) out[i] = img[i * 4];
    blur(out, w, h, 3); blur(out, w, h, 3);
    return out;
  };
  const seen = layer(fow.seen), known = layer(fow.known), data = new Uint8Array(w * h * 2);
  for (let i = 0; i < w * h; i++) { data[i * 2] = seen[i]; data[i * 2 + 1] = Math.max(seen[i], known[i]); }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  W.u.uFow.value = tex; W.u.uFowP.value.set(1, W.w, W.h, 0);
  /* how well a spot is known: 0 fog, 1 charted, 2 seen (names on the map follow this) */
  const at = (x, z) => {
    const i = Math.min(h - 1, Math.max(0, Math.round(z * PX))) * w + Math.min(w - 1, Math.max(0, Math.round(x * PX)));
    return data[i * 2] > 110 ? 2 : data[i * 2 + 1] > 110 ? 1 : 0;
  };
  return { at, dispose() { tex.dispose(); W.u.uFow.value = null; W.u.uFowP.value.set(0, 0, 0, 0); } };
}

function blur(a, w, h, r) {                                           // a running-sum box blur, rows then columns
  const t = new Uint16Array(Math.max(w, h)), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0; const o = y * w;
    for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { t[x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
    for (let x = 0; x < w; x++) a[o + x] = t[x];
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += a[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { t[y] = s / n; s += a[Math.min(h - 1, y + r + 1) * w + x] - a[Math.max(0, y - r) * w + x]; }
    for (let y = 0; y < h; y++) a[y * w + x] = t[y];
  }
}
