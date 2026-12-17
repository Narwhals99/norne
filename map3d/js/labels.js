// Names, drawn in ink on a clear sheet over the 3D view. Which names show depends on how far in you are.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, sstep } from './util.js';

const F_TITLE = '"Grenze Gotisch", "IM Fell English SC", Georgia, serif';
const F_SC = '"IM Fell English SC", "IM Fell English", Georgia, serif';
const F_TEXT = '"IM Fell English", Georgia, serif';
const INK = '#2a1b10', HALO = 'rgba(238,225,190,0.92)', RED = '#5c1a10', BLUE = '#1c3c58', HALO_SEA = 'rgba(226,238,232,0.55)', GREEN = '#33401c';

// live(key): the host's own name for a place it knows ({ text, sub }), null to hide the name, undefined to use the baked one.
// fogAt(x, z): optional (fow.js), 0 where the fog of war lies; nation and sea names show through it, nothing else does.
export function makeLabels(canvas, W, camera, towns, live, fogAt) {
  const ctx = canvas.getContext('2d'), D = W.data;
  let vw = 1, vh = 1, dpr = 1;
  let L = [];
  let extra = [], keep = null, sel = null;                         // the host's own pins, its filter (key -> bool), the chosen place
  let taken = [];                                                  // parts of the view the host has covered with its own controls: no names there
  const yAt = (x, z) => Math.max(0, W.heightAt(x, z));

  for (const n of D.nations) L.push({ t: 'nation', key: n.key, text: n.n, sub: n.r, x: n.x, z: n.z, y: yAt(n.x, n.z) + 0.3, span: n.span, pr: 0, zmin: 0.028, zmax: 9 });
  for (const s of D.labels.filter((l) => l.t === 'sea')) L.push({ t: 'sea', text: s.n, x: s.x, z: s.z, y: 0, size: s.size, pr: 2, zmin: s.size === 2 ? 0.05 : 0.02, zmax: s.size === 2 ? 9 : 0.5 });
  for (const p of D.places) {
    const y = yAt(p.x, p.z);
    if (p.k === 'city') {
      const plan = (D.cities || []).find((c) => c.n === p.n);       // a city with boroughs is wide: a tap on its name must show all of it
      L.push({ t: p.cap ? 'capital' : 'city', key: p.key, text: p.n, sub: p.sub, x: p.x, z: p.z, y, pr: p.cap ? 1 : 3, zmin: 0, zmax: p.cap ? 0.5 : 0.33,
        fly: plan ? { x: (plan.box[0] + plan.box[2]) / 2, z: (plan.box[1] + plan.box[3]) / 2 + 0.3, d: Math.max(plan.box[2] - plan.box[0], (plan.box[3] - plan.box[1]) * 1.3) * 2.0 } : null });
    }
    else if (p.k === 'town') L.push({ t: 'town', key: p.key, text: p.n, sub: p.sub, x: p.x, z: p.z, y, pr: 7, zmin: 0, zmax: 0.09 });
    else if (p.k === 'region') L.push({ t: 'region', key: p.key, text: p.n, x: p.x, z: p.z, y, pr: 6, zmin: 0.012, zmax: 0.13 });
    else if (p.k === 'landmark') L.push({ t: /^Mount /.test(p.n) ? 'mount' : 'landmark', key: p.key, text: p.n, x: p.x, z: p.z, y, pr: 8, zmin: 0, zmax: /^Mount |Lake /.test(p.n) ? 0.2 : 0.06 });
  }
  // borough names of the cities that have a plan: only close up, the roomier boroughs first
  for (const c of D.cities || []) for (const h of c.zones) L.push({ t: 'hood', key: h.key, text: h.n, x: h.x, z: h.z, y: yAt(h.x, h.z) + 0.05, pr: 9.9 - Math.min(0.8, h.a * h.b * 0.4), zmin: 0, zmax: 0.0185 });
  for (const m of D.labels.filter((l) => l.t === 'mount')) L.push({ t: 'mount', text: m.n, x: m.x, z: m.z, y: yAt(m.x, m.z), pr: 4, zmin: 0, zmax: 0.2 });
  for (const g of D.labels.filter((l) => l.t === 'geo')) L.push({ t: 'geo', text: g.n, x: g.x, z: g.z, y: yAt(g.x, g.z), pr: 5, zmin: 0.008, zmax: 0.16 });
  // river names follow the water: keep the stretch of river nearest each name
  for (const r of D.labels.filter((l) => l.t === 'river')) {
    let best = null;
    for (const rv of D.rivers) { const p = rv.p; for (let i = 0; i < p.length; i += 3) { const d = Math.hypot(p[i] - r.x, p[i + 1] - r.z); if (!best || d < best.d) best = { d, rv, i: i / 3 }; } }
    if (!best || best.d > 6) continue;
    const p = best.rv.p, n = p.length / 3, pts = []; let a = best.i, b = best.i, la = 0, lb = 0;
    while (a > 0 && la < 9) { la += Math.hypot(p[a * 3] - p[a * 3 - 3], p[a * 3 + 1] - p[a * 3 - 2]); a--; }
    while (b < n - 1 && lb < 9) { lb += Math.hypot(p[b * 3 + 3] - p[b * 3], p[b * 3 + 4] - p[b * 3 + 1]); b++; }
    for (let i = a; i <= b; i++) pts.push(new THREE.Vector3(p[i * 3], p[i * 3 + 2] + 0.02, p[i * 3 + 1]));
    L.push({ t: 'river', text: r.n, x: p[best.i * 3], z: p[best.i * 3 + 1], y: p[best.i * 3 + 2], pts, mid: best.i - a, pr: r.rank ? 9 : 5.5, zmin: 0.004, zmax: r.rank ? 0.06 : 0.15 });
  }
  const base = L, known = new Set(base.map((l) => l.key).filter(Boolean));
  function order() { L = base.concat(extra); L.sort((a, b) => a.pr - b.pr); L.forEach((l, i) => { l.id = i; l.a = 0; }); }
  order();
  /* the host's pins that the baked map does not know: { key, text, sub, x, z, col, zmax, pr, dim }. Each gets a dot in its colour */
  function setPins(list) {
    extra = (list || []).filter((p) => !known.has(p.key)).map((p) => ({ t: 'pin', key: p.key, text: p.text, sub: p.sub, x: p.x, z: p.z, y: yAt(p.x, p.z), col: p.col || INK, dim: !!p.dim,
      d: p.d, pr: p.pr ?? 8.5, zmin: 0, zmax: p.zmax || 0.05 }));
    order();
  }

  const STYLE = {
    nation: { font: F_TITLE, weight: 600, color: RED, halo: HALO },
    sea: { font: F_TEXT, italic: true, color: BLUE, halo: HALO_SEA, space: 0.22 },
    capital: { font: F_SC, size: 17, color: INK, halo: HALO, mark: 'cap' },
    city: { font: F_SC, size: 14, color: INK, halo: HALO, mark: 'city' },
    town: { font: F_TEXT, size: 13, color: INK, halo: HALO, mark: 'town' },
    region: { font: F_SC, size: 13, color: RED, halo: HALO, space: 0.16 },
    landmark: { font: F_TEXT, italic: true, size: 12.5, color: GREEN, halo: HALO, mark: 'lm' },
    mount: { font: F_TEXT, italic: true, size: 13, color: INK, halo: HALO, mark: 'mt' },
    geo: { font: F_TEXT, italic: true, size: 15, color: GREEN, halo: HALO, space: 0.2 },
    river: { font: F_TEXT, italic: true, size: 13, color: BLUE, halo: HALO_SEA },
    hood: { font: F_SC, size: 11.5, color: '#3a2413', halo: 'rgba(240,229,198,0.86)', space: 0.05 },
    pin: { font: F_TEXT, size: 12.5, color: INK, halo: HALO, mark: 'pin' },
  };
  const fontOf = (s, size) => `${s.italic ? 'italic ' : ''}${s.weight || 400} ${size}px ${s.font}`;
  /* Text widths, measured once at one size and scaled: nation and sea names grow and shrink smoothly as the view zooms, and a
     list kept by every size a name passed through grew for as long as anyone zoomed (and measured text all the while) */
  const wcache = new Map(), REF = 100, SIZE = /([\d.]+)px/;
  function width(text, font, space = 0) {
    const m = SIZE.exec(font), size = m ? +m[1] : REF, base = m ? font.replace(m[0], REF + 'px') : font;
    const k = base + '|' + text; let w = wcache.get(k);
    if (w === undefined) {
      if (wcache.size > 6000) wcache.clear();                       // never more than this, whatever comes
      const was = ctx.font; ctx.font = base; w = ctx.measureText(text).width; ctx.font = was; wcache.set(k, w);
    }
    return w * size / REF + space * (text.length - 1);
  }
  function spaced(text, x, y, font, space, color, halo, hw) {       // centred text with wider letter gaps
    ctx.font = font;
    if (!space) { ctx.textAlign = 'center'; if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = hw; ctx.strokeText(text, x, y); } ctx.fillStyle = color; ctx.fillText(text, x, y); return; }
    ctx.textAlign = 'left';
    let cx = x - width(text, font, space) / 2;
    const xs = [];
    for (const ch of text) { xs.push(cx); cx += width(ch, font) + space; }
    if (halo) { ctx.strokeStyle = halo; ctx.lineWidth = hw; [...text].forEach((ch, i) => ctx.strokeText(ch, xs[i], y)); }
    ctx.fillStyle = color; [...text].forEach((ch, i) => ctx.fillText(ch, xs[i], y));
  }
  function mark(kind, x, y, col) {
    ctx.lineWidth = 1.4;
    if (kind === 'pin') { ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fill(); ctx.stroke(); return; }
    if (kind === 'cap') { ctx.fillStyle = HALO; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, 5.2, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); }
    else if (kind === 'city') { ctx.fillStyle = HALO; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, 1.4, 0, 7); ctx.fill(); }
    else if (kind === 'town') { ctx.fillStyle = INK; ctx.strokeStyle = HALO; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill(); ctx.stroke(); }
    else if (kind === 'mt') { ctx.fillStyle = INK; ctx.strokeStyle = HALO; ctx.beginPath(); ctx.moveTo(x - 4.5, y + 3.5); ctx.lineTo(x, y - 4.5); ctx.lineTo(x + 4.5, y + 3.5); ctx.closePath(); ctx.stroke(); ctx.fill(); }
    else if (kind === 'lm') { ctx.fillStyle = GREEN; ctx.strokeStyle = HALO; ctx.beginPath(); ctx.moveTo(x, y - 3.4); ctx.lineTo(x + 3.4, y); ctx.lineTo(x, y + 3.4); ctx.lineTo(x - 3.4, y); ctx.closePath(); ctx.stroke(); ctx.fill(); }
  }

  const v = new THREE.Vector3(), boxes = [], hits = [];
  function project(x, y, z, out) {
    v.set(x, y, z).project(camera);
    if (v.z > 1 || v.z < -1) return false;
    out.x = (v.x * 0.5 + 0.5) * vw; out.y = (-v.y * 0.5 + 0.5) * vh; return true;
  }
  const clash = (b) => boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  // a phone that has just fitted a whole city in view is a little further out than a wide screen: borough names start sooner there
  const fade = (l, z) => { const zm = l.t === 'hood' && vw < 520 ? l.zmax * 1.35 : l.zmax; return sstep(l.zmin * 0.8, l.zmin, z) * (1 - sstep(zm * 0.86, zm, z)); };
  let px = 0.001;                                                  // world units per pixel, per unit of distance
  // in a tilted view far places are small on screen: judge each name by the scale where it stands
  const scaleAt = (l, z) => Math.max(z, Math.hypot(l.x - camera.position.x, l.y - camera.position.y, l.z - camera.position.z) * px);
  const P = { x: 0, y: 0 }, Q = { x: 0, y: 0 };

  function split(text, font, maxW) {                               // long names break into two even lines
    if (width(text, font) <= maxW) return [text];
    const words = text.split(' '); if (words.length < 3) return [text];
    let best = null;
    for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), m = Math.max(width(a, font), width(b, font)); if (!best || m < best.m) best = { m, a, b }; }
    return [best.a, best.b];
  }

  function riverText(l, s, alpha, z) {
    const font = fontOf(s, s.size), text = l.text, tw = width(text, font, 1.2);
    const sp = [];
    for (const p of l.pts) { if (!project(p.x, p.y, p.z, P)) return; sp.push([P.x, P.y]); }
    let pts = sp, mid = l.mid;
    if (pts[pts.length - 1][0] < pts[0][0]) { pts = pts.slice().reverse(); mid = pts.length - 1 - mid; }
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[cum.length - 1]; if (total < tw + 16) return;
    let start = clamp(cum[mid] - tw / 2, 8, total - tw - 8);
    const at = (d) => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const t = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; };
    const a0 = at(start), a1 = at(start + tw), cxm = at(start + tw / 2);
    if (cxm[0] < -40 || cxm[0] > vw + 40 || cxm[1] < -20 || cxm[1] > vh + 20) return;
    const b = { x0: Math.min(a0[0], a1[0]) - 4, x1: Math.max(a0[0], a1[0]) + 4, y0: Math.min(a0[1], a1[1], cxm[1]) - 12, y1: Math.max(a0[1], a1[1], cxm[1]) + 6 };
    if (clash(b)) return;
    boxes.push(b);
    ctx.font = font; ctx.textAlign = 'center'; ctx.globalAlpha = alpha;
    let d = start; const glyphs = [];
    for (const ch of text) { const w = width(ch, font); const c = at(d + w / 2), e0 = at(d - 3), e1 = at(d + w + 3); glyphs.push([ch, c[0], c[1], Math.atan2(e1[1] - e0[1], e1[0] - e0[0])]); d += w + 1.2; }
    for (const pass of [0, 1]) for (const g of glyphs) {
      ctx.save(); ctx.translate(g[1], g[2]); ctx.rotate(g[3]);
      if (!pass) { ctx.strokeStyle = s.halo; ctx.lineWidth = 3; ctx.strokeText(g[0], 0, -5); } else { ctx.fillStyle = s.color; ctx.fillText(g[0], 0, -5); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // the chosen place: a gold line round its name
  function ring(b) {
    const a = ctx.globalAlpha; ctx.globalAlpha = 1; ctx.strokeStyle = '#b08a3c'; ctx.lineWidth = 2; ctx.fillStyle = 'rgba(239,226,189,0.5)';
    const x = b.x0 - 3, y = b.y0 - 2, w = b.x1 - b.x0 + 6, h = b.y1 - b.y0 + 4, r = Math.min(8, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.globalAlpha = a;
  }
  function draw(z) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, vw, vh);
    ctx.lineJoin = 'round'; ctx.textBaseline = 'alphabetic';
    boxes.length = 0; hits.length = 0;
    for (const t of taken) boxes.push(t);
    const small = vw < 520;
    px = 2 * Math.tan(camera.fov * Math.PI / 360) / vh;
    for (const l0 of L) {
      let l = l0;
      if (fogAt && l.t !== 'nation' && l.t !== 'sea' && !fogAt(l.x, l.z)) continue;
      if (l.key) {
        if (keep && !keep(l.key)) continue;
        const lv = live ? live(l.key) : undefined;
        if (lv === null) continue;
        if (lv && (lv.text !== l.text || lv.sub !== l.sub)) l = Object.assign(Object.create(l0), { text: lv.text, sub: lv.sub });
      }
      let alpha = l.t === 'nation' || l.t === 'sea' ? fade(l, z) : fade(l, scaleAt(l, z));
      if (l.key && l.key === sel) alpha = Math.max(alpha, 1);          // the chosen place keeps its name at any distance
      if (alpha < 0.02) continue;
      if (l.dim) alpha *= 0.62;
      const s = STYLE[l.t];
      if (l.t === 'river') { riverText(l, s, alpha, z); continue; }
      if (!project(l.x, l.y, l.z, P)) continue;
      if (P.x < -60 || P.x > vw + 60 || P.y < -30 || P.y > vh + 30) continue;
      ctx.globalAlpha = alpha;
      if (l.t === 'nation' || l.t === 'sea') {
        // sized to the land or water it names
        const spanPx = (l.t === 'nation' ? l.span : [9, 12, 34][l.size]) / z;
        let size = l.t === 'nation' ? clamp(spanPx * 0.085, small ? 12.5 : 15, 46) : clamp(spanPx * 0.11, 12, 30);
        size = Math.round(size * 2) / 2;                               // in half pixels: the browser keeps every letter it has drawn at each size, so a size that changes with every zoom step piles those up all session
        const font = fontOf(s, size), space = (s.space || 0.04) * size;
        const lines = l.t === 'nation' ? split(l.text, font, Math.max(spanPx * 0.8, 110)) : (width(l.text, font, space) > spanPx * 1.25 ? split(l.text + ' ', font, 1) : [l.text]).map((t) => t.trim());
        const w = Math.max(...lines.map((t) => width(t, font, space))), lh = size * 1.02, hgt = lh * lines.length;
        const subSize = clamp(size * 0.5, 11, 19), showSub = l.sub && size >= 15.5;
        const b = { x0: P.x - w / 2 - 6, x1: P.x + w / 2 + 6, y0: P.y - hgt / 2 - 4, y1: P.y + hgt / 2 + (showSub ? subSize * 1.3 : 0) + 4 };
        if (clash(b)) { ctx.globalAlpha = 1; continue; }
        boxes.push(b); hits.push({ b, l: l0 });
        lines.forEach((t, i) => spaced(t, P.x, P.y - hgt / 2 + lh * (i + 0.78), font, space, s.color, s.halo, Math.max(3, size * 0.16)));
        if (showSub) spaced(l.sub, P.x, P.y + hgt / 2 + subSize * 1.0, fontOf({ font: F_TEXT, italic: true }, subSize), 0, INK, HALO, 3);
        ctx.globalAlpha = 1; continue;
      }
      if (l.t === 'hood') {
        // a borough's name sits in the middle of its borough, on two lines when it is long
        const size = s.size * (small ? 0.96 : 1), font = fontOf(s, size), space = s.space * size, words = l.text.split(' ');
        let lines = [l.text];
        if (words.length > 1 && width(l.text, font, space) > 74) {
          let best = null;
          for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), m = Math.max(width(a, font, space), width(b, font, space)); if (!best || m < best.m) best = { m, a, b }; }
          lines = [best.a, best.b];
        }
        const w = Math.max(...lines.map((t) => width(t, font, space))), lh = size * 1.02, hgt = lh * lines.length;
        const b = { x0: P.x - w / 2 - 3, x1: P.x + w / 2 + 3, y0: P.y - hgt / 2 - 2, y1: P.y + hgt / 2 + 2 };
        if (clash(b)) { ctx.globalAlpha = 1; continue; }
        boxes.push(b); hits.push({ b, l: l0 });
        if (l.key === sel) ring(b);
        lines.forEach((t, i) => spaced(t, P.x, P.y - hgt / 2 + lh * (i + 0.8), font, space, s.color, s.halo, 3));
        ctx.globalAlpha = 1; continue;
      }
      const size = s.size * (small ? 0.94 : 1), font = fontOf(s, size), space = (s.space || 0) * size, w = width(l.text, font, space);
      // lift the name clear of the buildings it belongs to
      const up = s.mark === 'cap' || s.mark === 'city' || s.mark === 'town' ? clamp((l.t === 'capital' ? 0.5 : l.t === 'city' ? 0.36 : 0.2) / z * 0.5, 7, 46) : s.mark ? 8 : 0;
      const opts = s.mark ? [[0, -up - 5], [w / 2 + 9, 4], [-w / 2 - 9, 4], [0, up * 0.5 + size + 3]] : [[0, size * 0.35]];
      const pref = l0.opt || 0; let placed = null;
      for (let k = 0; k < opts.length; k++) {
        const o = opts[(k + pref) % opts.length], cx = P.x + o[0], cy = P.y + o[1];
        const b = { x0: cx - w / 2 - 3, x1: cx + w / 2 + 3, y0: cy - size - 1, y1: cy + 4 };
        if (!clash(b) || (l.key === sel && k === opts.length - 1)) { placed = { b, cx, cy }; l0.opt = (k + pref) % opts.length; break; }
      }
      if (!placed) { ctx.globalAlpha = 1; continue; }
      boxes.push(placed.b); hits.push({ b: placed.b, l: l0 });
      if (l.key === sel) ring(placed.b);
      if (s.mark && s.mark !== 'cap' && s.mark !== 'city' && s.mark !== 'town') { mark(s.mark, P.x, P.y, l.col); boxes.push({ x0: P.x - 6, x1: P.x + 6, y0: P.y - 6, y1: P.y + 6 }); }
      else if (s.mark && z > (l.t === 'capital' ? 0.05 : l.t === 'city' ? 0.035 : 0.02)) { mark(s.mark, P.x, P.y); boxes.push({ x0: P.x - 6, x1: P.x + 6, y0: P.y - 6, y1: P.y + 6 }); }
      spaced(l.text, placed.cx, placed.cy, font, space, s.color, s.halo, l.t === 'capital' ? 4 : 3.2);
      if (l.sub && z < 0.022 && (l0.opt || 0) === 0) {
        const sf = fontOf({ font: F_TEXT, italic: true }, 11.5); ctx.globalAlpha = alpha * sstep(0.022, 0.016, z);
        spaced(l.sub, placed.cx, placed.cy - size - 3, sf, 0, INK, HALO, 3);
      }
      ctx.globalAlpha = 1;
    }
  }
  function resize(w, h, ratio) { vw = w; vh = h; dpr = ratio; canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; }
  function hit(x, y) { for (const h of hits) if (x >= h.b.x0 - 4 && x <= h.b.x1 + 4 && y >= h.b.y0 - 4 && y <= h.b.y1 + 4) return h.l; return null; }
  async function fonts() {
    if (!document.fonts) return;
    const want = ['600 20px "Grenze Gotisch"', '16px "IM Fell English SC"', '16px "IM Fell English"', 'italic 16px "IM Fell English"'];
    await Promise.race([Promise.all(want.map((f) => document.fonts.load(f, 'Nörne ùé'))), new Promise((r) => setTimeout(r, 2500))]);
    wcache.clear();
  }
  return { draw, resize, hit, fonts, setPins, get list() { return L; },
    byKey: (key) => L.find((l) => l.key === key) || null,
    setFilter(fn) { keep = fn || null; }, setSel(key) { sel = key || null; },
    /* boxes ({ x0, y0, x1, y1 } in CSS px) where names must not be drawn */
    setTaken(list) { taken = list || []; } };
}
