// The foliage sheet: one texture of leaf shapes (drawn here in code, nothing downloaded) that the Wilderness pieces
// wear on thin cards. Colour = a light/dark shade that multiplies the piece's own colours; alpha = the cut-out shape.
// 4 x 4 cells. Cell 0 is plain white and solid: every part that is not a leaf card points its UVs there.
import * as THREE from 'three';
import { mulberry32 } from './rng.js';

const GRID = 4, CELL = 256, S = GRID * CELL, PAD = 3 / CELL;
const NAMES = ['solid', 'leaf', 'leafB', 'spray', 'pine', 'pineTip', 'fern', 'round', 'willow', 'grass', 'tall', 'flower', 'spike', 'clover', 'litter', 'ivy'];
export const CELLS = Object.fromEntries(NAMES.map((n, i) => [n, i]));
// uv of a point in a cell: s = 0..1 left to right, t = 0..1 from the cell's bottom edge to its top
export function cellUV(cell, s, t, out, o = 0) {
  const c = cell % GRID, r = Math.floor(cell / GRID);
  out[o] = (c + PAD + s * (1 - 2 * PAD)) / GRID;
  out[o + 1] = (r + 1 - PAD - t * (1 - 2 * PAD)) / GRID;
  return out;
}
export const SOLID_UV = [0.5 / GRID, 0.5 / GRID];

// draws every shape twice: shaded on the colour canvas, white on the mask canvas
function painter() {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const cc = mk(), mc = mk(), col = cc.getContext('2d'), msk = mc.getContext('2d');
  col.fillStyle = 'rgb(150,150,150)'; col.fillRect(0, 0, S, S);
  msk.fillStyle = '#000'; msk.fillRect(0, 0, S, S);
  const g = (k, t) => {
    const v = Math.max(0, Math.min(1, k)) * 255;
    return t ? `rgb(${Math.round(v * t[0])},${Math.round(v * t[1])},${Math.round(v * t[2])})` : `rgb(${Math.round(v)},${Math.round(v)},${Math.round(v)})`;
  };
  const both = (fn) => { fn(col); fn(msk); };
  return {
    col, msk,
    cell(i, fn) {
      const x = (i % GRID) * CELL, y = Math.floor(i / GRID) * CELL;
      both((c) => { c.save(); c.beginPath(); c.rect(x, y, CELL, CELL); c.clip(); c.translate(x, y); });
      fn(this, mulberry32(977 + i * 131));
      both((c) => c.restore());
    },
    fill(path, k, tint) { col.fillStyle = g(k, tint); msk.fillStyle = '#fff'; both((c) => { c.beginPath(); path(c); c.fill(); }); },
    stroke(path, k, w, tint) { col.strokeStyle = g(k, tint); msk.strokeStyle = '#fff'; both((c) => { c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); path(c); c.stroke(); }); },
    // colour only: detail on shapes that are already there
    tone(path, k, w, tint) { col.strokeStyle = g(k, tint); col.lineWidth = w; col.lineCap = 'round'; col.beginPath(); path(col); col.stroke(); },
  };
}
const R = (r, a, b) => a + (b - a) * r();
const TAU = Math.PI * 2;
// a pointed oval leaf from its base, heading along `ang`
const leafPath = (x, y, len, wid, ang, belly = 0.45) => (c) => {
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  const tx = x + dx * len, ty = y + dy * len, mx = x + dx * len * belly, my = y + dy * len * belly;
  c.moveTo(x, y); c.quadraticCurveTo(mx + nx * wid, my + ny * wid, tx, ty); c.quadraticCurveTo(mx - nx * wid, my - ny * wid, x, y);
};
const circle = (x, y, rad) => (c) => { c.moveTo(x + rad, y); c.arc(x, y, rad, 0, TAU); };
const line = (x0, y0, x1, y1) => (c) => { c.moveTo(x0, y0); c.lineTo(x1, y1); };

// a clump of leaves: an uneven patch packed with leaves of mixed light and dark, lighter toward the top
function cluster(p, r, { round = false, n = [70, 70, 60], spread = 114, len = [26, 38], seedTwigs = 0 } = {}) {
  const cx = 128, cy = 128;
  const lobes = [r() * TAU, r() * TAU, r() * TAU], edge = (a) => spread * (0.8 + 0.1 * Math.sin(a * 3 + lobes[0]) + 0.07 * Math.sin(a * 5 + lobes[1]) + 0.05 * Math.sin(a * 8 + lobes[2]));
  for (let i = 0; i < seedTwigs; i++) { const a = r() * TAU, L = edge(a) * R(r, 0.6, 0.9); p.stroke(line(cx, cy, cx + Math.cos(a) * L, cy + Math.sin(a) * L), 0.42, 3); }
  for (let L = 0; L < 3; L++) {
    for (let i = 0; i < n[L]; i++) {
      const a = r() * TAU, ln = R(r, len[0], len[1]) * (round ? 0.5 : 1);
      const d = Math.min(edge(a) - ln * (round ? 1 : 0.7), edge(a) * Math.pow(r(), 0.55) * [1, 0.97, 0.9][L]);
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      const k = [0.52, 0.7, 0.86][L] + R(r, -0.08, 0.1) + (128 - y) / 256 * 0.2;
      if (round) {
        p.fill((c) => { c.ellipse(x, y, ln, ln * R(r, 0.78, 0.95), r() * TAU, 0, TAU); }, k);
      } else {
        const dir = a * (L ? 0.35 : 1) + R(r, -1.6, 1.6) + (L ? Math.PI / 2 : 0);
        const bx = x - Math.cos(dir) * ln * 0.5, by = y - Math.sin(dir) * ln * 0.5;
        p.fill(leafPath(bx, by, ln, ln * R(r, 0.5, 0.66), dir), k);
        if (L > 0) p.tone(line(bx, by, bx + Math.cos(dir) * ln * 0.8, by + Math.sin(dir) * ln * 0.8), k + 0.1, 1);
      }
    }
  }
}
// a branch tip: a few twigs fanning up from the bottom, leaves in pairs along them
function spray(p, r) {
  const twigs = [[128, 252, 128, 26, 0], [128, 200, 52, 70, -1], [128, 190, 206, 62, 1], [128, 140, 78, 28, -1], [128, 150, 182, 30, 1]];
  for (const [x0, y0, x1, y1] of twigs) p.stroke((c) => { c.moveTo(x0, y0); c.quadraticCurveTo(x0, (y0 + y1) / 2, x1, y1); }, 0.42, 4);
  for (let pass = 0; pass < 2; pass++) for (const [x0, y0, x1, y1] of twigs) {
    const n = 7;
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t, mx = x0, my = (y0 + y1) / 2;
      const x = u * u * x0 + 2 * u * t * mx + t * t * x1, y = u * u * y0 + 2 * u * t * my + t * t * y1;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      for (const sd of [-1, 1]) {
        if (pass === 0 && r() < 0.3) continue;
        const ln = R(r, 30, 44) * (1 - t * 0.25), a = ang + sd * R(r, 0.5, 1.1);
        p.fill(leafPath(x, y, ln, ln * 0.36, a), (pass ? 0.84 : 0.62) + R(r, -0.07, 0.07) + (128 - y) / 256 * 0.14);
        if (pass) p.tone(line(x, y, x + Math.cos(a) * ln * 0.8, y + Math.sin(a) * ln * 0.8), 1, 1);
      }
      if (i === n) { const ln = R(r, 34, 44); p.fill(leafPath(x, y, ln, ln * 0.36, ang + R(r, -0.2, 0.2)), 0.9); }
    }
  }
}
// a conifer bough: base at the bottom middle, tip at the top; many fine side twigs thick with short needles
function bough(p, r, { reach = 104, a0 = 1.05, a1 = 0.5, tipOnly = false } = {}) {
  const x0 = 128, yb = 252, yt = 8, H = yb - yt;
  const twigs = [];
  const steps = tipOnly ? 16 : 19;
  for (let i = 0; i < steps; i++) {
    const t = i / steps * 0.95;
    const len = tipOnly ? 8 + reach * (1 - t) : 10 + reach * Math.pow(1 - t, 0.9) * (0.45 + 0.55 * Math.min(1, t / 0.2));
    for (const sd of [-1, 1]) {
      const tt = t + (sd > 0 ? 0.025 : 0) + R(r, -0.008, 0.008), ang = a0 + (a1 - a0) * tt + R(r, -0.1, 0.1);
      const y = yb - H * tt, L = len * R(r, 0.72, 1.1);
      const dx = Math.sin(ang) * sd, dy = -Math.cos(ang);      // up the cell, swung out to the side by ang
      twigs.push([x0, y, dx, dy, L]);
      if (!tipOnly && L > 40) for (const u of [0.38, 0.66]) {      // side sprays off the longer twigs
        const b = ang * (u < 0.5 ? 0.3 : 1.7), ll = L * (u < 0.5 ? 0.4 : 0.3) * R(r, 0.8, 1.15);
        twigs.push([x0 + dx * L * u, y + dy * L * u, Math.sin(b) * sd, -Math.cos(b), ll]);
      }
    }
  }
  twigs.push([x0, yb, 0, -1, H]);
  for (const [x, y, dx, dy, L] of twigs) p.stroke(line(x, y, x + dx * L, y + dy * L), 0.4, 5.5);      // dark body: holds together from far away
  for (let pass = 0; pass < 2; pass++) for (const [x, y, dx, dy, L] of twigs) {
    const n = Math.max(3, Math.round(L / 4));
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x + dx * L * t, py = y + dy * L * t;
      for (const sd of [-1, 1]) {
        const na = Math.atan2(dy, dx) + sd * R(r, 0.5, 0.95), nl = R(r, 6.5, 10.5) * (1 - t * 0.35);
        const ox = pass ? R(r, -1.2, 1.2) : 0;
        p.stroke(line(px + ox, py, px + ox + Math.cos(na) * nl, py + Math.sin(na) * nl), pass ? 0.76 + r() * 0.3 - (py - 128) / 256 * 0.1 : 0.5 + r() * 0.1, pass ? 1.5 : 2.6);
      }
    }
  }
}
// a fern frond: stem up the middle, narrow leaflets in pairs, longest a third of the way up
function frond(p, r) {
  const x0 = 128, yb = 252, yt = 10, H = yb - yt, n = 22;
  p.stroke(line(x0, yb, x0, yt + 6), 0.5, 3.5);
  for (let i = 0; i < n; i++) {
    const t = 0.06 + i / n * 0.92, y = yb - H * t;
    const len = 12 + 88 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), 0.75) * (1 - t * 0.2);
    for (const sd of [-1, 1]) {
      const ang = -Math.PI / 2 + sd * (1.2 - t * 0.5);
      const k = 0.7 + (i % 2) * 0.12 + R(r, -0.04, 0.04) + t * 0.12;
      p.fill(leafPath(x0, y, len, Math.max(4.5, len * 0.13), ang, 0.35), k);
      p.tone(line(x0, y, x0 + Math.cos(ang) * len * 0.85, y + Math.sin(ang) * len * 0.85), k + 0.14, 1);
    }
  }
}
// hanging strands of narrow leaves (willow), solid along the top
function strandsCell(p, r, { n = 13, wide = false } = {}) {
  p.fill((c) => c.rect(0, 0, 256, wide ? 12 : 20), 0.56);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const x0 = 10 + (i + 0.5) / n * 236 + R(r, -5, 5), L = 244 * R(r, pass ? 0.5 : 0.62, 1), ph = r() * 6, amp = R(r, 3, 7);
    const X = (t) => x0 + Math.sin(t * 3.2 + ph) * amp * t;
    const sh = (pass ? 0.8 : 0.6) + R(r, -0.06, 0.08);
    p.stroke((c) => { c.moveTo(x0, 0); for (let k = 1; k <= 10; k++) c.lineTo(X(k / 10), 4 + L * k / 10); }, sh - 0.12, wide ? 2 : 2.5);
    const step = wide ? 15 : 8.5;
    for (let y = 6; y < L; y += step) {
      const t = y / L, x = X(t), sd = Math.round(y / step) % 2 ? 1 : -1;
      if (wide) {       // ivy: broad pointed leaves
        const ln = R(r, 17, 24), a = Math.PI / 2 + sd * R(r, 0.6, 1.2);
        p.fill(leafPath(x, 4 + y, ln, ln * 0.52, a, 0.3), sh + R(r, -0.06, 0.1) + t * 0.1);
      } else {
        const ln = R(r, 15, 21), a = Math.PI / 2 + sd * R(r, 0.25, 0.55);
        p.fill(leafPath(x, 4 + y, ln, 4.2, a), sh + R(r, -0.05, 0.08) + t * 0.16);
      }
    }
  }
}
// grass: blades fanning up from the bottom edge
function blades(p, r, { n = 26, hmin = 90, hmax = 236, heads = 0, w0 = 4.6 } = {}) {
  const list = [];
  for (let i = 0; i < n; i++) list.push({ bx: 128 + R(r, -62, 62), h: R(r, hmin, hmax), k: R(r, 0, 1) });
  list.sort((a, b) => b.h - a.h);
  list.forEach((b, i) => {
    const lean = (b.bx - 128) * R(r, 0.2, 1.1) + R(r, -26, 26), tipx = Math.max(8, Math.min(248, b.bx + lean)), tipy = 252 - b.h;
    const mx = b.bx + lean * 0.15, my = 252 - b.h * 0.6;
    const pt = (t) => { const u = 1 - t; return [u * u * b.bx + 2 * u * t * mx + t * t * tipx, u * u * 252 + 2 * u * t * my + t * t * tipy]; };
    const w = w0 * R(r, 0.75, 1.2), N = 9;
    const shade = 0.6 + i / n * 0.28 + R(r, -0.05, 0.05);
    p.fill((c) => {
      for (let k = 0; k <= N; k++) { const [x, y] = pt(k / N), hw = w * Math.pow(1 - k / N, 0.7) + 0.6; if (k === 0) c.moveTo(x - hw, y); else c.lineTo(x - hw, y); }
      for (let k = N; k >= 0; k--) { const [x, y] = pt(k / N), hw = w * Math.pow(1 - k / N, 0.7) + 0.6; c.lineTo(x + hw, y); }
      c.closePath();
    }, shade);
    p.tone((c) => { for (let k = 0; k <= N; k++) { const [x, y] = pt(k / N); if (k === 0) c.moveTo(x, y); else c.lineTo(x, y); } }, shade + 0.12, 1.2);
  });
  for (let i = 0; i < heads; i++) {
    const bx = 128 + R(r, -50, 50), tx = bx + R(r, -30, 30), ty = R(r, 14, 50);
    p.stroke((c) => { c.moveTo(bx, 252); c.quadraticCurveTo(bx, 120, tx, ty + 40); }, 0.66, 2.4);
    for (let k = 0; k < 9; k++) { const y = ty + k * 5; p.fill(leafPath(tx + (k % 2 ? 2 : -2), y + 6, 12, 3.6, -Math.PI / 2 + (k % 2 ? 0.5 : -0.5)), 0.86 + r() * 0.14, [1, 0.94, 0.72]); }
  }
  p.fill((c) => c.ellipse(128, 254, 70, 9, 0, 0, TAU), 0.55);
}
function flower(p, r) {
  const cx = 128, cy = 128, n = 6;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.2; p.fill((c) => c.ellipse(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62, 60, 33, a, 0, TAU), 0.92 + (i % 2) * 0.08); }
  for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.2; p.tone(line(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30, cx + Math.cos(a) * 96, cy + Math.sin(a) * 96), 0.78, 3); }
  p.fill(circle(cx, cy, 30), 0.55, [1, 0.72, 0.2]);
  p.fill(circle(cx - 3, cy - 3, 22), 1, [1, 0.86, 0.3]);
}
// a flower spike: little blooms packed up a stalk, narrowing to the tip
function spike(p, r) {
  for (let pass = 0; pass < 2; pass++) for (let y = 246; y > 14; y -= 9) {
    const t = (246 - y) / 232, w = 6 + 38 * Math.pow(1 - t, 0.8), rows = Math.max(1, Math.round(w / 9));
    for (let i = 0; i < rows; i++) {
      const x = 128 + (rows === 1 ? 0 : (i / (rows - 1) - 0.5) * w * 2) + R(r, -3, 3);
      p.fill((c) => c.ellipse(x, y + R(r, -3, 3), 10 - t * 4, 8 - t * 3, R(r, -0.5, 0.5), 0, TAU), (pass ? 0.8 : 0.58) + r() * 0.16 + t * 0.12);
    }
  }
}
function clover(p, r) {
  for (let i = 0; i < 13; i++) {
    const x = R(r, 34, 222), y = R(r, 34, 222), a0 = r() * TAU, rad = R(r, 11, 15), k = 0.68 + r() * 0.3;
    for (let j = 0; j < 3; j++) { const a = a0 + j * TAU / 3; p.fill(circle(x + Math.cos(a) * rad * 0.95, y + Math.sin(a) * rad * 0.95, rad), k - j * 0.03); }
    for (let j = 0; j < 3; j++) { const a = a0 + j * TAU / 3; p.tone(line(x, y, x + Math.cos(a) * rad * 1.5, y + Math.sin(a) * rad * 1.5), k + 0.16, 1.4); }
  }
}
function litter(p, r) {
  const tints = [[1, 0.86, 0.62], [1, 0.74, 0.5], [0.92, 1, 0.7], [1, 0.95, 0.8], [0.86, 0.7, 0.52]];
  for (let i = 0; i < 34; i++) {
    const a = r() * TAU, d = Math.pow(r(), 0.7) * 100, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, ln = R(r, 20, 32), dir = r() * TAU;
    const k = 0.66 + r() * 0.34;
    p.fill(leafPath(x - Math.cos(dir) * ln / 2, y - Math.sin(dir) * ln / 2, ln, ln * R(r, 0.3, 0.42), dir), k, tints[Math.floor(r() * tints.length)]);
    p.tone(line(x - Math.cos(dir) * ln * 0.4, y - Math.sin(dir) * ln * 0.4, x + Math.cos(dir) * ln * 0.4, y + Math.sin(dir) * ln * 0.4), k * 0.7, 1);
  }
}

let _tex = null;
export function foliageTexture() {
  if (_tex) return _tex;
  const p = painter();
  p.cell(CELLS.solid, (q) => { q.fill((c) => c.rect(-2, -2, 260, 260), 1); });
  p.cell(CELLS.leaf, (q, r) => cluster(q, r));
  p.cell(CELLS.leafB, (q, r) => cluster(q, r, { n: [56, 56, 48], len: [30, 44], seedTwigs: 4 }));
  p.cell(CELLS.spray, spray);
  p.cell(CELLS.pine, (q, r) => bough(q, r));
  p.cell(CELLS.pineTip, (q, r) => bough(q, r, { tipOnly: true, reach: 96, a0: 0.7, a1: 0.4 }));
  p.cell(CELLS.fern, frond);
  p.cell(CELLS.round, (q, r) => cluster(q, r, { round: true, n: [46, 44, 38], len: [18, 25], seedTwigs: 7, spread: 108 }));
  p.cell(CELLS.willow, (q, r) => strandsCell(q, r));
  p.cell(CELLS.grass, (q, r) => blades(q, r));
  p.cell(CELLS.tall, (q, r) => blades(q, r, { n: 16, hmin: 120, hmax: 200, heads: 4, w0: 4.4 }));
  p.cell(CELLS.flower, flower);
  p.cell(CELLS.spike, spike);
  p.cell(CELLS.clover, clover);
  p.cell(CELLS.litter, litter);
  p.cell(CELLS.ivy, (q, r) => strandsCell(q, r, { n: 7, wide: true }));
  const A = p.col.getImageData(0, 0, S, S).data, M = p.msk.getImageData(0, 0, S, S).data;
  const out = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { out[i * 4] = A[i * 4]; out[i * 4 + 1] = A[i * 4 + 1]; out[i * 4 + 2] = A[i * 4 + 2]; out[i * 4 + 3] = M[i * 4]; }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4; t.needsUpdate = true;
  t.userData.canvases = [p.col.canvas, p.msk.canvas];
  return (_tex = t);
}
