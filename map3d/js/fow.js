// Fog of war: what a player has not come to know lies under a drift of old paper.
//
// fow = { seen: [...], known: [...] }, each a list of shapes in world units, drawn in order:
//   { x, z, r }                    a circle (a place and how far one sees round it)
//   { at: { key, m, rx, ry }, r }  the same round a place: the place with that key ("map id|pin id") if the bake knows it,
//                                  else that spot (rx, ry) on map m's frame
//   { box: [x0, z0, x1, z1] }      a rectangle (a map they hold)
//   { zone: key }                  one borough of a city plan, by its pin's key
//   { city: key }                  every borough of the city whose pin has that key
//   { line: [x, z, ...], w, erase } a strip w units wide (the GM's brush); erase: true paints the fog back over what came before
//   { trip: [a, b], by, w }        a strip along the way from a to b ({ key, m, rx, ry } spots): by 'road' takes the shortest
//                                  way by road or ferry, 'sea' by ferry routes only; with no such way it clears nothing
// seen: where they have been, drawn true. known: what a map they hold shows, drawn as if inked on an old chart. Anything else
// is fog. The fog is one small two-channel picture over the whole
// world (R seen, G known) that every surface looks up in haze() (util.js): one texture read per pixel, a little noise near
// an edge. set(fow) redraws it in place (about 30 ms), so a reveal needs no rebuild.
import * as THREE from '../vendor/three.module.min.js';
import { outline } from './cities.js';

const PX = 4;                                                         // mask pixels per world unit

export function makeFow(W, first) {
  const D = W.data, w = Math.ceil(W.w * PX), h = Math.ceil(W.h * PX);
  const zones = new Map(), cities = new Map(), places = new Map();
  for (const c of D.cities || []) { if (c.key) cities.set(c.key, c.zones); for (const z of c.zones) if (z.key) zones.set(z.key, z); }
  for (const p of D.places || []) if (p.key) places.set(p.key, p);
  const where = (a) => {
    if (!a) return null;
    if (a.x != null && a.z != null) return a;
    const p = a.key && (places.get(a.key) || zones.get(a.key)); if (p) return { x: p.x, z: p.z };
    const f = D.frames && D.frames[a.m]; return f && a.rx != null ? { x: f[0] + a.rx * f[2], z: f[1] + a.ry * f[3] } : null;
  };
  let net = null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d', { willReadFrequently: true });
  const stroke = (pts, wd) => {
    x.lineWidth = wd * PX; x.lineCap = x.lineJoin = 'round'; x.beginPath();
    for (let i = 0; i + 1 < pts.length; i += 2) (i ? x.lineTo : x.moveTo).call(x, pts[i] * PX, pts[i + 1] * PX);
    if (pts.length === 2) x.lineTo(pts[0] * PX + 0.01, pts[1] * PX);            // a dab
    x.stroke();
  };
  const zone = (z, m) => { const pts = outline({ ...z, a: z.a + m, b: z.b + m, r: z.r + m }, 0, 5); x.beginPath(); pts.forEach(([px, pz], i) => (i ? x.lineTo : x.moveTo).call(x, px * PX, pz * PX)); x.closePath(); x.fill(); };
  const circle = (c, r) => {                                          // fades out over its last third
    const g = x.createRadialGradient(c.x * PX, c.z * PX, 0, c.x * PX, c.z * PX, r * PX);
    g.addColorStop(0, '#fff'); g.addColorStop(0.62, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(c.x * PX, c.z * PX, r * PX, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff';
  };
  function layer(shapes) {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    x.fillStyle = x.strokeStyle = '#fff';
    for (const s of shapes || []) {
      if (s.erase) { if (s.line) { x.strokeStyle = '#000'; stroke(s.line, s.w || 0.8); x.strokeStyle = '#fff'; } }
      else if (s.zone) { const z = zones.get(s.zone); if (z) zone(z, 0.12); }
      else if (s.city) for (const z of cities.get(s.city) || []) zone(z, 0.25);
      else if (s.line) stroke(s.line, s.w || 0.8);
      else if (s.trip) {
        const a = where(s.trip[0]), b = where(s.trip[1]);
        const l = a && b && (net = net || roads(D)).route(a, b, s.by || 'road');
        if (l) stroke(l, s.w || 1.8);
      }
      else if (s.box) x.fillRect(s.box[0] * PX, s.box[1] * PX, (s.box[2] - s.box[0]) * PX, (s.box[3] - s.box[1]) * PX);
      else if (s.r) { const c = where(s.at || s); if (c) circle(c, s.r); }
    }
    // soften the hard edges (boxes, boroughs, strokes) a little
    const img = x.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) out[i] = img[i * 4];
    blur(out, w, h, 3); blur(out, w, h, 3);
    return out;
  }
  const data = new Uint8Array(w * h * 2);
  const tex = new THREE.DataTexture(data, w, h, THREE.RGFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  function set(fow) {
    const seen = layer(fow.seen), known = layer(fow.known);
    for (let i = 0; i < w * h; i++) { data[i * 2] = seen[i]; data[i * 2 + 1] = Math.max(seen[i], known[i]); }
    tex.needsUpdate = true;
  }
  set(first);
  W.u.uFow.value = tex; W.u.uFowP.value.set(1, W.w, W.h, 0);
  /* how well a spot is known: 0 fog, 1 charted, 2 seen (names on the map follow this) */
  const at = (px, pz) => {
    const i = Math.min(h - 1, Math.max(0, Math.round(pz * PX))) * w + Math.min(w - 1, Math.max(0, Math.round(px * PX)));
    return data[i * 2] > 110 ? 2 : data[i * 2 + 1] > 110 ? 1 : 0;
  };
  return { at, set, where, dispose() { tex.dispose(); W.u.uFow.value = null; W.u.uFowP.value.set(0, 0, 0, 0); } };
}

/* the world's roads and ferry routes as one network: points 0.05 apart are one node, and a loose end joins the nearest other
   line within 0.4. route(a, b, by) gives the shortest way as [x, z, ...] from a to b, or null when either end is more than
   5 units from a way of that kind (a designed city cuts the roads inside its walls) */
function roads(D) {
  const nodes = [], ids = new Map(), adj = [], grid = new Map();
  const nid = (px, pz, sea) => {
    const k = Math.round(px * 20) + ',' + Math.round(pz * 20) + (sea ? 's' : '');
    let i = ids.get(k);
    if (i == null) {
      i = nodes.length; ids.set(k, i); nodes.push([px, pz, sea]); adj.push([]);
      const g = Math.floor(px) + ',' + Math.floor(pz); if (!grid.has(g)) grid.set(g, []); grid.get(g).push(i);
    }
    return i;
  };
  const add = (l, cost, sea) => {
    let prev = -1;
    for (let i = 0; i + 1 < l.length; i += 2) {
      const n = nid(l[i], l[i + 1], sea);
      if (prev >= 0 && prev !== n) { const d = Math.hypot(nodes[n][0] - nodes[prev][0], nodes[n][1] - nodes[prev][1]) * cost; adj[prev].push([n, d]); adj[n].push([prev, d]); }
      prev = n;
    }
  };
  for (const l of (D.roads || []).concat(D.iroads || [])) add(l, 1, false);
  for (const l of D.routes || []) add(l, 1.15, true);
  const near = (px, pz, r, ok) => {
    const out = [];
    for (let gx = Math.floor(px - r); gx <= Math.floor(px + r); gx++) for (let gz = Math.floor(pz - r); gz <= Math.floor(pz + r); gz++)
      for (const i of grid.get(gx + ',' + gz) || []) { if (ok && !ok(i)) continue; const d = Math.hypot(nodes[i][0] - px, nodes[i][1] - pz); if (d <= r) out.push([d, i]); }
    return out.sort((a, b) => a[0] - b[0]);
  };
  for (let i = 0; i < nodes.length; i++) if (adj[i].length === 1) {           // a road that stops short of a crossing
    for (const [d, o] of near(nodes[i][0], nodes[i][1], 0.4)) if (o !== i && !adj[i].some(([n]) => n === o)) { adj[i].push([o, d + 0.01]); adj[o].push([i, d + 0.01]); break; }
  }
  function route(a, b, by) {
    const ok = by === 'sea' ? (i) => nodes[i][2] : null;
    const sa = near(a.x, a.z, 5, ok).slice(0, 12), sb = near(b.x, b.z, 5, ok).slice(0, 12);
    if (!sa.length || !sb.length) return null;
    const goal = new Set(sb.map(([, i]) => i)), dist = new Map(), prev = new Map(), q = [];
    const push = (d, i) => { q.push([d, i]); let k = q.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (q[p][0] <= q[k][0]) break; [q[p], q[k]] = [q[k], q[p]]; k = p; } };
    const pop = () => {
      const top = q[0], last = q.pop();
      if (q.length) { q[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < q.length && q[l][0] < q[m][0]) m = l; if (r < q.length && q[r][0] < q[m][0]) m = r; if (m === k) break; [q[m], q[k]] = [q[k], q[m]]; k = m; } }
      return top;
    };
    for (const [d, i] of sa) { dist.set(i, d * 2); push(d * 2, i); }            // walking off-road costs double
    while (q.length) {
      const [d, i] = pop();
      if (d > dist.get(i)) continue;
      if (goal.has(i)) {
        const path = [i]; while (prev.has(path[path.length - 1])) path.push(prev.get(path[path.length - 1]));
        const out = [a.x, a.z]; for (let k = path.length - 1; k >= 0; k--) out.push(nodes[path[k]][0], nodes[path[k]][1]);
        out.push(b.x, b.z);
        return out;
      }
      for (const [n, e] of adj[i]) { if (ok && !ok(n)) continue; const nd = d + e; if (nd < (dist.get(n) ?? Infinity)) { dist.set(n, nd); prev.set(n, i); push(nd, n); } }
    }
    return null;
  }
  return { route };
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
