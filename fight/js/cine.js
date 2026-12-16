// The fight camera rig (Jack, 2026-12-16: "less jumpy, more clearly established in its focus, make attacks more
// cinematically followed").
//
// A shot is: where the camera looks (piv), from which way (yaw round the piv, pitch above it), how far back (dist) and
// its lens (fov). The rig moves each of those with a critically damped spring (Unity's SmoothDamp), so the camera never
// starts or stops with a jerk, a new shot swings round the action in an arc instead of cutting a straight line through
// it, and a moving subject is followed with a little lag, like a camera operator would.
//
// fitDist() is the framing: how far back along a direction the camera has to stand so every subject is inside the
// visible part of the screen (the app's glass bars cover the rest). It is solved directly from the projection, so it
// costs next to nothing and can run every frame while fighters move.
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
export const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
export const sstep = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const lerp = (a, b, t) => a + (b - a) * t;
const D2R = Math.PI / 180;

// critically damped spring with a speed cap. st.v keeps the velocity between frames.
function damp(cur, to, st, smooth, maxSpeed, dt) {
  if (!(dt > 0)) return cur;
  smooth = Math.max(1e-4, smooth);
  const w = 2 / smooth, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), orig = to, cap = maxSpeed * smooth;
  let ch = cur - to; ch = Math.max(-cap, Math.min(cap, ch)); to = cur - ch;
  const tmp = (st.v + w * ch) * dt;
  st.v = (st.v - w * tmp) * e;
  let out = to + (ch + tmp) * e;
  if ((orig - cur > 0) === (out > orig)) { out = orig; st.v = 0; }
  return out;
}

// unit vector from the piv toward the camera
export function dirOf(yaw, pitch, out = V()) { const c = Math.cos(pitch); return out.set(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c); }
export const yawOf = (v) => Math.atan2(v.x, v.z);

// How far back from piv along (yaw, pitch) the camera must stand for every subject to be in the box.
// subs: [{ p: Vector3, r }]: points (a fighter is its feet and the top of its head) with a sideways radius.
// view: { tanV, aspect, cx, cy, box: [x0, x1, y0, y1] } in NDC, from the page (the uncovered part of the screen).
const _f = V(), _r = V(), _u = V(), _q = V();
export function fitDist(piv, yaw, pitch, subs, view, minD = 2, maxD = 80) {
  dirOf(yaw, pitch, _f).negate();                       // looking direction
  _r.crossVectors(_f, UP).normalize(); _u.crossVectors(_r, _f);
  const tV = view.tanV, tH = view.tanV * view.aspect, [x0, x1, y0, y1] = view.box, cx = view.cx, cy = view.cy;
  const kx1 = tH * Math.max(0.05, x1 - cx), kx0 = tH * Math.min(-0.05, x0 - cx), ky1 = tV * Math.max(0.05, y1 - cy), ky0 = tV * Math.min(-0.05, y0 - cy);
  let d = minD;
  for (const s of subs) {
    _q.subVectors(s.p, piv);
    const x = _q.dot(_r), y = _q.dot(_u), z = _q.dot(_f), r = s.r || 0;
    if (x + r > 0) d = Math.max(d, (x + r) / kx1 - z);
    if (x - r < 0) d = Math.max(d, (x - r) / kx0 - z);
    if (y > 0) d = Math.max(d, y / ky1 - z); else if (y < 0) d = Math.max(d, y / ky0 - z);
    d = Math.max(d, 0.8 - z);
  }
  return Math.min(maxD, d);
}
// the most the camera can back off from piv along dir before it leaves the bounds box {x0, x1, y0, y1, z0, z1}
export function boundDist(piv, dir, B) {
  let d = Infinity;
  const lim = (p, o, lo, hi) => { if (o > 1e-6) d = Math.min(d, (hi - p) / o); else if (o < -1e-6) d = Math.min(d, (lo - p) / o); };
  lim(piv.x, dir.x, B.x0, B.x1); lim(piv.y, dir.y, B.y0, B.y1); lim(piv.z, dir.z, B.z0, B.z1);
  return Math.max(0, d);
}

// The rig. goal: { piv, yaw, pitch, dist, fov } plus smoothing times s: { piv, ang, dist, fov } (seconds, roughly how long
// a move takes). Speed caps keep a long move from whipping.
export function makeRig() {
  const R = {
    piv: V(0, 1, 0), yaw: 0, pitch: 0.35, dist: 14, fov: 38,
    v: { x: { v: 0 }, y: { v: 0 }, z: { v: 0 }, yaw: { v: 0 }, pitch: { v: 0 }, dist: { v: 0 }, fov: { v: 0 } },
    shake: null, t: 0, look: V(0, 1, 0), pos: V(0, 5, 14),
  };
  const S = { piv: 0.8, ang: 0.9, dist: 0.9, fov: 0.6 };
  const CAP = { piv: 15, ang: 2.4, pitch: 1.1, dist: 16, fov: 30 };
  R.snap = (g) => {
    R.piv.copy(g.piv); R.yaw = g.yaw; R.pitch = g.pitch; R.dist = g.dist; R.fov = g.fov || R.fov;
    for (const k in R.v) R.v[k].v = 0;
  };
  // from wherever the camera is now (after the GM looked round freely, or a rebuilt director)
  R.fromCamera = (camera, target) => {
    const o = camera.position.clone().sub(target), d = o.length() || 1;
    R.piv.copy(target); R.dist = d; R.yaw = Math.atan2(o.x, o.z); R.pitch = Math.asin(Math.max(-1, Math.min(1, o.y / d))); R.fov = camera.fov;
    for (const k in R.v) R.v[k].v = 0;
  };
  R.update = (g, dt) => {
    const s = g.s || S;
    R.piv.x = damp(R.piv.x, g.piv.x, R.v.x, s.piv, CAP.piv, dt);
    R.piv.y = damp(R.piv.y, g.piv.y, R.v.y, s.piv, CAP.piv, dt);
    R.piv.z = damp(R.piv.z, g.piv.z, R.v.z, s.piv, CAP.piv, dt);
    R.yaw = damp(R.yaw, R.yaw + angDiff(R.yaw, g.yaw), R.v.yaw, s.ang, CAP.ang, dt);
    if (R.yaw > Math.PI) R.yaw -= 2 * Math.PI; else if (R.yaw < -Math.PI) R.yaw += 2 * Math.PI;
    R.pitch = damp(R.pitch, g.pitch, R.v.pitch, s.ang, CAP.pitch, dt);
    R.dist = damp(R.dist, g.dist, R.v.dist, s.dist, CAP.dist, dt);
    R.fov = damp(R.fov, g.fov || 38, R.v.fov, s.fov || 0.6, CAP.fov, dt);
    R.t += dt;
  };
  // how far the camera still has to go (metres and radians, roughly): to tell when a shot has settled
  R.away = (g) => R.piv.distanceTo(g.piv) + Math.abs(angDiff(R.yaw, g.yaw)) * R.dist * 0.5 + Math.abs(R.dist - g.dist) * 0.5;
  // a short, small shake on a landed blow (metres), fading out over dur seconds
  R.kick = (amp, dur) => { R.shake = { amp, dur, t: 0, a: Math.random() * 6, b: Math.random() * 6 }; };
  R.apply = (camera, dt, bounds) => {
    dirOf(R.yaw, R.pitch, R.pos).multiplyScalar(R.dist).add(R.piv);
    if (bounds) { R.pos.x = Math.max(bounds.x0, Math.min(bounds.x1, R.pos.x)); R.pos.y = Math.max(bounds.y0, Math.min(bounds.y1, R.pos.y)); R.pos.z = Math.max(bounds.z0, Math.min(bounds.z1, R.pos.z)); }
    R.look.copy(R.piv);
    if (R.shake) {
      const S2 = R.shake; S2.t += dt; const k = Math.max(0, 1 - S2.t / S2.dur), a = S2.amp * k * k;
      if (k <= 0) R.shake = null;
      else {
        _f.subVectors(R.look, R.pos).normalize(); _r.crossVectors(_f, UP).normalize(); _u.crossVectors(_r, _f);
        const ox = Math.sin(S2.t * 47 + S2.a) * a, oy = Math.sin(S2.t * 59 + S2.b) * a * 0.8;
        R.pos.addScaledVector(_r, ox).addScaledVector(_u, oy); R.look.addScaledVector(_r, ox * 0.4).addScaledVector(_u, oy * 0.4);
      }
    }
    camera.position.copy(R.pos); camera.lookAt(R.look);
    if (Math.abs(camera.fov - R.fov) > 1e-3) { camera.fov = R.fov; camera.updateProjectionMatrix(); }
  };
  return R;
}

export const DEG = D2R;
