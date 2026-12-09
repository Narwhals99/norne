// The fight director: plays turns with the fighters and drives the camera (no buttons needed while it plays).
// A turn: wide -> quick push in on whose turn it is -> they run at the camera while it whips round behind them ->
// over the shoulder to the target -> side shot of the blow and the reaction -> back to wide as they run home.
// Shots and archers: push in, whip behind, follow the arrow, settle on the target.
// Zones follow Norne's rules. Every fighter stands in a zone. A close attack (Fighting) only reaches a foe in the same
// zone. Reaching another zone takes a ranged attack. A close fighter with no foe in their zone spends the turn moving
// into a foe's zone and stays there, and a fighter who was knocked down falls back to another zone on their turn.
// Everything is driven by dt, so it can be stepped at a fixed rate for screenshots (window.__dt).
// Live mode (live: true, the app's test fights, 2026-12-08): no turns are made up here. The app hands over what really
// happened (D.queue: {k:'attack', a, t, o, stay, ranged}, {k:'move', a, zone}, {k:'turn', a}) and the director plays
// each one in order with the same camera, then waits on the wide shot for the next.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const sstep = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const eIO = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const RUN_SPEED = 4.8;            // m/s, the speed the run clip was made for
const REACH = { sword: 1.3, shortsword: 1.15, battleaxe: 1.25, dagger: 0.95, greatsword: 1.6, spear: 1.8, staff: 1.6, glaive: 1.8, waraxe: 1.5, warhammer: 1.5 };
const CONTACT = 0.72, LOOSE = 1.05;  // when a close blow lands / a shot is loosed (same beats as the maker moves)
const WORDS = { hit: 'Hit!', block: 'Blocked', dodge: 'Dodged', down: 'Knocked down!' };

export function makeDirector({ camera, scene, slots, widePose, floor, label, banner, route, onReact, zoneCount = 1, zoneSpot = null, live = false }) {
  const D = {
    slots, playing: true, slow: false, turn: -1, phase: 'start', pt: 0, A: null, T: null, cur: null,
    cam: { pos: camera.position.clone(), tgt: V(0, 1, 0) }, goal: { pos: V(), tgt: V() }, rate: 3,
    arrow: null, words: null, log: [], queue: live ? [] : null,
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

  const pk = () => (camera.aspect < 1 ? 1.45 : 1);   // portrait phones: close shots stand further back
  const head = (s) => s.F.root.position.clone().addScaledVector(UP, s.F.height * 0.86);
  const chest = (s) => s.F.root.position.clone().addScaledVector(UP, s.F.height * 0.68);
  const flat = (v) => { v.y = 0; return v.normalize(); };

  function setGoal(pos, tgt, rate) { D.goal.pos.copy(pos); D.goal.tgt.copy(tgt); D.rate = rate; }
  function clampClose(p) {   // close shots stay near the floor so they do not end up deep in the trees
    p.x = Math.max(-floor.hx - 2.2, Math.min(floor.hx + 2.2, p.x)); p.z = Math.max(-floor.hz - 2.2, Math.min(floor.hz + 4.5, p.z));
    p.y = Math.max(0.55, p.y); return p;
  }
  function say(text) { banner(text); }
  // how much other fighters get in the way of a shot from pos looking at look (and how close the camera is to them)
  function blocked(pos, look, skip) {
    let n = 0;
    const ax = pos.x, az = pos.z, bx = look.x - ax, bz = look.z - az, L2 = bx * bx + bz * bz || 1;
    for (const s of slots) {
      if (skip.includes(s)) continue;
      const P = s.F.root.position, t = Math.max(0, Math.min(1, ((P.x - ax) * bx + (P.z - az) * bz) / L2));
      const dx = ax + bx * t - P.x, dz = az + bz * t - P.z, d = Math.hypot(dx, dz);
      if (d < 0.55 && t > 0.02) n += 1 + (0.55 - d);
      const dc = Math.hypot(ax - P.x, az - P.z); if (dc < 1.6) n += 1.5 * (1.6 - dc);
      // anyone else near the middle of the picture, in front of or behind the subject, crowds the shot
      const vx = P.x - ax, vz = P.z - az, vl = Math.hypot(vx, vz) || 1, cosA = (vx * bx + vz * bz) / (vl * Math.sqrt(L2));
      if (cosA > 0.9 && vl < Math.sqrt(L2) + 3.5) n += (cosA - 0.9) * 8;
    }
    return n;
  }
  // a direction (unit, flat) round `about` from `base` turned by one of the offsets, picked to be clear of the others
  function clearDir(centre, base, offs, dist, lookAt, skip, preferFront = 0.3) {
    let best = null, bs = Infinity;
    for (const a of offs) {
      const d = base.clone().applyAxisAngle(UP, a), pos = centre.clone().addScaledVector(d, dist); pos.y = lookAt.y + 0.3;
      const sc = blocked(pos, lookAt, skip) * 10 - d.z * preferFront + Math.abs(a) * 0.05
        + (Math.abs(pos.x) > floor.hx + 2.2 || Math.abs(pos.z) > floor.hz + 2.2 ? 1.5 : 0);
      if (sc < bs) { bs = sc; best = { d, a }; }
    }
    return best;
  }

  // a turn the app asked for (live mode): false when the fighters it names are not on the floor
  function liveTurn(cmd) {
    const by = (id) => slots.find((s) => s.id === id);
    const A = by(cmd.a); if (!A || A.down) return false;
    D.turn++;
    const R = rng(9973 * (D.turn + 1));
    const others = slots.filter((s) => s !== A), foes = others.filter((s) => s.team !== A.team);
    const nearest = (list) => list.slice().sort((a, b) => a.home.distanceTo(A.home) - b.home.distanceTo(A.home))[0];
    let T = cmd.t ? by(cmd.t) : null, go = null;
    if (cmd.k === 'attack' && !T) return false;
    if (!T) T = nearest(foes.length ? foes : others);
    if (!T) return false;
    if (cmd.k === 'move') {
      if (cmd.zone === A.zone || !zoneSpot) { A.zone = cmd.zone; return false; }
      const p = zoneSpot(cmd.zone, A, null); go = { k: cmd.zone, back: false, dest: V(p[0], 0, p[1]) }; go.fwd = flat(go.dest.clone().sub(A.F.root.position));
    }
    const ranged = cmd.k === 'attack' && (cmd.ranged || A.F.D.cat === 'shot' || A.F.D.cat === 'thrown' || A.F.D.cat === 'magic' || T.zone !== A.zone);
    const moves = A.F.D.attacks, move = moves[Math.floor(R() * moves.length)] || 'chop';
    const fwd = flat(T.F.root.position.clone().sub(A.F.root.position));
    const intro = clearDir(A.F.root.position, fwd, [0.5, -0.5, 0.8, -0.8, 0.25, -0.25, 1.1, -1.1], 2.7, head(A), [A]);
    const sideA = V(fwd.z, 0, -fwd.x), side = (sideA.dot(intro.d) >= 0 ? sideA : sideA.negate());
    D.A = A; D.T = T; D.cur = { ranged: ranged && !go, go, move, outcome: cmd.o || 'hit', stay: !!cmd.stay, turnOnly: cmd.k === 'turn', fwd, side, introDir: intro.d, reacted: false, shot: null, R };
    A.yawGoal = yawTo(A.F.root.position, T.F.root.position);
    D.phase = 'intro'; D.pt = 0;
    say(`${A.title}'s turn`);
    return true;
  }
  function nextLive() { while (D.queue.length) if (liveTurn(D.queue.shift())) return true; return false; }
  function startTurn() {
    D.turn++;
    const order = [];
    const teams = [slots.filter((s) => s.team === 0), slots.filter((s) => s.team === 1)];
    for (let i = 0; i < Math.max(teams[0].length, teams[1].length); i++) for (const t of teams) if (t[i]) order.push(t[i]);
    const R = rng(9973 * (D.turn + 1));
    const A = order[D.turn % order.length], foes = slots.filter((s) => s.team !== A.team);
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
    const fwd = flat(T.F.root.position.clone().sub(A.F.root.position));
    // the push-in comes from in front of the fighter, turned to whichever side no one else stands in
    const intro = clearDir(A.F.root.position, fwd, [0.5, -0.5, 0.8, -0.8, 0.25, -0.25, 1.1, -1.1], 2.7, head(A), [A]);
    const sideA = V(fwd.z, 0, -fwd.x);
    const side = (sideA.dot(intro.d) >= 0 ? sideA : sideA.negate());   // the camera stays on this side of the line all turn
    D.A = A; D.T = T; D.cur = { ranged: ranged && !go, go, move, outcome, fwd, side, introDir: intro.d, reacted: false, shot: null, R };
    A.yawGoal = yawTo(A.F.root.position, T.F.root.position);
    D.phase = 'intro'; D.pt = 0;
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
    const c = D.cur; if (c.reacted) return; c.reacted = true;
    const T = D.T, o = c.outcome;
    T.F.play(o === 'down' ? 'down' : o, { fade: 0.08, ...(c.stay ? { then: null } : {}) });
    if (c.stay) T.down = true;   // taken out in the real fight: stays lying there
    else if (o === 'down' && !live) T.shaken = true;   // knocked down: falls back to another zone on their own turn
    D.words = { text: WORDS[o], t: 0, kind: o };
    label(D.words, T);
    if (onReact) onReact(o, T, D.A);
  }

  function update(dt) {
    D.pt += dt;
    const A = D.A, T = D.T, c = D.cur;
    switch (D.phase) {
      case 'start': {
        const w = widePose(); setGoal(w.pos, w.tgt, 2.5);
        if (live) { if (D.pt > 0.5 && nextLive()) break; }
        else if (D.pt > 0.9) startTurn();
        break;
      }
      case 'intro': {   // quick cinematic push in on the fighter whose turn it is
        const dir = c.introDir, fwd = flat(T.F.root.position.clone().sub(A.F.root.position));
        const push = (2.9 - 0.35 * sstep(D.pt / 1.5)) * pk();
        const pos = clampClose(A.F.root.position.clone().addScaledVector(dir, push).addScaledVector(UP, A.F.height * 0.9));
        setGoal(pos, head(A).addScaledVector(UP, -0.1), D.pt < 0.6 ? 4.2 : 6);
        T.yawGoal = yawTo(T.F.root.position, A.F.root.position);
        if (D.pt > 0.55 && !c.turnOnly) say(c.go ? `${A.title} ${c.go.back ? 'falls back to' : 'moves into'} zone ${c.go.k + 1}`
          : `${A.title} ${c.ranged ? 'shoots at' : 'attacks'} ${T.title}${c.ranged && T.zone !== A.zone ? ` in zone ${T.zone + 1}` : ''}`);
        if (c.turnOnly && D.pt >= 1.5) { D.phase = 'wide'; D.pt = 0; T.yawGoal = T.homeYaw; break; }
        if (D.pt >= 1.5) {
          D.phase = c.ranged ? 'aim' : 'charge'; D.pt = 0;
          c.whip0 = Math.atan2(camera.position.x - A.F.root.position.x, camera.position.z - A.F.root.position.z);
          c.whipR = Math.hypot(camera.position.x - A.F.root.position.x, camera.position.z - A.F.root.position.z);
          c.whipY = camera.position.y - A.F.root.position.y;
          if (c.go) {   // a move: run to the new spot and stay there
            c.stop = c.go.dest.clone(); c.v = 0;
            const full = route ? route(A.F.root.position, c.stop) : null;
            if (full && full.length > 1) { c.path = [...full.slice(0, -1), { x: c.stop.x, z: c.stop.z }]; c.pathi = 0; }
            A.home = c.stop.clone(); A.zone = c.go.k;
            A.F.play('run', { fade: 0.12 });
          } else if (!c.ranged) {
            const reach = REACH[A.F.D.weapon] || 1.25;
            c.stop = T.F.root.position.clone().addScaledVector(fwd, -reach); c.v = 0;
            // round tables and people: follow the route to the target and stop a weapon's reach short along it
            const full = route ? route(A.F.root.position, T.F.root.position) : null;
            if (full && full.length > 1) {
              const pts = [{ x: A.F.root.position.x, z: A.F.root.position.z }, ...full];
              let left = reach, k = pts.length - 1;
              while (k > 0) { const sl = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z); if (sl >= left) { const u = left / sl;
                c.stop = V(pts[k].x + (pts[k - 1].x - pts[k].x) * u, 0, pts[k].z + (pts[k - 1].z - pts[k].z) * u); break; } left -= sl; k--; }
              c.path = [...pts.slice(1, k), { x: c.stop.x, z: c.stop.z }]; c.pathi = 0;
            }
            A.F.play('run', { fade: 0.12 });
          } else { A.F.play(c.move, { fade: 0.15, then: 'guard' }); c.shotT = 0; }
        }
        break;
      }
      case 'charge': {  // runs at the camera; the camera whips round behind and follows to the target
        const P = A.F.root.position, W = walkPath(P, 'path', c.stop), to = W.to, dist = W.remain;
        c.v = Math.min(RUN_SPEED * 1.05, c.v + dt * 14); if (dist < 0.9) c.v = Math.min(c.v, Math.max(1.6, dist * 5.5));
        const step = Math.min(W.d, c.v * dt); if (W.d > 1e-4) P.addScaledVector(to.normalize(), step);
        A.F.speed = Math.max(0.65, c.v / RUN_SPEED);
        A.yawGoal = dist > 0.05 ? yawTo(P, W.next) : yawTo(P, T.F.root.position);
        const fwd = c.go ? c.go.fwd : flat(T.F.root.position.clone().sub(P));
        const aim = c.go ? c.go.dest.clone().addScaledVector(UP, 1.1) : chest(T);
        // whip: orbit from the front to behind the runner's shoulder
        const u = eIO(Math.min(1, D.pt / 0.85));
        if (c.backOff == null) {   // behind the shoulder on the camera's side of the line if that is clear, else the other
          const sg = Math.sign(V(-fwd.x, 0, -fwd.z).applyAxisAngle(UP, 0.3).dot(c.side)) || 1;
          const bk = clearDir(P, fwd.clone().negate(), [0.22 * sg, 0.4 * sg, 0.1 * sg, 0.6 * sg, -0.22 * sg, -0.4 * sg], 3.1, aim, [A, T], 0); c.backOff = bk.a; }
        const bd = fwd.clone().negate().applyAxisAngle(UP, c.backOff);
        const back = Math.atan2(bd.x, bd.z);
        const d = angDiff(c.whip0, back);   // the short way round
        const ang = c.whip0 + d * u, r = c.whipR + (3.1 * pk() - c.whipR) * u, y = c.whipY + (A.F.height * 1.08 - c.whipY) * u;
        const pos = clampClose(P.clone().add(V(Math.sin(ang) * r, y, Math.cos(ang) * r)));
        const tgt = head(A).addScaledVector(UP, -0.25).lerp(aim, (c.go ? 0.45 : 0.8) * u * u * u);   // keep the runner in the picture until the camera is behind
        setGoal(pos, tgt, D.pt < 0.85 ? 40 : 10);
        if (dist < 0.03 && c.go) {   // arrived in the new zone: square up to the nearest foe and the turn is over
          A.F.speed = 1; faceUp();
          A.F.play('guard', { fade: 0.25 }); D.phase = 'wide'; D.pt = 0;
        } else if (dist < 0.03) {
          A.F.speed = 1; A.yawGoal = yawTo(P, T.F.root.position);
          A.F.play(c.move, { fade: 0.12, then: 'guard' });
          D.phase = 'strike'; D.pt = 0; c.camFrom = { pos: camera.position.clone() };
        }
        break;
      }
      case 'strike': {  // side shot of the blow and the reaction
        const P = A.F.root.position, Q = T.F.root.position, mid = P.clone().lerp(Q, 0.5), d = P.distanceTo(Q);
        const fwd = flat(Q.clone().sub(P));
        if (!c.strikeSide) { const sd = clearDir(mid, c.side, [0, Math.PI, 0.35, -0.35, Math.PI + 0.35, Math.PI - 0.35], Math.max(4.9, d * 2.4) * pk(), mid.clone().addScaledVector(UP, 1), [A, T], 0.4); c.strikeSide = sd.d; }
        const pos = clampClose(mid.clone().addScaledVector(c.strikeSide, Math.max(4.9, d * 2.4) * pk()).addScaledVector(fwd, -0.9).addScaledVector(UP, 1.5));
        setGoal(pos, mid.clone().addScaledVector(UP, Math.max(A.F.height, T.F.height) * 0.5), 5.5);
        if (D.pt >= CONTACT - 0.2) reactNow();
        if (D.pt >= A.F.clip.dur - 0.2 || (A.F.clip.name !== c.move && D.pt > 0.5)) {
          D.phase = 'back'; D.pt = 0; A.F.play('run', { fade: 0.15 }); c.v = 0;
        }
        break;
      }
      case 'aim': {     // archer: whip behind, draw and loose, follow the arrow, settle on the target
        const P = A.F.root.position, fwd = flat(T.F.root.position.clone().sub(P));
        const u = eIO(Math.min(1, D.pt / 0.9));
        if (c.backOff == null) { const bk = clearDir(P, fwd.clone().negate(), [0.35, -0.35, 0.6, -0.6, 0.15, -0.15, 0.85, -0.85], 2.7, chest(T), [A, T], 0); c.backOff = bk.a; }
        const bd = fwd.clone().negate().applyAxisAngle(UP, c.backOff), back = Math.atan2(bd.x, bd.z);
        const ang = c.whip0 + angDiff(c.whip0, back) * u, r = c.whipR + (2.7 * pk() - c.whipR) * u, y = c.whipY + (A.F.height * 1.05 - c.whipY) * u;
        if (!c.shot) {
          setGoal(clampClose(P.clone().add(V(Math.sin(ang) * r, y, Math.cos(ang) * r))), head(A).lerp(chest(T), 0.2 + 0.5 * u), 40);
          if (D.pt >= LOOSE) {
            const from = A.F.bone(A.F.D.hand === 'l' ? 'hand_l' : 'hand_r').clone();
            const to = chest(T); const len = from.distanceTo(to);
            c.shot = { from, to, t: 0, dur: Math.min(0.75, Math.max(0.35, len / 16)) };
            arrow.visible = true;
          }
        } else {
          const S = c.shot; S.t += dt; const k = Math.min(1, S.t / S.dur);
          const p = S.from.clone().lerp(S.to, k); p.y += Math.sin(k * Math.PI) * 0.25 * (S.dur / 0.5);
          const ahead = S.from.clone().lerp(S.to, Math.min(1, k + 0.05)); ahead.y += Math.sin(Math.min(1, k + 0.05) * Math.PI) * 0.25 * (S.dur / 0.5);
          arrow.position.copy(p); arrow.lookAt(ahead.distanceTo(p) > 1e-4 ? ahead : S.to);
          if (k >= 1) arrow.visible = false;
          if (S.t >= S.dur - 0.2) reactNow();
          // camera: chase the arrow, then settle side-on to the target
          const dir = S.to.clone().sub(S.from).normalize();
          if (!c.chaseSide) { const cs = clearDir(S.to, V(dir.z, 0, -dir.x), [0, Math.PI, 0.3, -0.3, Math.PI + 0.3, Math.PI - 0.3], 3.0, S.to, [T], 0.3); c.chaseSide = cs.d; }
          const chase = p.clone().addScaledVector(dir, -2.4 * pk()).addScaledVector(c.chaseSide, 0.9).addScaledVector(UP, 0.45);
          const settle = T.F.root.position.clone().addScaledVector(c.chaseSide, 3.0 * pk()).addScaledVector(dir, -1.6).addScaledVector(UP, 1.5);
          const kk = sstep((S.t - S.dur * 0.3) / (S.dur * 1.4));
          setGoal(clampClose(chase.lerp(settle, kk)), p.clone().lerp(chest(T), 0.4 + 0.6 * kk), 9);
          if (S.t > S.dur + 1.0) { D.phase = 'wide'; D.pt = 0; }
        }
        break;
      }
      case 'back': {    // runs home while the camera eases back out to wide
        const P = A.F.root.position, W = walkPath(P, 'bpath', A.home), to = W.to, dist = W.remain;
        c.v = Math.min(RUN_SPEED, c.v + dt * 12); if (dist < 0.9) c.v = Math.min(c.v, Math.max(1.4, dist * 5));
        const step = Math.min(W.d, c.v * dt); if (W.d > 1e-4) P.addScaledVector(to.normalize(), step);
        A.F.speed = Math.max(0.65, c.v / RUN_SPEED);
        A.yawGoal = dist > 0.05 ? yawTo(P, W.next) : A.homeYaw;
        const w = widePose(); setGoal(w.pos, w.tgt, 2.2);
        if (dist < 0.03) { A.F.speed = 1; A.yawGoal = A.homeYaw; A.F.play('guard', { fade: 0.25 }); D.phase = 'wide'; D.pt = 0; }
        break;
      }
      case 'wide': {
        const w = widePose(); setGoal(w.pos, w.tgt, 2.2);
        if (D.pt > 0.4 && T) T.yawGoal = T.homeYaw;
        if (live) { if (D.pt > 0.6 && (!T || T.down || !T.F.clip || T.F.clip.name === 'guard' || T.F.clip.loop || D.pt > 3)) nextLive(); }
        else if (D.pt > 1.6 && (!T.F.clip || T.F.clip.name === 'guard' || T.F.clip.loop)) startTurn();
        break;
      }
    }
    // turn the fighters toward where they are going
    for (const s of slots) { const dy = angDiff(s.yaw, s.yawGoal); s.yaw += dy * Math.min(1, dt * (s === A && D.phase === 'charge' ? 14 : 9)); s.F.root.rotation.y = s.yaw; }
    // camera follows its goal
    const k = 1 - Math.exp(-dt * D.rate);
    D.cam.pos.lerp(D.goal.pos, k); D.cam.tgt.lerp(D.goal.tgt, k);
    if (D.words) D.words.t += dt;
  }
  D.update = update;
  for (const s of slots) s.start = { home: s.home.clone(), zone: s.zone, yaw: s.homeYaw };
  D.reset = () => { D.turn = D.turn0 == null ? -1 : D.turn0; D.phase = 'start'; D.pt = 0; arrow.visible = false; for (const s of slots) { s.home = s.start.home.clone(); s.zone = s.start.zone; s.homeYaw = s.start.yaw; s.shaken = false; s.F.root.position.copy(s.home); s.yaw = s.yawGoal = s.homeYaw; s.F.play('guard', { fade: 0 }); } };
  D.snapCam = () => { D.cam.pos.copy(camera.position); };
  return D;
}
