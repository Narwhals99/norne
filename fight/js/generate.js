// The fight scene generator. A scene is a pure function of (kit, style, seed): the same three inputs give the same
// plan on every device. The plan is plain JSON (the "resolved piece list") and is what a fight saves, so a kept scene
// never shifts when kits grow later. Nothing here touches three.js.
import { stream, range, irange, weighted, hash32 } from './rng.js';

export const GENERATOR_VERSION = 1;
// The fixed fight floor: 12 m x 8 m (3:2, same shape as the combat board). x runs left-right, z runs back(-) to
// front(+). The default camera looks from the open front (+z).
export const FLOOR = { w: 12, d: 8, hx: 6, hz: 4 };
export const FRONT_MAX_H = 1.2;   // nothing taller than this on the open front side
export const WALL_GAP = 1.5;      // tall pieces keep this far from the floor edge
const TALL = 2.5;
const RARITY_WEIGHT = { common: 60, uncommon: 30, rare: 10 };

// ---- floor geometry helpers ----------------------------------------------------------------------------------------
// distance from (x, z) to the floor rectangle (0 inside it)
export function edgeDist(x, z) {
  const dx = Math.max(Math.abs(x) - FLOOR.hx, 0), dz = Math.max(Math.abs(z) - FLOOR.hz, 0);
  return Math.hypot(dx, dz);
}
// which side of the floor a point outside it is on: front, back, left, right (corners go to front/back)
export function sideOf(x, z) {
  const dx = Math.abs(x) - FLOOR.hx, dz = Math.abs(z) - FLOOR.hz;
  if (dz >= 0 && dz >= dx * 0.6) return z > 0 ? 'front' : 'back';
  return x < 0 ? 'left' : 'right';
}
// is (x, z) inside the camera's open-front wedge? (in front of the floor and not far out to the sides)
export function inFrontWedge(x, z) { return z > FLOOR.hz - 0.01 && Math.abs(x) < FLOOR.hx + 1.2 + (z - FLOOR.hz) * 0.55; }

// ---- styles ------------------------------------------------------------------------------------------------------------
// Which style a fight uses: the fight's own pick, then the style table (map location, then map folder), then default.
export function resolveStyleId({ pick, location, folder, theme }, table) {
  if (pick && pick !== 'auto') return pick;
  const rows = (table && table.rows) || [];
  const fits = (row) => !row.theme || row.theme === theme;
  const byLoc = location && rows.find((r) => r.location === location && fits(r));
  if (byLoc) return byLoc.style;
  const byFolder = folder && rows.find((r) => r.folder && r.folder === folder && fits(r));
  if (byFolder) return byFolder.style;
  return 'default';
}

// A style only lists what differs from the default kit: palette, light, piece swaps and regional pieces.
// Anything it does not mention falls back to the kit.
export function resolveKit(kit, style) {
  const K = JSON.parse(JSON.stringify(kit));
  K.styleId = 'default';
  if (!style || style.theme !== kit.id) return K;
  K.styleId = style.id;
  Object.assign(K.palette, style.palette || {});
  for (const [t, over] of Object.entries(style.light || {})) K.light[t] = Object.assign({}, K.light[t], over);
  if (style.times) K.times = style.times.slice();
  if (style.shell) for (const [k, v] of Object.entries(style.shell)) K.shell[k] = (v && typeof v === 'object' && !Array.isArray(v)) ? Object.assign({}, K.shell[k], v) : v;
  if (style.mixes) K.mixes = style.mixes;
  if (style.rules) K.rules = Object.assign({}, K.rules, style.rules);
  if (style.slots) K.slots = style.slots;
  if (style.cams) K.cams = Object.assign({}, K.cams, style.cams);
  const extra = style.pieces || [];
  const swaps = style.swap || {};
  K.pieces = K.pieces.map((p) => {
    const to = swaps[p.id];
    if (!to) return p;
    const repl = extra.find((e) => e.id === to);
    // the swapped-in piece takes the original's place in the slots unless it says otherwise
    return Object.assign({}, p, repl || {}, { id: to, swappedFrom: p.id });
  });
  for (const e of extra) if (e.add) K.pieces.push(e);
  for (const id of style.remove || []) K.pieces = K.pieces.filter((p) => p.id !== id);
  return K;
}

// ---- the generator ---------------------------------------------------------------------------------------------------
// opts: { time: 'day'|'dusk'|'night'|undefined (seeded pick) }
export function generate(kit, style, seed, opts = {}) {
  const t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
  seed = Number(seed) >>> 0;
  const K = resolveKit(kit, style);
  const time = opts.time || K.times[Math.floor(stream(seed, 'time')() * K.times.length)];
  // a scene-wide mix (e.g. mostly pines, mostly leafy trees, thin or thick woods) so scenes differ in character,
  // not only in where the pieces stand
  const mix = (K.mixes && K.mixes.length) ? weighted(stream(seed, 'mix'), K.mixes, (m) => m.weight || 1) : { name: 'default' };
  const boost = (p) => (mix.boost && mix.boost[p.swappedFrom || p.id]) || 1;
  const byId = Object.fromEntries(K.pieces.map((p) => [p.id, p]));
  const placed = [];        // { p, x, z, r, h }
  const used = {};          // piece id -> count
  let rares = 0;

  const rules = K.rules || {};
  const fits = (p, x, z, s, slot) => {
    const r = (p.r || 0.3) * s, h = (p.h || 0.5) * s;
    const d = edgeDist(x, z);
    if (!slot.inside && d < r + 0.1) return false;                       // nothing on the fight floor (except a busy room's own tables)
    if (slot.inside && (Math.abs(x) > FLOOR.hx - (slot.inset || 0.4) || Math.abs(z) > FLOOR.hz - (slot.inset || 0.4))) return false;
    if (h > FRONT_MAX_H && inFrontWedge(x, z) && !slot.frame && !slot.wall) return false;  // open front stays open
    if (h > FRONT_MAX_H && slot.frame && Math.abs(x) < (slot.minX || 0)) return false;
    if (!slot.wall) {
      if (h > TALL && d < (rules.wallGap ?? WALL_GAP)) return false;      // keep tall pieces back from the edge
      if (h > TALL && z > (rules.tallFrontZ ?? 0.5) && Math.abs(x) < FLOOR.hx + 5) return false;   // the front half of the sides stays low, so the wide shot sees in
    }
    if (slot.band && (d < slot.band[0] || d > slot.band[1] + r)) return false;
    for (const q of placed) {                                              // pieces never overlap (rugs lie under things)
      if (p.under || q.p.under) continue;
      const gap = (p.clutter && q.p.clutter ? 0.02 : 0.08) + (slot.aisle || 0);   // aisle: room to walk between tables on the floor
      if (Math.hypot(q.x - x, q.z - z) < r + q.r + gap) return false;
    }
    return true;
  };
  const allowed = (p) => {
    if (used[p.id] >= (p.cap === undefined ? 99 : p.cap)) return false;
    if (p.rarity === 'rare' && rares >= 1) return false;                   // at most one rare piece per scene
    return true;
  };
  const put = (p, x, z, ry, s, r) => {
    placed.push({ p, x, z, ry, s, r: (p.r || 0.3) * s, h: (p.h || 0.5) * s, v: Math.floor(r() * (p.variants || 1)) });
    used[p.id] = (used[p.id] || 0) + 1;
    if (p.rarity === 'rare') rares++;
  };
  // draw a piece for this slot and try to stand it at (x, z); a few tries with other pieces before giving up
  // which way a piece turns: random, or its front (+z) toward the floor (slot.face 'in') with a little jitter
  const turn = (slot, r, x, z) => {
    if (slot.face !== 'in') return r() * 360;
    const deg = Math.atan2(-x, -z) * 180 / Math.PI;      // +z of the piece points at the floor centre
    const snap = slot.snap ? Math.round(deg / 90) * 90 : deg;
    return snap + range(r, -(slot.jitter || 0), slot.jitter || 0);
  };
  const tryPlace = (slot, cands, r, x, z) => {
    for (let k = 0; k < 4; k++) {
      const p = weighted(r, cands.filter(allowed), (c) => (RARITY_WEIGHT[c.rarity] || 30) * boost(c));
      if (!p) return false;
      const s = range(r, (p.scale || [0.9, 1.12])[0], (p.scale || [0.9, 1.12])[1]);
      const ry = turn(slot, r, x, z);
      if (fits(p, x, z, s, slot)) { put(p, x, z, ry, s, r); return true; }
    }
    return false;
  };
  // a line slot: pieces stood side by side along one side of the floor (a wall, a row of house fronts), each turned
  // to face the floor. Spacing comes from each piece's width w, so wide and narrow pieces pack without gaps.
  const lineSlot = (slot, cands, r) => {
    const side = slot.side, along = side === 'back' ? 'x' : 'z';
    let s = slot.from + range(r, 0, slot.start || 0);
    const ry0 = side === 'left' || (side === 'junction' && slot.sx < 0) ? 90 : side === 'right' || side === 'junction' ? -90 : side === 'front' ? 180 : 0;
    const gapAt = slot.junction && junction ? [junction.x - junction.w / 2, junction.x + junction.w / 2] : null;
    while (s < slot.to) {
      const list = cands.filter(allowed);
      const p = weighted(r, list, (c) => (RARITY_WEIGHT[c.rarity] || 30) * boost(c));
      if (!p) break;
      const sc = range(r, (p.scale || [1, 1])[0], (p.scale || [1, 1])[1]);
      const w = (p.w || 2 * (p.r || 0.5)) * sc;
      if (s + w > slot.to + (slot.overhang || 0)) { s += 0.5; continue; }
      if (gapAt && s + w > gapAt[0] && s < gapAt[1]) { s = gapAt[1] + range(r, 0, 0.3); continue; }   // leave the side street open
      const mid = s + w / 2;
      const off = range(r, slot.dist[0], slot.dist[1]) + (p.dz || 0) * sc;
      let x, z;
      if (side === 'left') { x = -FLOOR.hx - off; z = slot.reverse ? -mid : mid; }
      else if (side === 'right') { x = FLOOR.hx + off; z = slot.reverse ? -mid : mid; }
      else if (side === 'front') { x = mid; z = FLOOR.hz + off; }
      else if (side === 'junction') { x = junction.x + slot.sx * (junction.w / 2 + off); z = -FLOOR.hz - (slot.depth || 0) - mid; }
      else { x = mid; z = -FLOOR.hz - off; }
      if (r() > (slot.gap || 0) * (mix.gaps || 1)) {
        const ry = ry0 + range(r, -(slot.jitter || 0), slot.jitter || 0) + (p.flip && r() < 0.5 ? 180 : 0);
        put(p, x, z, ry, sc, r);
        s += w + range(r, slot.spacing ? slot.spacing[0] : 0, slot.spacing ? slot.spacing[1] : 0);
      } else s += range(r, slot.skip ? slot.skip[0] : 1, slot.skip ? slot.skip[1] : 2);
    }
    void along;
  };

  // a side street (T junction) running away from the back row, if the kit has one
  let junction = null;
  if (K.junction) {
    const jr = stream(seed, 'junction'), J = K.junction;
    junction = { x: +range(jr, J.range[0], J.range[1]).toFixed(2), w: J.width, len: J.len, far: J.far || J.len };
  }
  // a junction slot is two line slots, one down each side of the side street, facing into it
  const slots = [];
  for (const slot of K.slots) {
    if (slot.kind === 'junction') {
      if (junction) for (const sx of [-1, 1]) slots.push(Object.assign({}, slot, { kind: 'line', side: 'junction', sx, name: slot.name + (sx < 0 ? ':l' : ':r'), from: 0, to: junction.len - 1, offset: undefined }));
    } else slots.push(slot);
  }
  for (const slot of slots) {
    const r = stream(seed, 'slot:' + slot.name);       // each slot has its own sub-seed
    const cands = K.pieces.filter((p) => (p.tags || []).includes(slot.tag));
    if (!cands.length) continue;
    if (slot.kind === 'line') { lineSlot(slot, cands, r); continue; }
    if (slot.kind === 'ring') {
      // walk round the floor at the ring's distance, standing a piece every few metres, leaving some gaps
      const dMid = (slot.band[0] + slot.band[1]) / 2;
      const P = perimeter(dMid);
      let s = r() * slot.spacing[1];
      while (s < P) {
        const pt = perimPoint(s, dMid);
        if (slot.sides.includes(pt.side) && r() > (slot.gap || 0) * (mix.gaps || 1)) {
          const d = range(r, slot.band[0], slot.band[1]);
          const along = range(r, -0.4, 0.4);
          const x = pt.ex + pt.nx * d + pt.tx * along, z = pt.ez + pt.nz * d + pt.tz * along;
          tryPlace(slot, cands, r, x, z);
        }
        s += range(r, slot.spacing[0], slot.spacing[1]) * (mix.spacing || 1);
      }
    } else {
      // scatter: N pieces at random spots in the slot's band and sides
      const n = Math.round(irange(r, slot.count[0], slot.count[1]) * ((mix.counts && mix.counts[slot.name]) || 1));
      if (slot.inside) {   // on the fight floor itself (a busy tavern): the zones are grown round these afterwards
        for (let i = 0; i < n; i++) for (let tries = 0; tries < 40; tries++) {
          const x = range(r, -FLOOR.hx, FLOOR.hx), z = range(r, -FLOOR.hz, FLOOR.hz);
          if (tryPlace(slot, cands, r, x, z)) break;
        }
        continue;
      }
      const reach = FLOOR.hx + slot.band[1] + 1;
      for (let i = 0; i < n; i++) {
        for (let tries = 0; tries < 30; tries++) {
          const x = range(r, -reach, reach), z = range(r, -(FLOOR.hz + slot.band[1] + 1), FLOOR.hz + slot.band[1] + 1);
          const d = edgeDist(x, z);
          if (d < slot.band[0] || d > slot.band[1]) continue;
          if (!slot.sides.includes(sideOf(x, z))) continue;
          if (slot.minX && Math.abs(x) < slot.minX) continue;
          if (slot.clearJunction && junction && z < -FLOOR.hz && Math.abs(x - junction.x) < junction.w / 2 + 1.5) continue;   // keep the side street's mouth open
          if (tryPlace(slot, cands, r, x, z)) break;
        }
      }
    }
  }

  const pieces = placed.map((q) => [q.p.id, q.v, +q.x.toFixed(2), +q.z.toFixed(2), Math.round(q.ry), +q.s.toFixed(2)]);
  const plan = {
    gen: GENERATOR_VERSION, theme: kit.id, style: K.styleId, seed, kitVersion: kit.version, time, mix: mix.name,
    pieces,
  };
  if (junction) plan.junction = junction;
  Object.assign(plan, sceneHooks(plan, K));
  plan.ms = +(((typeof performance !== 'undefined' ? performance.now() : 0) - t0)).toFixed(1);
  return plan;
}

// Camera hooks from a plan (works for saved plans too): blockers, fadeable pieces and camera marks.
export function sceneHooks(plan, K) {
  const byId = Object.fromEntries(K.pieces.map((p) => [p.id, p]));
  const blockers = [], fadeable = [];
  plan.pieces.forEach(([id, v, x, z, ry, s], i) => {
    const p = byId[id]; if (!p) return;
    const h = (p.h || 0.5) * s;
    if (h > 2) {
      const R = (p.crown || p.r || 0.3) * s, rt = (p.r || 0.3) * s;
      blockers.push({ i, trunk: [x - rt, 0, z - rt, x + rt, h, z + rt], box: [x - R, (p.crownY || 0) * s, z - R, x + R, h, z + R] });
    }
    if ((p.tags || []).includes('fadeable')) fadeable.push(i);
  });
  // camera marks: a wide shot from the open front, two side angles placed where the trees leave a view, and overhead
  const target = [0, 0.9, 0];
  const cams = { wide: { target: [0, 1.0, -0.6], dir: norm([0, 0.4, 1]), fit: 'floor' }, top: { target: [0, 0, 0.2], dir: norm([0, 1, 0.3]), fit: 'floor' } };
  for (const [name, sx] of [['left', -1], ['right', 1]]) {
    let best = null;
    for (let a = 15; a <= 75; a += 5) {
      const rad = a * Math.PI / 180;
      const dir = norm([sx * Math.cos(rad), 0.42, Math.sin(rad)]);
      const end = [target[0] + dir[0] * 15, target[1] + dir[1] * 15, target[2] + dir[2] * 15];
      let score = Math.abs(a - 40) * 0.02;
      for (const b of blockers) { if (segBox(target, end, b.trunk)) score += 3; else if (segBox(target, end, b.box)) score += 1; }
      if (!best || score < best.score) best = { score, dir, a };
    }
    cams[name] = { target, dir: best.dir, fit: 'floor', angle: best.a, blocked: +best.score.toFixed(2) };
  }
  // a kit (or style) can reshape a camera mark, e.g. a street's wide shot looks down the street, lower
  for (const [k, v] of Object.entries(K.cams || {})) cams[k] = Object.assign({}, cams[k], v, v.dir ? { dir: norm(v.dir) } : {}, v.portrait && v.portrait.dir ? { portrait: Object.assign({}, v.portrait, { dir: norm(v.portrait.dir) }) } : {});
  // the neutral angle: each fight (seed) turns the kit's wide shot a little left or right and raises or lowers it, picked from
  // the turns that leave a clear view of the floor. The turn camera comes back to this between turns.
  {
    const W = cams.wide, nr = stream(plan.seed, 'neutral'), yr = W.yaw || [-28, 28], lr = W.lift || [0.8, 1.25];
    const tgt = W.target || target, turn = (d, yaw, lift) => { const c = Math.cos(yaw), sn = Math.sin(yaw); return norm([d[0] * c + d[2] * sn, d[1] * lift, -d[0] * sn + d[2] * c]); };
    const opts = [];
    for (let a = yr[0]; a <= yr[1] + 1e-6; a += 4) {
      const dir = turn(W.dir, a * Math.PI / 180, 1), end = [tgt[0] + dir[0] * 14, tgt[1] + dir[1] * 14, tgt[2] + dir[2] * 14];
      let score = 0;
      for (const b of blockers) { if (segBox(tgt, end, b.trunk)) score += 3; else if (segBox(tgt, end, b.box)) score += 1; }
      opts.push({ a, score });
    }
    const best = Math.min(...opts.map((o) => o.score)), good = opts.filter((o) => o.score <= best + 0.5);
    const pick = good[Math.floor(nr() * good.length)], lift = lr[0] + nr() * (lr[1] - lr[0]);
    const yaw = pick.a * Math.PI / 180;
    cams.wide = Object.assign({}, W, { dir: turn(W.dir, yaw, lift), angle: pick.a, lift: +lift.toFixed(2), base: W.dir });
    if (W.portrait) cams.wide.portrait = Object.assign({}, W.portrait, { dir: turn(W.portrait.dir || W.dir, yaw * 0.8, lift) });
  }
  return { blockers, fadeable, cams };
}

// Zone points: each zone's centre on the board becomes a floor point. zones = [[u0, v0, u1, v1], ...] in board units
// (0..1, v down the board = back to front). One zone fills the whole floor.
export function zonePoints(zones) {
  return zones.map(([u0, v0, u1, v1]) => [((u0 + u1) / 2 - 0.5) * FLOOR.w, ((v0 + v1) / 2 - 0.5) * FLOOR.d]);
}

// ---- small maths ---------------------------------------------------------------------------------------------------------
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
function segBox(a, b, box) {     // slab test, segment a->b against [minx,miny,minz,maxx,maxy,maxz]
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = b[k] - a[k], lo = box[k], hi = box[k + 3];
    if (Math.abs(d) < 1e-9) { if (a[k] < lo || a[k] > hi) return false; continue; }
    let ta = (lo - a[k]) / d, tb = (hi - a[k]) / d; if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return false;
  }
  return true;
}
// perimeter of the floor grown by d (straight sides + rounded corners)
function perimeter(d) { return 2 * (FLOOR.w + FLOOR.d) + 2 * Math.PI * d; }
// point at distance s along that path, starting at the front-left corner going back along the left side.
// Returns the edge point (ex, ez) on the floor rectangle, the outward normal and the tangent, and the side.
function perimPoint(s, d) {
  const { hx, hz, w, d: dd } = FLOOR, q = Math.PI * d / 2;
  const segs = [
    ['left', dd], ['back', q], ['back', w], ['back', q], ['right', dd], ['front', q], ['front', w], ['front', q],
  ];
  let i = 0; s = ((s % perimeter(d)) + perimeter(d)) % perimeter(d);
  while (s > segs[i][1] && i < segs.length - 1) { s -= segs[i][1]; i++; }
  const f = segs[i][1] ? s / segs[i][1] : 0;
  const arc = (cx, cz, a0) => { const a = a0 + f * Math.PI / 2; return { ex: cx, ez: cz, nx: Math.cos(a), nz: Math.sin(a), tx: -Math.sin(a), tz: Math.cos(a) }; };
  let p;
  switch (i) {
    case 0: p = { ex: -hx, ez: hz - f * dd, nx: -1, nz: 0, tx: 0, tz: -1 }; break;
    case 1: p = arc(-hx, -hz, Math.PI); break;
    case 2: p = { ex: -hx + f * w, ez: -hz, nx: 0, nz: -1, tx: 1, tz: 0 }; break;
    case 3: p = arc(hx, -hz, -Math.PI / 2); break;
    case 4: p = { ex: hx, ez: -hz + f * dd, nx: 1, nz: 0, tx: 0, tz: 1 }; break;
    case 5: p = arc(hx, hz, 0); break;
    case 6: p = { ex: hx - f * w, ez: hz, nx: 0, nz: 1, tx: -1, tz: 0 }; break;
    default: p = arc(-hx, hz, Math.PI / 2);
  }
  p.side = segs[i][0];
  return p;
}

// a short fingerprint of a plan, for the "same seed gives the same scene" check
export function planHash(plan) { return hash32(JSON.stringify([plan.theme, plan.style, plan.seed, plan.time, plan.pieces])).toString(16); }
