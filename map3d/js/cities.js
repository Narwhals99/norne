// Cities that come with a borough plan. Each borough is a rounded block with its own streets and rows of houses and its own
// character: a walled keep, a fort, a port, a market, works, a park and so on. The world data says where each borough lies,
// what kind it is and what colour its plan gives it; nothing here knows any place by name.
import * as THREE from '../vendor/three.module.min.js';
import { NOISE, LIGHT, rng, strSeed } from './util.js';

const TAU = Math.PI * 2;
const faceTo = (dx, dz) => Math.atan2(dx, dz);                 // turn a model so its door (+z) looks along (dx, dz)
const alongTo = (dx, dz) => Math.atan2(-dz, dx);               // turn a model's x axis along (dx, dz)

// a borough's own axes: u along its length, v across it
export function frame(z) {
  const c = Math.cos(z.ang), s = Math.sin(z.ang);
  const dims = (m) => { const a = z.a - m, b = z.b - m; return [a, b, Math.max(0, Math.min(z.r - m, b))]; };
  return {
    out: (u, v) => [z.x + u * c - v * s, z.z + u * s + v * c],
    dir: (du, dv) => [du * c - dv * s, du * s + dv * c],
    inside(u, v, m = 0) {
      const [a, b, r] = dims(m);
      if (a <= 0 || b <= 0 || Math.abs(u) > a || Math.abs(v) > b) return false;
      const du = Math.abs(u) - (a - r), dv = Math.abs(v) - (b - r);
      return du <= 0 || dv <= 0 || du * du + dv * dv <= r * r;
    },
    reachU(v, m = 0) { const [a, b, r] = dims(m), dv = Math.abs(v) - (b - r); return Math.abs(v) >= b ? 0 : dv <= 0 ? a : a - r + Math.sqrt(Math.max(0, r * r - dv * dv)); },
    reachV(u, m = 0) { const [a, b, r] = dims(m), du = Math.abs(u) - (a - r); return Math.abs(u) >= a ? 0 : du <= 0 ? b : b - r + Math.sqrt(Math.max(0, r * r - du * du)); },
  };
}
// points round a borough, drawn in by `inset`
export function outline(z, inset = 0, per = 7) {
  const a = z.a - inset, b = z.b - inset, r = Math.max(0.001, Math.min(z.r - inset, b)), F = frame(z), pts = [];
  for (const [qu, qv, q] of [[a - r, b - r, 0], [-(a - r), b - r, 1], [-(a - r), -(b - r), 2], [a - r, -(b - r), 3]])
    for (let i = 0; i <= per; i++) { const t = (q + i / per) * Math.PI / 2; pts.push(F.out(qu + r * Math.cos(t), qv + r * Math.sin(t))); }
  return pts;
}

const LEAF = { 1: [0.36, 0.47, 0.22], 2: [0.30, 0.44, 0.18], 5: [0.15, 0.42, 0.17], 10: [0.22, 0.48, 0.20] };
const PALMS = { 1: 1, 5: 1, 10: 1 };
const AWNING = [[0.72, 0.26, 0.20], [0.86, 0.76, 0.52], [0.26, 0.40, 0.52], [0.80, 0.56, 0.24], [0.40, 0.52, 0.30]];
const pick = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];

// Lays one city out. ctx: { W, style(n) -> how a land builds, stone, bankDist(x, z), roads }
// Gives back: objs (things that thin out as the view pulls back), fixed (walls, piers: only shown close up), keep (the castle and
// its towers, which stand for the city from far off), streets, clear (ground the forest leaves alone).
export function layoutCity(city, capital, ctx) {
  const { W, stone } = ctx, objs = [], fixed = [], streets = [], clear = [], keep = { at: null, parts: [] };
  const box = city.box, roadSegs = [];
  for (const rd of ctx.roads) for (let i = 0; i < rd.length - 2; i += 2) {
    if (Math.max(rd[i], rd[i + 2]) < box[0] - 1 || Math.min(rd[i], rd[i + 2]) > box[2] + 1 || Math.max(rd[i + 1], rd[i + 3]) < box[1] - 1 || Math.min(rd[i + 1], rd[i + 3]) > box[3] + 1) continue;
    roadSegs.push([rd[i], rd[i + 1], rd[i + 2], rd[i + 3]]);
  }
  const offRoad = (x, z, m) => roadSegs.every((s) => {
    const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1e-9)));
    return Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) > m;
  });
  const dry = (x, z) => W.heightAt(x, z) > 0.015 && ctx.bankDist(x, z) > 0.05;
  const wetAt = (x, z) => W.heightAt(x, z) < -0.004 || ctx.bankDist(x, z) < -0.02;
  const cell = 0.5, grid = new Map(), gk = (x, z) => Math.floor(x / cell) + ':' + Math.floor(z / cell);
  const free = (x, z, rad) => {
    const i0 = Math.floor(x / cell), j0 = Math.floor(z / cell);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const o of grid.get(i + ':' + j) || []) if (Math.hypot(o.x - x, o.z - z) < (rad + o.rad) * 0.9) return false;
    return true;
  };
  const note = (o) => { const k = gk(o.x, o.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); };
  const add = (m, x, z, yaw, s, wall, roof, rad, extra = {}) => { const o = { m, x, z, yaw, s, wall, roof, rad, pri: 1, yoff: 0, ...extra }; objs.push(o); note(o); return o; };
  const fix = (m, x, z, yaw, s, wall, roof, extra = {}) => fixed.push({ m, x, z, yaw, s, wall, roof, yoff: 0, far: 1.7, ...extra });

  city.zones.forEach((zone, zi) => {
    const r = rng(strSeed(zone.x.toFixed(2) + ':' + zone.z.toFixed(2)) + 7), F = frame(zone);
    const sty = zone.sty || city.sty || 8, st = ctx.style(sty), kind = zone.k;
    const leaf = LEAF[sty] || [0.24, 0.43, 0.19], treeM = PALMS[sty] ? 'palm' : 'tree';
    const out = [];                                                 // ground inside the borough that houses keep off: ellipses in u, v
    const keepOff = (u, v) => out.some((e) => ((u - e[0]) / e[2]) ** 2 + ((v - e[1]) / e[3]) ** 2 < 1);
    const tree = (u, v, k = 1) => { const [x, z] = F.out(u, v), sc = (0.15 + r() * 0.07) * k; if (dry(x, z) && free(x, z, 0.05)) add(treeM, x, z, r() * TAU, [sc, sc * (treeM === 'palm' ? 1.5 : 1.25), sc], [0.36, 0.27, 0.18], leaf.map((c) => c * (0.88 + r() * 0.24)), 0.055, { pri: 0.55 }); };
    const house = (u, v, w, l, hgt, face, o = {}) => {
      const [x, z] = F.out(u, v), rad = (w + l) / 4 + 0.012;
      if (!dry(x, z) || !offRoad(x, z, 0.06 + rad * 0.4) || !free(x, z, rad)) return null;
      const d = F.dir(face[0], face[1]);
      let m = o.m || st.m; if (m === 'house' && (sty === 5 && r() < 0.12 || sty === 10 && r() < 0.3)) m = 'hut';
      return add(m, x, z, faceTo(d[0], d[1]) + (r() - 0.5) * 0.08, m === 'hut' ? [w * 1.15, hgt * 1.05, w * 1.15] : [w, hgt, l], o.wall || pick(st.walls, r), o.roof || pick(st.roofs, r), rad, o.extra);
    };
    // a wall round the borough with towers on it and gates where the main street leaves
    const wallRound = (inset, tall) => {
      const pts = outline(zone, inset, 4), n = pts.length;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 0.02) continue;
        const lu = (mx - zone.x) * Math.cos(zone.ang) + (mz - zone.z) * Math.sin(zone.ang), lv = -(mx - zone.x) * Math.sin(zone.ang) + (mz - zone.z) * Math.cos(zone.ang);
        const gate = Math.abs(lv) < 0.075 && Math.abs(lu) > zone.a * 0.6;
        if (dry(a[0], a[1]) && i % 2 === 0) fix('tower', a[0], a[1], 0, [0.07, 0.17 * tall, 0.07], stone, pick(st.roofs, r), { far: 2.4 });
        if (gate || !dry(mx, mz)) continue;
        fix('wall', mx, mz, alongTo(b[0] - a[0], b[1] - a[1]), [len, 0.11 * tall, 0.036], stone, stone);
      }
    };
    // streets along the borough with a row of houses down each side, and cross streets
    const rows = (o) => {
      const usable = 2 * (zone.b - 0.035), n = Math.max(1, Math.round(usable / o.pitch)), pitch = Math.min(o.pitch * 1.2, usable / n);
      const depth = Math.max(0.085, Math.min(o.depth, pitch / 2 - 0.042));
      const nx = zone.a > 0.5 ? Math.max(0, Math.round(2 * zone.a / 0.85) - 1) : 0, cross = [];
      for (let k = 0; k < nx; k++) cross.push((k + 1) / (nx + 1) * 2 * zone.a - zone.a + (r() - 0.5) * 0.1);
      for (let j = 0; j < n; j++) {
        const v0 = (j - (n - 1) / 2) * pitch, ru = F.reachU(v0, 0.05);
        if (ru < 0.1) continue;
        if (!o.noStreet) streets.push([...F.out(-ru, v0), ...F.out(ru, v0)]);
        for (const side of [-1, 1]) {
          let u = -ru + 0.02 + r() * 0.05;
          while (u < ru) {
            const big = r() < o.big, w = (o.w0 + r() * (o.w1 - o.w0)) * (big ? 1.22 : 1), l = depth * (0.8 + r() * 0.2), uc = u + w / 2, vc = v0 + side * (0.032 + l / 2);
            u += w + o.gap * (0.5 + r());
            if (r() < o.skip || cross.some((c) => Math.abs(uc - c) < w / 2 + 0.035) || keepOff(uc, vc) || !F.inside(uc, vc, Math.max(w, l) * 0.42)) continue;
            house(uc, vc, w, l, (0.125 + r() * 0.055) * st.h * o.tall * (big ? 1.2 : 1), [0, -side], o.h || {});
          }
        }
      }
      for (const c of cross) { const rv = F.reachV(c, 0.05); if (rv > 0.1 && !o.noStreet) streets.push([...F.out(c, -rv), ...F.out(c, rv)]); }
    };
    const HOMES = { pitch: 0.46, depth: 0.17, gap: 0.03, w0: 0.098, w1: 0.136, big: 0.1, skip: 0.07, tall: 1 };

    if (kind === 'keep' || kind === 'fort') {
      // the castle: seen from far off it and its towers stand for the whole city
      const k = kind === 'fort' ? 0.21 : capital ? 0.31 : 0.24, [kx, kz] = F.out(0, 0);
      keep.at = [kx, kz]; keep.rad = k * 0.75;
      keep.parts.push({ m: 'keep', lx: 0, lz: 0, yaw: zone.ang * -1 + (kind === 'fort' ? 0 : 0.2), s: [k, k * 1.05, k], wall: stone, roof: pick(st.roofs, r), rad: k * 0.75 });
      const nt = kind === 'fort' ? 1 : capital ? 3 : 2;
      for (let i = 0; i < nt; i++) { const a = r() * TAU, d = k * 0.9 + 0.06; keep.parts.push({ m: 'tower', lx: Math.cos(a) * d, lz: Math.sin(a) * d, yaw: 0, s: [0.09, 0.25 + r() * 0.1, 0.09], wall: stone, roof: pick(st.roofs, r), rad: 0.05 }); }
      note({ x: kx, z: kz, rad: k * 0.95 });
      out.push([0, 0, k + 0.12, k + 0.1]);
      wallRound(0.045, kind === 'fort' ? 1.1 : 1.25);
      if (kind === 'fort') {
        // barracks in ranks either side of a drill square
        out.push([0, 0, Math.min(zone.a * 0.5, 0.42), Math.min(zone.b * 0.55, 0.3)]);
        rows({ pitch: 0.4, depth: 0.2, gap: 0.05, w0: 0.1, w1: 0.11, big: 0, skip: 0, tall: 0.85, h: { roof: st.roofs[0], wall: st.walls[0] } });
      } else rows({ ...HOMES, big: 0.3, skip: 0.12 });
    } else if (kind === 'dense') {
      rows({ pitch: 0.40, depth: 0.16, gap: 0.012, w0: 0.09, w1: 0.12, big: 0.05, skip: 0.02, tall: 1.14 });
    } else if (kind === 'rich') {
      rows({ pitch: 0.56, depth: 0.19, gap: 0.085, w0: 0.13, w1: 0.165, big: 0.25, skip: 0.1, tall: 1.2 });
      for (let i = 0; i < zone.a * zone.b * 30; i++) { const u = (r() * 2 - 1) * zone.a, v = (r() * 2 - 1) * zone.b; if (F.inside(u, v, 0.06)) tree(u, v, 0.9); }
    } else if (kind === 'market') {
      // an open square with stalls and a hall on it
      const sa = Math.min(zone.a * 0.45, 0.34), sb = Math.min(zone.b * 0.55, 0.22);
      out.push([0, 0, sa + 0.03, sb + 0.03]);
      const hall = house(-sa * 0.55, 0, 0.17, 0.26, 0.2 * st.h, [1, 0], { extra: { pri: 1.5 } });
      if (hall) hall.rad = 0.12;
      for (let i = 0; i < 12; i++) {
        const u = -sa * 0.1 + r() * sa * 1.05, v = (r() * 2 - 1) * sb * 0.85, [x, z] = F.out(u, v), s = 0.06 + r() * 0.03;
        if (dry(x, z) && free(x, z, s * 0.7)) add('tent', x, z, r() * TAU, [s, s * 0.85, s], [0.5, 0.36, 0.24], pick(AWNING, r), s * 0.6, { pri: 0.6 });
      }
      rows({ ...HOMES, gap: 0.018, tall: 1.12 });
    } else if (kind === 'works') {
      // long sheds with chimneys
      const before = objs.length;
      rows({ pitch: 0.54, depth: 0.22, gap: 0.06, w0: 0.14, w1: 0.18, big: 0.15, skip: 0.12, tall: 0.78, h: { m: 'house', wall: [0.58, 0.50, 0.41], roof: [0.40, 0.31, 0.26] } });
      for (const o of objs.slice(before)) if (r() < 0.45) {
        const x = o.x + Math.cos(o.yaw) * o.s[0] * 0.75, z = o.z - Math.sin(o.yaw) * o.s[0] * 0.75;
        if (dry(x, z) && free(x, z, 0.03)) add('tower', x, z, 0, [0.05, 0.17 + r() * 0.06, 0.05], [0.45, 0.33, 0.28], [0.24, 0.20, 0.18], 0.03, { pri: 0.8 });
      }
    } else if (kind === 'park' || kind === 'oasis') {
      const pr = Math.min(zone.b * 0.5, 0.22), pu = (r() - 0.5) * zone.a * 0.5, [px, pz] = F.out(pu, 0);
      if (dry(px, pz)) { fix('pool', px, pz, alongTo(...F.dir(1, 0)), [pr * 2.6, 0.4, pr * 1.6], [0.26, 0.52, 0.60], stone, { far: 2.6 }); note({ x: px, z: pz, rad: pr * 1.05 }); }
      out.push([pu, 0, pr * 1.5, pr * 1.1]);
      if (kind === 'oasis') { out.push([0, 0, zone.a * 0.55, zone.b * 0.55]); rows({ ...HOMES, skip: 0.2 }); }
      else for (let i = 0; i < 2; i++) { const u = (r() * 2 - 1) * zone.a * 0.6, v = (r() * 2 - 1) * zone.b * 0.5; if (F.inside(u, v, 0.1) && !keepOff(u, v)) house(u, v, 0.1, 0.1, 0.11, [0, 1], { m: 'hut', wall: [0.86, 0.83, 0.74], roof: [0.44, 0.50, 0.40] }); }
      for (let i = 0; i < zone.a * zone.b * (kind === 'oasis' ? 40 : 170); i++) { const u = (r() * 2 - 1) * zone.a, v = (r() * 2 - 1) * zone.b; if (F.inside(u, v, 0.05) && !out.slice(0, 1).some((e) => ((u - e[0]) / e[2]) ** 2 + (v / e[3]) ** 2 < 0.8) && (kind === 'park' || keepOff(u, v))) tree(u, v, 1.05); }
    } else if (kind === 'arena') {
      // a ring of tiers round a sanded floor
      const ra = Math.min(zone.a * 0.45, 0.3), rb = Math.min(zone.b * 0.6, 0.22), [ax, az] = F.out(0, 0);
      out.push([0, 0, ra + 0.1, rb + 0.1]); note({ x: ax, z: az, rad: (ra + rb) / 2 });
      fix('pool', ax, az, alongTo(...F.dir(1, 0)), [ra * 1.9, 0.3, rb * 1.9], [0.80, 0.70, 0.50], stone, { far: 3.2 });
      for (let i = 0; i < 16; i++) {
        const t0 = i / 16 * TAU, t1 = (i + 1) / 16 * TAU, a = F.out(Math.cos(t0) * ra, Math.sin(t0) * rb), b = F.out(Math.cos(t1) * ra, Math.sin(t1) * rb);
        if (i % 8 === 0) continue;                                    // two ways in
        fix('wall', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, alongTo(b[0] - a[0], b[1] - a[1]), [Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.05, 0.15, 0.07], stone, stone, { far: 3.2 });
      }
      rows({ ...HOMES });
    } else if (kind === 'temple') {
      const [tx, tz] = F.out(0, 0);
      out.push([0, 0, 0.26, 0.2]);
      add('tower', tx, tz, 0, [0.13, 0.46, 0.13], stone, pick(st.roofs, r), 0.09, { pri: 2.5 });
      house(0.19, 0, 0.15, 0.22, 0.2 * st.h, [1, 0], { extra: { pri: 1.4 } });
      rows({ ...HOMES, skip: 0.15 });
      for (let i = 0; i < 8; i++) tree((r() * 2 - 1) * 0.3, (r() * 2 - 1) * 0.24);
    } else if (kind === 'beach') {
      rows({ ...HOMES, pitch: 0.5, gap: 0.07, skip: 0.3, tall: 0.9 });
      if (PALMS[sty]) for (let i = 0; i < zone.a * zone.b * 16; i++) { const u = (r() * 2 - 1) * zone.a, v = (r() * 2 - 1) * zone.b; if (F.inside(u, v, 0.05)) tree(u, v); }
    } else if (kind === 'port') {
      rows({ pitch: 0.5, depth: 0.21, gap: 0.035, w0: 0.12, w1: 0.16, big: 0.2, skip: 0.06, tall: 1.05 });
    } else {
      // plain homes, some with a chapel or a little green at their heart
      const q = r();
      if (q < 0.3 && zone.b > 0.3) { const [tx, tz] = F.out(0, 0); out.push([0, 0, 0.15, 0.13]); if (dry(tx, tz)) add('tower', tx + 0.05, tz, 0, [0.065, 0.24, 0.065], stone, pick(st.roofs, r), 0.045, { pri: 1.6 }); }
      else if (q < 0.55 && zone.b > 0.3) { out.push([0, 0, 0.16, 0.13]); for (let i = 0; i < 5; i++) tree((r() * 2 - 1) * 0.12, (r() * 2 - 1) * 0.09, 0.9); }
      rows(HOMES);
    }

    // jetties where a port or shore borough meets the water
    if (zone.pier) {
      const inner = outline(zone, 0.08, 6), outer = outline(zone, 0, 6), cand = [];
      for (let i = 0; i < outer.length; i++) {
        let nx = outer[i][0] - inner[i][0], nz = outer[i][1] - inner[i][1]; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        for (let d = 0; d < 0.55; d += 0.025) { const x = outer[i][0] + nx * d, z = outer[i][1] + nz * d; if (wetAt(x, z)) { cand.push({ x, z, nx, nz, d, sea: W.heightAt(x, z) < -0.004 && ctx.bankDist(x, z) > 0.1 }); break; } }
      }
      cand.sort((a, b) => a.d - b.d);
      const used = [];
      for (const c of cand) {
        if (used.length >= 4 || used.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 0.3)) continue;
        used.push(c);
        const len = c.sea ? 0.2 + r() * 0.06 : 0.11, x = c.x + c.nx * len * 0.42, z = c.z + c.nz * len * 0.42;
        fix('block', x, z, alongTo(c.nx, c.nz), [len, 0.014, 0.04], [0.44, 0.33, 0.22], stone, { yoff: 0.012, wet: true, far: 2.2 });
        if (used.length % 2 === 1) { const sc = c.sea ? 0.24 : 0.13; fix('ship', x + c.nx * len * 0.3 - c.nz * sc * 0.3, z + c.nz * len * 0.3 + c.nx * sc * 0.3, alongTo(c.nx, c.nz) + 0.2, [sc, sc, sc], [0.42, 0.30, 0.20], [0.93, 0.90, 0.80], { yoff: -0.004, wet: true, far: 2.6 }); }
      }
    }
    // the forest keeps out of the borough (parks grow their own trees)
    const nb = Math.max(1, Math.ceil(zone.a / Math.max(zone.b, 0.1)));
    for (let i = 0; i < nb; i++) { const u = nb === 1 ? 0 : (i / (nb - 1) * 2 - 1) * (zone.a - zone.b); clear.push([...F.out(u, 0), zone.b * 1.05]); }
  });

  // No castle named on the plan: the borough nearest the pin has grown one already (the data marks one keep or fort per city).
  // Thinning: the farther the view, the bigger buildings are drawn, so fewer fit. An object stays until growing it would bump it
  // into one that outlasts it; landmarks outlast houses, houses outlast trees and stalls.
  const n = objs.length, m = new Float32Array(n).fill(1e9), done = new Uint8Array(n);
  const upd = (x, z, rad) => { for (let i = 0; i < n; i++) if (!done[i]) { const o = objs[i], v = Math.hypot(o.x - x, o.z - z) / (o.rad + rad); if (v < m[i]) m[i] = v; } };
  if (keep.at) upd(keep.at[0], keep.at[1], keep.rad);
  for (let k = 0; k < n; k++) {
    let best = -1, bv = -1;
    for (let i = 0; i < n; i++) if (!done[i]) { const v = m[i] * objs[i].pri; if (v > bv) { bv = v; best = i; } }
    const o = objs[best]; done[best] = 1; o.far = Math.min(390, Math.max(1.3, bv / 0.74)); upd(o.x, o.z, o.rad);
  }
  for (const o of objs) clear.push([o.x, o.z, o.rad]);
  return { objs, fixed, keep, streets, clear };
}

// ---- borough borders, a faint wash of each borough's plan colour, drawn on the ground once the view is close enough ---------------
const ZVS = /* glsl */`
in vec3 aCol; in vec2 aEU; in float aSeen;
out vec3 vW, vCol; out vec2 vEU; out float vSeen;
void main(){
  vW = position; vCol = aCol; vEU = aEU; vSeen = aSeen;
  // drawn a touch nearer the eye along the line of sight: the same spot on screen, but clear of every bump the land has under this coarse sheet
  vec3 e = cameraPosition - position; float d = length(e);
  gl_Position = projectionMatrix * viewMatrix * vec4(position + e / d * min(d * 0.5, max(0.2, d * 0.015)), 1.0);
}`;
const ZFS = /* glsl */`
precision highp float;
uniform float uShow; uniform highp sampler2D uH; uniform vec2 uWorld;
in vec3 vW, vCol; in vec2 vEU; in float vSeen;
${NOISE}${LIGHT}
void main(){
  if (vSeen < 0.5) discard;                                            // a borough this viewer has not been shown
  if (texture(uH, vW.xz / uWorld).r < 0.004) discard;                 // never out over the water
  float px = max(fwidth(vEU.x), 1e-5), bw = max(0.013, 1.25 * px);
  float line = 1.0 - smoothstep(bw - px, bw + px, vEU.x);
  float du = fwidth(vEU.y), dash = smoothstep(0.0, du, fract(vEU.y) ) * (1.0 - smoothstep(0.6, 0.6 + du, fract(vEU.y)));
  line *= dash;
  // the ground of a borough is trodden earth with a little of its plan colour in it
  vec3 wash = mix(vec3(0.66, 0.59, 0.45) * (0.93 + 0.14 * vnoise(vW.xz * 22.0)), vCol, 0.24);
  vec3 ink = mix(vCol * 0.50, vec3(0.17, 0.10, 0.06), 0.36);
  float a = mix(0.46 * smoothstep(0.0, 0.05, vEU.x), 0.86, line) * uShow;
  vec3 col = mix(wash, ink, line) * (1.0 - 0.18 * cloudShade(vW.xz)) * shadeAt(vW);
  if (a < 0.004) discard;
  gl_FragColor = vec4(haze(col, vW), a);
}`;
export function makeZones(W, cities) {
  const pos = [], col = [], eu = [], idx = [], per = 7, ring = 4 * (per + 1), spans = [];
  for (const city of cities) for (const z of city.zones) {
    spans.push({ key: z.key, from: pos.length / 3 });
    const insets = [0, 0.035]; while (insets[insets.length - 1] < z.b - 0.17) insets.push(insets[insets.length - 1] + 0.14); insets.push(z.b - 0.012);
    const c = z.c.map((v) => v / 255), base = pos.length / 3, outer = outline(z, 0, per);
    let total = 0; const along = [0];
    for (let i = 1; i <= ring; i++) { total += Math.hypot(outer[i % ring][0] - outer[i - 1][0], outer[i % ring][1] - outer[i - 1][1]); along.push(total); }
    const dashes = Math.max(8, Math.round(total / 0.15));
    insets.forEach((ins, k) => {
      const pts = outline(z, ins, per);
      // one extra point closes the loop, so the dashes run round without a seam
      for (let i = 0; i <= ring; i++) { const p = pts[i % ring]; pos.push(p[0], Math.max(W.heightAt(p[0], p[1]), 0) + 0.012, p[1]); col.push(...c); eu.push(ins, along[i] / total * dashes); }
      if (k) for (let i = 0; i < ring; i++) { const a = base + (k - 1) * (ring + 1) + i, b = base + k * (ring + 1) + i; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    });
    const mid = pos.length / 3, last = base + (insets.length - 1) * (ring + 1);
    pos.push(z.x, Math.max(W.heightAt(z.x, z.z), 0) + 0.012, z.z); col.push(...c); eu.push(z.b, 0);
    for (let i = 0; i < ring; i++) idx.push(last + i, last + i + 1, mid);
    spans[spans.length - 1].to = pos.length / 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aEU', new THREE.Float32BufferAttribute(eu, 2));
  const seen = new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1);
  g.setAttribute('aSeen', seen);
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    // painted onto the land before the trees and buildings are drawn, so they stand on it: blended, but in the solid pass
    vertexShader: ZVS, fragmentShader: ZFS, transparent: false, blending: THREE.CustomBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...W.u, uShow: { value: 0 } },
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  const group = new THREE.Group(); group.add(mesh);
  // borders come in as the view closes on a city
  function update(z) { const t = Math.min(1, Math.max(0, (0.052 - z) / 0.02)); mat.uniforms.uShow.value = t * t * (3 - 2 * t); mesh.visible = t > 0; }
  /* which boroughs the viewer has been shown (key -> bool); the others draw no border or ground. true when that changed */
  const hid = new Set();
  function see(fn) {
    let changed = false;
    for (const s of spans) {
      const off = !!s.key && !fn(s.key);
      if (off === hid.has(s.key)) continue;
      changed = true; if (off) hid.add(s.key); else hid.delete(s.key);
      seen.array.fill(off ? 0 : 1, s.from, s.to);
    }
    if (changed) seen.needsUpdate = true;
    return changed;
  }
  return { group, update, see, hidden: (key) => hid.has(key), shown: () => mat.uniforms.uShow.value };
}
