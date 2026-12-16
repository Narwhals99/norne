// The fight director: plays turns with the fighters and drives the camera (no buttons needed while it plays).
//
// Camera (rework 2026-12-16, Jack: "less jumpy, more clearly established in its focus, make attacks more cinematically
// followed"). The camera now holds one clear shot at a time and glides between them on springs (js/cine.js):
//  - whose turn: a three-quarter shot from behind that fighter's shoulder, with the foe they face in the picture. It stays
//    there (a slow push in) for the whole turn, instead of zooming in and straight back out;
//  - picking a target: the camera rises and pulls back from about where it is until everyone who can be picked is in view;
//  - an attack rolled and waiting on the defence: a two-shot of the attacker and the defender, squared up;
//  - the attack: the camera tracks the runner from the same side of the line all the way in (no whip round), settles
//    side-on for the blow, holds a beat of slow motion as it lands (a short hit-stop, a small punch in, a light shake on a
//    hit), then stays on the reaction before easing back. A shot follows the arrow and lands side-on to the target.
//  - a move: a tracking shot beside the runner, then their new place.
// Shots never cross the line between the two fighters during one action, and every new shot is picked close to where the
// camera already is, so it does not swing round the room for nothing.
//
// Zones follow Norne's rules. Every fighter stands in a zone. A close attack (Fighting) only reaches a foe in the same
// zone. Reaching another zone takes a ranged attack. A close fighter with no foe in their zone spends the turn moving
// into a foe's zone and stays there, and a fighter who was knocked down falls back to another zone on their turn.
// Everything is driven by dt, so it can be stepped at a fixed rate for screenshots (window.__dt, window.__frame).
// Live mode (live: true, the app's test fights): no turns are made up here. The app hands over what really happened
// (D.queue: {k:'attack', a, t, o, stay, ranged}, {k:'move', a, zone}, {k:'turn', a}) and what it is doing now (D.app:
// aim, pick, duel), and the director plays each queued thing in order, holding the right shot in between.
import * as THREE from 'three';
import { makeRig, fitDist, boundDist, dirOf, yawOf, angDiff, sstep, lerp, DEG } from './cine.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const RUN_SPEED = 4.8;            // m/s, the speed the run clip was made for
const REACH = { sword: 1.3, shortsword: 1.15, battleaxe: 1.25, dagger: 0.95, greatsword: 1.6, spear: 1.8, staff: 1.6, glaive: 1.8, waraxe: 1.5, warhammer: 1.5 };
const CONTACT = 0.72, LOOSE = 1.05;  // when a close blow lands / a shot is loosed (same beats as the maker moves)
const WORDS = { hit: 'Hit!', block: 'Blocked', dodge: 'Dodged', down: 'Knocked down!' };
// slow motion when a blow lands: [hit-stop seconds, slowest speed after it, seconds back to full speed], camera shake (m)
const IMPACT = { hit: [0.07, 0.3, 0.55, 0.03], down: [0.1, 0.2, 0.95, 0.045], block: [0.05, 0.45, 0.35, 0.018], dodge: [0, 0.42, 0.5, 0] };

// camera: wide() is the page's wide shot (a goal), view() the uncovered part of the screen, floorPts() every zone's ground
// (for the shot that shows where a fighter can move). room: the tavern, whose open side is the front.
// sight(pos, points): how much scenery and crowd stand between a camera spot and those points (the page knows the pieces).
export function makeDirector({ camera, scene, slots, wide, view, floorPts, sight = null, floor, room = false, label, banner, route, onReact, zoneCount = 1, zoneSpot = null, live = false, prev = null, focus = null }) {
  const rig = prev ? prev.rig : makeRig();
  const D = {
    slots, playing: true, turn: -1, phase: 'start', pt: 0, A: null, T: null, cur: null, rig, ts: 1,
    focus: prev ? prev.focus : focus, app: prev ? prev.app : { aim: '', pick: [], duel: null }, wait: 0,
    arrow: null, words: null, log: [], queue: live ? (prev && prev.queue ? prev.queue : []) : null,
    shot: null, shotKey: '', shotT: 0, slow: null, punch: 0, flightSlow: 1,
  };
  // an arrow for archers (made here; the bow itself comes with the fighter)
  const arrow = (() => { const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.72, 5), new THREE.MeshStandardMaterial({ color: 0xc8a676, roughness: 0.7 }));
    shaft.rotation.x = Math.PI / 2; g.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.06, 4), new THREE.MeshStandardMaterial({ color: 0x9aa2aa, metalness: 0.8, roughness: 0.35 }));
    head.rotation.x = Math.PI / 2; head.position.z = 0.38; g.add(head);
    for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.09), new THREE.MeshStandardMaterial({ color: 0xe9e2d2, side: THREE.DoubleSide, roughness: 0.9 }));
      f.position.z = -0.3; f.rotation.set(0, 0, i * Math.PI * 2 / 3); f.rotateX(Math.PI / 2); f.translateZ(0.016); g.add(f); }
    g.visible = false; scene.add(g); return g; })();
  D.arrow = arrow;

  const byId = (id) => (id ? slots.find((s) => s.id === id) : null) || null;
  const chest = (s) => s.F.root.position.clone().addScaledVector(UP, s.down ? 0.45 : s.F.height * 0.66);
  const flat = (v) => { v.y = 0; const l = v.length(); return l > 1e-6 ? v.divideScalar(l) : v.set(0, 0, -1); };
  const facing = (s) => V(Math.sin(s.yaw), 0, Math.cos(s.yaw));
  const port = () => view().portrait;
  function say(text) { banner(text); }

  // ---- framing ----
  // close shots keep the camera near the floor (so it does not end up deep in the trees or behind a far wall)
  // (in the tavern they also stay under the candle wheels and the beams)
  // A camera that would rise above the ceiling height keeps its distance and comes down to a flatter angle (see low())
  // rather than moving in and cutting the fighters off.
  const TOP = room ? 3.3 : 11;
  const B = { x0: -floor.hx - 2.6, x1: floor.hx + 2.6, y0: 0.6, y1: 50, z0: -floor.hz - (room ? 1.0 : 2.6), z1: floor.hz + 7 };
  function low(g) {
    if (!g || g.dist == null || g.piv.y + g.dist * Math.sin(g.pitch) <= TOP) return g;
    return Object.assign({}, g, { pitch: Math.asin(Math.max(Math.sin(2 * DEG), (TOP - g.piv.y) / g.dist)) });
  }
  // a fighter as two points (feet and the top of the head) with a sideways radius; lying down they are long and low
  function subOf(s, r = 0.38) {
    const P = s.F.root.position;
    if (s.down) return [{ p: V(P.x, 0.05, P.z), r: 0.95 }, { p: V(P.x, 0.75, P.z), r: 0.95 }];
    return [{ p: V(P.x, 0.02, P.z), r }, { p: V(P.x, s.F.height + 0.14, P.z), r }];
  }
  function fit(piv, yaw, pitch, subs, fov, minD, maxD) {
    const W = view();
    return fitDist(piv, yaw, pitch, subs, { tanV: Math.tan(fov * DEG / 2) / (W.zoom || 1), aspect: W.aspect, cx: W.cx, cy: W.cy, box: W.box }, minD, maxD);
  }
  // fitted distance, shortened when that would put the camera outside the bounds
  function place(piv, yaw, pitch, subs, fov, minD, maxD) {
    const d = fit(piv, yaw, pitch, subs, fov, minD, maxD), bd = boundDist(piv, dirOf(yaw, pitch), B);
    return bd < d ? Math.max(1.8, bd) : d;
  }
  // how much other fighters get in the way of a shot from pos at the subjects (and how close the camera stands to them)
  function blocked(pos, looks, skip) {
    let n = 0;
    for (const s of slots) {
      if (skip.includes(s)) continue;
      const P = s.F.root.position;
      for (const L of looks) {
        const bx = L.x - pos.x, bz = L.z - pos.z, L2 = bx * bx + bz * bz || 1, t = Math.max(0, Math.min(1, ((P.x - pos.x) * bx + (P.z - pos.z) * bz) / L2));
        const d = Math.hypot(pos.x + bx * t - P.x, pos.z + bz * t - P.z);
        if (d < 0.55 && t > 0.04 && t < 0.97) n += 1 + (0.55 - d);
      }
      const dc = Math.hypot(pos.x - P.x, pos.z - P.z); if (dc < 1.7) n += 1.5 * (1.7 - dc);
    }
    return n;
  }
  // the tavern's fourth side is open (it is a stage): the camera never looks out of it. Elsewhere it mildly prefers the front.
  function front(dir) { const l = Math.hypot(dir.x, dir.z) || 1, oz = dir.z / l; return room ? Math.max(0, -oz - 0.12) * 10 : Math.max(0, -oz) * 1.1; }
  // where the camera stands round a line: behind `fwd` turned th degrees to side sg. Picks the side, angle and height (from
  // the lists, in order of preference) that see the fighters clearly (no other fighter, table or onlooker in the way),
  // stay inside the bounds, and are closest to where the camera already is.
  const turnBy = (fwd, sg, th) => yawOf(fwd.clone().negate().applyAxisAngle(UP, sg * th * DEG));
  function pickAngle(fwd, ths, pitch, piv, subs, fov, minD, maxD, skip, opt = {}) {
    let best = null, sc0 = 0;
    const looks = opt.looks || skip.map((s) => chest(s)), eyes = opt.eyes || skip.flatMap((s) => [s.F.root.position.clone().setY(0.55), s.F.root.position.clone().setY(s.down ? 0.5 : s.F.height * 0.9)]);
    const sides = opt.only ? [opt.only] : [1, -1], pitches = [pitch, pitch + 9 * DEG];
    ths.forEach((th, i) => {
      for (const sg of sides) pitches.forEach((pt, j) => {
        const yaw = turnBy(fwd, sg, th), dir = dirOf(yaw, pt);
        const want = fit(piv, yaw, pt, subs, fov, minD, maxD), d = Math.min(want, boundDist(piv, dir, B));
        const pos = piv.clone().addScaledVector(dirOf(yaw, low({ piv, pitch: pt, dist: d }).pitch), Math.max(d, 1.8));
        if (piv.y + d * Math.sin(pt) > TOP) sc0 = (piv.y + d * Math.sin(pt) - TOP) * 0.6; else sc0 = 0;
        let sc = sc0 + blocked(pos, looks.length ? looks : [piv], skip) * 3 + i * 0.14 + j * 0.3 + front(dir) + Math.abs(angDiff(rig.yaw, yaw)) * (opt.cont ?? 0.5);
        if (sight && eyes.length) sc += sight(pos, eyes) * 1.2;
        if (d < want * 0.95) sc += (want / Math.max(d, 0.5) - 1) * 3;
        if (opt.side && sg !== opt.side) sc += opt.sidePen ?? 1.6;
        if (!best || sc < best.sc) best = { sc, sg, th, pitch: pt };
      });
    });
    return best;
  }
  // smoothing times for a new shot: a longer way to go takes a little longer
  function glide(piv, base = 0.85) { const t = base + Math.min(0.5, rig.piv.distanceTo(piv) * 0.035 + rig.dist * 0.008); return { piv: t, ang: t + 0.1, dist: t + 0.1, fov: 0.8 }; }

  // ---- shots: each returns { kind, goal() } and is made once (sides and angles are picked then), goal() every frame ----
  function primaryFoe(A) {
    const foes = slots.filter((o) => o.team !== A.team && !o.down), P = A.F.root.position;
    const near = (list) => list.slice().sort((a, b) => a.F.root.position.distanceTo(P) - b.F.root.position.distanceTo(P))[0] || null;
    return near(foes.filter((o) => o.zone === A.zone)) || near(foes);
  }
  // whose turn it is: three-quarters from behind their shoulder, the foe they face beyond them; a slow push in while it holds
  function turnShot(A) {
    const F = primaryFoe(A), fov = 36;
    const calc = () => {
      const PA = A.F.root.position, far = !F || PA.distanceTo(F.F.root.position) > 7.5;
      const fwd = F ? flat(F.F.root.position.clone().sub(PA)) : facing(A);
      const piv = far ? chest(A).addScaledVector(fwd, 1.3) : chest(A).lerp(chest(F), 0.42);
      return { fwd, piv, far, subs: far ? subOf(A, 0.42) : [...subOf(A, 0.42), ...subOf(F, 0.36)] };
    };
    const c0 = calc(), maxD = c0.far ? 7 : 11;
    const pk = pickAngle(c0.fwd, port() ? [36, 46, 28, 56, 72, 90, 108] : [52, 62, 42, 72, 86, 102], 16 * DEG, c0.piv, c0.subs, fov, 3.4, maxD, F ? [A, F] : [A], { cont: 0.45 });
    const s = glide(c0.piv), pitch = pk.pitch;
    return { kind: 'turn', A, F, goal() {
      const c = calc(), yaw = turnBy(c.fwd, pk.sg, pk.th);
      const d = place(c.piv, yaw, pitch, c.subs, fov, 3.4, maxD) * (1 - 0.06 * sstep(D.shotT / 7));
      return { piv: c.piv, yaw, pitch, dist: d, fov, s };
    } };
  }
  // an attack rolled and waiting on the defence (and the ready beat before an attack plays): the two of them squared up.
  // Same zone: from three-quarters behind the attacker. Across zones: further behind them, the target down the picture.
  function duelShot(A, T, ranged) {
    const near = !ranged && A.zone === T.zone && A.F.root.position.distanceTo(T.F.root.position) < 6;
    const ths = near ? (port() ? [46, 54, 38, 62, 76, 92, 108] : [62, 70, 54, 78, 90, 104]) : (port() ? [22, 30, 16, 38, 50, 64] : [30, 38, 24, 46, 58, 72]);
    const fov = 35, maxD = near ? 12 : 26;
    const calc = () => ({ fwd: flat(T.F.root.position.clone().sub(A.F.root.position)), piv: chest(A).lerp(chest(T), near ? 0.45 : 0.5), subs: [...subOf(A, 0.42), ...subOf(T, 0.38)] });
    const c0 = calc();
    const pk = pickAngle(c0.fwd, ths, (near ? 14 : 15) * DEG, c0.piv, c0.subs, fov, 3, maxD, [A, T], { cont: 0.5 });
    const s = glide(c0.piv, 0.75), pitch = pk.pitch;
    return { kind: 'duel', A, T, pk, near, pitch, goal() {
      const c = calc(), yaw = turnBy(c.fwd, pk.sg, pk.th);
      return { piv: c.piv, yaw, pitch, dist: place(c.piv, yaw, pitch, c.subs, fov, 3, maxD) * (1 - 0.04 * sstep(D.shotT / 6)), fov, s };
    } };
  }
  // picking someone (or a zone) in the app: the camera rises and pulls back from about where it is until all of them show
  function craneShot(list) {
    const pitch = (port() ? 31 : 26) * DEG, fov = 38;
    const subsNow = () => (list === 'zones' ? (floorPts() || []).map((p) => ({ p, r: 0 })) : list.map(byId).filter(Boolean).flatMap((s) => subOf(s, 0.4)));
    const centre = (subs) => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const s of subs) { x0 = Math.min(x0, s.p.x); x1 = Math.max(x1, s.p.x); z0 = Math.min(z0, s.p.z); z1 = Math.max(z1, s.p.z); }
      return isFinite(x0) ? V((x0 + x1) / 2, 0.9, (z0 + z1) / 2) : V(0, 0.9, 0); };
    const subs0 = subsNow(), piv0 = centre(subs0), wy = wide().yaw;
    let best = null;
    for (const yaw of [rig.yaw, rig.yaw + 0.21, rig.yaw - 0.21, rig.yaw + 0.42, rig.yaw - 0.42, rig.yaw + 0.63, rig.yaw - 0.63, wy]) {
      const d = fit(piv0, yaw, pitch, subs0, fov, 5, 60), sc = d * 0.05 + front(dirOf(yaw, pitch)) * 1.5 + Math.abs(angDiff(rig.yaw, yaw)) * 0.45;
      if (!best || sc < best.sc) best = { sc, yaw };
    }
    const s = glide(piv0, 0.8);
    return { kind: 'crane', goal() { const subs = subsNow(), piv = centre(subs); return { piv, yaw: best.yaw, pitch, dist: fit(piv, best.yaw, pitch, subs, fov, 5, 60), fov, s }; } };
  }
  function wideShot() { return { kind: 'wide', goal() { const w = wide(); return Object.assign({}, w, { s: glide(w.piv, 1.0) }); } }; }

  // the charge: tracking the runner from the duel's side of the line, turning from behind them to side-on as they close in
  function chargeShot(A, T, c) {
    const s = { piv: 0.3, ang: 0.6, dist: 0.5, fov: 0.5 };
    return { kind: 'track', goal() {
      const u = sstep(1 - (c.remain || 0) / (c.total || 1)), fwd = flat(T.F.root.position.clone().sub(A.F.root.position));
      const pitch = lerp(c.pitch0, c.strike.pitch, u), fov = lerp(35, 34, u), yaw = turnBy(fwd, 1, lerp(c.side * c.th0, c.strike.sg * c.strike.th, u));
      const piv = chest(A).lerp(chest(T), 0.5), subs = [...subOf(A, 0.45), ...subOf(T, 0.4)];
      return { piv, yaw, pitch, dist: place(piv, yaw, pitch, subs, fov, 2.8, 14), fov, s };
    } };
  }
  // the blow: side-on two-shot, low; a small punch in as it lands; on a knock-down it drops to the one on the floor
  // where the blow is seen from: side-on to the line, on the side the camera came in on unless someone stands in the way there
  // (picked as the charge starts, so it looks from where the attacker will be standing when the blow lands)
  function strikeAngle(A, T, c) {
    const PA = (c.stop || A.F.root.position).clone().setY(0), PT = T.F.root.position, h = A.F.height;
    const fwd = flat(PT.clone().sub(PA)), piv = PA.clone().lerp(PT, 0.5).setY(1.0);
    const subs = [{ p: V(PA.x, 0.02, PA.z), r: 0.5 }, { p: V(PA.x, h + 0.14, PA.z), r: 0.5 }, ...subOf(T, 0.42)];
    const looks = [PA.clone().setY(h * 0.66), chest(T)], eyes = [PA.clone().setY(0.55), PA.clone().setY(h * 0.9), PT.clone().setY(0.55), PT.clone().setY(T.F.height * 0.9)];
    return pickAngle(fwd, port() ? [64, 56, 72, 48, 82, 96, 36, 112, 128] : [80, 72, 88, 64, 96, 108, 52, 122, 136], 11 * DEG, piv, subs, 34, 2.6, 12, [A, T], { side: c.side, sidePen: 2.2, cont: 0.25, looks, eyes });
  }
  function strikeShot(A, T, c) {
    const th = c.strike.th, s = { piv: 0.32, ang: 0.6, dist: 0.45, fov: 0.16 };
    return { kind: 'strike', goal() {
      const fwd = flat(T.F.root.position.clone().sub(A.F.root.position)), down = c.reacted && (c.outcome === 'down');
      const hy = (A.F.height + T.F.height) * 0.5 * 0.55, p0 = c.strike.pitch;
      let piv = A.F.root.position.clone().lerp(T.F.root.position, 0.5).setY(hy), pitch = p0;
      if (down) { const u = sstep((c.since || 0) / 0.8); piv.lerp(T.F.root.position.clone().setY(0.6), 0.45 * u); pitch = lerp(p0, p0 + 7 * DEG, u); }
      const fov = 34 - 3.5 * D.punch, yaw = turnBy(fwd, c.strike.sg, th);
      return { piv, yaw, pitch, dist: place(piv, yaw, pitch, [...subOf(A, 0.5), ...subOf(T, 0.42)], fov, 2.6, 12), fov, s };
    } };
  }
  // a shot drawn: from the duel spot, easing in over the shooter's shoulder while they draw
  function drawShot(A, T, c) {
    const s = { piv: 0.55, ang: 0.7, dist: 0.6, fov: 0.6 };
    return { kind: 'draw', goal() {
      const u = sstep(D.pt / LOOSE), fwd = flat(T.F.root.position.clone().sub(A.F.root.position)), yaw = turnBy(fwd, c.side, c.th0 * lerp(1, 0.8, u));
      const piv = chest(A).lerp(chest(T), lerp(0.5, 0.42, u)), fov = lerp(35, 33, u);
      c.drawPiv = piv;
      return { piv, yaw, pitch: c.pitch0, dist: place(piv, yaw, c.pitch0, [...subOf(A, 0.42), ...subOf(T, 0.38)], fov, 2.6, 26) * lerp(1, 0.86, u), fov, s };
    } };
  }
  // the arrow in the air: the camera rides beside it, turning side-on, and lands on the target
  function flightShot(A, T, c) {
    const s = { piv: 0.16, ang: 0.45, dist: 0.32, fov: 0.2 };
    // where it lands: side-on to the arrow at the target, the clearest of a few angles on the same side
    const d0 = flat(c.shot.to.clone().sub(c.shot.from));
    const end = pickAngle(d0, [74, 62, 86, 52, 98], 13 * DEG, chest(T), subOf(T, 0.42), 34, 3.0, 9, [T], { only: c.side, cont: 0.15 });
    return { kind: 'flight', goal() {
      const S = c.shot, k = Math.min(1, S.t / S.dur), kk = sstep(k), dirF = flat(S.to.clone().sub(S.from));
      const yaw = turnBy(dirF, c.side, lerp(26, end.th, kk)), pitch = lerp(c.pitch0, end.pitch, kk), fov = 34 - 3.5 * D.punch;
      const land = chest(T);
      let piv = arrow.position.clone().lerp(land, 0.25 + 0.6 * kk);
      if (c.drawPiv) piv = c.drawPiv.clone().lerp(piv, sstep(S.t / 0.25));
      if (S.t >= S.dur) piv = land;
      // the arrow and the target both in the picture, closing in as the arrow does
      const subs = S.t >= S.dur ? subOf(T, 0.42) : [{ p: arrow.position.clone(), r: 0.35 }, ...subOf(T, 0.42)];
      return { piv, yaw, pitch, dist: place(piv, yaw, pitch, subs, fov, 3.0, 26), fov, s };
    } };
  }
  // a move: beside the runner, their new spot in the picture
  function runShot(A, c) {
    const s = { piv: 0.32, ang: 0.65, dist: 0.55, fov: 0.6 }, fov = 36;
    const dest = c.stop.clone(), fwd = flat(dest.clone().sub(A.F.root.position));
    const dp = () => [{ p: dest.clone().setY(0.02), r: 0.5 }, { p: dest.clone().setY(1.9), r: 0.5 }];
    const piv0 = chest(A).lerp(dest.clone().setY(1.0), 0.4);
    const pk = pickAngle(fwd, [82, 68, 96, 54, 110], 16 * DEG, piv0, [...subOf(A, 0.42), ...dp()], fov, 4, 14, [A], { cont: 0.6 }), pitch = pk.pitch;
    return { kind: 'run', goal() {
      const piv = chest(A).lerp(dest.clone().setY(1.0), 0.4), yaw = turnBy(fwd, pk.sg, pk.th);
      return { piv, yaw, pitch, dist: place(piv, yaw, pitch, [...subOf(A, 0.42), ...dp()], fov, 4, 14), fov, s };
    } };
  }
  function setShot(key, make) { if (D.shotKey !== key || !D.shot) { D.shotKey = key; D.shot = make(); D.shotT = 0; } }
  // the shot to hold between actions
  function idleShot() {
    if (!live) { const A = D.turn < 0 ? null : actorAt(D.turn + 1); if (!A) return setShot('wide', wideShot); return setShot('turn:' + A.id + ':' + A.zone, () => turnShot(A)); }
    const A = byId(D.focus), app = D.app || {};
    if (!A) return setShot('wide', wideShot);
    if (app.aim === 'move') return setShot('crane:zones', () => craneShot('zones'));
    if (app.pick && app.pick.length) { const ids = [A.id, ...app.pick.filter((id) => id !== A.id)]; return setShot('crane:' + ids.join(','), () => craneShot(ids)); }
    const da = app.duel && byId(app.duel.a), dt = app.duel && byId(app.duel.t);
    if (da && dt && da !== dt) return setShot('duel:' + da.id + ':' + dt.id + ':' + da.zone + ':' + dt.zone, () => duelShot(da, dt, da.zone !== dt.zone));
    return setShot('turn:' + A.id + ':' + A.zone, () => turnShot(A));
  }

  // ---- slow motion and the punch when a blow lands ----
  function impactNow(o) {
    const E = IMPACT[o] || IMPACT.hit, stay = D.cur && D.cur.stay;
    D.slow = { t: 0, hold: E[0], low: stay ? 0.18 : E[1], rise: stay ? 1.2 : E[2] };
    if (E[3]) rig.kick(E[3] * (stay ? 1.3 : 1), 0.32);
    if (o !== 'dodge') D.punch = 1;
  }
  function slowNow(dt) {
    D.punch = Math.max(0, D.punch - dt / 0.55);
    if (!D.slow) return D.flightSlow;
    const S = D.slow; S.t += dt;
    if (S.t < S.hold) return 0.04;
    const u = (S.t - S.hold) / S.rise; if (u >= 1) { D.slow = null; return D.flightSlow; }
    return lerp(S.low, 1, sstep(u)) * D.flightSlow;
  }

  // ---- what happens ----
  // set up an action for A against T (live: from the app; demo: made up in startTurn). go: a move to another zone.
  function begin(A, T, cur) {
    D.A = A; D.T = T; D.cur = cur;
    if (cur.go) setShot('turn:' + A.id + ':' + A.zone, () => turnShot(A));
    else {
      // the ready beat holds the duel shot; if the camera is on it already (the app showed it while the defence was rolled) it stays
      const key = 'duel:' + A.id + ':' + T.id + ':' + A.zone + ':' + T.zone;
      setShot(key, () => duelShot(A, T, cur.ranged));
      const pk = D.shot.pk || { sg: 1, th: 50 };
      cur.side = pk.sg; cur.th0 = pk.th; cur.pitch0 = D.shot.pitch || 14 * DEG;
    }
    A.yawGoal = yawTo(A.F.root.position, cur.go ? cur.go.dest : T.F.root.position);
    if (!cur.go) T.yawGoal = yawTo(T.F.root.position, A.F.root.position);
    D.phase = 'ready'; D.pt = 0;
    say(cur.go ? `${A.title} ${cur.go.back ? 'falls back to' : 'moves into'} zone ${cur.go.k + 1}`
      : `${A.title} ${cur.ranged ? 'shoots at' : 'attacks'} ${T.title}${cur.ranged && T.zone !== A.zone ? ` in zone ${T.zone + 1}` : ''}`);
  }
  // an action the app asked for (live mode): false when the fighters it names are not on the floor
  function liveAction(cmd) {
    const A = byId(cmd.a); if (!A || A.down) return false;
    D.turn++;
    const R = rng(9973 * (D.turn + 1));
    const others = slots.filter((s) => s !== A), foes = others.filter((s) => s.team !== A.team);
    const nearest = (list) => list.slice().sort((a, b) => a.home.distanceTo(A.home) - b.home.distanceTo(A.home))[0];
    let T = cmd.t ? byId(cmd.t) : null, go = null;
    if (cmd.k === 'attack' && !T) return false;
    if (!T) T = nearest(foes.length ? foes : others);
    if (!T) { if (cmd.k === 'move') A.zone = cmd.zone; return false; }
    if (cmd.k === 'move') {
      if (cmd.zone === A.zone || !zoneSpot) { A.zone = cmd.zone; return false; }
      const p = zoneSpot(cmd.zone, A, null); go = { k: cmd.zone, back: false, dest: V(p[0], 0, p[1]) }; go.fwd = flat(go.dest.clone().sub(A.F.root.position));
    }
    const ranged = cmd.k === 'attack' && (cmd.ranged || A.F.D.cat === 'shot' || A.F.D.cat === 'thrown' || A.F.D.cat === 'magic' || T.zone !== A.zone);
    const moves = A.F.D.attacks, move = moves[Math.floor(R() * moves.length)] || 'chop';
    begin(A, T, { ranged: ranged && !go, go, move, outcome: cmd.o || 'hit', stay: !!cmd.stay, reacted: false, shot: null, R });
    return true;
  }
  function nextLive() {
    while (D.queue.length) {
      const cmd = D.queue.shift();
      if (cmd.k === 'turn') {   // a new turn: glide to them, say so, and give it a moment before anything else plays
        const A = byId(cmd.a); D.focus = A ? A.id : null;
        if (A) { say(`${A.title}'s turn`); D.wait = 1.1; }
        D.phase = 'idle'; D.pt = 0; return true;
      }
      if (liveAction(cmd)) return true;
    }
    return false;
  }
  // demo: turns alternate sides and their outcomes are rolled here
  function actorAt(turn) {
    const order = [], teams = [slots.filter((s) => s.team === 0), slots.filter((s) => s.team === 1)];
    for (let i = 0; i < Math.max(teams[0].length, teams[1].length); i++) for (const t of teams) if (t[i]) order.push(t[i]);
    return order.length ? order[turn % order.length] : null;
  }
  function startTurn() {
    D.turn++;
    const R = rng(9973 * (D.turn + 1));
    const A = actorAt(D.turn), foes = slots.filter((s) => s.team !== A.team);
    const ranged = A.F.D.cat === 'shot' || A.F.D.cat === 'thrown' || A.F.D.cat === 'magic';
    const here = foes.filter((s) => s.zone === A.zone), far = foes.filter((s) => s.zone !== A.zone);
    const nearest = (list) => list.slice().sort((a, b) => a.home.distanceTo(A.home) - b.home.distanceTo(A.home))[0];
    // what this turn is: fall back to another zone, move into a foe's zone, or attack
    let T, go = null;
    if (A.shaken && zoneCount > 1 && zoneSpot) {
      A.shaken = false; T = nearest(foes);
      const ks = []; for (let k = 0; k < zoneCount; k++) if (k !== A.zone) ks.push(k);
      const count = (k) => foes.filter((s) => s.zone === k).length, least = Math.min(...ks.map(count)), pick = ks.filter((k) => count(k) === least);
      go = { k: pick[Math.floor(R() * pick.length)], back: true };
    } else if (ranged) T = far.length && (!here.length || R() < 0.75) ? far[Math.floor(R() * far.length)] : here[Math.floor(R() * here.length)];
    else if (here.length) T = here[Math.floor(R() * here.length)];
    else { T = nearest(foes); if (zoneSpot) go = { k: T.zone, back: false }; }
    A.shaken = false;
    if (go) { const p = zoneSpot(go.k, A, go.back ? null : T); go.dest = V(p[0], 0, p[1]); go.fwd = flat(go.dest.clone().sub(A.F.root.position)); }
    const moves = A.F.D.attacks;
    const move = moves[Math.floor(R() * moves.length)] || 'chop';
    const outcome = ['hit', 'block', 'hit', 'dodge', 'hit', 'down'][Math.floor(R() * 6)];
    D.A = A; D.T = T;
    D.next = { ranged: ranged && !go, go, move, outcome, reacted: false, shot: null, R };
    // whose turn first: the camera settles on them, then the action plays
    setShot('turn:' + A.id + ':' + A.zone, () => turnShot(A));
    D.phase = 'turn'; D.pt = 0;
    say(`${A.title}'s turn`);
  }

  // the way to a spot: straight, or round tables and people when they are in the way (route from the page)
  function walkPath(P, key, goal) {
    const c = D.cur;
    if (!c[key]) { c[key] = (route ? route(P, goal) : null) || [{ x: goal.x, z: goal.z }]; c[key + 'i'] = 0; }
    const path = c[key]; let i = c[key + 'i'];
    while (i < path.length - 1 && Math.hypot(path[i].x - P.x, path[i].z - P.z) < 0.35) i++;
    c[key + 'i'] = i;
    const to = V(path[i].x - P.x, 0, path[i].z - P.z), d = to.length(); let remain = d;
    for (let k = i; k < path.length - 1; k++) remain += Math.hypot(path[k + 1].x - path[k].x, path[k + 1].z - path[k].z);
    return { to, d, remain, next: V(path[i].x, 0, path[i].z) };
  }
  // after a move everyone squares up again: to the nearest foe in their zone, or toward the other side when alone
  function faceUp() {
    for (const s of slots) {
      const foes = slots.filter((o) => o.team !== s.team), here = foes.filter((o) => o.zone === s.zone).sort((a, b) => a.home.distanceTo(s.home) - b.home.distanceTo(s.home));
      if (!foes.length) { s.homeYaw = s.yaw; continue; }
      const cx = foes.reduce((n, o) => n + o.home.x, 0) / foes.length, cz = foes.reduce((n, o) => n + o.home.z, 0) / foes.length;
      s.homeYaw = here.length ? yawTo(s.home, here[0].home) * 0.88 : Math.atan2(cx - s.home.x, cz - s.home.z) * 0.72;
      if (s !== D.T) s.yawGoal = s.homeYaw;
    }
  }
  function reactNow() {
    const c = D.cur; if (c.reacted) return; c.reacted = true; c.since = 0;
    const T = D.T, o = c.outcome;
    T.F.play(o === 'down' ? 'down' : o, { fade: 0.08, ...(c.stay ? { then: null } : {}) });
    if (c.stay) T.down = true;   // taken out in the real fight: stays lying there
    else if (o === 'down' && !live) T.shaken = true;   // knocked down: falls back to another zone on their own turn
    D.words = { text: WORDS[o], t: 0, kind: o };
    label(D.words, T);
    if (onReact) onReact(o, T, D.A);
  }
  // set off the move from the ready beat
  function go() {
    const A = D.A, T = D.T, c = D.cur, P = A.F.root.position;
    c.v = 0;
    if (c.go) {   // a move: run to the new spot and stay there
      c.stop = c.go.dest.clone();
      const full = route ? route(P, c.stop) : null;
      if (full && full.length > 1) { c.path = [...full.slice(0, -1), { x: c.stop.x, z: c.stop.z }]; c.pathi = 0; }
      A.home = c.stop.clone(); A.zone = c.go.k;
      A.F.play('run', { fade: 0.12 });
      setShot('run:' + D.turn, () => runShot(A, c));
      D.phase = 'run'; D.pt = 0; return;
    }
    if (c.ranged) { A.F.play(c.move, { fade: 0.15, then: 'guard' }); setShot('draw:' + D.turn, () => drawShot(A, T, c)); D.phase = 'draw'; D.pt = 0; return; }
    const reach = REACH[A.F.D.weapon] || 1.25, fwd = flat(T.F.root.position.clone().sub(P));
    c.stop = T.F.root.position.clone().addScaledVector(fwd, -reach);
    // round tables and people: follow the route to the target and stop a weapon's reach short along it
    const full = route ? route(P, T.F.root.position) : null;
    if (full && full.length > 1) {
      const pts = [{ x: P.x, z: P.z }, ...full];
      let left = reach, k = pts.length - 1;
      while (k > 0) { const sl = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z); if (sl >= left) { const u = left / sl;
        c.stop = V(pts[k].x + (pts[k - 1].x - pts[k].x) * u, 0, pts[k].z + (pts[k - 1].z - pts[k].z) * u); break; } left -= sl; k--; }
      c.path = [...pts.slice(1, k), { x: c.stop.x, z: c.stop.z }]; c.pathi = 0;
    }
    c.total = walkPath(P, 'path', c.stop).remain; c.remain = c.total;
    c.strike = strikeAngle(A, T, c);
    if (c.total < 0.2) { strike(); return; }
    A.F.play('run', { fade: 0.12 });
    setShot('charge:' + D.turn, () => chargeShot(A, T, c));
    D.phase = 'charge'; D.pt = 0;
  }
  function strike() {
    const A = D.A, T = D.T, c = D.cur;
    if (!c.strike) c.strike = strikeAngle(A, T, c);
    A.F.speed = 1; A.yawGoal = yawTo(A.F.root.position, T.F.root.position);
    A.F.play(c.move, { fade: 0.12, then: 'guard' });
    setShot('strike:' + D.turn, () => strikeShot(A, T, c));
    D.phase = 'strike'; D.pt = 0;
  }
  function done(wait) { D.phase = 'idle'; D.pt = 0; D.wait = wait; }

  function update(dt) {
    const ts = slowNow(dt), sdt = dt * ts; D.ts = ts;
    D.pt += sdt; D.wait -= sdt; D.shotT += dt;
    const A = D.A, T = D.T, c = D.cur;
    if (c && c.reacted) c.since = (c.since || 0) + sdt;
    switch (D.phase) {
      case 'start': {
        idleShot();
        if (live) { if (D.pt > 0.3) done(0); }
        else if (D.pt > 1.6) startTurn();
        break;
      }
      case 'idle': {
        idleShot();
        if (T && !(D.app && D.app.duel && (D.app.duel.t === T.id || D.app.duel.a === T.id)) && D.pt > 0.4 && !T.down) T.yawGoal = T.homeYaw;
        if (live) {
          const du = D.app && D.app.duel, da = du && byId(du.a), dd = du && byId(du.t);   // a duel on hold: the two face each other
          if (da && dd && da !== dd) { da.yawGoal = yawTo(da.F.root.position, dd.F.root.position); if (!dd.down) dd.yawGoal = yawTo(dd.F.root.position, da.F.root.position); }
          if (D.wait <= 0 && D.pt > 0.25 && D.queue.length) nextLive();
        } else if (D.pt > 0.3 && (!T || !T.F.clip || T.F.clip.name === 'guard' || T.F.clip.loop || T.down)) startTurn();
        break;
      }
      case 'turn': {    // demo: the camera settles on whose turn it is, then the action begins
        if (D.pt > 1.4) { begin(A, T, D.next); D.next = null; }
        break;
      }
      case 'ready': {   // a beat on the duel (or the mover) while the camera gets there
        const g = low(D.shot.goal());
        if ((D.pt > 0.45 && rig.away(g) < 0.8) || D.pt > 1.3) go();
        break;
      }
      case 'charge': {  // runs at the target; the camera tracks them in from the side it was on
        const P = A.F.root.position, W = walkPath(P, 'path', c.stop), to = W.to, dist = W.remain;
        c.v = Math.min(RUN_SPEED * 1.05, c.v + sdt * 14); if (dist < 0.9) c.v = Math.min(c.v, Math.max(1.6, dist * 5.5));
        const step = Math.min(W.d, c.v * sdt); if (W.d > 1e-4) P.addScaledVector(to.normalize(), step);
        c.remain = Math.max(0, dist - step);
        A.F.speed = Math.max(0.65, c.v / RUN_SPEED);
        A.yawGoal = dist > 0.05 ? yawTo(P, W.next) : yawTo(P, T.F.root.position);
        if (dist < 0.03) strike();
        break;
      }
      case 'strike': {  // side-on two-shot of the blow and the reaction, slow motion as it lands
        if (D.pt >= CONTACT - 0.2) reactNow();
        if (D.pt >= CONTACT && !c.hit) { c.hit = true; impactNow(c.outcome); }
        if (D.pt >= A.F.clip.dur - 0.2 || (A.F.clip.name !== c.move && D.pt > 0.5)) {
          D.phase = 'back'; D.pt = 0; A.F.play('run', { fade: 0.15 }); c.v = 0;
        }
        break;
      }
      case 'back': {    // runs home; the camera stays on the reaction a moment, then eases to the shot between turns
        const P = A.F.root.position, W = walkPath(P, 'bpath', A.home), to = W.to, dist = W.remain;
        c.v = Math.min(RUN_SPEED, c.v + sdt * 12); if (dist < 0.9) c.v = Math.min(c.v, Math.max(1.4, dist * 5));
        const step = Math.min(W.d, c.v * sdt); if (W.d > 1e-4) P.addScaledVector(to.normalize(), step);
        A.F.speed = Math.max(0.65, c.v / RUN_SPEED);
        A.yawGoal = dist > 0.05 ? yawTo(P, W.next) : A.homeYaw;
        if (D.pt > (c.outcome === 'down' || c.stay ? 1.0 : 0.5)) idleShot();
        if (dist < 0.03) { A.F.speed = 1; A.yawGoal = A.homeYaw; A.F.play('guard', { fade: 0.25 }); done(0.35); }
        break;
      }
      case 'draw': {    // shooter: draws over the shoulder, looses at 1.05 s
        if (D.pt >= LOOSE) {
          const from = A.F.bone(A.F.D.hand === 'l' ? 'hand_l' : 'hand_r').clone(), to = chest(T), len = from.distanceTo(to);
          c.shot = { from, to, t: 0, dur: Math.min(0.75, Math.max(0.35, len / 16)) };
          arrow.visible = true; arrow.position.copy(from);
          setShot('flight:' + D.turn, () => flightShot(A, T, c));
          D.phase = 'flight'; D.pt = 0;
        }
        break;
      }
      case 'flight': {  // the arrow flies (a little slowed), the camera rides with it and lands side-on to the target
        const S = c.shot; S.t += sdt; const k = Math.min(1, S.t / S.dur);
        D.flightSlow = S.t < S.dur ? lerp(1, 0.55, sstep(S.t / 0.15)) : 1;
        const p = S.from.clone().lerp(S.to, k); p.y += Math.sin(k * Math.PI) * 0.25 * (S.dur / 0.5);
        const k2 = Math.min(1, k + 0.05), ahead = S.from.clone().lerp(S.to, k2); ahead.y += Math.sin(k2 * Math.PI) * 0.25 * (S.dur / 0.5);
        arrow.position.copy(p); arrow.lookAt(ahead.distanceTo(p) > 1e-4 ? ahead : S.to);
        if (k >= 1) arrow.visible = false;
        if (S.t >= S.dur - 0.2) reactNow();
        if (S.t >= S.dur && !c.hit) { c.hit = true; impactNow(c.outcome); }
        if (S.t > S.dur + (c.outcome === 'down' || c.stay ? 1.3 : 0.9)) { D.flightSlow = 1; done(0.35); }
        break;
      }
      case 'run': {     // a move to another zone: a tracking shot beside them, then their new place
        const P = A.F.root.position, W = walkPath(P, 'path', c.stop), to = W.to, dist = W.remain;
        c.v = Math.min(RUN_SPEED * 1.05, c.v + sdt * 14); if (dist < 0.9) c.v = Math.min(c.v, Math.max(1.6, dist * 5.5));
        const step = Math.min(W.d, c.v * sdt); if (W.d > 1e-4) P.addScaledVector(to.normalize(), step);
        A.F.speed = Math.max(0.65, c.v / RUN_SPEED);
        A.yawGoal = dist > 0.05 ? yawTo(P, W.next) : yawTo(P, T.F.root.position);
        if (dist < 0.03) { A.F.speed = 1; faceUp(); A.F.play('guard', { fade: 0.25 }); done(0.4); }
        break;
      }
    }
    // turn the fighters toward where they are going
    for (const s of slots) { const dy = angDiff(s.yaw, s.yawGoal); s.yaw += dy * Math.min(1, sdt * (s === A && (D.phase === 'charge' || D.phase === 'run') ? 14 : 9)); s.F.root.rotation.y = s.yaw; }
    // camera follows the shot
    if (!D.shot) idleShot();
    const g = D.shot.goal();
    rig.update(D.shot.kind === 'crane' || D.shot.kind === 'wide' ? g : low(g), dt);
    if (D.words) D.words.t += dt;
  }
  D.update = update;
  D.apply = (cam, dt) => rig.apply(cam, dt);
  // calm moments: between actions (names show, figures can change)
  Object.defineProperty(D, 'idle', { get: () => D.phase === 'idle' || D.phase === 'start' || D.phase === 'turn' });
  Object.defineProperty(D, 'wideNow', { get: () => !!D.shot && D.shot.kind === 'wide' });
  for (const s of slots) s.start = { home: s.home.clone(), zone: s.zone, yaw: s.homeYaw };
  D.reset = () => { D.turn = D.turn0 == null ? -1 : D.turn0; D.phase = 'start'; D.pt = 0; D.A = D.T = D.cur = null; D.slow = null; D.flightSlow = 1; D.punch = 0; D.shotKey = ''; arrow.visible = false;
    for (const s of slots) { s.home = s.start.home.clone(); s.zone = s.start.zone; s.homeYaw = s.start.yaw; s.shaken = false; s.F.root.position.copy(s.home); s.yaw = s.yawGoal = s.homeYaw; s.F.play('guard', { fade: 0 }); } };
  D.fromCamera = (cam, target) => rig.fromCamera(cam, target);
  D.skip = () => { if (D.phase === 'idle' || D.phase === 'start') { D.pt = 99; if (live) D.wait = 0; } };
  D.dispose = () => { scene.remove(arrow); };
  if (prev && prev.dispose) prev.dispose();
  return D;
}
