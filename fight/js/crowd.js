// The crowd: people made in the character maker (npc/people.json, baked by tools/bake-anim.js into npc/a-<id>.json)
// filling a fight area so it feels lived in. A tavern gets drinkers at the tables and people standing round the fight
// with a mug, cheering when a blow lands; a city street gets people walking by (heads turned to the fight as they pass)
// and a few who stop and watch. Who is where is a pure function of the seed. Nobody stands in a zone: the zones are
// grown first, then the crowd fills what is left, and the runners' routes go round the crowd.
import * as THREE from 'three';
import { loadFighterData, makeFighter } from './fighters.js';
import { stream, range } from './rng.js';
import { FLOOR } from './generate.js';

export function loadPeople(list, ids) {
  return Promise.all(ids.map((i) => loadFighterData('npc/a-' + list[i].id + '.json')));
}
// which people a scene shows (indexes into the people list), so only those files are fetched.
// size (People in fight areas, js/levels.js): 0 nobody, 1 the kit's phone count, 2 its computer count, 3 everyone there is.
// Without it a phone gets the phone count
export function crowdPick(K, seed, total, phone, size) {
  const cfg = K.crowd; if (!cfg) return [];
  const r = stream(seed, 'crowd:who'), ids = [...Array(total).keys()];
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const n = size == null ? (phone ? cfg.phone : cfg.desktop) : [0, cfg.phone, cfg.desktop, total][size];
  return ids.slice(0, Math.min(total, n));
}

const CELL = 0.25;
// a grid of free floor round the fight: every piece's footprint (turned with the piece) grown by `clear` is taken
function freeGrid(boxes, ext, clear) {
  const x0 = -FLOOR.hx - ext[0], z0 = -FLOOR.hz - ext[1], W = Math.round((FLOOR.w + 2 * ext[0]) / CELL), H = Math.round((FLOOR.d + ext[1] + ext[2]) / CELL);
  const cx = (i) => x0 + (i + 0.5) * CELL, cz = (j) => z0 + (j + 0.5) * CELL, taken = new Uint8Array(W * H);
  for (const b of boxes) {
    if (b.max.y - b.min.y < 0.25 || b.min.y > 1.9) continue;
    const i0 = Math.max(0, Math.floor((b.min.x - clear - x0) / CELL)), i1 = Math.min(W - 1, Math.floor((b.max.x + clear - x0) / CELL));
    const j0 = Math.max(0, Math.floor((b.min.z - clear - z0) / CELL)), j1 = Math.min(H - 1, Math.floor((b.max.z + clear - z0) / CELL));
    const e = b.m ? b.m.clone().invert().elements : null, L = b.local;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (e) { const X = cx(i), Z = cz(j), sx = Math.hypot(e[0], e[1], e[2]), sz = Math.hypot(e[8], e[9], e[10]);
        const lx = e[0] * X + e[8] * Z + e[12], lz = e[2] * X + e[10] * Z + e[14];
        if (lx < L.min.x - clear * sx || lx > L.max.x + clear * sx || lz < L.min.z - clear * sz || lz > L.max.z + clear * sz) continue; }
      taken[j * W + i] = 1;
    }
  }
  return { W, H, x0, z0, cx, cz, taken, at(x, z) { const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; } };
}
// how far a point is from the nearest zone (metres; 0 inside one), from the zone grid
function zoneDist(Z) {
  const { W, H } = Z, N = W * H, d = new Float32Array(N).fill(1e9), q = [];
  for (let s = 0; s < N; s++) if (Z.zone[s] >= 0) { d[s] = 0; q.push(s); }
  for (let h = 0; h < q.length; h++) { const s = q[h], i = s % W, j = (s / W) | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= W || y >= H) continue; const t = y * W + x; if (d[t] > d[s] + 1) { d[t] = d[s] + 1; q.push(t); } } }
  return (x, z) => { const i = Math.floor((x - Z.x0) / Z.cell), j = Math.floor((z - Z.z0) / Z.cell);
    if (i >= 0 && j >= 0 && i < W && j < H) return d[j * W + i] * Z.cell;
    const ci = Math.max(0, Math.min(W - 1, i)), cj = Math.max(0, Math.min(H - 1, j));   // off the grid: to its edge, then on
    return d[cj * W + ci] * Z.cell + Math.hypot((i - ci) * Z.cell, (j - cj) * Z.cell); };
}

// phone: the lighter scene (shorter walks); shadow: the crowd casts shadows (without it: not on a phone)
export function makeCrowd({ K, plan, built, Z, people, U, phone, boxes, shadow }) {
  const cfg = K.crowd; if (!cfg || !people.length) return null;
  const r = stream(plan.seed, 'crowd:' + cfg.kind);
  const group = new THREE.Group(); group.name = 'crowd';
  const members = [];
  const homes = Z.homes.map((h) => new THREE.Vector3(h.x, 0, h.z));
  const mid = homes.reduce((a, h) => a.add(h), new THREE.Vector3()).multiplyScalar(1 / homes.length);
  const nearestHome = (x, z) => homes.reduce((b, h) => (Math.hypot(h.x - x, h.z - z) < Math.hypot(b.x - x, b.z - z) ? h : b), homes[0]);
  const faceTo = (x, z, t, jit) => Math.atan2(t.x - x, t.z - z) + (r() * 2 - 1) * jit;
  const add = (D, opts) => {
    const F = makeFighter(D, U);
    if (shadow === false || (shadow == null && phone)) for (const m of F.meshes) m.castShadow = false;
    const m = Object.assign({ F, base: 'idle', t: 0, cheerUntil: 0 }, opts);
    F.play(m.base, { fade: 0, at: r() * 6 }); F.speed = range(r, 0.88, 1.1);
    group.add(F.root); group.add(F.objRoot); members.push(m);
    return m;
  };
  const dz = zoneDist(Z);
  const taken = [];   // spots people already stand on: [x, z, radius]
  const freeOf = (x, z, rad) => taken.every(([a, b, q]) => Math.hypot(a - x, b - z) > rad + q);
  let pi = 0;

  if (cfg.kind === 'tavern') {
    // sitting at the tables, not in a zone
    const seats = (built.seats || []).filter((s) => dz(s.x, s.z) > 0.25);
    for (let i = seats.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [seats[i], seats[j]] = [seats[j], seats[i]]; }
    const nSeat = Math.min(seats.length, Math.round(people.length * (cfg.seated ?? 0.45)));
    for (let k = 0; k < nSeat; k++) {
      const s = seats[k], m = add(people[pi++], { base: r() < 0.6 ? 'sitsip' : 'sit', seat: s });
      const F = m.F; F.root.position.set(0, 0, 0); F.root.rotation.y = 0; F.update(0);
      const p = F.bone('pelvis'), sc = F.height / 1.75;
      const c = Math.cos(s.yaw), sn = Math.sin(s.yaw), fx = p.x * c + p.z * sn, fz = -p.x * sn + p.z * c;
      F.root.rotation.y = s.yaw;
      F.root.position.set(s.x - fx + sn * 0.04, Math.max(-0.12, s.y + 0.1 * sc - p.y), s.z - fz + c * 0.04);
      taken.push([s.x, s.z, 0.35]);
      if (pi >= people.length) break;
    }
    // standing round the fight with a mug: clear floor near (not in) the zones, mostly behind and beside it
    const G = freeGrid(boxes, [3.2, 3.2, 1.2], 0.3);
    const spots = [];
    for (let s = 0; s < G.W * G.H; s++) {
      if (G.taken[s]) continue;
      const x = G.cx(s % G.W), z = G.cz((s / G.W) | 0), d = dz(x, z);
      if (d < 0.55 || d > 3.2) continue;
      if (z > FLOOR.hz - 1.2 && Math.abs(x) < FLOOR.hx - 1) continue;   // the camera's side stays open
      spots.push([x, z, -Math.abs(d - 1.0) * 0.6 - Math.max(0, z) * 0.12 + r() * 1.6]);
    }
    spots.sort((a, b) => b[2] - a[2]);
    for (const [x, z] of spots) {
      if (pi >= people.length) break;
      if (!freeOf(x, z, 0.5)) continue;
      const roll = r(), base = roll < 0.62 ? 'idle' : roll < 0.8 ? 'cheer' : 'watch';
      const m = add(people[pi++], { base, cheers: base !== 'watch' || r() < 0.5 });
      m.F.root.position.set(x, 0, z); m.F.root.rotation.y = faceTo(x, z, nearestHome(x, z).clone().lerp(mid, 0.4), 0.45);
      taken.push([x, z, 0.4]);
    }
  } else if (cfg.kind === 'street') {
    // the street runs along x; pavements between the kerb and the house fronts on both sides (one side may be water)
    const S = K.shell.street || {}, fx = S.fronts || 7, kerb = S.kerb || 5.6, water = S.water;
    const sides = water === 'front' ? [-1] : water === 'back' ? [1] : [-1, 1];
    const nWatch = Math.max(1, Math.round(people.length * (cfg.watchers ?? 0.4)));
    // onlookers: at the kerb near the fight, facing it
    for (let k = 0; k < nWatch && pi < people.length; k++) {
      for (let tries = 0; tries < 40; tries++) {
        // mostly on the far pavement; on the camera's side only off to the ends, where they don't stand in the way
        const sd = sides.includes(-1) && (r() < 0.8 || !sides.includes(1)) ? -1 : 1;
        const x = sd > 0 ? (r() < 0.5 ? -1 : 1) * range(r, FLOOR.hx + 1.5, FLOOR.hx + 5) : range(r, -FLOOR.hx - 2, FLOOR.hx + 2), z = sd * range(r, kerb - 0.2, kerb + 0.35);
        if (!freeOf(x, z, 0.75)) continue;
        if (boxes.some((b) => x > b.min.x - 0.35 && x < b.max.x + 0.35 && z > b.min.z - 0.35 && z < b.max.z + 0.35 && b.max.y - b.min.y > 0.3)) continue;
        const m = add(people[pi++], { base: r() < 0.65 ? 'watch' : 'idle', cheers: true });
        m.F.root.position.set(x, 0, z); m.F.root.rotation.y = faceTo(x, z, nearestHome(x, z).clone().lerp(mid, 0.5), 0.35);
        taken.push([x, z, 0.4]); break;
      }
    }
    // walkers: up and down the pavements, close to the house fronts, wrapping round out in the haze
    const span = phone ? 30 : 40;
    while (pi < people.length) {
      const sd = sides[Math.floor(r() * sides.length)], dir = r() < 0.5 ? 1 : -1;
      const z = sd * (dir > 0 ? fx - 0.55 : fx - 1.0) + range(r, -0.1, 0.1);
      const m = add(people[pi++], { base: 'walk', walker: { dir, z, span, speed: range(r, 0.85, 1.0) } });
      m.F.root.position.set(range(r, -span, span), 0, z); m.F.root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      m.F.speed = m.walker.speed;
    }
  }

  // cells the runners keep off (where people stand), on the zone grid
  const keepOff = new Uint8Array(Z.W * Z.H);
  for (const m of members) { if (m.walker) continue; const P = m.F.root.position;
    for (let j = 0; j < Z.H; j++) for (let i = 0; i < Z.W; i++) if (Math.hypot(Z.cx(i) - P.x, Z.cz(j) - P.z) < 0.45) keepOff[j * Z.W + i] = 1; }

  let clock = 0;
  const C = {
    group, members, keepOff,
    // a blow landed: the people standing about cheer (and the ones sitting look round)
    react(kind) {
      if (kind !== 'hit' && kind !== 'down') return;
      for (const m of members) {
        if (!m.cheers || m.seat || m.walker || r() < 0.25) continue;
        m.cheerUntil = clock + range(r, 2.2, 3.8);
        if (m.F.clip.name !== 'cheer') m.F.play('cheer', { fade: 0.3, at: r() * 0.5 });
      }
    },
    update(dt) {
      clock += dt;
      for (const m of members) {
        const F = m.F;
        if (m.cheerUntil && clock > m.cheerUntil) { m.cheerUntil = 0; if (F.clip.name !== m.base) F.play(m.base, { fade: 0.45, at: r() * 4 }); }
        if (m.walker) {
          const w = m.walker, P = F.root.position, sc = F.height / 1.75;
          P.x += w.dir * 0.89 * sc * w.speed * dt;
          if (P.x > w.span) P.x -= 2 * w.span; if (P.x < -w.span) P.x += 2 * w.span;
          // passing the fight: the head turns to look (to whichever side it is on)
          const th = F.root.rotation.y, onLeft = Math.cos(th) * (mid.x - P.x) - Math.sin(th) * (mid.z - P.z) > 0;   // the walker's left is (cos, -sin)
          const want = Math.abs(P.x - mid.x) < FLOOR.hx + 3 ? (onLeft ? 'walkl' : 'walkr') : 'walk';
          if (F.clip.name !== want && F.D.clips[want]) F.play(want, { fade: 0.5, at: F.t });
        }
        if (!F.root.visible) { m.skipDt = (m.skipDt || 0) + dt; continue; }
        const step = dt + (m.skipDt || 0); m.skipDt = 0;
        F.update(step);
      }
    },
    dispose() { group.clear(); },
  };
  return C;
}
