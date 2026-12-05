// The surface sheet: a stack of repeating textures (drawn here in code, nothing downloaded) that solid parts of the
// Streets pieces wear: dressed stone, rubble, plaster, timber, boards, thatch, roof tiles, slates, brick and two kinds
// of leaded window glass, plus a rug and woven cloth for the Tavern. Each layer is a light/dark shade, near white on average, that multiplies the part's own colour.
// A vertex picks its layer and where on it with the aSurf attribute: (u, v, layer). Layer 0 = no texture.
import * as THREE from 'three';
import { mulberry32 } from './rng.js';

const NAMES = ['none', 'ashlar', 'rubble', 'plaster', 'timber', 'planks', 'thatch', 'tile', 'slate', 'brick', 'lattice', 'panes', 'carpet', 'weave'];
export const SURF = Object.fromEntries(NAMES.map((n, i) => [n, i]));
// the size in metres of one repeat of each layer: [across, along]
export const TILE = [[1, 1], [3.2, 3.2], [2.4, 2.4], [4, 4], [0.8, 1.6], [1.6, 3.2], [2.2, 2.2], [1.6, 1.6], [1.76, 1.6], [1.2, 1.2], [1, 1], [1, 1], [1, 1], [0.5, 0.5]];
const MEAN = 0.8;                         // every layer is levelled to this average (linear) ...
export const SURF_GAIN = 1 / MEAN;        // ... so a part multiplies its colour by this to keep the colour it asked for
const S = 512;

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
// a grey of brightness k (0..1), pushed warm (+) or cool (-), with alpha
const tone = (k, warm = 0, a = 1) => { const v = 255 * k; return `rgba(${clamp(v + warm * 14)},${clamp(v + warm * 3)},${clamp(v - warm * 16)},${a})`; };
const R = (r, a, b) => a + (b - a) * r();
// call fn at (x, y) and at every wrapped copy of it that can touch the square, so shapes tile
function wrap(x, y, rad, fn) {
  for (const ox of [-S, 0, S]) { if (x + ox + rad < 0 || x + ox - rad > S) continue; for (const oy of [-S, 0, S]) { if (y + oy + rad < 0 || y + oy - rad > S) continue; fn(x + ox, y + oy); } }
}
function speckle(cx, r, n, a = 0.07, size = 2) {
  for (let i = 0; i < n; i++) { const v = r() < 0.5 ? 0 : 255; cx.fillStyle = `rgba(${v},${v},${v},${a * (0.4 + r())})`; cx.fillRect(r() * S, r() * S, 1 + r() * size, 1 + r() * size); }
}
// big soft light and dark clouds
function mottle(cx, r, n, rad0, rad1, a) {
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, rad = R(r, rad0, rad1), v = r() < 0.5 ? 0 : 255, al = a * (0.4 + r() * 0.6);
    wrap(x, y, rad, (px, py) => { const g = cx.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(${v},${v},${v},${al})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); cx.fillStyle = g; cx.fillRect(px - rad, py - rad, rad * 2, rad * 2); });
  }
}
function roundRect(cx, x, y, w, h, rr) { cx.beginPath(); cx.moveTo(x + rr, y); cx.arcTo(x + w, y, x + w, y + h, rr); cx.arcTo(x + w, y + h, x, y + h, rr); cx.arcTo(x, y + h, x, y, rr); cx.arcTo(x, y, x + w, y, rr); cx.closePath(); }
// a closed lumpy outline round (x, y): radii rx, ry, `rough` = how uneven, `sq` = how square (0 round .. 1 boxy)
function lump(cx, r, x, y, rx, ry, rough, sq, rot = 0) {
  const n = 9, pts = [], ph = r() * 6.28;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + ph, c = Math.cos(a), s = Math.sin(a);
    const box = 1 / Math.max(Math.abs(c), Math.abs(s)), rr = (1 + (box - 1) * sq) * (1 + (r() - 0.5) * rough);
    const lx = c * rx * rr, ly = s * ry * rr;
    pts.push([x + lx * Math.cos(rot) - ly * Math.sin(rot), y + lx * Math.sin(rot) + ly * Math.cos(rot)]);
  }
  cx.beginPath();
  for (let k = 0; k <= n; k++) { const a = pts[k % n], b = pts[(k + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (!k) cx.moveTo(mx, my); else cx.quadraticCurveTo(a[0], a[1], mx, my); }
  cx.closePath();
}
// packed stones: rubble walls and cobbles. o: cols, rows, size (of the cell), rough, sq, joint (brightness), lo, hi, warm, lift
export function paintStones(cx, r, o) {
  const cw = S / o.cols, ch = S / o.rows, list = [];
  cx.fillStyle = tone(o.joint, o.warm || 0); cx.fillRect(0, 0, S, S);
  speckle(cx, r, 2500, 0.1, 2);
  for (let row = 0; row < o.rows; row++) for (let col = 0; col < o.cols; col++) {
    const big = r() < (o.bigs || 0) ? 1.25 : 1;
    list.push({ x: (col + 0.5 + (row % 2) * 0.5 + (r() - 0.5) * (o.jit ?? 0.35)) * cw, y: (row + 0.5 + (r() - 0.5) * (o.jit ?? 0.35)) * ch, rx: cw * o.size * R(r, 0.86, 1.1) * big, ry: ch * o.size * R(r, 0.86, 1.1) * big, k: R(r, o.lo, o.hi), w: (o.warm || 0) + (r() - 0.5) * (o.hue ?? 0.5), rot: (r() - 0.5) * (o.turn ?? 0.5), o: r() });
  }
  list.sort((a, b) => a.o - b.o);
  for (const s of list) {
    const seed = Math.floor(r() * 1e9);
    wrap(s.x, s.y, Math.max(s.rx, s.ry) * 1.5, (px, py) => {
      const rr = mulberry32(seed);
      lump(cx, rr, px, py, s.rx, s.ry, o.rough, o.sq, s.rot);
      cx.lineWidth = o.gap || 4; cx.strokeStyle = tone(o.joint * (o.edge || 0.72), o.warm || 0); cx.stroke();
      const g = cx.createRadialGradient(px - s.rx * 0.25, py - s.ry * 0.35, 1, px, py, Math.max(s.rx, s.ry) * 1.15);
      g.addColorStop(0, tone(s.k * (1 + (o.lift ?? 0.1)), s.w)); g.addColorStop(0.65, tone(s.k, s.w)); g.addColorStop(1, tone(s.k * (1 - (o.lift ?? 0.1) * 2.2), s.w));
      cx.fillStyle = g; cx.fill();
      // a few scuffs so no stone is a plain gradient
      cx.save(); cx.clip();
      for (let i = 0; i < 5; i++) { cx.fillStyle = tone(rr() < 0.5 ? 0.2 : 1, 0, 0.05 + rr() * 0.06); const a = rr() * 6.28, d = rr() * s.rx * 0.7; cx.beginPath(); cx.ellipse(px + Math.cos(a) * d, py + Math.sin(a) * d * 0.8, 2 + rr() * s.rx * 0.35, 1.5 + rr() * s.ry * 0.25, rr() * 3, 0, 6.3); cx.fill(); }
      cx.restore();
    });
  }
  speckle(cx, r, 2600, 0.06, 2);
}

// ---- the layers ------------------------------------------------------------------------------------------------------------
// dressed stone in level courses: blocks of mixed length with fine joints (3.2 m: ten courses)
function ashlar(cx, r) {
  const rows = 10, h = S / rows;
  cx.fillStyle = tone(0.62, 0.3); cx.fillRect(0, 0, S, S);
  for (let row = 0; row < rows; row++) {
    const xs = []; let x = r() * h;
    while (x < S + h) { xs.push(x); x += h * R(r, 1.35, 2.9); }
    const total = x - xs[0];                          // stretch the course so it closes on itself
    for (let i = 0; i < xs.length; i++) {
      const x0 = xs[0] + (xs[i] - xs[0]) * S / total, x1 = xs[0] + ((i + 1 < xs.length ? xs[i + 1] : x) - xs[0]) * S / total;
      const k = R(r, 0.87, 1), w = (r() - 0.5) * 0.35, seed = Math.floor(r() * 1e9);
      for (const ox of [-S, 0, S]) {
        if (x1 + ox < 0 || x0 + ox > S) continue;
        const rr = mulberry32(seed), y = row * h;
        const g = cx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, tone(k * 1.05, w)); g.addColorStop(0.75, tone(k * 0.98, w)); g.addColorStop(1, tone(k * 0.88, w));
        cx.fillStyle = g; roundRect(cx, x0 + ox + 1.6, y + 1.6, x1 - x0 - 3.2, h - 3.2, 2.5); cx.fill();
        cx.save(); cx.clip();
        for (let j = 0; j < 9; j++) {            // tooling marks and soft stains
          cx.strokeStyle = tone(rr() < 0.5 ? 0.25 : 1, 0, 0.05 + rr() * 0.05); cx.lineWidth = 1 + rr() * 1.5;
          const px = x0 + ox + rr() * (x1 - x0), py = y + rr() * h, len = 6 + rr() * 16; cx.beginPath(); cx.moveTo(px, py); cx.lineTo(px + len * 0.5, py + len); cx.stroke();
        }
        if (rr() < 0.3) { cx.fillStyle = tone(0.2, 0, 0.1); cx.beginPath(); cx.ellipse(x0 + ox + rr() * (x1 - x0), y + rr() * h, 8 + rr() * 20, 6 + rr() * 10, 0, 0, 6.3); cx.fill(); }
        cx.restore();
        cx.fillStyle = tone(1, 0, 0.16); cx.fillRect(x0 + ox + 3, y + 2, x1 - x0 - 6, 1.4);
      }
    }
  }
  mottle(cx, r, 26, 50, 130, 0.08);
  speckle(cx, r, 3600, 0.06);
}
function rubble(cx, r) {
  paintStones(cx, r, { cols: 6, rows: 9, size: 0.6, rough: 0.2, sq: 0.8, joint: 0.56, lo: 0.76, hi: 1, warm: 0.2, hue: 0.5, gap: 2.5, bigs: 0.25, lift: 0.05, turn: 0.22, edge: 0.82 });
  mottle(cx, r, 18, 50, 120, 0.07);
}
// lime plaster: soft clouds, trowel sweeps, hairline cracks, a little grit
function plaster(cx, r) {
  cx.fillStyle = tone(0.9, 0.15); cx.fillRect(0, 0, S, S);
  mottle(cx, r, 70, 30, 120, 0.075);
  for (let i = 0; i < 110; i++) {             // trowel sweeps: long faint arcs
    const x = r() * S, y = r() * S, len = R(r, 40, 130), a = (r() - 0.5) * 1.2, v = r() < 0.5 ? 0 : 255;
    wrap(x, y, len, (px, py) => { cx.strokeStyle = `rgba(${v},${v},${v},${0.008 + r() * 0.01})`; cx.lineWidth = R(r, 8, 22); cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(px, py); cx.quadraticCurveTo(px + Math.cos(a) * len * 0.5, py + Math.sin(a) * len * 0.5 - 8, px + Math.cos(a) * len, py + Math.sin(a) * len); cx.stroke(); });
  }
  for (let i = 0; i < 7; i++) {               // hairline cracks
    let x = r() * S, y = r() * S, a = R(r, 1.0, 2.1); const seed = Math.floor(r() * 1e9), n = 10 + Math.floor(r() * 12);
    wrap(x, y, 160, (px, py) => { const rr = mulberry32(seed); let qx = px, qy = py, qa = a; cx.strokeStyle = tone(0.3, 0.2, 0.2); cx.lineWidth = 1; cx.beginPath(); cx.moveTo(qx, qy); for (let k = 0; k < n; k++) { qa += (rr() - 0.5) * 0.9; qx += Math.cos(qa) * 9; qy += Math.sin(qa) * 9; cx.lineTo(qx, qy); } cx.stroke(); });
  }
  speckle(cx, r, 5200, 0.05, 2);
}
// a hewn beam: grain running along (down the picture), checks, a knot or two. Tiles both ways.
function timber(cx, r) {
  cx.fillStyle = tone(0.84, 0.25); cx.fillRect(0, 0, S, S);
  for (let i = 0; i < 9; i++) { const x = r() * S, w = R(r, 30, 90), v = r() < 0.5 ? 0 : 255; for (const ox of [-S, 0, S]) { const g = cx.createLinearGradient(x + ox - w, 0, x + ox + w, 0); g.addColorStop(0, `rgba(${v},${v},${v},0)`); g.addColorStop(0.5, `rgba(${v},${v},${v},0.09)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); cx.fillStyle = g; cx.fillRect(x + ox - w, 0, w * 2, S); } }
  const grain = (n, a0, a1, w0, w1) => {
    for (let i = 0; i < n; i++) {
      const x = r() * S, amp = R(r, 1.5, 6), ph = r() * 6.28, f = 1 + Math.floor(r() * 2), dark = r() < 0.68;
      for (const ox of [-S, 0, S]) {
        cx.strokeStyle = dark ? tone(0.25, 0.4, R(r, a0, a1)) : tone(1, 0.3, R(r, a0, a1) * 0.7); cx.lineWidth = R(r, w0, w1);
        cx.beginPath(); for (let y = -8; y <= S + 8; y += 16) { const px = x + ox + Math.sin(y / S * 6.2832 * f + ph) * amp; y < 0 ? cx.moveTo(px, y) : cx.lineTo(px, y); } cx.stroke();
      }
    }
  };
  grain(150, 0.08, 0.24, 0.7, 2.2); grain(30, 0.2, 0.4, 1.2, 2.8);
  for (let i = 0; i < 9; i++) {               // checks: short dark splits along the grain
    const x = r() * S, y = r() * S, len = R(r, 40, 150);
    wrap(x, y, len, (px, py) => { cx.strokeStyle = tone(0.12, 0.3, 0.55); cx.lineWidth = 2.2; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(px, py); cx.quadraticCurveTo(px + 3, py + len / 2, px - 1, py + len); cx.stroke(); cx.strokeStyle = tone(1, 0.3, 0.14); cx.lineWidth = 1; cx.beginPath(); cx.moveTo(px + 2.4, py + 4); cx.lineTo(px + 2, py + len - 4); cx.stroke(); });
  }
  for (let i = 0; i < 3; i++) {               // knots
    const x = r() * S, y = r() * S, rx = R(r, 7, 13), ry = rx * R(r, 1.5, 2.2);
    wrap(x, y, 40, (px, py) => { for (let k = 4; k >= 0; k--) { cx.strokeStyle = tone(0.2, 0.4, 0.22); cx.lineWidth = 1.4; cx.beginPath(); cx.ellipse(px, py, rx * (0.3 + k * 0.32), ry * (0.3 + k * 0.32), 0, 0, 6.3); cx.stroke(); } cx.fillStyle = tone(0.3, 0.4, 0.6); cx.beginPath(); cx.ellipse(px, py, rx * 0.35, ry * 0.3, 0, 0, 6.3); cx.fill(); });
  }
  speckle(cx, r, 2600, 0.05, 2);
}
// boards side by side, running down the picture: eight to a repeat, each its own shade, with seams, butt joints and nails
function planks(cx, r) {
  const n = 8, w = S / n;
  for (let b = 0; b < n; b++) {
    const k = R(r, 0.74, 1), wm = 0.25 + (r() - 0.5) * 0.5, x0 = b * w;
    cx.fillStyle = tone(k, wm); cx.fillRect(x0, 0, w, S);
    cx.save(); cx.beginPath(); cx.rect(x0, 0, w, S); cx.clip();
    for (let i = 0; i < 20; i++) {
      const x = x0 + r() * w, amp = R(r, 1, 4), ph = r() * 6.28, dark = r() < 0.7;
      cx.strokeStyle = dark ? tone(0.2, 0.4, R(r, 0.06, 0.22)) : tone(1, 0.3, R(r, 0.05, 0.14)); cx.lineWidth = R(r, 0.7, 2.2);
      cx.beginPath(); for (let y = -8; y <= S + 8; y += 16) { const px = x + Math.sin(y / S * 6.2832 + ph) * amp; y < 0 ? cx.moveTo(px, y) : cx.lineTo(px, y); } cx.stroke();
    }
    if (r() < 0.5) { const ky = r() * S, kx = x0 + R(r, 0.3, 0.7) * w; for (const oy of [-S, 0, S]) { for (let q = 3; q >= 0; q--) { cx.strokeStyle = tone(0.2, 0.4, 0.25); cx.lineWidth = 1.3; cx.beginPath(); cx.ellipse(kx, ky + oy, 3 + q * 3.2, 5 + q * 5.5, 0, 0, 6.3); cx.stroke(); } cx.fillStyle = tone(0.25, 0.4, 0.7); cx.beginPath(); cx.ellipse(kx, ky + oy, 3.5, 5, 0, 0, 6.3); cx.fill(); } }
    const jy = r() * S;                        // one butt joint per board, two nails either side
    for (const oy of [-S, 0, S]) {
      cx.fillStyle = tone(0.1, 0.3, 0.75); cx.fillRect(x0, jy + oy - 1.2, w, 2.4); cx.fillStyle = tone(1, 0.2, 0.12); cx.fillRect(x0, jy + oy + 1.2, w, 1.5);
      cx.fillStyle = tone(0.08, 0, 0.8); for (const dy of [-9, 9]) for (const fx of [0.25, 0.75]) { cx.beginPath(); cx.arc(x0 + w * fx, jy + oy + dy, 1.8, 0, 6.3); cx.fill(); }
    }
    cx.restore();
    const g = cx.createLinearGradient(x0, 0, x0 + w, 0); g.addColorStop(0, 'rgba(255,255,255,0.1)'); g.addColorStop(0.12, 'rgba(255,255,255,0)'); g.addColorStop(0.85, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
    cx.fillStyle = g; cx.fillRect(x0, 0, w, S);
    cx.fillStyle = tone(0.06, 0.2, 0.9); cx.fillRect(x0 + w - 1.6, 0, 2.6, S);
  }
  speckle(cx, r, 2400, 0.05, 2);
}
// combed straw running down the picture, laid in three shaggy courses to a repeat
function thatch(cx, r) {
  cx.fillStyle = tone(0.72, 0.3); cx.fillRect(0, 0, S, S);
  for (let i = 0; i < 12; i++) { const x = r() * S, w = R(r, 20, 70), v = r() < 0.55 ? 0 : 255; for (const ox of [-S, 0, S]) { const g = cx.createLinearGradient(x + ox - w, 0, x + ox + w, 0); g.addColorStop(0, `rgba(${v},${v},${v},0)`); g.addColorStop(0.5, `rgba(${v},${v},${v},0.1)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); cx.fillStyle = g; cx.fillRect(x + ox - w, 0, w * 2, S); } }
  const straw = (n, len0, len1, a0, a1, w0, w1, y0 = 0, y1 = S) => {
    cx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = r() * S, y = R(r, y0, y1), len = R(r, len0, len1), lean = (r() - 0.5) * 0.12 * len, q = r();
      const col = q < 0.4 ? tone(R(r, 0.3, 0.55), 0.5, R(r, a0, a1)) : q < 0.85 ? tone(R(r, 0.8, 1), 0.45, R(r, a0, a1)) : tone(1, 0.1, R(r, a0, a1));
      const lw = R(r, w0, w1);
      wrap(x, y + len / 2, len, (px, py) => { cx.strokeStyle = col; cx.lineWidth = lw; cx.beginPath(); cx.moveTo(px, py - len / 2); cx.lineTo(px + lean, py + len / 2); cx.stroke(); });
    }
  };
  straw(2600, 40, 150, 0.2, 0.55, 1, 2.6);
  const courses = 3, ch = S / courses;
  for (let c = 0; c < courses; c++) {
    const yc = (c + 0.62) * ch;                 // the shaggy lower edge of a course: its shadow falls on the course below
    for (let x = -6; x < S + 6; x += 3.2) {
      const d = R(r, -7, 7), len = R(r, 10, 34);
      for (const oy of [-S, 0, S]) { const g = cx.createLinearGradient(0, yc + d + oy, 0, yc + d + len + oy); g.addColorStop(0, tone(0.08, 0.5, R(r, 0.45, 0.7))); g.addColorStop(1, tone(0.08, 0.5, 0)); cx.fillStyle = g; cx.fillRect(x, yc + d + oy, 4.6, len); }
    }
    straw(520, 26, 70, 0.5, 0.9, 1.2, 2.8, yc - 74, yc - 62);      // bright straw ends just above the edge
  }
  straw(700, 30, 90, 0.12, 0.3, 0.8, 1.6);
  speckle(cx, r, 2200, 0.05, 2);
}
// clay roof tiles with rounded tails, eight courses to a repeat, each course half a tile along from the last
function tiles(cx, r) {
  const rows = 8, h = S / rows, n = 8, w = S / n;
  cx.fillStyle = tone(0.3, 0.3); cx.fillRect(0, 0, S, S);
  const row = (j, yo) => {
    const rr = mulberry32(700 + ((j % rows) + rows) % rows * 37);
    for (let i = -1; i <= n; i++) {
      const k = R(rr, 0.74, 1.02), wm = 0.2 + (rr() - 0.5) * 0.9, sag = R(rr, -2, 2.5), moss = rr() < 0.07, x = (i + (j % 2 ? 0.5 : 0)) * w, y = j * h + yo;
      const shape = (dy) => { cx.beginPath(); cx.moveTo(x + 1.2, y - h * 0.3 + dy); cx.lineTo(x + w - 1.2, y - h * 0.3 + dy); cx.lineTo(x + w - 1.2, y + h * 0.66 + sag + dy); cx.quadraticCurveTo(x + w - 1.5, y + h + sag + dy, x + w / 2, y + h + 2 + sag + dy); cx.quadraticCurveTo(x + 1.5, y + h + sag + dy, x + 1.2, y + h * 0.66 + sag + dy); cx.closePath(); };
      shape(5); cx.fillStyle = tone(0.05, 0.3, 0.6); cx.fill();
      shape(0); const g = cx.createLinearGradient(0, y, 0, y + h + 2); g.addColorStop(0, tone(k * 0.8, wm)); g.addColorStop(0.35, tone(k, wm)); g.addColorStop(0.9, tone(k * 1.05, wm)); g.addColorStop(1, tone(k * 0.82, wm)); cx.fillStyle = g; cx.fill();
      if (moss) { cx.save(); cx.clip(); cx.fillStyle = 'rgba(70,90,40,0.25)'; cx.beginPath(); cx.ellipse(x + w * rr(), y + h * 0.7, w * 0.4, h * 0.3, 0, 0, 6.3); cx.fill(); cx.restore(); }
    }
  };
  for (let j = rows; j >= -1; j--) row(j, 0);
  row(rows - 1, -S);
  mottle(cx, r, 20, 40, 110, 0.08); speckle(cx, r, 3000, 0.06, 2);
}
// slates (or wooden shingles, tinted): square tails, thin edges, eight courses, five and a half to a course
function slates(cx, r) {
  const rows = 8, h = S / rows, n = 5.5, w = S / n;
  cx.fillStyle = tone(0.3, -0.2); cx.fillRect(0, 0, S, S);
  const row = (j, yo) => {
    const rr = mulberry32(900 + ((j % rows) + rows) % rows * 53);
    const widths = []; let acc = 0; for (let i = 0; i < 6; i++) { const ww = w * R(rr, 0.8, 1.2); widths.push(ww); acc += ww; }
    let x = (rr() - 1) * w;
    for (let i = 0; i < 6; i++) {
      const ww = widths[i] * S / acc, k = R(rr, 0.76, 1), wm = (rr() - 0.5) * 0.9 - 0.1, dip = R(rr, -2.5, 2.5), y = j * h + yo, skew = R(rr, -1.5, 1.5);
      for (const ox of [-S, 0, S]) {
        const x0 = x + ox; if (x0 + ww < 0 || x0 > S) continue;
        cx.fillStyle = tone(0.04, 0, 0.55); cx.beginPath(); cx.rect(x0 + 1, y - h * 0.3, ww - 2, h * 1.3 + dip + 4); cx.fill();
        cx.beginPath(); cx.moveTo(x0 + 1, y - h * 0.3); cx.lineTo(x0 + ww - 1, y - h * 0.3); cx.lineTo(x0 + ww - 1, y + h + dip + skew); cx.lineTo(x0 + 1, y + h + dip - skew); cx.closePath();
        const g = cx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, tone(k * 0.84, wm)); g.addColorStop(0.3, tone(k, wm)); g.addColorStop(1, tone(k * 1.03, wm)); cx.fillStyle = g; cx.fill();
        cx.fillStyle = tone(1, 0, 0.2); cx.fillRect(x0 + 2, y + h + dip - 2.6, ww - 4, 1.4);
        cx.save(); cx.clip(); for (let q = 0; q < 3; q++) { cx.strokeStyle = tone(rr() < 0.5 ? 0.1 : 1, 0, 0.06); cx.lineWidth = 1 + rr() * 2; const px = x0 + rr() * ww; cx.beginPath(); cx.moveTo(px, y); cx.lineTo(px + (rr() - 0.5) * 8, y + h); cx.stroke(); } cx.restore();
      }
      x += ww;
    }
  };
  for (let j = rows; j >= -1; j--) row(j, 0);
  row(rows - 1, -S);
  mottle(cx, r, 18, 40, 110, 0.07); speckle(cx, r, 2600, 0.05, 2);
}
function brick(cx, r) {
  const rows = 16, h = S / rows, n = 5, w = S / n;
  cx.fillStyle = tone(0.62, 0.1); cx.fillRect(0, 0, S, S);
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const k = R(r, 0.7, 1), wm = 0.2 + (r() - 0.5) * 1.1, x = (i + (j % 2 ? 0.5 : 0)) * w, y = j * h, burnt = r() < 0.08;
    for (const ox of [-S, 0]) { cx.fillStyle = tone(burnt ? k * 0.6 : k, wm); roundRect(cx, x + ox + 1.8, y + 1.8, w - 3.6, h - 3.6, 2); cx.fill(); cx.fillStyle = tone(1, 0, 0.12); cx.fillRect(x + ox + 3, y + 2.2, w - 6, 1.2); cx.fillStyle = tone(0, 0, 0.16); cx.fillRect(x + ox + 3, y + h - 3.6, w - 6, 1.4); }
  }
  mottle(cx, r, 24, 40, 120, 0.08); speckle(cx, r, 4200, 0.07, 2);
}
// leaded glass: small diamond quarries (eight across a metre), each a slightly different glass
function lattice(cx, r) {
  const n = 8, w = S / n, h = S / 6;
  cx.fillStyle = tone(0.8); cx.fillRect(0, 0, S, S);
  for (let j = -1; j <= 12; j++) for (let i = -1; i <= n; i++) {
    const x = (i + (j % 2 ? 0.5 : 0)) * w + w / 2, y = j * h / 2, k = r() < 0.12 ? R(r, 1, 1.15) : R(r, 0.7, 0.96), wm = (r() - 0.5) * 0.5;
    cx.beginPath(); cx.moveTo(x, y - h / 2); cx.lineTo(x + w / 2, y); cx.lineTo(x, y + h / 2); cx.lineTo(x - w / 2, y); cx.closePath();
    const g = cx.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2); g.addColorStop(0, tone(k * 1.08, wm)); g.addColorStop(1, tone(k * 0.86, wm)); cx.fillStyle = g; cx.fill();
  }
  cx.lineCap = 'butt';
  for (const [lw, col] of [[7, tone(0.1)], [1.6, tone(0.36)]]) {
    cx.strokeStyle = col; cx.lineWidth = lw;
    for (let i = -n; i <= n * 2; i++) { cx.beginPath(); cx.moveTo(i * w, 0); cx.lineTo(i * w + S * (w / h), S); cx.stroke(); cx.beginPath(); cx.moveTo(i * w, 0); cx.lineTo(i * w - S * (w / h), S); cx.stroke(); }
  }
}
// small square panes in glazing bars: four across a metre
function panes(cx, r) {
  const n = 4, w = S / n;
  cx.fillStyle = tone(0.12); cx.fillRect(0, 0, S, S);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = r() < 0.15 ? R(r, 1, 1.12) : R(r, 0.74, 0.98), wm = (r() - 0.5) * 0.4, x = i * w + 9, y = j * w + 9, s = w - 18;
    const g = cx.createLinearGradient(x, y, x + s, y + s); g.addColorStop(0, tone(k * 1.1, wm)); g.addColorStop(0.5, tone(k, wm)); g.addColorStop(1, tone(k * 0.82, wm)); cx.fillStyle = g; cx.fillRect(x, y, s, s);
    cx.fillStyle = tone(1, 0, 0.1); cx.beginPath(); cx.moveTo(x + s * 0.1, y + s); cx.lineTo(x + s * 0.5, y); cx.lineTo(x + s * 0.72, y); cx.lineTo(x + s * 0.32, y + s); cx.fill();
  }
  cx.strokeStyle = tone(0.34); cx.lineWidth = 1.6;
  for (let i = 0; i < n; i++) { cx.strokeRect(i * w + 8, 0, 0.01, S); cx.strokeRect(0, i * w + 8, S, 0.01); }
}
// a woven rug, one whole rug to the picture (not a repeat; map it 0..1): a border of small diamonds between dark lines,
// a field of diamonds, and a medallion in the middle. A rug's own colours come from its vertices.
function carpet(cx, r) {
  cx.fillStyle = tone(0.8); cx.fillRect(0, 0, S, S);
  const m = 66, dia = (x, y, rx, ry) => { cx.beginPath(); cx.moveTo(x, y - ry); cx.lineTo(x + rx, y); cx.lineTo(x, y + ry); cx.lineTo(x - rx, y); cx.closePath(); };
  cx.save(); cx.beginPath(); cx.rect(m, m, S - 2 * m, S - 2 * m); cx.clip();
  cx.strokeStyle = tone(0.3, 0, 0.5); cx.lineWidth = 3.5;
  for (let k = -S; k < S * 2; k += 54) { cx.beginPath(); cx.moveTo(k, 0); cx.lineTo(k + S, S); cx.stroke(); cx.beginPath(); cx.moveTo(k, 0); cx.lineTo(k - S, S); cx.stroke(); }
  for (let i = 0; i < 12; i++) for (let j = 0; j < 22; j++) { const x = i * 54 + (j % 2 ? 27 : 0) - 7, y = j * 27 - 13; cx.fillStyle = tone(1, 0, 0.5); dia(x, y, 7, 7); cx.fill(); }
  for (const [k, t, a] of [[1, 0.25, 0.75], [0.9, 1, 0.9], [0.72, 0.3, 0.7], [0.62, 0.95, 0.9], [0.34, 0.3, 0.7], [0.22, 1, 0.9]]) { cx.fillStyle = tone(t, 0, a); dia(S / 2, S / 2, 150 * k, 120 * k); cx.fill(); }
  cx.restore();
  cx.fillStyle = tone(1, 0, 0.45); cx.fillRect(16, 16, S - 32, m - 16); cx.fillRect(16, S - m, S - 32, m - 16); cx.fillRect(16, m, m - 16, S - 2 * m); cx.fillRect(S - m, m, m - 16, S - 2 * m);
  cx.fillStyle = tone(0.25, 0, 0.75);
  for (let i = 0; i < 12; i++) { const t = m + (i + 0.5) * (S - 2 * m) / 12; for (const q of [(16 + m) / 2, S - (16 + m) / 2]) { dia(t, q, 11, 13); cx.fill(); dia(q, t, 13, 11); cx.fill(); } }
  for (const qx of [(16 + m) / 2, S - (16 + m) / 2]) for (const qy of [(16 + m) / 2, S - (16 + m) / 2]) { cx.beginPath(); cx.arc(qx, qy, 12, 0, 6.3); cx.fill(); }
  cx.strokeStyle = tone(0.2, 0, 0.8); cx.lineWidth = 5; cx.strokeRect(16, 16, S - 32, S - 32); cx.strokeRect(m, m, S - 2 * m, S - 2 * m);
  for (let y = 0; y < S; y += 4) { cx.fillStyle = 'rgba(0,0,0,0.08)'; cx.fillRect(0, y, S, 1.4); }      // the weave's ribs
  speckle(cx, r, 3000, 0.06, 2);
}
// coarse woven cloth (sacking, banners): threads over and under, with slubs
function weave(cx, r) {
  cx.fillStyle = tone(0.8, 0.1); cx.fillRect(0, 0, S, S);
  const n = 32, w = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const over = (i + j) % 2 === 0, k = R(r, 0.86, 1) * (over ? 1 : 0.8);
    cx.fillStyle = tone(k, 0.1); cx.fillRect(i * w + 0.8, j * w + 0.8, w - 1.6, w - 1.6);
    const g = over ? cx.createLinearGradient(i * w, 0, i * w + w, 0) : cx.createLinearGradient(0, j * w, 0, j * w + w);
    g.addColorStop(0, 'rgba(0,0,0,0.22)'); g.addColorStop(0.5, 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0.22)'); cx.fillStyle = g; cx.fillRect(i * w, j * w, w, w);
  }
  mottle(cx, r, 14, 40, 120, 0.1); speckle(cx, r, 2600, 0.06, 2);
}
const PAINT = [null, ashlar, rubble, plaster, timber, planks, thatch, tiles, slates, brick, lattice, panes, carpet, weave];

// one painted layer as a canvas (also used by the sheet viewer)
export function paintLayer(i) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  if (PAINT[i]) PAINT[i](cx, mulberry32(4100 + i * 97)); else { cx.fillStyle = '#fff'; cx.fillRect(0, 0, S, S); }
  return cv;
}
const TO_LIN = new Float32Array(256), TO_SRGB = new Uint8Array(4096);
for (let i = 0; i < 256; i++) { const c = i / 255; TO_LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
for (let i = 0; i < 4096; i++) { const c = i / 4095; TO_SRGB[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }

let _tex = null;
export function surfaceTexture() {
  if (_tex) return _tex;
  const n = NAMES.length, data = new Uint8Array(S * S * 4 * n);
  for (let l = 0; l < n; l++) {
    const o = l * S * S * 4;
    if (!PAINT[l]) { data.fill(255, o, o + S * S * 4); continue; }
    const px = paintLayer(l).getContext('2d').getImageData(0, 0, S, S).data;
    let sum = 0; for (let i = 0; i < px.length; i += 4) sum += TO_LIN[px[i]] * 0.25 + TO_LIN[px[i + 1]] * 0.6 + TO_LIN[px[i + 2]] * 0.15;
    const k = MEAN / (sum / (S * S));          // level the layer so every one darkens a colour by the same amount on average
    for (let i = 0; i < px.length; i += 4) { for (let c = 0; c < 3; c++) data[o + i + c] = TO_SRGB[Math.min(4095, Math.round(TO_LIN[px[i + c]] * k * 4095))]; data[o + i + 3] = 255; }
  }
  const t = new THREE.DataArrayTexture(data, S, S, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (_tex = t);
}
