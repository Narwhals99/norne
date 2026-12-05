// Auto zones: Jake only says how many zones a fight has. After the scene is generated, this finds the open ground (a
// grid over the fight floor, minus every piece's footprint grown by a fighter's clearance), then grows that many zones
// into it from seeded starting points, each one spreading round obstacles until it reaches its share of the space. The
// result is organic blobs that bend round barrels, trees and tables instead of squares. Pure function of
// (scene boxes, zone count, seed): the same fight always gets the same zones.
import * as THREE from 'three';
import { stream, makeNoise } from './rng.js';
import { FLOOR } from './generate.js';

const CELL = 0.2;
export const ZONE_COLORS = ['#f2c35a', '#6cb4ff', '#86dd78', '#ee7fb6'];

// boxes: [{ min:{x,y,z}, max:{x,y,z} }] world boxes of the pieces. opts: { margin: [mx, mz], clear }
export function autoZones(boxes, n, seed, opts = {}) {
  const [mx, mz] = opts.margin || [1.0, 0.3], clear = opts.clear ?? 0.35;
  const x0 = -FLOOR.hx - mx, z0 = -FLOOR.hz - mz;
  const W = Math.round((FLOOR.w + 2 * mx) / CELL), H = Math.round((FLOOR.d + 2 * mz) / CELL), N = W * H;
  const cx = (i) => x0 + (i + 0.5) * CELL, cz = (j) => z0 + (j + 0.5) * CELL;
  const r = stream(seed, 'zones:' + n), nz = makeNoise('zones|' + seed + '|' + n);

  // 1. blocked cells: every piece taller than a rug, grown by the clearance
  const blocked = new Uint8Array(N);
  for (const b of boxes) {
    if (b.max.y - b.min.y < 0.4 || b.min.y > 1.6) continue;   // rugs, flowers and things hanging overhead don't block
    const i0 = Math.max(0, Math.floor((b.min.x - clear - x0) / CELL)), i1 = Math.min(W - 1, Math.floor((b.max.x + clear - x0) / CELL));
    const j0 = Math.max(0, Math.floor((b.min.z - clear - z0) / CELL)), j1 = Math.min(H - 1, Math.floor((b.max.z + clear - z0) / CELL));
    if (b.local && b.m) {   // a turned piece: test each cell against its own (oriented) footprint, not the square round it
      const inv = b.m.clone().invert(), e = inv.elements, L = b.local, sx = Math.hypot(e[0], e[1], e[2]), sz = Math.hypot(e[8], e[9], e[10]);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const X = cx(i), Zc = cz(j);
        const lx = e[0] * X + e[8] * Zc + e[12], lz = e[2] * X + e[10] * Zc + e[14];
        if (lx >= L.min.x - clear * sx && lx <= L.max.x + clear * sx && lz >= L.min.z - clear * sz && lz <= L.max.z + clear * sz) blocked[j * W + i] = 1; }
      continue;
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) blocked[j * W + i] = 1;
  }
  // 2. keep the biggest connected patch of open ground
  const comp = new Int32Array(N).fill(-1); let best = -1, bestSize = 0;
  for (let s = 0, c = 0; s < N; s++) {
    if (blocked[s] || comp[s] >= 0) continue;
    const q = [s]; comp[s] = c; let size = 0;
    while (q.length) { const k = q.pop(); size++; const i = k % W, j = (k / W) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, bb = j + dj; if (a < 0 || bb < 0 || a >= W || bb >= H) continue; const t = bb * W + a; if (!blocked[t] && comp[t] < 0) { comp[t] = c; q.push(t); } } }
    if (size > bestSize) { bestSize = size; best = c; } c++;
  }
  const open = new Uint8Array(N); for (let s = 0; s < N; s++) open[s] = comp[s] === best ? 1 : 0;
  // distance (in cells) from each open cell to the nearest closed one: how much elbow room it has
  const room = chamfer(open, W, H);

  // 3. starting points spread left to right, each moved to the roomiest spot near where it was aimed
  let xmin = Infinity, xmax = -Infinity;
  for (let s = 0; s < N; s++) if (open[s] && room[s] > 3) { const x = cx(s % W); xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); }
  if (!isFinite(xmin)) { xmin = -FLOOR.hx; xmax = FLOOR.hx; }
  xmin = Math.max(xmin, -FLOOR.hx - 0.5); xmax = Math.min(xmax, FLOOR.hx + 0.5);
  const seeds = [];
  for (let k = 0; k < n; k++) {
    const ax = xmin + (k + 0.5) / n * (xmax - xmin) + (r() * 2 - 1) * 0.35 * (xmax - xmin) / (n * 2), az = (r() * 2 - 1) * FLOOR.hz * 0.25;
    let bs = -1, bv = -Infinity;
    const bandW = (xmax - xmin) / n, bx0 = xmin + k * bandW - 0.5, bx1 = xmin + (k + 1) * bandW + 0.5;
    for (let s = 0; s < N; s++) { if (!open[s]) continue; const x = cx(s % W), z = cz((s / W) | 0); if (x < bx0 || x > bx1) continue;
      if (seeds.some((t) => t >= 0 && Math.hypot(cx(t % W) - x, cz((t / W) | 0) - z) < 2.5)) continue;
      const d = Math.hypot(x - ax, z - az), v = Math.min(room[s], 8) * 0.35 - d; if (v > bv) { bv = v; bs = s; } }
    if (bs < 0) for (let s = 0; s < N; s++) if (open[s] && !seeds.includes(s)) { const v = -Math.hypot(cx(s % W) - ax, cz((s / W) | 0) - az); if (v > bv) { bv = v; bs = s; } }
    seeds.push(bs);
  }
  // 4. grow all zones at once (cheapest-first), each step costing more in tight spots and a little noise so borders wave;
  //    a zone stops once it has its share. What is left stays open ground between and round the zones.
  let openCount = 0; for (let s = 0; s < N; s++) openCount += open[s];
  const floorCells = (FLOOR.w * FLOOR.d) / (CELL * CELL);
  const share = Math.min(openCount, floorCells) * (n === 1 ? 0.55 : 0.78) / n;
  const target = seeds.map(() => Math.round(share * (0.85 + r() * 0.3)));
  const zone = new Int8Array(N).fill(-1), dist = new Float64Array(N).fill(Infinity), owner = new Int8Array(N).fill(-1), got = new Array(n).fill(0);
  const heap = new Heap();
  // growing by distance from each start makes compact zones that bend round what is in the way. Square zones (a street):
  // a diagonal step costs the same as a straight one, so each zone grows as a square.
  const dg = opts.square ? 1 : 1.414, wave = opts.square ? 0.04 : 0.15;
  const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, dg], [1, -1, dg], [-1, 1, dg], [-1, -1, dg]];
  seeds.forEach((s, k) => { if (s >= 0) { dist[s] = 0; owner[s] = k; heap.push(0, s); } });
  while (heap.size) {
    const [d, s] = heap.pop(); if (d > dist[s] || zone[s] >= 0) continue;
    const k = owner[s]; if (got[k] >= target[k]) continue;
    zone[s] = k; got[k]++;
    const i = s % W, j = (s / W) | 0;
    for (const [di, dj, w] of STEPS) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W || b >= H) continue; const t = b * W + a; if (!open[t] || zone[t] >= 0) continue;
      const cost = w * (1 + 0.3 / (1 + room[t]) + wave * (nz.n2(cx(a) * 0.22 + k * 7.3, cz(b) * 0.22) + 0.5));   // near-round blobs (squares on a street) with gentle waves
      if (d + cost < dist[t]) { dist[t] = d + cost; owner[t] = k; heap.push(d + cost, t); }
    }
  }
  const grown = got.slice(), aim = target.slice(), seedsAt = seeds.slice();
  // 5. tidy: fill pinholes and shave whiskers (majority vote), then keep each zone in one piece
  for (let it = 0; it < 3; it++) {
    const nzn = Int8Array.from(zone);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const s0 = j * W + i; if (!open[s0]) continue;
      const cnt = new Array(n).fill(0); let free = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= W || y >= H) continue; const t = y * W + x; if (zone[t] >= 0) cnt[zone[t]]++; else free++; }
      const top = cnt.indexOf(Math.max(...cnt));
      if (zone[s0] < 0) { if (cnt[top] >= 5) nzn[s0] = top; }
      else if (cnt[zone[s0]] <= 2) nzn[s0] = cnt[top] >= 5 && top !== zone[s0] ? top : -1;
    }
    zone.set(nzn);
  }
  for (let k = 0; k < n; k++) {   // biggest piece only
    const lab = new Int32Array(N).fill(-1); let bestL = -1, bestN = 0;
    for (let s0 = 0, L = 0; s0 < N; s0++) { if (zone[s0] !== k || lab[s0] >= 0) continue; const q = [s0]; lab[s0] = L; let c = 0;
      while (q.length) { const t = q.pop(); c++; const i = t % W, j = (t / W) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W || b >= H) continue; const u = b * W + a; if (zone[u] === k && lab[u] < 0) { lab[u] = L; q.push(u); } } }
      if (c > bestN) { bestN = c; bestL = L; } L++; }
    for (let s0 = 0; s0 < N; s0++) if (zone[s0] === k && lab[s0] !== bestL) zone[s0] = -1;
    got[k] = bestN;
  }
  // 6. soften: each zone's mask blurred into a 0..1 field; the 0.5 line is the zone's edge
  const fields = [];
  for (let k = 0; k < n; k++) { let f = new Float32Array(N); for (let s = 0; s < N; s++) f[s] = zone[s] === k ? 1 : 0; f = blur(blur(blur(f, W, H), W, H), W, H); fields.push(f); }
  // homes: the spot in each zone furthest from its edge (and from obstacles) - where its first fighter stands
  const homes = [];
  for (let k = 0; k < n; k++) {
    const m = new Uint8Array(N); for (let s = 0; s < N; s++) m[s] = zone[s] === k ? 1 : 0;
    const dz = chamfer(m, W, H); let bs = seeds[k], bv = -Infinity, gx = 0, gz = 0, gn = 0;
    for (let s = 0; s < N; s++) if (m[s]) { gx += cx(s % W); gz += cz((s / W) | 0); gn++; }
    gx /= gn || 1; gz /= gn || 1;
    // roomy enough (up to ~1.2 m clear all round counts), then as near the zone's middle as possible
    for (let s = 0; s < N; s++) if (m[s]) { const v = Math.min(dz[s], room[s], 6) - 0.35 * Math.hypot(cx(s % W) - gx, cz((s / W) | 0) - gz) / CELL * 0.2; if (v > bv) { bv = v; bs = s; } }
    homes.push({ x: cx(bs % W), z: cz((bs / W) | 0), depth: bv * CELL, mask: m, inner: dz });
  }
  return { n, W, H, x0, z0, cell: CELL, zone, fields, homes, open, room, cells: got, grown, aim, seedsAt, openCount, cx, cz };
}

// Spots for the fighters standing in a zone: the home, then cells inside it a comfortable step away from those taken.
export function zoneSpots(Z, k, count, away) {
  const h = Z.homes[k], out = [[h.x, h.z]];
  const N = Z.W * Z.H;
  while (out.length < count) {
    let bs = -1, bv = -Infinity;
    for (let s = 0; s < N; s++) {
      if (!h.mask[s] || h.inner[s] < 3) continue;
      const x = Z.cx(s % Z.W), z = Z.cz((s / Z.W) | 0);
      const dmin = Math.min(...out.map(([a, b]) => Math.hypot(x - a, z - b)));
      if (dmin < 1.1) continue;
      const v = -Math.abs(dmin - 1.6) + Math.min(h.inner[s], 6) * 0.15 + (away ? (x - h.x) * away * 0.4 : 0);
      if (v > bv) { bv = v; bs = s; }
    }
    if (bs < 0) { const [a, b] = out[out.length - 1]; out.push([a + 0.9, b + 0.9]); continue; }
    out.push([Z.cx(bs % Z.W), Z.cz((bs / Z.W) | 0)]);
  }
  return out;
}

// One free standing spot in zone k: clear of every [x, z] in `taken` by `gap` metres. With `near` it lands about `want`
// metres from that point (a fighter stepping up to a foe); without it, as close to the middle of the zone as it can.
export function zoneSpotFree(Z, k, taken = [], near = null, want = 2.1, gap = 1.3) {
  const h = Z.homes[k], N = Z.W * Z.H;
  for (let g = gap; g > 0.5; g -= 0.3) {
    let best = null, bv = -Infinity;
    for (let s = 0; s < N; s++) {
      if (!h.mask[s] || h.inner[s] < 2) continue;
      const x = Z.cx(s % Z.W), z = Z.cz((s / Z.W) | 0);
      let dmin = Infinity; for (const [a, c] of taken) dmin = Math.min(dmin, Math.hypot(x - a, z - c));
      if (dmin < g) continue;
      const v = Math.min(h.inner[s], 5) * 0.12 - (near ? Math.abs(Math.hypot(x - near[0], z - near[1]) - want) : Math.hypot(x - h.x, z - h.z) * 0.5);
      if (v > bv) { bv = v; best = [x, z]; }
    }
    if (best) return best;
  }
  return [h.x + 0.9, h.z + 0.9];
}

// The painted zones: a soft tinted fill fading at the edge, a smooth bright outline, and a number on each.
export function zoneMarks(Z, ground) {
  const g = new THREE.Group(); g.name = 'zones';
  const Hf = ground && ground.H ? ground.H : () => 0;
  const { W, H, x0, z0, cell } = Z;
  for (let k = 0; k < Z.n; k++) {
    const f = Z.fields[k], col = new THREE.Color(ZONE_COLORS[k % ZONE_COLORS.length]);
    // fill: a grid mesh over the zone's cells, alpha from the blurred field
    const pos = [], rgba = [], idx = [], vid = new Int32Array((W + 1) * (H + 1)).fill(-1);
    const fAt = (i, j) => { let s = 0, c = 0; for (const [a, b] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) if (a >= 0 && b >= 0 && a < W && b < H) { s += f[b * W + a]; c++; } return c ? s / c : 0; };
    const V = (i, j) => { const key = j * (W + 1) + i; if (vid[key] >= 0) return vid[key]; const x = x0 + i * cell, z = z0 + j * cell, a = fAt(i, j);
      vid[key] = pos.length / 3; pos.push(x, Hf(x, z) + 0.035, z); const t = smoothstep(0.3, 0.75, a); rgba.push(col.r, col.g, col.b, 0.07 + 0.2 * t * (t < 1 ? 1 : 1) - (1 - t) * 0.07); return vid[key]; };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (fAt(i, j) < 0.3 && fAt(i + 1, j) < 0.3 && fAt(i, j + 1) < 0.3 && fAt(i + 1, j + 1) < 0.3) continue;
      const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1); idx.push(a, d, c, a, c, b);
    }
    for (let q = 3; q < rgba.length; q += 4) rgba[q] = Math.max(0, rgba[q]);
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4)); fg.setIndex(idx);
    const fm = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false }));
    fm.renderOrder = 2; g.add(fm);
    // outline: marching squares on the field at 0.5, joined into loops, smoothed, drawn as a flat ribbon
    for (const loop of contour(f, W, H, 0.5)) {
      let pts = loop.map(([i, j]) => [x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell]);
      pts = chaikin(chaikin(pts));
      if (pts.length < 24) continue;
      const rp = [], ri = [], w = 0.055;
      for (let p = 0; p < pts.length; p++) {
        const [ax, az] = pts[(p - 1 + pts.length) % pts.length], [bx, bz] = pts[(p + 1) % pts.length], [x, z] = pts[p];
        let nx = -(bz - az), nzz = bx - ax; const l = Math.hypot(nx, nzz) || 1; nx /= l; nzz /= l;
        const y = Hf(x, z) + 0.04; rp.push(x + nx * w, y, z + nzz * w, x - nx * w, y, z - nzz * w);
        const a = p * 2, b = ((p + 1) % pts.length) * 2; ri.push(a, a + 1, b + 1, a, b + 1, b);
      }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); lg.setIndex(ri);
      const lm = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false }));
      lm.renderOrder = 3; g.add(lm);
    }
    // the zone's number, lying on the ground near its edge facing the camera side
    const h = Z.homes[k]; let lx = h.x, lz = h.z, bestZ = -Infinity;
    for (let s = 0; s < W * H; s++) if (h.mask[s] && h.inner[s] >= 4 && h.inner[s] <= 6) { const x = Z.cx(s % W), z = Z.cz((s / W) | 0); if (z - Math.abs(x - h.x) * 0.6 > bestZ) { bestZ = z - Math.abs(x - h.x) * 0.6; lx = x; lz = z; } }
    const tag = numberTag(k + 1, ZONE_COLORS[k % ZONE_COLORS.length]); tag.position.set(lx, Hf(lx, lz) + 0.05, lz); g.add(tag);
  }
  return g;
}

function numberTag(n, color) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,0.35)'; x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.fill();
  x.lineWidth = 8; x.strokeStyle = color; x.beginPath(); x.arc(64, 64, 50, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#fff'; x.font = 'bold 72px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 4; return m;
}

// ---- grid helpers ---------------------------------------------------------------------------------------------------
function smoothstep(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function chamfer(m, W, H) {   // distance in cells to the nearest 0 cell (or the grid edge), 3-4 chamfer
  const d = new Float32Array(W * H); const BIG = 1e6;
  for (let s = 0; s < W * H; s++) d[s] = m[s] ? BIG : 0;
  const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : d[j * W + i]);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const s = j * W + i; if (!d[s]) continue; d[s] = Math.min(d[s], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.414, at(i + 1, j - 1) + 1.414); }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const s = j * W + i; if (!d[s]) continue; d[s] = Math.min(d[s], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.414, at(i - 1, j + 1) + 1.414); }
  return d;
}
function blur(f, W, H) {
  const o = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0, c = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= W || y >= H) { c++; continue; } s += f[y * W + x]; c++; } o[j * W + i] = s / c; }
  return o;
}
function chaikin(p) { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } return o; }
// marching squares over cell centres; returns closed loops in cell coordinates
function contour(f, W, H, iso) {
  const v = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : f[j * W + i]);
  const segs = [];
  const lerp = (a, b, va, vb) => { const t = (iso - va) / (vb - va || 1e-6); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  for (let j = -1; j < H; j++) for (let i = -1; i < W; i++) {
    const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], val = p.map(([a, b]) => v(a, b));
    const idx = (val[0] > iso ? 1 : 0) | (val[1] > iso ? 2 : 0) | (val[2] > iso ? 4 : 0) | (val[3] > iso ? 8 : 0);
    if (idx === 0 || idx === 15) continue;
    const e = [lerp(p[0], p[1], val[0], val[1]), lerp(p[1], p[2], val[1], val[2]), lerp(p[2], p[3], val[2], val[3]), lerp(p[3], p[0], val[3], val[0])];
    const T = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] }[idx];
    for (const [a, b] of T) segs.push([e[a], e[b]]);
  }
  // join segments into loops by matching end points
  const key = (p) => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000);
  const from = new Map(); segs.forEach((s, i) => { const k = key(s[0]); if (!from.has(k)) from.set(k, []); from.get(k).push(i); });
  const used = new Uint8Array(segs.length), loops = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue; const loop = [segs[i][0]]; let cur = i;
    while (cur >= 0 && !used[cur]) { used[cur] = 1; const end = segs[cur][1]; loop.push(end); const nx = (from.get(key(end)) || []).find((t) => !used[t]); cur = nx === undefined ? -1 : nx; }
    if (loop.length > 4) loops.push(loop);
  }
  return loops;
}

class Heap {   // binary min-heap of [priority, value]
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(p, v) { const a = this.a; a.push([p, v]); let i = a.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (a[q][0] <= a[i][0]) break; [a[q], a[i]] = [a[i], a[q]]; i = q; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
}

// A running route from one spot to another over the open ground (round tables, barrels, people standing about):
// grid A* on the zone grid, then pulled tight so the runner goes straight wherever nothing is in the way.
// extra: optional Uint8Array of more cells to keep off (the crowd). Returns [{x, z}, ...] ending at `to`.
export function zoneRoute(Z, from, to, extra) {
  const { W, H, x0, z0, cell, open } = Z, N = W * H;
  const pass = (s) => open[s] && !(extra && extra[s]);
  const at = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const snap = (x, z) => { let s = at(x, z); if (s >= 0 && pass(s)) return s; let bs = -1, bd = Infinity;
    for (let t = 0; t < N; t++) if (pass(t)) { const d = Math.hypot(Z.cx(t % W) - x, Z.cz((t / W) | 0) - z); if (d < bd) { bd = d; bs = t; } } return bs; };
  const s0 = snap(from.x, from.z), s1 = snap(to.x, to.z);
  const end = [{ x: to.x, z: to.z }];
  if (s0 < 0 || s1 < 0) return end;
  const clear = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / (cell * 0.5));
    for (let k = 1; k < n; k++) { const s = at(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (s < 0 || !pass(s)) return false; } return true; };
  if (clear(from.x, from.z, to.x, to.z)) return end;
  const g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), heap = new Heap();
  const hx = Z.cx(s1 % W), hz = Z.cz((s1 / W) | 0), hcost = (s) => Math.hypot(Z.cx(s % W) - hx, Z.cz((s / W) | 0) - hz) / cell;
  g[s0] = 0; heap.push(hcost(s0), s0);
  while (heap.size) {
    const [, s] = heap.pop(); if (done[s]) continue; done[s] = 1; if (s === s1) break;
    const i = s % W, j = (s / W) | 0;
    for (const [di, dj, w] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W || b >= H) continue; const t = b * W + a; if (!pass(t) || done[t]) continue;
      const ng = g[s] + w + 0.6 / (1 + Z.room[t]); if (ng < g[t]) { g[t] = ng; prev[t] = s; heap.push(ng + hcost(t), t); }
    }
  }
  if (prev[s1] < 0 && s1 !== s0) return end;
  const cells = []; for (let s = s1; s >= 0; s = prev[s]) cells.push({ x: Z.cx(s % W), z: Z.cz((s / W) | 0) }); cells.reverse();
  cells[cells.length - 1] = { x: to.x, z: to.z };
  // pull tight: from each corner, go to the furthest point still in plain sight
  const out = []; let cur = { x: from.x, z: from.z }, k = 0;
  while (k < cells.length - 1) { let far = k + 1; for (let m = cells.length - 1; m > k + 1; m--) if (clear(cur.x, cur.z, cells[m].x, cells[m].z)) { far = m; break; } cur = cells[far]; out.push(cur); k = far; }
  if (!out.length) out.push(end[0]);
  return out;
}
